# A4 notes: browser app, part 1

## Decisions
- Routing: `BrowserRouter` + `useRoutes`; feature modules self-register via `import.meta.glob('../features/*/routes.tsx', {eager:true})` in `src/app/registry.ts`. A module with `export const standalone = true` (login, change-password) renders outside the shell and the guard.
- Guard (`App.tsx`): signed out -> /login; inactive -> disabled screen; must_change_password -> /change-password. Session is re-read on tab focus so a deactivated user is noticed.
- Nav items with `capability` are hidden unless the user has it (UI convenience only; the database enforces).
- Login shows one generic error for every failure. `record_login` is called after success.
- Money: `parseMoney` is pure string/BigInt. Commas must group by three ("1,5" is rejected, not guessed). Max 12 digits of pounds.
- Errors: code -> Arabic, plus regex hints on the DB message for periods and similar. Raw text is never displayed. Unknown -> generic Arabic message.
- Tax switches are real checkboxes saved through `set_setting`, drawn muted with a note that they do nothing yet.
- Dialog = native `<dialog>`. Dialogs are not `<form>`s: Enter does not submit.
- PWA: hand-written `public/sw.js` (no dependency). Caches same-origin `/`, `/assets/*`, `/icons/*` only; navigations are network-first. Registered in production builds only. Update prompt posts `skipWaiting`. Icons are neutral placeholders.
- Activity date filters use Cairo day boundaries (`cairoDayStart`); off by one hour on the 2 DST switch days.
- The service-role test looks for the real key, `service_role`, and an `sb_secret_<16+ chars>` shape. supabase-js itself contains the bare text `sb_secret_`, so that alone is not a leak.

## Library (`src/lib`)
- `money.ts`: `parseMoney(text,{allowNegative?}) -> {ok,piasters}|{ok:false,reason}`, `MONEY_ERROR_AR`, `formatMoney(bigint)`, `piastersToInput`, `toLatinDigits`.
- `dates.ts`: `formatDate`, `formatDateTime` (Cairo, dd/mm/yyyy), `todayCairo`, `cairoDayStart`.
- `errors.ts`: `AppError`, `toAppError`, `errorMessage`, `arabicForCode`.
- `rpc.ts`: `unwrap(supabaseQuery)`, `rpc<T>(name,args)`, `callFunction<T>(name,body)` (Edge Function with bearer token). All throw `AppError` with Arabic text.
- `useQuery.ts`: `useQuery(fn, deps) -> {data,error,loading,reload}`.
- `auth.tsx`: `AuthProvider`, `useAuth() -> {status, me, can(cap), signIn, signOut, refresh}`. `signOut` clears `sb-*` storage and Cache Storage.
- `labels.ts`: `capabilityLabel`. `supabase.ts`: `supabase`, `isConfigured`, `functionsUrl`.

## Components (`src/components`)
- `Button({variant: primary|secondary|danger|ghost})`, `PageHeader({title,subtitle?,actions?})`
- `DataTable({columns:[{key,header,render,numeric?}], rows,rowKey,loading?,error?,onRetry?,emptyTitle,emptyHint?,page,pageSize,total,onPageChange,onRowClick?})` (0-based page; scrolls inside its own box)
- `FilterBar({children,onReset?})`
- `Field({label,error?,hint?,required?,children(a11y)})`, `TextInput`, `TextArea`, `Select({options,placeholder?})`, `DateField` (value `YYYY-MM-DD`)
- `MoneyInput({label,value: text,onChange(text,MoneyResult),required?,allowNegative?})`; call `parseMoney(text)` on submit.
- `StatusBadge({tone: ok|warn|danger|info|neutral})`, `Dialog({open,onClose,title,footer?})`
- `ConfirmWithReason({open,title,description?,confirmLabel,danger?,onConfirm(reason),onClose})`
- `EmptyState`, `LoadingState`, `ErrorState({message,onRetry?})`, `ToastProvider` + `useToast()(text, 'ok'|'error')`
- Tokens: `src/styles/tokens.css` only. Logo placeholders: Shell sidebar, LoginPage, `public/icons`.

## Local test data
A throwaway local user `uitest` (and `uitest2`) was created in the local database for screenshots. A `supabase db reset` removes them.
