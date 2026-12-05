// Fixed synthetic data for profit per product after Amazon fees and ad spend.
// Nothing here is Amazon data or customer data, and nothing is read from the
// network or disk.
export const FIXTURE_WINDOW = Object.freeze({ start_date: "2025-01-01", end_date: "2025-01-31" })
export const CURRENCY = "USD"

// What Amazon reports for each product in the window.
export const salesAndFees = Object.freeze([
  { asin: "B0FIXTURE1", sku: "FIX-BLUE", units: 100, product_sales: 2500.0, referral_fees: 375.0, fba_fees: 450.0, refunds: 50.0 },
  { asin: "B0FIXTURE2", sku: "FIX-RED", units: 40, product_sales: 1200.0, referral_fees: 180.0, fba_fees: 220.0, refunds: 0.0 },
  { asin: "B0FIXTURE3", sku: "FIX-GREEN", units: 10, product_sales: 250.0, referral_fees: 37.5, fba_fees: 45.0, refunds: 25.0 },
  { asin: "B0FIXTURE4", sku: "FIX-ZERO", units: 0, product_sales: 0.0, referral_fees: 0.0, fba_fees: 0.0, refunds: 0.0 },
])

// Sponsored Products and Sponsored Display spend attributed to each product.
export const productAdSpend = Object.freeze([
  { asin: "B0FIXTURE1", sku: "FIX-BLUE", ad_spend: 300.0 },
  { asin: "B0FIXTURE2", sku: "FIX-RED", ad_spend: 400.0 },
  { asin: "B0FIXTURE3", sku: "FIX-GREEN", ad_spend: 0.0 },
  { asin: "B0FIXTURE4", sku: "FIX-ZERO", ad_spend: 35.0 },
])

// Sponsored Brands spend is reported per campaign, not per product, so it
// stays one account-level amount and is never split across products.
export const accountLevelCosts = Object.freeze({ sponsored_brands_spend: 120.0 })

// Amazon does not know what a product costs you. These unit costs stand in for
// what a seller supplies; FIX-GREEN deliberately has none.
export const unitCosts = Object.freeze([
  { asin: "B0FIXTURE1", sku: "FIX-BLUE", unit_cost: 8.0 },
  { asin: "B0FIXTURE2", sku: "FIX-RED", unit_cost: 12.0 },
  { asin: "B0FIXTURE4", sku: "FIX-ZERO", unit_cost: 5.0 },
])

export const EXCLUDED_COSTS = Object.freeze(["FBA storage fees", "inbound freight", "DSP ad spend", "account-level adjustments"])

export const TOOL_NAME = "fixture_profit_read"
export const VIEWS = Object.freeze(["sales_and_fees", "ad_spend", "unit_costs", "profit_by_sku"])

const ALLOWED_ARGUMENTS = new Set(["view", "start_date", "end_date", "asin", "sku"])
const MAX_IDENTIFIER_LENGTH = 64
const datePattern = /^\d{4}-\d{2}-\d{2}$/

function fail(message) {
  return { isError: true, content: [{ type: "text", text: message }] }
}

export function boundedName(value) {
  const name = String(value)
  return name.length <= MAX_IDENTIFIER_LENGTH ? name : `${name.slice(0, MAX_IDENTIFIER_LENGTH)}…`
}

function matches(row, args) {
  return (!args.asin || row.asin === args.asin) && (!args.sku || row.sku === args.sku)
}

function round(value) {
  return Math.round(value * 100) / 100
}

export function validateArguments(args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) return "arguments must be an object"
  for (const key of Object.keys(args)) {
    if (!ALLOWED_ARGUMENTS.has(key)) return `unknown argument: ${boundedName(key)}`
  }
  if (!VIEWS.includes(args.view)) return `view must be one of: ${VIEWS.join(", ")}`
  for (const key of ["start_date", "end_date"]) {
    if (typeof args[key] !== "string" || !datePattern.test(args[key])) return `${key} must be a YYYY-MM-DD string`
  }
  if (args.start_date !== FIXTURE_WINDOW.start_date || args.end_date !== FIXTURE_WINDOW.end_date) {
    return `date window must be exactly ${FIXTURE_WINDOW.start_date} through ${FIXTURE_WINDOW.end_date}`
  }
  for (const key of ["asin", "sku"]) {
    if (args[key] !== undefined && (typeof args[key] !== "string" || args[key].length === 0)) return `${key} must be a non-empty string when supplied`
    if (typeof args[key] === "string" && args[key].length > MAX_IDENTIFIER_LENGTH) return `${key} must be at most ${MAX_IDENTIFIER_LENGTH} characters`
  }
  return null
}

