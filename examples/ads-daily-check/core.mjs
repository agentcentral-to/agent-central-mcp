// Fixed synthetic data for a daily Amazon Ads check. Nothing here is Amazon
// data or customer data, and nothing is read from the network or disk.
export const REPORT_DATE = "2025-01-08"
export const COMPARISON_DATE = "2025-01-07"
export const SEARCH_TERM_WINDOW = Object.freeze({ start_date: "2025-01-02", end_date: "2025-01-08" })
export const CURRENCY = "USD"

export const campaignDays = Object.freeze([
  { date: "2025-01-07", campaign: "FIX-SP-Blue-Exact", spend: 40.0, clicks: 50, orders: 5, sales: 125.0 },
  { date: "2025-01-08", campaign: "FIX-SP-Blue-Exact", spend: 42.0, clicks: 52, orders: 5, sales: 130.0 },
  { date: "2025-01-07", campaign: "FIX-SP-Red-Auto", spend: 30.0, clicks: 60, orders: 3, sales: 90.0 },
  { date: "2025-01-08", campaign: "FIX-SP-Red-Auto", spend: 48.0, clicks: 96, orders: 2, sales: 60.0 },
  { date: "2025-01-07", campaign: "FIX-SB-Brand", spend: 20.0, clicks: 25, orders: 2, sales: 70.0 },
  { date: "2025-01-08", campaign: "FIX-SB-Brand", spend: 0.0, clicks: 0, orders: 0, sales: 0.0 },
])

export const changeHistory = Object.freeze([
  { changed_at: "2025-01-08T09:15:00Z", campaign: "FIX-SP-Red-Auto", field: "daily_budget", old_value: 30, new_value: 60 },
  { changed_at: "2025-01-08T09:20:00Z", campaign: "FIX-SB-Brand", field: "state", old_value: "enabled", new_value: "paused" },
])

export const searchTerms = Object.freeze([
  { campaign: "FIX-SP-Blue-Exact", search_term: "blue widget large", spend: 60.0, clicks: 70, orders: 7, sales: 175.0 },
  { campaign: "FIX-SP-Red-Auto", search_term: "blue widget", spend: 22.0, clicks: 30, orders: 3, sales: 90.0 },
  { campaign: "FIX-SP-Red-Auto", search_term: "widget case", spend: 18.5, clicks: 25, orders: 0, sales: 0.0 },
  { campaign: "FIX-SP-Red-Auto", search_term: "cheap gadget", spend: 12.0, clicks: 16, orders: 0, sales: 0.0 },
  { campaign: "FIX-SP-Red-Auto", search_term: "red widget", spend: 4.0, clicks: 5, orders: 0, sales: 0.0 },
])

export const TOOL_NAME = "fixture_ads_daily_read"
export const VIEWS = Object.freeze(["day_over_day", "change_history", "search_terms"])

const ALLOWED_ARGUMENTS = new Set(["view", "report_date", "campaign", "min_spend", "zero_orders_only"])
const SEARCH_TERM_ONLY = ["min_spend", "zero_orders_only"]
const MAX_IDENTIFIER_LENGTH = 64

function fail(message) {
  return { isError: true, content: [{ type: "text", text: message }] }
}

export function boundedName(value) {
  const name = String(value)
  return name.length <= MAX_IDENTIFIER_LENGTH ? name : `${name.slice(0, MAX_IDENTIFIER_LENGTH)}…`
}

function ratio(numerator, denominator) {
  return denominator === 0 ? null : numerator / denominator
}

export function validateArguments(args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) return "arguments must be an object"
  for (const key of Object.keys(args)) {
    if (!ALLOWED_ARGUMENTS.has(key)) return `unknown argument: ${boundedName(key)}`
  }
  if (!VIEWS.includes(args.view)) return `view must be one of: ${VIEWS.join(", ")}`
  if (args.report_date !== REPORT_DATE) return `report_date must be exactly ${REPORT_DATE}`
  if (args.campaign !== undefined && (typeof args.campaign !== "string" || args.campaign.length === 0 || args.campaign.length > MAX_IDENTIFIER_LENGTH)) {
    return `campaign must be a non-empty string of at most ${MAX_IDENTIFIER_LENGTH} characters`
  }
  if (args.view !== "search_terms") {
    for (const key of SEARCH_TERM_ONLY) {
      if (args[key] !== undefined) return `${key} applies only to the search_terms view`
    }
  }
  if (args.min_spend !== undefined && (typeof args.min_spend !== "number" || !Number.isFinite(args.min_spend) || args.min_spend < 0 || args.min_spend > 10000)) {
    return "min_spend must be a number from 0 to 10000"
  }
  if (args.zero_orders_only !== undefined && typeof args.zero_orders_only !== "boolean") return "zero_orders_only must be a boolean"
  return null
}

