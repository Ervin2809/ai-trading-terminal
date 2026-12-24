# AI Trading Terminal

Private single-user trading workspace for Valetax MT5.

## Foundation
- Responsive React + Vite web application
- Supabase authentication and private trading journal
- Separate investor (read-only) and trader (execution) account modes
- MCP tools planned for chart analysis and MT5 operations

## Safety
Live trading is disabled by default. Never store broker passwords in browser storage or source code. A dedicated encrypted credential vault and secure MT5 bridge are required before connecting accounts. Investor credentials must remain read-only. Demo-account testing and broker permission checks are required before live execution.

## Development
Copy `.env.example` to `.env.local`, configure the Supabase URL and publishable/anon key, then run `npm install` and `npm run dev`.

TradingView Advanced Charts/Trading Platform require licensing and a supported datafeed. The chart integration must use an approved market-data source.