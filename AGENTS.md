<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Marketing digital data lives in dedicated Cloud tables; every other "painel-*" localStorage key (except theme and backups) is mirrored per user to the user_storage table by src/lib/cloud-sync.ts, pulled before the dashboard renders. Why: user needs all data across devices without rewriting each tab.
- AI summaries go through a requireSupabaseAuth server function calling Lovable AI Gateway (Responses API). Why: keeps the key server-side and blocks anonymous credit use.
- The whole dashboard lives under src/routes/_authenticated (client-only gate redirecting to /auth). Why: user wants login before entering the panel, not per tab.
- Partner withdrawals use the existing expense ledger and its persistence, with shared creation and debit helpers in src/lib/partner-withdrawals.ts. Why: account balances, expense totals, and monthly profit must reflect each withdrawal once.
- Financial browser storage loads through src/lib/financial-storage.ts with empty defaults; the owner-confirmed original examples are removed once with local backups, preserving account-tagged entries. Why: prevent recurring cleanup from deleting future real records with the same names.
- Dashboard date ranges use local inclusive date boundaries from src/lib/date-period.ts and a shared Shadcn calendar filter; account balances remain all-time. Why: date selections change reports, not the actual money in accounts.
- Account balances are computed once in src/lib/account-balances.ts (movements, per-account summary, total) and shared by the Painel's "Saldo total" card and the Contas tab. Why: the same money must never be counted twice or shown differently across screens.
- Purchase orders (Pedidos tab) live in Cloud tables purchase_orders/purchase_order_items, ported from the Fin Flow project; they only track orders and do not move account balances or stock. Why: user asked for the exact Fin Flow behavior.
