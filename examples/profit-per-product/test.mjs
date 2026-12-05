import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { accountTotals, profitBySku, readFixture, report, TOOL_NAME } from "./core.mjs"

const directory = fileURLToPath(new URL(".", import.meta.url))
const window = { start_date: "2025-01-01", end_date: "2025-01-31" }
const bySku = (rows) => Object.fromEntries(rows.map((row) => [row.sku, row]))

const rows = profitBySku({})
const profit = bySku(rows)
assert.equal(profit["FIX-BLUE"].marketplace_net, 1625)
assert.equal(profit["FIX-BLUE"].contribution_after_ads, 1325)
assert.equal(profit["FIX-BLUE"].product_cost, 800)
assert.equal(profit["FIX-BLUE"].profit_after_product_cost, 525)
assert.equal(profit["FIX-BLUE"].margin, 0.21)

assert.equal(profit["FIX-RED"].profit_after_product_cost, -80)

// A missing unit cost leaves profit unknown instead of treating cost as zero.
assert.equal(profit["FIX-GREEN"].unit_cost_source, "missing")
assert.equal(profit["FIX-GREEN"].contribution_after_ads, 142.5)
assert.equal(profit["FIX-GREEN"].profit_after_product_cost, null)
assert.equal(profit["FIX-GREEN"].margin, null)

assert.equal(profit["FIX-ZERO"].profit_after_product_cost, -35)
assert.equal(profit["FIX-ZERO"].margin, null)

// Sponsored Brands spend is subtracted once at the account level, never per SKU.
assert.deepEqual(accountTotals(rows), {
  skus_missing_unit_cost: ["FIX-GREEN"],
  profit_after_product_cost_known_skus: 410,
  sponsored_brands_spend_unallocated: 120,
  profit_after_sponsored_brands_known_skus: 290,
})
for (const row of rows) assert.equal(Object.hasOwn(row, "sponsored_brands_spend"), false)

assert.match(report(), /B0FIXTURE2 FIX-RED: sales \$1200\.00, fees \$400\.00, refunds \$0\.00, ads \$400\.00, product cost \$480\.00, profit -\$80\.00, margin -0\.067/)
assert.match(report(), /= \$290\.00; missing unit cost: FIX-GREEN/)

for (const badArgs of [
  { ...window, view: "reprice" },
  { view: "profit_by_sku", start_date: "2025-01-01", end_date: "2025-02-28" },
  { ...window, view: "profit_by_sku", unit_cost: 3 },
  { ...window, view: "profit_by_sku", asin: "" },
  { ...window, view: "profit_by_sku", sku: "S".repeat(65) },
]) {
  assert.equal(readFixture(badArgs).isError, true, JSON.stringify(badArgs))
}

const client = new Client({ name: "profit-per-product-test", version: "1.0.0" }, { capabilities: {} })
const transport = new StdioClientTransport({ command: process.execPath, args: ["server.mjs"], cwd: directory })
await client.connect(transport)
try {
  const listed = await client.listTools()
  assert.equal(listed.tools.length, 1)
  assert.equal(listed.tools[0].name, TOOL_NAME)
  assert.deepEqual(listed.tools[0].annotations, { readOnlyHint: true, destructiveHint: false, openWorldHint: false })

  const response = await client.callTool({ name: TOOL_NAME, arguments: { ...window, view: "profit_by_sku" } })
  assert.equal(response.isError, false)
  const payload = JSON.parse(response.content[0].text)
  assert.equal(payload.source, "synthetic fixed fixture data stored locally in this example")
  assert.equal(payload.rows.length, 4)
  assert.equal(payload.account_totals.profit_after_sponsored_brands_known_skus, 290)
  assert.ok(payload.excluded_costs.includes("FBA storage fees"))
  assert.match(payload.limitations, /not Amazon data/)

  // A filtered request returns no account totals, so a single SKU never
  // appears to carry the account's Sponsored Brands spend.
  const one = JSON.parse((await client.callTool({ name: TOOL_NAME, arguments: { ...window, view: "profit_by_sku", sku: "FIX-BLUE" } })).content[0].text)
  assert.equal(one.rows.length, 1)
  assert.equal(one.account_totals, undefined)

  const unknown = await client.callTool({ name: "fixture_update_price", arguments: {} })
  assert.equal(unknown.isError, true)
  assert.match(unknown.content[0].text, /unknown tool/)
} finally {
  await client.close()
}

console.log("profit fixture tests passed")