function forCampaign(rows, args) {
  return rows.filter((row) => !args.campaign || row.campaign === args.campaign)
}

export function dayOverDay(args) {
  const campaigns = [...new Set(campaignDays.map((row) => row.campaign))].filter((name) => !args.campaign || name === args.campaign)
  return campaigns.map((campaign) => {
    const before = campaignDays.find((row) => row.campaign === campaign && row.date === COMPARISON_DATE)
    const after = campaignDays.find((row) => row.campaign === campaign && row.date === REPORT_DATE)
    return {
      campaign,
      comparison_date: COMPARISON_DATE,
      report_date: REPORT_DATE,
      spend_before: before.spend,
      spend_after: after.spend,
      spend_change: after.spend - before.spend,
      spend_change_ratio: ratio(after.spend - before.spend, before.spend),
      clicks_before: before.clicks,
      clicks_after: after.clicks,
      orders_before: before.orders,
      orders_after: after.orders,
      sales_before: before.sales,
      sales_after: after.sales,
      acos_before: ratio(before.spend, before.sales),
      acos_after: ratio(after.spend, after.sales),
    }
  })
}

export function filteredSearchTerms(args) {
  return forCampaign(searchTerms, args)
    .filter((row) => args.min_spend === undefined || row.spend >= args.min_spend)
    .filter((row) => !args.zero_orders_only || row.orders === 0)
    .map((row) => ({ ...row, acos: ratio(row.spend, row.sales) }))
}

export function readFixture(args) {
  const problem = validateArguments(args)
  if (problem) return fail(problem)

  const rows = args.view === "day_over_day" ? dayOverDay(args)
    : args.view === "change_history" ? forCampaign(changeHistory, args)
    : filteredSearchTerms(args)

  return {
    content: [{ type: "text", text: JSON.stringify({
      source: "synthetic fixed fixture data stored locally in this example",
      currency: CURRENCY,
      view: args.view,
      report_date: REPORT_DATE,
      comparison_date: args.view === "day_over_day" ? COMPARISON_DATE : undefined,
      date_window: args.view === "search_terms" ? SEARCH_TERM_WINDOW : undefined,
      rows,
      formulas: args.view === "day_over_day" ? {
        spend_change_ratio: "(spend_after - spend_before) / spend_before; null when spend_before is zero",
        acos: "spend / sales for the same day; null when sales is zero",
      } : args.view === "search_terms" ? {
        acos: "spend / sales over date_window; null when sales is zero",
      } : undefined,
      limitations: "Synthetic fixture only. It is not Amazon data, has no customer data, and does not model attribution delays, budgets, placements, or recommendations.",
    }, null, 2) }],
    isError: false,
  }
}

function money(value) {
  return `$${value.toFixed(2)}`
}

function signedPercent(value) {
  if (value === null) return "n/a"
  const percent = (value * 100).toFixed(1)
  return value > 0 ? `+${percent}%` : `${percent}%`
}

function ratioText(value) {
  return value === null ? "null" : value.toFixed(2)
}

export function report() {
  const lines = dayOverDay({}).map((row) => `${row.campaign}: spend ${money(row.spend_before)} -> ${money(row.spend_after)} (${signedPercent(row.spend_change_ratio)}), orders ${row.orders_before} -> ${row.orders_after}, ACOS ${ratioText(row.acos_before)} -> ${ratioText(row.acos_after)}`)
  for (const change of changeHistory) {
    lines.push(`change ${change.changed_at} ${change.campaign}: ${change.field} ${change.old_value} -> ${change.new_value}`)
  }
  for (const term of filteredSearchTerms({ min_spend: 10, zero_orders_only: true })) {
    lines.push(`zero-order search term "${term.search_term}" (${term.campaign}): spend ${money(term.spend)}, clicks ${term.clicks}`)
  }
  return lines.join("\n")
}
