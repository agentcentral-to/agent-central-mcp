# Which Amazon SKUs run out of stock in the next 30 days? (fixture example)

Yes, an AI assistant can tell you which of your Amazon SKUs will run out of stock in the next 30 days, as long as it can read three things for each SKU: units available now, units sold recently, and inbound shipments with their expected arrival. Days of cover is available units divided by daily sales, and a SKU runs out within 30 days when its cover is under 30. This example shows that calculation in Claude Code with fixed, synthetic data, so you can run it without an Amazon account. Agent Central connects the AI you already use to your Amazon Seller Central account; with it, the same questions run against your own inventory through the hosted server.

The example runs a local stdio MCP server, not the hosted Agent Central service. It does not connect to Amazon, and its `fixture_inventory_cover_read` tool is not a hosted Agent Central tool. The server reads only data stored in this example, makes no network requests, loads no credentials, writes no files, and has no tool that creates shipments, changes listings or recommends what to do. Its one tool is annotated read-only, non-destructive and closed-world.

## Run it

From the repository root:

```bash
npm ci --ignore-scripts
claude mcp add --scope local --transport stdio fixture-stockout-30-days -- node "$PWD/examples/stockout-30-days/server.mjs"
```

Then ask in plain English:

- `Using the fixture inventory tool as of 2025-01-31, which SKUs run out of stock in the next 30 days, and on what date?`
- `For each SKU that runs out within 30 days, does its inbound shipment arrive before the projected stock-out? Show the numbers.`
- `Repeat the check with a 10-day horizon and explain which SKUs change label and why.`

## Deterministic report without an LLM

```bash
npm run report:stockout-30-days
```

Expected output:

```text
B0FIXTURE1 FIX-BLUE: 40 units, 2.00/day, cover 20.0 days, stock-out 2025-02-20, runs_out_within_horizon, no inbound
B0FIXTURE2 FIX-RED: 45 units, 3.00/day, cover 15.0 days, stock-out 2025-02-15, runs_out_within_horizon, inbound 120 on 2025-02-10 (before stock-out)
B0FIXTURE3 FIX-GREEN: 25 units, 1.00/day, cover 25.0 days, stock-out 2025-02-25, runs_out_within_horizon, inbound 50 on 2025-02-28 (after stock-out)
B0FIXTURE4 FIX-SLOW: 80 units, 0.20/day, cover 400.0 days, stock-out 2026-03-07, covered_beyond_horizon, no inbound
B0FIXTURE5 FIX-ZERO: 10 units, 0.00/day, cover null days, stock-out none projected, no_recent_sales, no inbound
```

## Data and calculations

Five synthetic SKUs have an inventory snapshot as of `2025-01-31`, unit sales for the 30 days from `2025-01-02` through `2025-01-31`, and two inbound shipments. For `view: "cover"`:

- sales velocity = units sold / 30 days
- days of cover = available units / sales velocity; it is `null` when velocity is zero
- projected stock-out date = `2025-01-31` plus the whole days of cover; `null` when velocity is zero
- `runs_out_within_horizon` is true when days of cover is under `horizon_days` (default 30, allowed 1 to 90)
- `coverage_state` is `runs_out_within_horizon`, `covered_beyond_horizon` or `no_recent_sales`
- `inbound_arrives_before_stockout` compares the first expected arrival with the projected stock-out date; it is `null` without inbound units or without sales
- days of cover including inbound = (available units + inbound units) / sales velocity

The labels are fixed thresholds, not advice. `as_of_date` must be exactly `2025-01-31`, `horizon_days` is accepted only on the cover view, and `asin` and `sku` are optional exact filters of at most 64 characters. Any other argument is rejected.

## With your own Amazon account

Connect your account to the hosted Agent Central server with a read-only key: start at the [Claude Code connection guide](https://agentcentral.to/connect-amazon-seller-central-to-claude-code) and the hosted endpoint in the [root README](../../README.md). The same question then reads your own data through hosted tools such as days of cover (`get_days_of_cover`), sales velocity (`get_sales_velocity`), inbound shipments (`get_inbound_shipments`) and inventory risk triage (`get_inventory_risk_triage`). A real-account version of the prompt:

> Which of my Amazon SKUs will run out of stock in the next 30 days? For each one, show units available, daily sales, days of cover, the projected stock-out date, and whether an inbound shipment arrives first.

Agent Central returns the facts and calculations; your assistant decides how to present them. See [the Amazon inventory agent page](https://agentcentral.to/amazon-inventory-agent) for what the hosted inventory tools cover. Never add real credentials to this example or its commands.

## Limitations

These are synthetic values, not Amazon data. The projection assumes the last 30 days' sales rate continues, and the example doesn't model seasonality, reserved or unfulfillable units, receiving delays after a shipment arrives, or multiple marketplaces.
