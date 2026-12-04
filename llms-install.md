# Agent Central MCP install notes for AI agents

Agent Central connects the AI you already use to your Amazon Seller Central account. It is a hosted remote MCP server for Amazon sellers. Do not try to run this repository as the production service: it holds public registry metadata and a local stdio introspection stub, and it is not published as an npm package.

## Preferred setup: hosted remote MCP

Use the hosted Streamable HTTP endpoint:

```json
{
  "mcpServers": {
    "agentcentral": {
      "url": "https://mcp.agentcentral.to/mcp",
      "headers": {
        "Authorization": "Bearer ac_live_<YOUR_API_KEY>"
      }
    }
  }
}
```

To get an API key:

1. Sign up at https://agentcentral.to/signup.
2. Connect Seller Central and Amazon Ads through Amazon's own authorization pages.
3. Create a scoped API key in the Agent Central dashboard. Keep it read-only unless the workflow needs changes.
4. Add the endpoint and Authorization header to Claude Code, Cursor, OpenClaw, Cline, or another HTTP-capable MCP client. Claude custom connectors use the key's Connector URL instead.

In ChatGPT, install the Agent Central plugin from the plugin directory instead: https://chatgpt.com/plugins/plugin_asdk_app_6abe9e5376e48191b10f20201636ca62. It signs in with OAuth, needs no API key and is view-only. For write tools or live Amazon data in ChatGPT, add the key's Connector URL as a custom MCP server with authentication set to No auth.

Never ask the user to paste an API key or Connector URL into a public place.

Setup guides:

- Claude: https://agentcentral.to/docs/quickstart/claude
- Claude Code: https://agentcentral.to/connect-amazon-seller-central-to-claude-code
- ChatGPT: https://agentcentral.to/docs/quickstart/chatgpt

## Gemini CLI extension

Install the hosted connector, tracking the current source with automatic updates:

```bash
gemini extensions install https://github.com/agentcentral-to/agent-central-mcp --ref main --auto-update
```

Enter a dedicated read-only Agent Central API key in the installer's sensitive setting prompt, without the `Bearer` prefix. Do not put the key in chat or in this repository. The manifest declares the key setting and sends it as an Authorization header to the hosted Streamable HTTP endpoint. It does not use OAuth, launch the local stub, or bypass tool confirmations. A write-enabled key can expose account-changing tools, so use the narrowest key for the task.

Restart Gemini CLI after installation and check `/mcp list`. To replace the key, use `gemini extensions config agent-central`, then restart. The `--ref main` argument avoids an older GitHub release that predates the extension. The Gemini CLI gallery is separate from Gemini app and Google Search distribution.

## Local setup: introspection only

The local server in this repo is only for directory and client introspection. It lists the hosted public tool catalog plus one setup helper, but does not execute live Amazon data tools. Tool calls return a pointer to the hosted endpoint and setup guide.

```bash
npm install
npm run build
node dist/index.js
```

Docker alternative:

```bash
docker build -t agentcentral-mcp .
docker run --rm -i agentcentral-mcp
```

## What Agent Central exposes

The hosted endpoint has 188 domain-scoped tools and 193 tools in total across Amazon Ads (Sponsored Products, Sponsored Brands, Sponsored Display, DSP, and Stores), Seller Central inventory and orders, catalog, finance, and fulfillment, in 23 Amazon marketplaces. Key scope, marketplace and rollout settings decide which ones a connection sees. Change tools preview by default and log every submitted change.

Agent Central returns factual seller data, source fields, deterministic metrics, classifications, and audited write results. It is not a recommendation engine.
