# RFC-022 Implementation Plan — Calculadora multicuenta

- **RFC (authority on decisions):** `docs/architecture/rfcs/022-calculadora-multicuenta.md` (D.22.1–D.22.9)
- **Ledger:** `.superpowers/rfc-022/dev-log.md`
- **Branch:** `feature/rfc-022-calculadora-multicuenta` from `origin/develop` @ `bea7fac` → PR to `develop`
- **Baseline:** 202 test files / 2673 tests (`npx ng test --watch=false` @ `bea7fac`, 2026-12-04)
- **Contract:** `emulador/src/app/lotaje/accounts-model.ts` (committed in Wave 0). Its types and
  constants are FROZEN for the run; changing one is an orchestrator decision recorded in the ledger.

## Shared rules for every task

1. Read before coding: `CLAUDE.md`, `docs/engineering/PHILOSOPHY.md`, `docs/engineering/testing.md`,
   the RFC, and this plan. UI tasks also read `PRODUCT.md`, `DESIGN.md` and
   `docs/superpowers/specs/2026-08-02-position-sizer-product-design.md` (§3, §5, §6, §7, §8).
2. Everything under `emulador/src/app/lotaje/` stays framework-free: no imports from Angular, NgRx,
   `state/*`, `components/*`, `domain/chart/*`. Detector:
   `grep -rnE "from '@angular|from '@ngrx|state/|components/|domain/chart" emulador/src/app/lotaje/ --include=*.ts | grep -v '\.spec\.ts'` → empty.
3. Realm discipline (RFC-020 D-6): never reference the bare globals `document`, `window`,
   `localStorage`, `navigator` in app code under `lotaje/`; always the `doc`/`win` passed in.
4. **One formula.** No new money arithmetic. Every lot figure comes from the existing `deriveLots`
   (D.22.3). Detector: the new files import nothing from `@humerez-sebas/sizing-kernel` except
   types, or nothing at all.
5. **STOP rule.** Pre-existing specs are authority (PHILOSOPHY §5.7). If one fails, do not edit it:
   stop, report the exact failure and why, and let the orchestrator escalate to the owner.
6. **TDD.** Write the failing spec first, watch it fail for the right reason, then implement.
7. New spec files that touch `localStorage` clear BOTH keys (`emulador.calculadora`,
   `emulador.calculadora.cuentas`) in `afterEach` — the suite runs with `isolate: false`.
8. Commit with pathspecs only (`git add <explicit paths>`; never `-A`), conventional messages
   (`feat(rfc-022): …`, `test(rfc-022): …`), ending with the attribution trailer
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
9. Gates before reporting, from `emulador/`, raw (never piped through `head`/`tail`):
   `npx tsc -p tsconfig.app.json --noEmit`, `npx tsc -p tsconfig.spec.json --noEmit`,
   `npx ng test --watch=false` (record files/tests), `npm run lint` (0 problems),
   `npx prettier --check <your files>`. Focused runs during TDD:
   `npx ng test --watch=false --include=<spec path>`.
