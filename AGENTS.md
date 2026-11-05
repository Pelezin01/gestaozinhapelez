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
- New lists (contas a pagar, recorrentes, clientes/fornecedores, metas, ponto de equilíbrio, conciliação, histórico, lixeira) are plain "painel-*" keys loaded with src/hooks/usePersistente.ts, so cloud-sync mirrors them with no new tables. Why: no database migrations could be applied outside Lovable.
- Paying a bill (src/lib/contas-pagar.ts) creates a normal despesa linked by despesaId; deleting that despesa reopens the bill and restoring it pays the bill again. Why: balances and reports must count each payment exactly once.
- History and trash come from diffing each watched list (src/hooks/useAuditoria.ts → useObservar); deleted records stay 30 days in the trash. Why: every tab gets audit and undo without changing each delete handler.
- Reports (src/lib/relatorios.ts) use the same todasV/todasD lists as the Painel and exclude COMPRA. Why: DRE, metas and ponto de equilíbrio must match the Painel numbers.
- Backups: JSON download/restore plus one automatic daily copy in the browser's IndexedDB (src/lib/backup.ts); restore calls enviarAgora() before reloading. Why: otherwise the old cloud copy would win on reload and undo the restore.
- Excel (exceljs) and PDF (jspdf) load only on click via dynamic import. Why: keep the dashboard bundle small.
- PWA: public/manifest.webmanifest + public/sw.js (static files only, never data), registered only in production builds.
- "Saúde da empresa" (src/lib/saude.ts) reads account movements from resumoDeContas; the profit→cash bridge always ends at the real cash change, with an "Outros ajustes" step closing any gap. Cash-cycle days use balance formulas (stock ÷ daily COGS, receivables ÷ daily sales, payables ÷ daily spending). Why: works on existing records without new date fields.
- Stock follows sales (src/lib/estoque-vendas.ts): a sale/credit sale stores `baixa` = units actually taken; deleting or editing it gives exactly that back, restoring from the trash takes again. SEM_BAIXA marks sales that never touched stock (e.g. from bank reconciliation); sales without `baixa` (older ones) fall back to the product-name rule they were created with. Why: deleting a wrong sale must return the product to stock, without over-returning.
- Partner withdrawals have two kinds (src/lib/partner-withdrawals.ts): "pro labore" is an expense; "distribuição de lucros" leaves the account but is out of the result (src/lib/resultado.ts → foraDoResultado, together with COMPRA) and is reported as distribuído / lucro retido. Existing withdrawals stay pró-labore until the user reclassifies them. Why: taking profit out is not a cost and must not lower net profit.
