import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { coverRows, readFixture, report, TOOL_NAME } from "./core.mjs"

const directory = fileURLToPath(new URL(".", import.meta.url))
const base = { as_of_date: "2025-01-31" }
const bySku = (rows) => Object.fromEntries(rows.map((row) => [row.sku, row]))

const cover = bySku(coverRows({}))
assert.equal(cover["FIX-BLUE"].sales_velocity_units_per_day, 2)
assert.equal(cover["FIX-BLUE"].days_of_cover, 20)
assert.equal(cover["FIX-BLUE"].projected_stockout_date, "2025-02-20")
assert.equal(cover["FIX-BLUE"].coverage_state, "runs_out_within_horizon")
assert.equal(cover["FIX-BLUE"].inbound_arrives_before_stockout, null)

assert.equal(cover["FIX-RED"].days_of_cover, 15)
assert.equal(cover["FIX-RED"].projected_stockout_date, "2025-02-15")
assert.equal(cover["FIX-RED"].inbound_arrives_before_stockout, true)
assert.equal(cover["FIX-RED"].days_of_cover_including_inbound, 55)

assert.equal(cover["FIX-GREEN"].projected_stockout_date, "2025-02-25")
assert.equal(cover["FIX-GREEN"].inbound_arrives_before_stockout, false)

assert.equal(cover["FIX-SLOW"].days_of_cover, 400)
assert.equal(cover["FIX-SLOW"].coverage_state, "covered_beyond_horizon")

assert.equal(cover["FIX-ZERO"].days_of_cover, null)
assert.equal(cover["FIX-ZERO"].projected_stockout_date, null)
assert.equal(cover["FIX-ZERO"].runs_out_within_horizon, false)
assert.equal(cover["FIX-ZERO"].coverage_state, "no_recent_sales")

// A shorter horizon changes only the label, never the underlying numbers.
const tenDays = bySku(coverRows({ horizon_days: 10 }))
assert.equal(tenDays["FIX-RED"].runs_out_within_horizon, false)
assert.equal(tenDays["FIX-RED"].days_of_cover, 15)

assert.match(report(), /B0FIXTURE2 FIX-RED: 45 units, 3\.00\/day, cover 15\.0 days, stock-out 2025-02-15, runs_out_within_horizon, inbound 120 on 2025-02-10 \(before stock-out\)/)

for (const badArgs of [
  { ...base, view: "reorder" },
  { view: "cover", as_of_date: "2025-02-01" },
  { ...base, view: "cover", horizon_days: 0 },
  { ...base, view: "cover", horizon_days: 2.5 },
  { ...base, view: "inventory", horizon_days: 30 },
  { ...base, view: "cover", sku: "S".repeat(65) },
  { ...base, view: "cover", quantity: 100 },
]) {
  assert.equal(readFixture(badArgs).isError, true, JSON.stringify(badArgs))
}

const client = new Client({ name: "stockout-30-days-test", version: "1.0.0" }, { capabilities: {} })
const transport = new StdioClientTransport({ command: process.execPath, args: ["server.mjs"], cwd: directory })
await client.connect(transport)
try {
  const listed = await client.listTools()
  assert.equal(listed.tools.length, 1)
  assert.equal(listed.tools[0].name, TOOL_NAME)
  assert.deepEqual(listed.tools[0].annotations, { readOnlyHint: true, destructiveHint: false, openWorldHint: false })

  const response = await client.callTool({ name: TOOL_NAME, arguments: { ...base, view: "cover", sku: "FIX-GREEN" } })
  assert.equal(response.isError, false)
  const payload = JSON.parse(response.content[0].text)
  assert.equal(payload.source, "synthetic fixed fixture data stored locally in this example")
  assert.equal(payload.rows.length, 1)
  assert.equal(payload.rows[0].first_inbound_arrival_date, "2025-02-28")
  assert.match(payload.limitations, /not Amazon data/)

  const unknown = await client.callTool({ name: "fixture_create_shipment", arguments: {} })
  assert.equal(unknown.isError, true)
  assert.match(unknown.content[0].text, /unknown tool/)
} finally {
  await client.close()
}

console.log("stock-out fixture tests passed")
