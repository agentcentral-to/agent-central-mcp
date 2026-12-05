// Fixed synthetic data for a 30-day stock-out check. Nothing here is Amazon
// data or customer data, and nothing is read from the network or disk.
export const AS_OF_DATE = "2025-01-31"
export const SALES_WINDOW = Object.freeze({ start_date: "2025-01-02", end_date: "2025-01-31", days: 30 })
export const DEFAULT_HORIZON_DAYS = 30

export const inventory = Object.freeze([
  { asin: "B0FIXTURE1", sku: "FIX-BLUE", available_units: 40 },
  { asin: "B0FIXTURE2", sku: "FIX-RED", available_units: 45 },
  { asin: "B0FIXTURE3", sku: "FIX-GREEN", available_units: 25 },
  { asin: "B0FIXTURE4", sku: "FIX-SLOW", available_units: 80 },
  { asin: "B0FIXTURE5", sku: "FIX-ZERO", available_units: 10 },
])

export const sales = Object.freeze([
  { asin: "B0FIXTURE1", sku: "FIX-BLUE", units_sold: 60 },
  { asin: "B0FIXTURE2", sku: "FIX-RED", units_sold: 90 },
  { asin: "B0FIXTURE3", sku: "FIX-GREEN", units_sold: 30 },
  { asin: "B0FIXTURE4", sku: "FIX-SLOW", units_sold: 6 },
  { asin: "B0FIXTURE5", sku: "FIX-ZERO", units_sold: 0 },
])

export const inbound = Object.freeze([
  { asin: "B0FIXTURE2", sku: "FIX-RED", shipment: "FIX-SHIP-1", units: 120, expected_arrival_date: "2025-02-10" },
  { asin: "B0FIXTURE3", sku: "FIX-GREEN", shipment: "FIX-SHIP-2", units: 50, expected_arrival_date: "2025-02-28" },
])

export const TOOL_NAME = "fixture_inventory_cover_read"
export const VIEWS = Object.freeze(["inventory", "sales", "inbound", "cover"])

const ALLOWED_ARGUMENTS = new Set(["view", "as_of_date", "horizon_days", "asin", "sku"])
const MAX_IDENTIFIER_LENGTH = 64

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

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function validateArguments(args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) return "arguments must be an object"
  for (const key of Object.keys(args)) {
    if (!ALLOWED_ARGUMENTS.has(key)) return `unknown argument: ${boundedName(key)}`
  }
  if (!VIEWS.includes(args.view)) return `view must be one of: ${VIEWS.join(", ")}`
  if (args.as_of_date !== AS_OF_DATE) return `as_of_date must be exactly ${AS_OF_DATE}`
  if (args.horizon_days !== undefined) {
    if (args.view !== "cover") return "horizon_days applies only to the cover view"
    if (!Number.isInteger(args.horizon_days) || args.horizon_days < 1 || args.horizon_days > 90) return "horizon_days must be a whole number from 1 to 90"
  }
  for (const key of ["asin", "sku"]) {
    if (args[key] !== undefined && (typeof args[key] !== "string" || args[key].length === 0)) return `${key} must be a non-empty string when supplied`
    if (typeof args[key] === "string" && args[key].length > MAX_IDENTIFIER_LENGTH) return `${key} must be at most ${MAX_IDENTIFIER_LENGTH} characters`
  }
  return null
}

export function coverRows(args) {
  const horizonDays = args.horizon_days ?? DEFAULT_HORIZON_DAYS
  return inventory.filter((row) => matches(row, args)).map((stock) => {
    const sold = sales.find((row) => row.sku === stock.sku && row.asin === stock.asin)
    const arriving = inbound.filter((row) => row.sku === stock.sku && row.asin === stock.asin)
    const inboundUnits = arriving.reduce((sum, row) => sum + row.units, 0)
    const firstArrival = arriving.map((row) => row.expected_arrival_date).sort()[0] ?? null
    const velocity = sold.units_sold / SALES_WINDOW.days
    const daysOfCover = velocity === 0 ? null : stock.available_units / velocity
    const stockoutDate = daysOfCover === null ? null : addDays(AS_OF_DATE, Math.floor(daysOfCover))
    const runsOut = daysOfCover !== null && daysOfCover < horizonDays
    return {
      asin: stock.asin,
      sku: stock.sku,
      available_units: stock.available_units,
      units_sold: sold.units_sold,
      sales_velocity_units_per_day: velocity,
      days_of_cover: daysOfCover,
      projected_stockout_date: stockoutDate,
      horizon_days: horizonDays,
      runs_out_within_horizon: runsOut,
      coverage_state: daysOfCover === null ? "no_recent_sales" : runsOut ? "runs_out_within_horizon" : "covered_beyond_horizon",
      inbound_units: inboundUnits,
      first_inbound_arrival_date: firstArrival,
      inbound_arrives_before_stockout: firstArrival === null || stockoutDate === null ? null : firstArrival <= stockoutDate,
      days_of_cover_including_inbound: velocity === 0 ? null : (stock.available_units + inboundUnits) / velocity,
    }
  })
}

export function readFixture(args) {
  const problem = validateArguments(args)
  if (problem) return fail(problem)

  const rows = args.view === "inventory" ? inventory.filter((row) => matches(row, args))
    : args.view === "sales" ? sales.filter((row) => matches(row, args))
    : args.view === "inbound" ? inbound.filter((row) => matches(row, args))
    : coverRows(args)

  return {
    content: [{ type: "text", text: JSON.stringify({
      source: "synthetic fixed fixture data stored locally in this example",
      as_of_date: AS_OF_DATE,
      sales_window: args.view === "sales" || args.view === "cover" ? SALES_WINDOW : undefined,
      view: args.view,
      rows,
      formulas: args.view === "cover" ? {
        sales_velocity_units_per_day: "units_sold / 30 days in sales_window",
        days_of_cover: "available_units / sales_velocity_units_per_day; null when velocity is zero",
        projected_stockout_date: "as_of_date + whole days of cover; null when velocity is zero",
        runs_out_within_horizon: "days_of_cover < horizon_days (default 30)",
        inbound_arrives_before_stockout: "first inbound expected arrival on or before projected_stockout_date; null without inbound or without sales",
        days_of_cover_including_inbound: "(available_units + inbound_units) / sales_velocity_units_per_day",
      } : undefined,
      limitations: "Synthetic fixture only. It is not Amazon data, assumes the last 30 days' sales rate continues, and does not model seasonality, reserved or unfulfillable units, receiving delays, or recommendations.",
    }, null, 2) }],
    isError: false,
  }
}

function days(value) {
  return value === null ? "null" : value.toFixed(1)
}

export function report() {
  return coverRows({}).map((row) => {
    const inboundText = row.inbound_units === 0 ? "no inbound"
      : `inbound ${row.inbound_units} on ${row.first_inbound_arrival_date} (${row.inbound_arrives_before_stockout ? "before" : "after"} stock-out)`
    return `${row.asin} ${row.sku}: ${row.available_units} units, ${row.sales_velocity_units_per_day.toFixed(2)}/day, cover ${days(row.days_of_cover)} days, stock-out ${row.projected_stockout_date ?? "none projected"}, ${row.coverage_state}, ${inboundText}`
  }).join("\n")
}
