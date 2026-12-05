#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js"
import { boundedName, readFixture, TOOL_NAME } from "./core.mjs"

const tool = {
  name: TOOL_NAME,
  description: "Read fixed synthetic Amazon inventory, 30-day unit sales, inbound shipments, or deterministic days of cover and projected stock-out dates as of 2025-01-31. Local example only; not a hosted Agent Central tool.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["view", "as_of_date"],
    properties: {
      view: { type: "string", enum: ["inventory", "sales", "inbound", "cover"] },
      as_of_date: { type: "string", format: "date", const: "2025-01-31" },
      horizon_days: { type: "integer", minimum: 1, maximum: 90, description: "cover view only; default 30" },
      asin: { type: "string", minLength: 1, maxLength: 64 },
      sku: { type: "string", minLength: 1, maxLength: 64 },
    },
  },
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    openWorldHint: false,
  },
}

const server = new Server({ name: "fixture-stockout-30-days-example", version: "1.0.0" }, { capabilities: { tools: {} } })
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [tool] }))
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name !== TOOL_NAME) {
    return { isError: true, content: [{ type: "text", text: `unknown tool: ${boundedName(request.params.name)}` }] }
  }
  return readFixture(request.params.arguments)
})

await server.connect(new StdioServerTransport())
