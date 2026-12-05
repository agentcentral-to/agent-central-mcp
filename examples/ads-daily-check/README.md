# Daily Amazon ads check with Claude Code (fixture example)

To have an AI agent check your Amazon ads every day and explain what changed, give it read access to yesterday's campaign results, that day's campaign changes and recent search terms, then run the same prompt every morning. This example shows that loop in Claude Code with fixed, synthetic data, so you can run it without an Amazon account. Agent Central connects the AI you already use to your Amazon Seller Central account; with it, the same prompt runs against your own Amazon Ads data through the hosted server.

The example runs a local stdio MCP server, not the hosted Agent Central service. It does not connect to Amazon, and its `fixture_ads_daily_read` tool is not a hosted Agent Central tool. The server reads only data stored in this example, makes no network requests, loads no credentials, writes no files, and has no tool that changes campaigns or recommends what to do. Its one tool is annotated read-only, non-destructive and closed-world.

## Run it

From the repository root:

```bash
npm ci --ignore-scripts
claude mcp add --scope local --transport stdio fixture-ads-daily-check -- node "$PWD/examples/ads-daily-check/server.mjs"
```

Then ask in plain English:

- `Use the fixture Amazon Ads tool for 2025-01-08. Which campaigns spent more than the day before, and did their orders follow?`
- `List the campaign changes made on 2025-01-08 and the search terms from the past week that spent at least $10 with no orders.`

## Run it every morning

[`prompt.md`](prompt.md) holds the daily prompt. Claude Code's print mode (`-p`) runs it non-interactively, and `--allowedTools` approves this server's read tool in advance so the run doesn't stop for permission:

```bash
claude -p "$(cat examples/ads-daily-check/prompt.md)" \
  --allowedTools "mcp__fixture-ads-daily-check__fixture_ads_daily_read"
```

Run that command from the repository root with cron, launchd or any scheduler you already use, and send the output wherever you read it.

## Deterministic report without an LLM

```bash
npm run report:ads-daily-check
```

Expected output:

```text
FIX-SP-Blue-Exact: spend $40.00 -> $42.00 (+5.0%), orders 5 -> 5, ACOS 0.32 -> 0.32
FIX-SP-Red-Auto: spend $30.00 -> $48.00 (+60.0%), orders 3 -> 2, ACOS 0.33 -> 0.80
FIX-SB-Brand: spend $20.00 -> $0.00 (-100.0%), orders 2 -> 0, ACOS 0.29 -> null
change 2025-01-08T09:15:00Z FIX-SP-Red-Auto: daily_budget 30 -> 60
change 2025-01-08T09:20:00Z FIX-SB-Brand: state enabled -> paused
zero-order search term "widget case" (FIX-SP-Red-Auto): spend $18.50, clicks 25
zero-order search term "cheap gadget" (FIX-SP-Red-Auto): spend $12.00, clicks 16
```

## Data and calculations

All amounts are USD and synthetic. Three campaigns have results for `2025-01-07` and `2025-01-08`, two campaign changes are dated `2025-01-08`, and five search terms cover `2025-01-02` through `2025-01-08`.

- `view: "day_over_day"` compares each campaign's two days. Spend change ratio = (spend on the report date - spend the day before) / spend the day before; it is `null` when the earlier spend is zero.
- ACOS = ad spend / ad sales for the same day or window, as a ratio, not a percentage; it is `null` when sales are zero.
- `view: "change_history"` lists the dated changes as recorded: field, old value and new value.
- `view: "search_terms"` accepts `min_spend` (0 to 10,000) and `zero_orders_only`; both are rejected on the other views.

`report_date` must be exactly `2025-01-08`, and `campaign` is an optional exact filter of at most 64 characters. Any other argument is rejected.

## With your own Amazon Ads account

Connect your account to the hosted Agent Central server with a read-only key: start at the [Claude Code connection guide](https://agentcentral.to/connect-amazon-seller-central-to-claude-code) and the hosted endpoint in the [root README](../../README.md). The daily check then reads the same three things from your own account through hosted tools: campaign performance (`get_campaign_performance`), Ads change history (`get_ads_change_history`) and search terms (`get_search_terms`). A real-account version of the prompt:

> Check my Amazon ads for yesterday. Compare each campaign with the day before, list any campaign changes made, and list search terms from the last seven days that spent at least $10 with no orders. Report the numbers and what the data can't tell you.

Agent Central returns the facts and calculations; your assistant writes the explanation. See [the Amazon ads agent page](https://agentcentral.to/amazon-ads-agent) for what the hosted ads tools cover. Never add real credentials to this example or its commands.

## Limitations

These are synthetic values, not Amazon data. They don't model attribution delays, budgets running out, placements or bids, and recent Amazon Ads results can still change while attribution settles.