export function profitBySku(args) {
  return salesAndFees.filter((row) => matches(row, args)).map((row) => {
    const adSpend = productAdSpend.find((ad) => ad.sku === row.sku && ad.asin === row.asin)?.ad_spend ?? 0
    const unitCost = unitCosts.find((cost) => cost.sku === row.sku && cost.asin === row.asin)?.unit_cost ?? null
    const amazonFees = row.referral_fees + row.fba_fees
    const marketplaceNet = row.product_sales - amazonFees - row.refunds
    const contributionAfterAds = marketplaceNet - adSpend
    const productCost = unitCost === null ? null : row.units * unitCost
    const profit = productCost === null ? null : contributionAfterAds - productCost
    return {
      asin: row.asin,
      sku: row.sku,
      units: row.units,
      product_sales: row.product_sales,
      amazon_fees: round(amazonFees),
      refunds: row.refunds,
      marketplace_net: round(marketplaceNet),
      ad_spend: adSpend,
      contribution_after_ads: round(contributionAfterAds),
      unit_cost: unitCost,
      unit_cost_source: unitCost === null ? "missing" : "supplied by the seller, not Amazon",
      product_cost: productCost,
      profit_after_product_cost: profit === null ? null : round(profit),
      margin: profit === null || row.product_sales === 0 ? null : profit / row.product_sales,
    }
  })
}

export function accountTotals(rows) {
  const known = rows.filter((row) => row.profit_after_product_cost !== null)
  const knownProfit = round(known.reduce((sum, row) => sum + row.profit_after_product_cost, 0))
  return {
    skus_missing_unit_cost: rows.filter((row) => row.unit_cost === null).map((row) => row.sku),
    profit_after_product_cost_known_skus: knownProfit,
    sponsored_brands_spend_unallocated: accountLevelCosts.sponsored_brands_spend,
    profit_after_sponsored_brands_known_skus: round(knownProfit - accountLevelCosts.sponsored_brands_spend),
  }
}

export function readFixture(args) {
  const problem = validateArguments(args)
  if (problem) return fail(problem)

  const filtered = Boolean(args.asin || args.sku)
  const rows = args.view === "sales_and_fees" ? salesAndFees.filter((row) => matches(row, args))
    : args.view === "ad_spend" ? productAdSpend.filter((row) => matches(row, args))
    : args.view === "unit_costs" ? unitCosts.filter((row) => matches(row, args))
    : profitBySku(args)

  return {
    content: [{ type: "text", text: JSON.stringify({
      source: "synthetic fixed fixture data stored locally in this example",
      date_window: FIXTURE_WINDOW,
      currency: CURRENCY,
      view: args.view,
      rows,
      account_level_costs: args.view === "ad_spend" || args.view === "profit_by_sku" ? accountLevelCosts : undefined,
      account_totals: args.view === "profit_by_sku" && !filtered ? accountTotals(rows) : undefined,
      excluded_costs: args.view === "profit_by_sku" ? EXCLUDED_COSTS : undefined,
      formulas: args.view === "profit_by_sku" ? {
        amazon_fees: "referral_fees + fba_fees",
        marketplace_net: "product_sales - amazon_fees - refunds",
        contribution_after_ads: "marketplace_net - Sponsored Products and Display ad_spend",
        product_cost: "units * unit_cost; null when the seller has not supplied a unit cost",
        profit_after_product_cost: "contribution_after_ads - product_cost; null when product_cost is null",
        margin: "profit_after_product_cost / product_sales; null when either is unavailable or sales are zero",
        sponsored_brands_spend: "account-level and unallocated; subtracted once in account_totals, never per SKU",
      } : undefined,
      limitations: "Synthetic fixture only. It is not Amazon data, and unit costs stand in for what a seller supplies. Storage fees, freight, DSP spend, and account-level adjustments are excluded, and it makes no recommendations.",
    }, null, 2) }],
    isError: false,
  }
}

function money(value) {
  return value === null ? "null" : `${value < 0 ? "-" : ""}$${Math.abs(value).toFixed(2)}`
}

export function report() {
  const rows = profitBySku({})
  const lines = rows.map((row) => `${row.asin} ${row.sku}: sales ${money(row.product_sales)}, fees ${money(row.amazon_fees)}, refunds ${money(row.refunds)}, ads ${money(row.ad_spend)}, product cost ${money(row.product_cost)}, profit ${money(row.profit_after_product_cost)}, margin ${row.margin === null ? "null" : row.margin.toFixed(3)}`)
  const totals = accountTotals(rows)
  lines.push(`known-cost SKUs: profit ${money(totals.profit_after_product_cost_known_skus)}, minus unallocated Sponsored Brands ${money(totals.sponsored_brands_spend_unallocated)} = ${money(totals.profit_after_sponsored_brands_known_skus)}; missing unit cost: ${totals.skus_missing_unit_cost.join(", ")}`)
  return lines.join("\n")
}
