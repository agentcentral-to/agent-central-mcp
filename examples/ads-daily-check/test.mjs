import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { dayOverDay, filteredSearchTerms, readFixture, report, TOOL_NAME } from "./core.mjs"

const directory = fileURLToPath(new URL(".", import.meta.url))
const base = { report_date: "2025-01-08" }

const rows = dayOverDay({})
assert.equal(rows.length, 3)
const red = rows.find((row) => row.campaign === "FIX-SP-Red-Auto")
assert.equal(red.spend_change, 18)
assert.equal(red.spend_change_ratio, 0.6)
assert.equal(red.acos_before, 30 / 90)
assert.equal(red.acos_after, 0.8)
const brand = rows.find((row) => row.campaign === "FIX-SB-Brand")
assert.equal(brand.spend_change_ratio, -1)
assert.equal(brand.acos_after, null)

assert.deepEqual(filteredSearchTerms({ min_spend: 10, zero_orders_only: true }).map((row) => row.search_term), ["widget case", "cheap gadget"])
assert.equal(filteredSearchTerms({ zero_orders_only: true })[0].acos, null)
assert.equal(filteredSearchTerms({ campaign: "FIX-SP-Blue-Exact" }).length, 1)

assert.match(report(), /FIX-SP-Red-Auto: spend \$30\.00 -> \$48\.00 \(\+60\.0%\), orders 3 -> 2, ACOS 0\.33 -> 0\.80/)
assert.match(report(), /zero-order search term "widget case"/)
assert.doesNotMatch(report(), /red widget/)

for (const badArgs of [
  { ...base, view: "pause_campaign" },
  { view: "day_over_day", report_date: "2025-01-09" },
  { ...base, view: "day_over_day", min_spend: 5 },
  { ...base, view: "search_terms", min_spend: -1 },
  { ...base, view: "search_terms", zero_orders_only: "yes" },
  { ...base, view: "search_terms", campaign: "C".repeat(65) },
  { ...base, view: "search_terms", bid: 0.5 },
]) {
  assert.equal(readFixture(badArgs).isError, true, JSON.stringify(badArgs))
}

const client = new Client({ name: "ads-daily-check-test", version: "1.0.0" }, { capabilities: {} })
const transport = new StdioClientTransport({ command: process.execPath, args: ["server.mjs"], cwd: directory })
await client.connect(transport)
try {
  const listed = await client.listTools()
  assert.equal(listed.tools.length, 1)
  assert.equal(listed.tools[0].name, TOOL_NAME)
  assert.deepEqual(listed.tools[0].annotations, { readOnlyHint: true, destructiveHint: false, openWorldHint: false })

  const response = await client.callTool({ name: TOOL_NAME, arguments: { ...base, view: "change_history" } })
  assert.equal(response.isError, false)
  const payload = JSON.parse(response.content[0].text)
  assert.equal(payload.source, "synthetic fixed fixture data stored locally in this example")
  assert.equal(payload.rows.length, 2)
  assert.match(payload.limitations, /not Amazon data/)

  const terms = JSON.parse((await client.callTool({ name: TOOL_NAME, arguments: { ...base, view: "search_terms", min_spend: 10, zero_orders_only: true } })).content[0].text)
  assert.deepEqual(terms.date_window, { start_date: "2025-01-02", end_date: "2025-01-08" })
  assert.equal(terms.rows.length, 2)

  const unknown = await client.callTool({ name: "fixture_update_bid", arguments: {} })
  assert.equal(unknown.isError, true)
  assert.match(unknown.content[0].text, /unknown tool/)
} finally {
  await client.close()
}

console.log("ads daily check fixture tests passed")
