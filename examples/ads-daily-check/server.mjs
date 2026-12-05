#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js"
import { boundedName, readFixture, TOOL_NAME } from "./core.mjs"

const tool = {
  name: TOOL_NAME,
  description: "Read fixed synthetic Amazon Ads campaign results for 2025-01-08 against 2025-01-07, that day's campaign changes, or search terms for 2025-01-02 through 2025-01-08. Local example only; not a hosted Agent Central tool.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["view", "report_date"],
    properties: {
      view: { type: "string", enum: ["day_over_day", "change_history", "search_terms"] },
      report_date: { type: "string", format: "date", const: "2025-01-08" },
      campaign: { type: "string", minLength: 1, maxLength: 64 },
      min_spend: { type: "number", minimum: 0, maximum: 10000, description: "search_terms view only" },
      zero_orders_only: { type: "boolean", description: "search_terms view only" },
    },
  },
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    openWorldHint: false,
  },
}

const server = new Server({ name: "fixture-ads-daily-check-example", version: "1.0.0" }, { capabilities: { tools: {} } })
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [tool] }))
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name !== TOOL_NAME) {
    return { isError: true, content: [{ type: "text", text: `unknown tool: ${boundedName(request.params.name)}` }] }
  }
  return readFixture(request.params.arguments)
})

await server.connect(new StdioServerTransport())
