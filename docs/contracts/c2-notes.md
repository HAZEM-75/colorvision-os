# C2 notes: global search
- `src/features/search/`: `GlobalSearch` (mounted in Shell top bar; desktop inline box + dropdown, phones: button opens a full-screen overlay), `/search?q=` page (no nav entry), pure helpers in `logic.ts` (tested in `tests/unit/search.test.ts`).
- Calls `global_search` (limit 8 in the dropdown, 100 on the page). Normalisation is server side; the client only trims. Debounce 250 ms.
- Keys: `/` focuses, arrows move, Enter opens the selected hit (or the results page if none selected), Esc closes.
- Shell change: the phone-only display-name span was removed to make room for the search button (desktop name unchanged).