10. Angular-touching code (only T3's host component change, if any) consults the `context7` MCP for
    Angular 21 docs first.
11. Report: files touched, test count before → after, gate outputs, deviations (inert /
    requires-attention), and anything the final auditor should read line by line.

## Waves

| Wave | Tasks | Runs | Files |
| :--- | :--- | :--- | :--- |
| 0 | Contract + RFC + plan + ledger + doc annotations | orchestrator | docs, `accounts-model.ts` (types only) |
| 1 | **T1** model & derivation ∥ **T2** persistence | parallel, separate git worktrees | disjoint (below) |
| 2 | **T3** page integration | sequential | `lotaje-view.ts`, new `accounts-view.ts`, CSS |
| 3 | **T4** companion | sequential (shares `lotaje-view.ts`) | `companion-window.ts`, `lotaje-view.ts`, CSS |
| 4 | Final whole-branch audit, build, browser check, PR → develop | auditor + orchestrator | — |

---

## T1 — Pure model operations and `deriveAccounts`

**Files (only these):** `emulador/src/app/lotaje/accounts-model.ts` (append below the contract; do
not change the contract block), `emulador/src/app/lotaje/accounts-model.spec.ts` (new).

**Functions to add (all pure; return the SAME reference when nothing changes):**

| Function | Behaviour |
| :--- | :--- |
| `isMultiAccount(a)` | `a.extras.length > 0` |
| `nextAccountId(a)` | `a<max+1>` over extras ids matching `/^a(\d+)$/`; `a1` when none |
| `addAccount(a, inheritedRiskPctText)` | Appends `{ id: nextAccountId(a), name, balanceText: '', riskPctText: inheritedRiskPctText, enabled: true }`. `name` = `Cuenta N` with the smallest N ≥ 2 not already used by `primaryName` or any extra name. No-op (same ref) when `1 + extras.length >= MAX_ACCOUNTS` |
| `updateExtraAccount(a, id, patch)` | `patch: Partial<Pick<ExtraAccount, 'name' \| 'balanceText' \| 'riskPctText' \| 'enabled'>>`. `name` is cut to `ACCOUNT_NAME_MAX` characters. Unknown id → same ref |
| `removeExtraAccount(a, id)` | Removes it. If `extras` becomes empty, `primaryEnabled` becomes `true` (D.22.4). Unknown id → same ref |
| `removePrimaryAccount(state, a)` | Returns `{ state, accounts }`. No extras → both same refs. Otherwise promotes `extras[0]` into account 1: `state.balanceText = e.balanceText`; `state.riskPctText = a.riskMode === 'per-account' ? e.riskPctText : state.riskPctText` (the shared % stays); `primaryName = e.name`; `primaryEnabled = rest.length === 0 ? true : e.enabled`; `extras = rest` |
| `setRiskMode(a, mode)` | Same ref when equal. Never touches any `riskPctText` (D.22.2) |
| `setPrimaryName(a, name)` | Cut to `ACCOUNT_NAME_MAX` |
| `setPrimaryEnabled(a, enabled)` | Ignored (same ref) while `extras` is empty — account 1 is always enabled alone |
| `deriveAccounts(state, a)` | Builds `MultiAccountDerived`. Row 0: `{ id: PRIMARY_ACCOUNT_ID, name: primaryName, enabled: extras.length === 0 ? true : primaryEnabled, balanceText: state.balanceText, effectiveRiskPctText: state.riskPctText, derived: deriveLots(state) }`. Each extra: `effective = riskMode === 'shared' ? state.riskPctText : e.riskPctText`, `derived = deriveLots({ ...state, balanceText: e.balanceText, riskPctText: effective })`. Totals per the contract's doc comments |

**Specs to write first (hard TDD), at minimum:**
- Golden values with the real registry, method `distance`, symbol `XAUUSD`, `distanceText: '5'`:
  shared 1 %: 100 000 → 2 lots, 50 000 → 1 lot, total actual risk $1 500; per-account with the
  extra at `0.5` → 0.5 lots and total $1 250. 10 000 @ 1 % → 0.2.
- **D.22.3 detector:** for several states, every row's `derived` deep-equals
  `deriveLots({ ...state, balanceText: row.balanceText, riskPctText: row.effectiveRiskPctText })`,
  and row 0's deep-equals `deriveLots(state)`.
- Mode switching never changes any stored `riskPctText`; switching back restores the per-account
  figures.
- Disabled rows are excluded from counts and totals; invalid rows (blank balance, `1e400`) are
  excluded from `validEnabledCount` and totals but still present in `rows`.
- Cap at `MAX_ACCOUNTS`; name uniqueness after removals; id generation; same-reference no-ops;
  `removePrimaryAccount` in both modes; `primaryEnabled` reset when the last extra goes.

**Out of scope:** any DOM, persistence, `lotaje-view.ts`, `sizing-view-model.ts` (read-only).

---

## T2 — Persistence of `AccountsState`

**Files (only these):** `emulador/src/app/lotaje/accounts-persistence.ts` (new),
`emulador/src/app/lotaje/accounts-persistence.spec.ts` (new). Imports only types/constants from
`./accounts-model`. Model it on `./persistence.ts` (read it), which stays UNCHANGED.

**API:**
- `export const LOTAJE_ACCOUNTS_STORAGE_KEY = 'emulador.calculadora.cuentas';`
- `export function loadLotajeAccounts(win: Window): AccountsState`
- `export function saveLotajeAccounts(win: Window, accounts: AccountsState): void`

**Load guards (parse, don't trust — PHILOSOPHY §2.4).** Every failure degrades, never throws:
- Missing key, malformed JSON, non-object / array / `null` root, any thrown access → `INITIAL_ACCOUNTS`.
- `riskMode` ∈ {`'shared'`, `'per-account'`} else `'shared'`.
- `primaryName`: string → cut to `ACCOUNT_NAME_MAX`; else `DEFAULT_PRIMARY_NAME`.
- `primaryEnabled`: boolean else `true`.
- `extras`: array else `[]`. Each entry is kept only if it is a non-null non-array object with
  `id` a string matching `/^a\d+$/` and not a duplicate of an earlier kept id, `name`,
  `balanceText`, `riskPctText` strings, `enabled` boolean. Invalid entries are dropped
  INDIVIDUALLY. Kept names are cut to `ACCOUNT_NAME_MAX`. At most `MAX_ACCOUNTS - 1` entries are
  kept (the first ones).
- If the kept `extras` is empty, `primaryEnabled` is `true`.
- The root is never spread and never indexed by anything but the named fields.

**Save:** best-effort, silent on any failure (quota, private mode, throwing getter or
`JSON.stringify`). Payload is exactly, in this order:
`{"v":1,"riskMode":…,"primaryName":…,"primaryEnabled":…,"extras":[{"id","name","balanceText","riskPctText","enabled"}]}`.
`v` is written as the literal `1` and never read (PHILOSOPHY §2.6).

**Specs to write first, at minimum:** round trip (`save` → `load` deep-equals) for single and
multi states; each guard above with one malformed field at a time; duplicate ids; cap; per-entry
drop; throwing `localStorage` getter / `getItem` / `setItem`; exact payload string; the module
never reads or writes `emulador.calculadora` (spy on the storage).

**Out of scope:** `persistence.ts`, `lotaje-view.ts`, any DOM.

---

## T3 — Page integration (both hosts stay working)

**Files:** `emulador/src/app/lotaje/lotaje-view.ts` (modify), `emulador/src/app/lotaje/accounts-view.ts`
(new: DOM builders for the accounts section and the multi-row answer — **no module-level state**;
receives `doc`, data and callbacks), `emulador/src/app/lotaje/lotaje-view.accounts.spec.ts` (new),
a NEW stylesheet `emulador/src/app/pages/calculadora/lotaje-cuentas.css` wired into
`calculadora-page.component.ts` (`styleUrls`/`styleUrl` per Angular 21 docs via context7). Do not
grow `calculadora-page.component.css`: it sits at its 20 kB budget (see memory note in the plan
risks). Pre-existing specs, including `lotaje-view.spec.ts` and `calculadora-page.component.spec.ts`,
must pass untouched.

**State wiring.**
- New module-level `currentAccounts: AccountsState = INITIAL_ACCOUNTS`, reset in `unmount()`.
- New choke point `transitionAccounts(next)`: assign, `render()`, then `saveLotajeAccounts` when
  `next !== previous`. `transitionState` is unchanged. An operation that changes both (only
  `removePrimaryAccount`) sets both, renders once, and persists each changed side.
- `export function getMountedAccounts(): AccountsState`.
- `mount(doc, win, state?, accounts?)`: arity 2 → load BOTH from storage (`loadLotajeContext` as
  today + `loadLotajeAccounts`). Arity ≥ 3 → no storage at all; accounts = the 4th argument when it
  is a non-null object, else `INITIAL_ACCOUNTS`. (Pre-existing specs call `mount(doc, win, state)`
  and must stay single-account.)
- `render()` derives with `deriveAccounts(currentState, currentAccounts)`; row 0's `derived` is
  what every single-account path already uses.

**UI (Spanish copy verbatim).**
- Single-account (no extras): today's DOM plus ONE control, a secondary text button
  **«Agregar cuenta»** (class `lotaje-add-account`), placed after the summary row in zone 1 on
  the page. **Page only** — never built in the companion (orchestrator decision O1, RFC D.22.8
  as amended 2026-12-04). Nothing else changes.
- Multi-account (≥ 1 extra), zone 1:
  - Segmented control **«Mismo riesgo» / «Riesgo por cuenta»**, accessible name
    **«Modo de riesgo»**, same pattern and keyboard behaviour as the method toggle (roving
    tabindex, arrows).
  - Shared mode: the summary keeps the existing `#lotaje-risk` cell («Riesgo por operación», now the
    % applied to every account); the USD cell is relabelled **«Riesgo total»** and shows
    `totalRequestedRiskUsd`.
  - An accounts list (class `lotaje-accounts`), one row per account, account 1 first. Row: include
    checkbox (aria-label «Incluir <nombre>»), name input (aria-label «Nombre de la cuenta»,
    `maxlength` = `ACCOUNT_NAME_MAX`), size input + «USD» suffix, risk % input + «%» suffix ONLY in
    per-account mode, the row's requested risk USD, remove button (aria-label «Quitar <nombre>»).
    Account 1's size input IS the existing `#lotaje-balance` element, reparented (not recreated);
    in per-account mode account 1's risk input IS `#lotaje-risk`, reparented into its row.
  - «Agregar cuenta» after the list; disabled with title **«Máximo 8 cuentas»** at the cap.
- Multi-account, zone 3: one row per ENABLED account: name + the figure button (class
  `lotaje-copy-action`, aria-label `Copiar <cifra> lotes de <nombre>`, payload = `formatLots(lots)`,
  same copy lifecycle as today) + its own `lotaje-copy-feedback` status. A row's honest state
  (`invalidReason`, non-finite lots) REPLACES its figure; its `minLotWarning` accompanies it. When
  every enabled row has the same `invalidReason`, render that message once instead of per row.
  Footer: **«Riesgo total: <formatMoney(totalActualRiskUsd)> en <n> cuentas»** (`1 cuenta` when n
  = 1). No enabled account → `MSG_NO_ENABLED_ACCOUNT` in place of the figures.
- Structure rebuilds only on discrete actions (add, remove, toggle mode, toggle include); typing
  syncs values in place and never clobbers focus or caret (same rule as zone 2).
- Focus: after «Agregar cuenta», the new row's size input; after removing a row, «Agregar cuenta».
  Numeric account inputs select-on-focus and `Enter` in them copies the first figure, exactly like
  the existing fields. The copy-feedback lifecycle must clear EVERY row's feedback, not only the
  first match.

**Specs to write first, at minimum:** single-account DOM identical apart from the add button
(no extra rows, no mode control); add → multi DOM; golden figures per row for both modes; mode
switch preserves per-account %; include toggle drives rows and total; remove (extra and account 1)
incl. return to single DOM; per-row copy payload and accessible name; persistence write on account
changes and restore on arity-2 mount; arity-3 mount ignores stored accounts; cap behaviour;
`getMountedAccounts`.

**Verify CSS budget:** run `npm run build` and confirm no NEW `anyComponentStyle` warning (the
648 kB initial-bundle warning is known-accepted). Report minified sizes of both stylesheets.

**Out of scope:** `companion-window.ts`, `Alt+digit` shortcuts, companion-specific layout polish
(T4), `persistence.ts`, `sizing-view-model.ts`.

---

## T4 — Companion window

**Files:** `emulador/src/app/lotaje/companion-window.ts`, `emulador/src/app/lotaje/lotaje-view.ts`
(the companion `Alt` branch of `onRootKeyDown` only, plus companion-only builder branches if
needed), `emulador/src/app/pages/calculadora/lotaje-cuentas.css`, new
`emulador/src/app/lotaje/companion-window.accounts.spec.ts` and/or
`lotaje-view.companion-accounts.spec.ts`.

- Both legs of the move carry accounts: read `getMountedAccounts()` next to the existing
  `getMountedState()` read and pass it as `mount`'s 4th argument, on the way in AND back.
- `Alt+1`…`Alt+8` copy the figure of the Nth visible answer row, companion only, behind the same
  `isCompanionDocument` gate as `Alt+M`/`Alt+S`; `preventDefault` only when that row exists and
  has a figure. Page stays inert to them.
- Compact companion layout (D.22.8, amended): no «Agregar cuenta» anywhere in the companion; in
  multi mode the existing account rows (include, size, %, remove) stay inside the risk-settings
  disclosure; answer rows are one line each (name · figure · copy glyph); total on one line. Use
  the existing `@container lotaje` pattern; no new tokens.
- Specs: carry-across in both directions with a typed-but-unsaved extra balance; `Alt+N` copies row
  N, ignores missing rows, page ignores it; single-account companion unchanged.

**Out of scope:** page layout, model, persistence.

---

## T5 — Page redesign B «Respuesta primero» (added 2026-12-04, owner decision)

Authority: RFC D.22.4 amendment of 2026-12-04. Visual target: proposal B in
`.superpowers/rfc-022/mockups/cuentas-propuestas.html` (both states). PAGE ONLY: the companion
DOM and behaviour do not change, and the single-account view does not change (pre-run specs are
authority and stay zero-diff; this-run specs may change, each changed assertion listed).

**Files:** `emulador/src/app/lotaje/lotaje-view.ts`, `accounts-view.ts`, `accounts-model.ts`
(`nextDefaultName` only), `emulador/src/app/pages/calculadora/lotaje-cuentas.css`, this-run specs,
new spec `lotaje-view.redesign-b.spec.ts`.

- **Rest state (page, ≥1 extra):** context zone = asset + status line + «Editar cuentas» toggle.
  Status text: all enabled → `«{N} cuentas»`; some excluded → `«{k} de {N} cuentas activas»`;
  then ` · ` + mode text: per-account → `riesgo por cuenta`; shared → `{riskPctText.trim()} %
  cada una` when it parses positive, else `mismo riesgo`. The summary balance, risk and risk-USD
  cells are hidden (no «Riesgo total» in the summary).
- **Editor:** a region with a stable id, `hidden` when closed; toggle button has `aria-expanded`
  and `aria-controls`, text «Editar cuentas» closed / «Listo» open. Module state, false at every
  mount; reset when the view returns to single mode. Opens on the toggle, and automatically when an
  account is added (also from single mode); the new account's size input gets focus as today.
  `Escape` with focus inside the editor closes it and focuses the toggle (no effect elsewhere,
  and never in the companion). Contents: mode radiogroup (labels unchanged) + in shared mode
  account 1's `#lotaje-risk` field beside it (accessible name «Riesgo común»; its `%` suffix
  stays); a column header row once (`Cuenta · Tamaño · USD · Riesgo · % · Riesgo · $`, the % column
  only per-account; `aria-hidden="true"`, inputs keep their own accessible names); one line per
  account (include · name · size · % · requested $ · remove), no card border, no per-field unit
  suffix (account 1's reparented fields hide theirs by CSS inside account rows), fixed-width
  right-aligned tabular $ column so every row aligns; «Agregar cuenta» last, disabled at
  `MAX_ACCOUNTS` with visible muted text «Máximo 8 cuentas».
- **Answer (page, multi):** no target mark, no «Tamaño de posición» title or hint (class toggle
  on `.lotaje-result`, single mode unchanged); the standing note stays. Each enabled row: name ·
  ACTUAL risk $ (`derived.actualRiskUsd`, page only) · lots + «lotes» (the copy action) · copy
  affordance; honest-state rows show the message instead. Total once, at the foot, as label
  `Riesgo total · {n} cuenta(s)` + value `totalActualRiskUsd`, aligned with the risk column.
  Companion rows and companion total text unchanged.
- **Default name:** `Cuenta {position}` where position = `2 + extras.length`; if taken, increment
  until unused.
- **Unchanged rules:** D.22.7 (copy per row, `Alt+N` companion-only row targeting, Enter in an
  account's own input copies that account, shared fields copy the first figure), D.22.5
  persistence (editor open state is NOT persisted), mount focus, framework-free imports.
- **Specs (new file):** status text (all enabled, some excluded, shared % text, invalid shared %),
  summary cells hidden in multi and visible again in single, editor closed at mount / toggle /
  labels / `aria-expanded` / Escape returns focus / auto-open on add from single and from inside,
  header row present once with/without the % column, `Máximo 8 cuentas` visible at the cap, answer
  rows carry actual risk, total present once with the new label, page result hides the lede only
  in multi, default name by position (incl. collision), companion multi DOM unchanged (no status
  line, no editor, old total text), Enter in the shared % inside the editor copies the first
  figure.

**Out of scope:** companion layout, model semantics beyond the default name, persistence.

---

## T6 — Companion redesign C (added 2026-12-05, owner decision)

Authority: RFC D.22.8 amendment of 2026-12-05 and the §5 «Segunda excepción». Visual target:
proposal C in `.superpowers/rfc-022/mockups/mini-propuestas.html` (rows, empty stop, both
settings states). COMPANION ONLY, and the SAME composition with one account and with several.
The page (single and multi) does not change; window size (320×340) and the companion lifecycle
(open, focus-existing, close, pagehide, placeholder, «Volver aquí», stylesheet copy, theme) do not
change.

**Files:** `emulador/src/app/lotaje/lotaje-view.ts` (companion builder branches, companion key
handling, companion mount focus), `accounts-view.ts` (companion rows/settings if they live there),
`companion-window.ts` only if strictly needed, `emulador/src/app/pages/calculadora/lotaje-cuentas.css`
(companion section). `calculadora-page.component.css` must not grow (19 903 B of a 20 000 B
budget); prefer not to touch it. New spec `emulador/src/app/lotaje/lotaje-view.companion-c.spec.ts`.

- **Header:** the asset as TEXT (mark + ticker, as today's trigger shows it), not a trigger or
  listbox; the existing risk-settings button (keeps its accessible name, `aria-expanded`,
  `aria-controls`); the existing close button. No shortcut text. With no asset: muted «Sin activo»
  and the answer shows «Elige el activo en la página.».
- **Question:** only the existing distance field with its − / + steppers (label text and accessible
  name unchanged). No method radiogroup. If the carried state has `method === 'prices'`, the
  companion mount converts to distance through the EXISTING conversion path (as the method toggle
  does: converts, never resets) and persists once through the existing choke point.
- **Answer, one row per ENABLED account (single mode = one row named after account 1, falling
  back to «Cuenta 1»):** the whole row is the copy button, with name · actual risk $
  (`derived.actualRiskUsd`) · lots + «lotes» · copy glyph. Keep its accessible name («Copiar {lots}
  lotes de {name}»). Copied state: the visible word «Copiado» plus the check glyph replace the lots
  while `--copied` (this closes audit #1 L-1). A copy failure gets its own line under the row. An
  invalid account renders no button: muted name plus its `derived.invalidReason`, which may wrap.
  The floor warning keeps its own line. No «Riesgo total», no «Tamaño de posición»
  title/hint/lede, no target mark. The standing note «Valor aproximado…» stays in the companion
  only if a pre-run spec pins it there; otherwise drop it. Report which case applied.
- **Settings (⚙):** risk only, following the page's mode, shown inside the window in place of the
  question and answer while open, with no horizontal overflow at 320 px:
  - per-account → title «Riesgo por cuenta» and one line per ENABLED account: name · % input ·
    requested $;
  - shared → title «Riesgo común», ONE % input (`#lotaje-risk`, accessible name «Riesgo común»),
    and a read-only list of each enabled account's $;
  - single → the shared layout with one account, title «Riesgo».
  - Then the muted note «El tamaño de cada cuenta se cambia en la página.» and a «Listo» button.
  - `Escape` or «Listo» closes the panel and returns focus to ⚙.
  - The panel has no size inputs, include checkboxes, remove/add buttons, mode radios or total.
  - Edits re-derive and persist through the existing choke points (`transitionAccounts` and the
    existing risk path).
  - Account sizes are still carried and used in the companion, just not editable there.
- **Keyboard:** `Alt+1…8` copies row N (single: `Alt+1` copies the only row). `Enter` in the stop
  field copies the first figure. `Escape` in the stop field clears it. `Alt+M` and `Alt+S` are inert
  in the companion, with no `preventDefault`.
- **Mount focus (companion):** always the stop field.
- **CSS:** match mockup C: rows ~29 px, 8 enabled accounts with no vertical scroll at 320×340,
  tabular figures, tokens only, `html[data-lotaje-companion]` scope. No page rule may change.
- **Pre-run specs (§5 second exception):** change ONLY assertions that pin, in the companion, the
  asset selector, the prices method, `Alt+M`, `Alt+S`, account-size editing, or companion mount
  focus on the asset trigger. List every changed pre-run assertion (file:line, before → after,
  which removed behaviour). Any other pre-run failure → STOP and report. This-run specs may change;
  list them too.
- **Specs (new file):** header contents; no method radios; prices→distance on mount with exactly
  one write; rows in single and multi mode (contents, whole-row button, accessible name, «Copiado»
  word, failure line, invalid row has no button); no total; settings in each of the three modes
  (contents present AND absent controls) plus edit → re-derive + persist, Escape/«Listo» → focus ⚙;
  `Alt+1…8`, `Enter`, `Alt+M`/`Alt+S` inert; mount focus on the stop field; page DOM unchanged
  (single and multi).

**Out of scope:** page layout, model, persistence format.

## T7 — Companion answer density by account count (added 2026-12-05, owner decision)

Authority: the RFC's second D.22.8 amendment of 2026-12-05. Visual target: option B in
`.superpowers/rfc-022/mockups/mini-densidad.html`. COMPANION ONLY. The page, the row DOM, the
accessible names, the copy lifecycle, the shortcuts, the settings panel and the window
lifecycle do not change.

**Files:** `emulador/src/app/lotaje/accounts-view.ts` (one exported pure function plus one
attribute in `buildMultiAnswerBody`), `emulador/src/app/pages/calculadora/lotaje-companion.css`
(density rules), and specs in `emulador/src/app/lotaje/lotaje-view.companion-c.spec.ts` or a new
`accounts-view.density.spec.ts`. Leave `calculadora-page.component.css` and
`lotaje-cuentas.css` untouched.

- **Density function:** `companionDensity(count: number): 'cards' | 'comfortable' | 'compact'`.
  1–2 → `cards`, 3–4 → `comfortable`, 5 or more → `compact`. The count is the number of rows the
  list renders (enabled accounts, including those with an invalid reason) PLUS the rows that render
  a floor warning: the warning takes a line of its own (F10, orchestrator decision O5).
- **Attribute:** in the companion only, `buildMultiAnswerBody` stamps
  `data-density="<density>"` on `ul.lotaje-answer-rows`. The page list carries no such attribute,
  so the page DOM baselines stay byte-identical. The attribute is recomputed on every rebuild.
- **CSS, keyed on `.lotaje-answer-rows[data-density=…]` and scoped like every rule in that file:**
  - `compact`: today's rules, unchanged; 5–8 accounts must measure exactly as they do now.
  - `cards` (1–2): 8 px between cards and no hairline separators.
    - Each copy button is a card: 108 px tall (F10; first 112), `--surface-2`, a 1 px `--border-strong` border,
      `--radius-md`, `--space-3` padding.
    - Two-row grid: name (`--text-sm`, medium) top-left; actual risk (muted, `--text-2xs`)
      top-right; lots bottom-left, 30 px mono semibold tabular, written as
      `calc(var(--text-lg) * 1.5)` (no type token sits between 22 and 44 px, and `--text-hero`
      is reserved for one figure per screen); «lotes» at `--text-xs`; copy/check glyph 18 px
      bottom-right.
    - Copied: `--accent` border plus the accent wash. «Copiado» (`--text-md`, medium, accent)
      sits where the lots were, and the check replaces the copy glyph. The density rule must not
      out-rank the copied background.
  - `comfortable` (3–4): rows 56 px tall with hairline separators and `--space-3` side padding.
    - Columns `minmax(0,1fr) 112px 18px`. Line 1 holds the name (`--text-base`); line 2 holds
      the risk (muted, `--text-2xs`, left-aligned).
    - The lots (`--text-lg`; «lotes» at `--text-xs`) and the glyph span both lines.
    - Copied: «Copiado» right-aligned over the lots column.
  - In `cards` and `comfortable`, an invalid account (no button) gets the same frame and height
    as its siblings: the muted name, then its reason. The floor warning keeps its own line. A
    copy failure keeps its own line.
- **Height budget (orchestrator measures in a real browser):** 2 cards = 224 px (+ an 18 px copy-failure
  line = 242), 4 comfortable rows = 224 px, 8 compact rows = 232 px. Each fits the ≈246 px answer area at 320×340, with no
  scroll and no horizontal overflow, in dark and light.
- **Specs:**
  - `companionDensity` boundaries (1, 2, 3, 4, 5, 8).
  - The companion list's `data-density` for 1, 2, 3, 4, 5 and 8 enabled accounts. A disabled
    account does not count; an invalid one does.
  - The attribute updates on rebuild when the count changes.
  - The page list never carries it.
  - The row DOM and accessible names are identical across densities.
  - Change no pre-run or earlier-task assertion. If one fails, STOP and report.

**Out of scope:** the page, the row markup, the model and persistence. Do not use `:has()`
quantity queries in CSS: the attribute keeps the choice testable in jsdom.

---

## Wave 4 — Close-out (orchestrator + auditor)

1. Orchestrator runs all gates on the integrated branch + `npm run format:check` + `npm run build`.
2. Final whole-branch audit (`branch-auditor`, a reviewer that wrote none of it): re-runs every
   gate, the invariant greps (framework-free `lotaje/`, no new deps, kernel version unchanged,
   `persistence.ts` and the pre-existing specs zero-diff), ledger arithmetic, line-by-line read of
   the attention-flagged diffs. PASS = zero Critical/High/Medium.
3. Orchestrator browser check on `/calculadora` (owner session in the built-in browser): single
   account unchanged, add two accounts, both modes, copy, refresh restores, companion round trip.
4. PR `feature/rfc-022-calculadora-multicuenta` → `develop`. Release to `main` follows the
   `develop → main` playbook (`docs/engineering/git-workflow.md`) as an owner decision.

## Risks carried from the RFC

- `calculadora-page.component.css` was ~19.2 kB minified of a 20 000-byte warning budget in August
  2026: new rules go in `lotaje-cuentas.css` and the build is checked for NEW warnings.
- jsdom has no layout engine: CSS cannot be proven by unit tests; layout is checked in the browser
  in Wave 4.
