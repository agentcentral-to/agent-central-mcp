# Real Amazon profit per SKU after fees and ad spend (fixture example)

To see your real Amazon profit per SKU with AI, the assistant needs four things per product: sales, Amazon's fees and refunds, the ad spend attributed to it, and what the product costs you. Amazon reports the first three; the product cost has to come from you. This example shows that calculation in Claude Code with fixed, synthetic data, so you can run it without an Amazon account. Agent Central connects the AI you already use to your Amazon Seller Central account; with it, the same questions run against your own sales, fees and ad spend through the hosted server.

The example runs a local stdio MCP server, not the hosted Agent Central service. It does not connect to Amazon, and its `fixture_profit_read` tool is not a hosted Agent Central tool. The server reads only data stored in this example, makes no network requests, loads no credentials, writes no files, and has no tool that changes prices, campaigns or listings or recommends what to do. Its one tool is annotated read-only, non-destructive and closed-world.

## Run it

From the repository root:

```bash
npm ci --ignore-scripts
claude mcp add --scope local --transport stdio fixture-profit-per-product -- node "$PWD/examples/profit-per-product/server.mjs"
```

Then ask in plain English:

- `Using the fixture profit tool for 2025-01-01 through 2025-01-31, what is each SKU's profit after Amazon fees, refunds, ad spend and product cost?`
- `Which SKU lost money, and how much of its sales went to fees, ads and product cost?`
- `Why is FIX-GREEN's profit null, and how is Sponsored Brands spend handled?`

## Deterministic report without an LLM

```bash
npm run report:profit-per-product
```

Expected output:

```text
B0FIXTURE1 FIX-BLUE: sales $2500.00, fees $825.00, refunds $50.00, ads $300.00, product cost $800.00, profit $525.00, margin 0.210
B0FIXTURE2 FIX-RED: sales $1200.00, fees $400.00, refunds $0.00, ads $400.00, product cost $480.00, profit -$80.00, margin -0.067
B0FIXTURE3 FIX-GREEN: sales $250.00, fees $82.50, refunds $25.00, ads $0.00, product cost null, profit null, margin null
B0FIXTURE4 FIX-ZERO: sales $0.00, fees $0.00, refunds $0.00, ads $35.00, product cost $0.00, profit -$35.00, margin null
known-cost SKUs: profit $410.00, minus unallocated Sponsored Brands $120.00 = $290.00; missing unit cost: FIX-GREEN
```

## Data and calculations

All amounts are USD and synthetic, for `2025-01-01` through `2025-01-31`. For `view: "profit_by_sku"`:

- Amazon fees = referral fees + FBA fees
- marketplace net = product sales - Amazon fees - refunds
- contribution after ads = marketplace net - Sponsored Products and Sponsored Display spend attributed to the product
- product cost = units x the unit cost the seller supplied; `null` when no unit cost was supplied
- profit = contribution after ads - product cost; `null` when product cost is `null`, never treated as zero
- margin = profit / product sales, as a ratio; `null` when either is unavailable or sales are zero

Sponsored Brands spend is reported per campaign, not per product, so it stays one account-level amount. `account_totals` subtracts it once from the total of the SKUs with known costs and never splits it across SKUs; a request filtered to one SKU returns no account totals. FBA storage fees, inbound freight, DSP spend and account-level adjustments are listed in `excluded_costs` rather than estimated.

The date window must be exactly `2025-01-01` through `2025-01-31`, and `asin` and `sku` are optional exact filters of at most 64 characters. Any other argument is rejected.

## With your own Amazon account

Connect your account to the hosted Agent Central server with a read-only key: start at the [Claude Code connection guide](https://agentcentral.to/connect-amazon-seller-central-to-claude-code) and the hosted endpoint in the [root README](../../README.md). The hosted profitability review (`get_profitability_review`) returns contribution per ASIN: Amazon's net after fees and refunds, plus FBA reimbursements, minus Sponsored Products and Display spend. It can also return Sponsored Brands spend once as a separate account-level cost. Financial events (`get_financial_events`) break the fees down further. Product cost isn't part of Amazon's data, so give your assistant your unit costs in the conversation. A real-account version of the prompt:

> Show my profit per product for last month after Amazon fees, refunds and ad spend. My unit costs are: [your SKUs and costs]. Keep Sponsored Brands spend as one account-level number, and list which costs aren't included.

Agent Central returns the facts and calculations; your assistant combines them with the costs you supply. See [the Amazon profit agent page](https://agentcentral.to/amazon-profit-agent) for what the hosted finance tools cover. Never add real credentials to this example or its commands.

## Limitations

These are synthetic values, not Amazon data, and the unit costs stand in for what a seller would supply. The example doesn't model storage fees, freight, promotions, taxes, reimbursements, currency conversion or the different date bases Amazon uses for orders, settlements and ads.
