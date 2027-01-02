# RFC-024 dev log — calculator visual redesign

Branch `feature/ui-mockups-calculadora`, cut 2026-12-19 from the local tip of
`feature/rfc-023-broker-y-riesgo-usd` (`c7445ff`, 2 commits ahead of `origin`, PR #77 open → develop).
Stacked: when #77 merges, this branch retargets to develop. No push / PR / merge without the owner.

Baseline: last full gates on the RFC-023 code (`2c5aab7`): 217 files / 3002 tests, lint 0,
build 681.21 kB initial. Commits since are docs only.

## Owner instructions (2026-12-19)

- Pasted Claude Duet's spec (verbatim in `brief.md` §1) with two binding rules: never show the
  contract size; no message about excluded accounts under the answer.
- «sigas con los tokens que usamos aquí o uses sus equivalentes» — Duet's hexes are guesses;
  translated in `brief.md` §2, no new token.
- Earlier the same day: Unidad A (one-track % | $ switch) chosen → D.24.1.

## Orchestrator decisions (vetoable)

O1–O8 in `brief.md` §3 (mini keeps T7 densities; no shortcut hints; mini counter only with an
excluded account; no-broker subline; explicit table roles; native radios; `base-select` behind
`@supports`; mini subline content).

## Tasks

| Task | Status | Commit | Notes |
| :--- | :--- | :--- | :--- |
| T1 Página en reposo | done, verified in the harness |  `3445efc` | 9 files +592/−112; lotaje-cuentas.css 14 951 → 17 007 B min; 14 new tests (`lotaje-view.rfc024-page.spec.ts`; corrected by audit L4 — the fix round added 6 more); full ng test 3015/3016 — the 1 failure is candles-writer «25k rows» under load (Dota 2 running, CPU 65 %), green alone |
| T2 Editor de cuentas | done, orchestrator harness check below | `ec957d0` | 11 files +1460/−462; 36 new tests (`lotaje-view.rfc024-editor.spec.ts`); suite 3058 without the harness; lotaje-cuentas.css 14 041 B min; build exit 0 |
| T3 Página a 320 px | done | `a8eb2a0`, `ca865e2` | AA fixes scoped to page zones (min 4.9:1 both themes); card header include/×, full-width name; heading «Editar cuentas» while open; «Distancia del stop» (page only); wide column widths retuned for 24-char names; ng test 3065/3066 (candles-writer load timeout, green alone); lotaje-cuentas.css 14 772 B, lotaje-pagina.css 7 780 B |
| T4 Mini calculadora | done | `6a98727` | header counter (O3), subline per O8, compact keeps the symbol, copied wash + 2 px bar, settings AA; 15 new tests, no rewritten assertions; ng test 3080/3081 (candles-writer load timeout, green alone); lotaje-companion.css 16 158 B |

## Rewritten pre-existing assertions (D.24.8)

(one line per test: file — test — old → new)

### T1 (`3445efc`)

- lotaje-view.spec.ts — helpers methodOption/checkedMethod — button + [aria-checked=true] → label + .lotaje-method-input:checked (new methodRadio helper)
- lotaje-view.spec.ts — «the mode control is a two-option radio group…» — role=radio/aria-checked → native type=radio/.checked
- lotaje-view.spec.ts — «the mode group is one tab stop and an arrow key both moves and switches» → «…a native radio group: one name, change switches, re-picking is a no-op (O6)» — weaker in jsdom (no native arrow navigation); arrow keys NOT verified in a real browser (corrected by audit L5) — owner to check in Brave
- lotaje-view.spec.ts — «contains no unit control…» — selector excludes .lotaje-method-input
- lotaje-view.redesign-b.spec.ts — «Escape outside the editor still clears the stop…» — selector .lotaje-zone--question input → .lotaje-question-fields input (first input is now a radio)
- lotaje-view.redesign-b.spec.ts — «states the total once…», «uses the singular…» — «· 2 cuentas» → «· 2 cuentas activas», «· 1 cuenta» → «· 1 cuenta activa»
- lotaje-view.accounts.spec.ts — totalLine in 4 tests — same wording change
- lotaje-view.companion-c.spec.ts — «the page DOM is unchanged» ×3 — PAGE_* baselines re-pinned: method radios, copy cue span, footer wording, answer head div (test names kept)
- lotaje-view.copy-targeting.spec.ts — «the page host renders no check glyph in its rows» → «…carries the check glyph in each row cue, with the visible «Copiar» word»

### T1 browser review (orchestrator, headless Edge harness — localhost needs the owner's login)

Real mount() DOM + real stylesheets, dark and light, containers 320–872. Found: wide 4-track grid
from 560 starves the name track (~40 px at 560, truncation at 640; heads/footer wrap); at 320 names
break mid-word and sublines wrap word by word; copied state grows the row at 320 (130 → 165 px);
muted text on the answer card surface below 4.5:1 (both themes); question zone still the old icon
tiles, not the spec's 32 px segmented; title clipped by the launcher at 320/400. Light theme and
the copied tint/«Copiado» pill otherwise render correctly. Sent back to the T1 implementer with
the harness (`zz-rfc024-dump.spec.ts`, temporary, never committed). D.24.7 amended: wide grid only
from 840 px; the single view changes only in the shared question zone and the D.24.1 switch.

### T1 fix round (`0832fa3`) — verified by the orchestrator in the harness

- Wide 4-track grid only from 840 px; below, the 320-mockup row (name + lots / «SÍMBOLO · $riesgo real», 44 px icon copy). Re-checked 320/560/640/872 dark + light, copied and not: no overflow, no mid-word breaks, row height identical copied vs idle.
- Page rules moved to a new stylesheet `lotaje-pagina.css` (7 413 B min) in the page's styleUrls; `lotaje-cuentas.css` 17 007 → 12 732 B. Build exit 0, no budget error.
- AA with our tokens: answer text, «lotes», «Copiado», the launcher text and the question labels moved from `--text-muted`/`--accent` to `--text` (muted 4.2:1 dark / 3.4:1 light on the card; accent 3.7:1 at that size). Accent stays on checks, borders and the segmented fill.
- Behaviour note: the lots figure is no longer inside the copy button (spec: separate «Copiar» button); clicking the figure no longer copies. Payload, aria-label, Alt+N and Enter unchanged.
- Left for T3: the question label still reads «Distancia» (spec: «Distancia del stop»).
- Pre-existing contrast gaps outside T1 (not fixed, follow-up candidates): «Activo» label 4.21 dark / 3.29 light; the «30» asset mark ~3.5; single-view muted labels (Broker, Tamaño de cuenta, Riesgo por operación, broker symbol, % option).
- Rewritten assertions: lotaje-view.accounts.spec.ts «keeps the row, the input and its focus…» and lotaje-view.redesign-b.spec.ts «rows carry name, ACTUAL risk…» — `.lotaje-answer-name` → `.lotaje-answer-name-text`; lotaje-view.companion-c.spec.ts «the page DOM is unchanged» (per-account, shared) — baselines re-pinned for the new row DOM.

### Base update (2026-12-20)

PR #77 (RFC-023) was merged into develop by the owner (`23de040`, 2026-12-20 03:23Z); develop also gained the
pipeline warm-up fix (#78) and its back-merge (#79). Owner asked to bring those in: `origin/develop` @ `73b1975`
merged into this branch as `dc50dba` (no conflicts; only pipeline/ and data-pipeline.md changed). The branch
is no longer stacked: its PR goes to develop. The two RFC-023 commits that were never pushed (`c7eb8d4` design
mockups, `c7445ff` Unidad A ledger note) reach develop through this branch.

### T2 (`ec957d0`) — rewritten assertions (implementer's list)

- lotaje-view.accounts.spec.ts — accountRows helper — `.lotaje-accounts > li` → `.lotaje-accounts .lotaje-account`
- lotaje-view.accounts.spec.ts — modeOption helper — button + aria-checked → native radio `.lotaje-mode-input`
- lotaje-view.accounts.spec.ts — «click «Agregar cuenta» → multi DOM…» — «Mismo riesgo»/«Riesgo por cuenta» → «Mismo para todas»/«Por cuenta»; aria-checked → .checked
- lotaje-view.accounts.spec.ts — «is a radiogroup with roving tabindex and arrows…» → «is a native radio group: one name, change switches, focus stays…(O6)» (weaker in jsdom; arrow keys need a real browser)
- lotaje-view.copy-targeting.spec.ts, lotaje-view.redesign-b.spec.ts (3 sites), lotaje-view.companion-accounts.spec.ts — row selector `> li` → `.lotaje-account` (selector only)
- lotaje-view.rfc023.spec.ts — «every editor row has its own broker select…» — row selector only
- lotaje-view.rfc023.spec.ts — «the column head adds «Broker» once…» — head cells → table `th` minus Incluir/Quitar (expected lists unchanged)
- lotaje-view.redesign-b.spec.ts — «holds one column-header row…» — aria-hidden div head → real `thead`/`th`; «Riesgo», no-«%», «Riesgo · $» kept
- lotaje-view.companion-c.spec.ts — «the page DOM is unchanged» (per-account, shared) — PAGE_* re-pinned (table, radios, master, counter, broker symbols)

T2 notes: the % | $ switch restyle is global (also the single view's switch, per D.24.1); the editor bar keeps the status line beside «Listo» (the mockup shows the heading «Editar cuentas» instead — cheap to change if the owner wants it).

### T3 — rewritten assertions and notes

- lotaje-view.spec.ts — «the mode control is a two-option radio group…» — label `Distancia` → `Distancia del stop`
- lotaje-view.companion-c.spec.ts — «the page DOM is unchanged» ×3 — label «Distancia del stop»; `h2.lotaje-accounts-heading` line in the two multi baselines
- × in the stacked card sits top-right but is last in tab order (DOM keeps the wide table's column order). This is RFC-023's O9 (owner-vetoable) carried over; the alternative (× at the end of the «Riesgo · $» row) is ~3 CSS lines if the owner prefers strict visual order.
- The answer row at 320 ellipsizes long names (T1 single-line design); the full name is in the copy button's accessible name and in the editor.

### T4 notes

- Compact tier ALWAYS hides broker and $ (keeps the symbol); CSS cannot test fit. Cards tier moved the $ from the top-right into the subline (O8 over Mini-dos).
- All `--text-muted` in lotaje-companion.css → `--text` (AA); light floor-warning text `--warning` (2.74:1) → `--text` (border/tint kept). Not measured: the copy-failure line under a row still uses `--warning` (possible light-theme AA gap).
- Stepper input stretched to the 32 px box (was 19 px tall, under the 24 px target).
- Harness spec moved out of the repo to the scratchpad before the final audit (never committed).

## Final audit (branch-auditor, 2026-12-20) — PASS, 5 Lows

Run at `78dcbbe` (first attempt cut by an API rate limit, resumed after the reset). Gates personally: tsc app 0,
tsc spec 0, ng test 221 files / 3081 tests — 3080 pass, the 1 failure is candles-writer «25k rows @ 10k» (5 000 ms,
CPU load) and it passes alone 9/9; lint 0; format:check 0; build 0 (681.21 kB initial, unchanged). Suite arithmetic:
3002 + 14 (T1) + 6 (T1 fix) + 36 (T2) + 8 (T3) + 15 (T4) = 3081. Independent harness (own measure script,
elementsFromPoint compositing, 19 real states incl. real copy success/failure): page text ≥ 4.9:1 both themes, no
overflow, grid switches exactly at 840. Invariants clean (no persistence/model/package changes, no hard-coded colours,
no vitest in app code, owner rules 1 and 2 hold in every dumped state).

- L1 mini copy-failure line `--warning` text 3.17:1 light → fix wave.
- L2 page footer counted `validEnabledCount` as «cuentas activas» (bar/counter say 2, footer said 1) → fix wave
  uses `enabledCount` (orchestrator call, matches the spec's wording and the editor counter; vetoable).
- L3 RFC text vs build (D.22.7 row, D.24.6 compact tier, D.24.5 excluded values, D.24.7 single-view reach) → RFC
  amended by the orchestrator.
- L4 ledger counts → corrected above.
- L5 test title «re-picking is a no-op» without a re-pick → fix wave; ledger's «arrow keys verified» claim → corrected.
- Also: the footer count below 480 px was `display:none` (hidden from screen readers too) → fix wave makes it
  visually hidden only.

Owner attention (by design): the page's figure no longer copies on click; the mini's compact tier hides the broker
and $ when a symbol exists; the % | $ switch restyle reaches the single view; × last in tab order in stacked cards.
Unverifiable here: the real PiP window and clipboard, real arrow keys, screen readers, the open base-select picker,
the indeterminate master rendering, the login-gated app.

## Fix wave after the audit (`5da7ed8`) and final gates (orchestrator, 2026-12-20)

Fix wave: mini copy-failure text `--text` on a `--warning-subtle` tint with a `--warning` border (light 3.17 → 15.46:1);
footer N = `enabledCount` (new scenario test: 2 active, one blank size → bar/counter/footer all say 2, total $1000.00;
singular test now uses a genuinely single active account); footer count visually hidden below 480 px instead of
`display:none`; the «re-picking is a no-op» test now re-picks. Rewritten: lotaje-view.accounts.spec.ts:652
«1 cuenta activa $1000» → «2 cuentas activas $1000»; lotaje-view.redesign-b.spec.ts «uses the singular for one valid
account» → two tests (scenario + genuine singular).

Final gates at `5da7ed8`, run by the orchestrator from `emulador/`, raw: tsc app 0; tsc spec 0; lint 0 («All files pass
linting»); format:check 0; build 0 (initial 681.21 kB, only the known 500 kB budget warning); ng test exit 1 — 221 files,
3082 tests, 3081 pass, the 1 failure is candles-writer «25k rows @ 10k» (5 021 ms; tsc/lint ran in parallel, adding
load); that file alone: exit 0, 9/9. CSS min: companion 16 292, pagina 7 958, cuentas 14 772, page component 19 903.

Status: complete on the branch, nothing pushed. Owner to test in Brave (real PiP window, clipboard, arrow keys on the
native radios, the open base-select picker) and decide push + PR → develop.

## Owner review in Brave (2026-12-20) — fix `011736f`

Owner: «no me gusta la línea amarilla que aparece en la mini calculadora, ni el mensaje de copiado cuando se hace click.
quiero que lo mejores y lo dejes como estaba antes. arregla la columna de tamaño · usd para que aparezcan en la misma línea».
Cause: the audit-L1 fix (`5da7ed8`) put a `--warning` tint + border on the base `.lotaje-copy-feedback` rule, so every
row's EMPTY feedback drew a yellow line and «Copiado» sat in a yellow box. Fix: base rule back to its pre-5da7ed8 form
with only `color: var(--text)` kept (failure line 17.9:1 light / 14.2:1 dark); «Copiado» plain again. Lesson: the audit
fix was verified for the failure state only — a shared feedback element must be checked idle, copied AND failed.
Editor heads: `white-space: nowrap` + `vertical-align: middle` (aligns «Incluir» with the rest); size 82 → 96 px,
broker 182 → 168 px (fixed total unchanged, name column unchanged). Orchestrator re-rendered 840 dark: heads on one
line and aligned, selects and 24-char name whole. Implementer gates: tsc 0/0, ng test 3082/3082 exit 0, lint 0,
format 0, build 0.

## Owner fix (2026-12-20) — whole page row copies (`5df54b5`)

Owner: «cualquier parte de las filas para copiar el lotaje en la página de calculadora sirve para copiar, no solo el
botón. similar a lo que hace la minicalculadora. luego está todo bien». A primary click anywhere on a page answer row
with a figure delegates to that row's «Copiar» button (one path: payload, «Copiado», tint, timer, failure line); ignored
on the button itself (no double copy), on the feedback span, for non-primary clicks and while a text selection sits in
the row. No tabindex/role on the row; the button stays the only focusable control. Hover (`--surface-3`, inside
`@media (hover: hover)`) and `cursor: pointer` keyed on `:has(.lotaje-copy-action)` so the page DOM baselines stay
identical (the implementer first added a marker class, saw it break the two companion-c page snapshots, and dropped it
under the STOP rule). 11 new tests (`lotaje-view.page-row-click.spec.ts`), no rewritten assertions; lotaje-pagina.css
8 200 B. RFC D.24.4 and the §4 D.22.7 row updated. Implementer gates: tsc 0/0, ng test 222 files / 3093 exit 0, lint 0,
format 0, build 0.

## D.24.9 — quick edit from the answer (2026-12-29, branch `feature/calculadora-editar-cuenta-riesgo`)

Owner: an icon to edit one account (name, size, risk), another for the risk alone, and only the risk in the mini,
quickly. Mockups on a canvas (current vs proposals); the owner picked «row unfolds» for the account, «window next to
the icon» for the risk, «bottom panel» for the mini, a smaller pencil, and asked for iPhone 16 / 17 Pro Max frames.
Then: «Impleméntala. Página, mini y celular como en las secciones 10 a 13, con sus pruebas».

Shape: `quick-edit-model.ts` (pure draft: start / step / apply; untouched sides keep their reference),
`quick-edit-view.ts` (builders + in-place sync), lifecycle in `lotaje-view.ts`, triggers and `patchAnswerBody` in
`accounts-view.ts`, `lotaje-edicion.css` (fifth stylesheet, its own 20 kB budget). `render()` derives from
`shownState()` = state with the draft applied; only `closeQuickEdit({save: true})` writes, through `transitionBoth`.

Why the answer is now patched instead of wiped: the editor lives inside a row, so wiping drops the focus and caret of
the field being typed into; and the press that closes an editor renders BEFORE its click lands, so a wiped «Copiar» on
another row would swallow the click. Unchanged rows keep their element (`isEqualNode`); the edited row keeps its editor
in place and swaps what surrounds it.

Deviations from the mockups: risk window 304 px instead of 276 (in the mockup «Listo» overflowed its padding by 11 px);
under 840 px a window that opens upwards clears the whole row, so the lot being changed stays visible.

New tests: `quick-edit-model.spec.ts`, `lotaje-view.quick-edit.spec.ts`. Four mutations (rows always replaced, editor
not kept, draft persisted while typing, row copying through the icons) each fail them.

**STOP rule — 12 pre-existing tests pin what D.24.9 replaces. Escalated; the owner authorized rewriting them on
2026-12-30 («Sí, con todo»). Before → after:**

| Spec | Test | It pinned → it pins now |
|---|---|---|
| `lotaje-view.page-row-click` | the row adds no tab stop or role… | «Copiar» is the page row's only focusable → the two icons and «Copiar», in that order |
| `lotaje-view.rfc024-mini` | is inside the row's only button… | one button per mini row → the copy button and the risk icon |
| `lotaje-view.companion-c` | page DOM: per-account / shared (2) | baselines → recaptured: icons added; the status line and «Editar cuentas» split into spans, same text |
| `lotaje-view.companion-c` | shared mode: «Riesgo común»… / no size inputs… in any mode / editing the shared % (3) | the mini's «Riesgo común» settings → the bottom panel; the write lands on «Listo», not on each keystroke |
| `lotaje-view.accounts` | companion host (2) | same; the settings panel is now asserted in per-account mode |
| `lotaje-view.companion-rfc023` | the common line follows account 1's unit… | same |
| `lotaje-view.copy-targeting` | Enter in the shared-mode summary risk… | same → asserted on the page, where Enter still copies; in the mini Enter saves |
| `companion-window.accounts` | carries a typed extra balance… | same (its last step types the common risk) |

## D.24.10 — the calculator on a phone (2026-12-29, same branch)

Owner, after trying it on an iPhone: tapping a field zooms the page, and the mini «se ve muy pequeño todo».

- Zoom: iOS zooms into any focused field under 16 px; `.ui-input` is 13 px. `lotaje-movil.css` (sixth stylesheet) sets
  every calculator field to 16 px under `(hover: none)`. The rest of the app still uses 13 px fields: not touched here.
- Tiny mini: no Document Picture-in-Picture on iOS, so `window.open('')` gives a full tab over `about:blank`, with no
  viewport meta. Reproduced with Chromium's phone emulation at 393 px: laid out 980 px wide without the meta, 393 with it.
  `companion-window.ts` now declares it (inert in a desktop window or PiP).
- Mini composition on a portrait phone (< 600 px wide, ≥ 480 px tall): larger tokens, rows share the height per density.

New test: `companion-window.phone.spec.ts`. Sizes were measured in the browser at 320-440 px, not pinned by a test
(jsdom has no layout). NOT verified on a real iPhone or in the iOS Simulator (Xcode is not installed on this machine).
Also: the icons' touch area measured 42 px (38 for the common one), not the 44 px D.24.9 claims; 44 × 44 measured now.
Gates: tsc 0/0, lint 0, format 0, build 0 (initial 681.21 kB), ng test exit 1: 3155 passed, 12 failed (the D.24.9 table).

## D.24.9 / D.24.10 amendment — approved prototype (2026-12-30, same branch)

Owner reviewed a phone prototype and approved: a risk icon in every row also with a common risk, and the asset, status
and «Editar» in one row under 560 px. «Sí, con todo» also covers the 12 tests above and the PR to `develop`.

- Splitting (`splitsCommonRisk`, `quick-edit-model.ts`): only when the risk really differs from the common one; every
  other account is given the common value, overwriting a dormant per-account text (else its lot would jump on save).
- Defect found while porting, absent from the prototype review: the mini's header was built once per mount, so after a
  split its «1 %» button stayed and did nothing. `syncCompanionHeader` rebuilds it by the SAVED mode.
- 320-380 px: the 44 px steppers left the page's risk field 22 px wide; they are 36 px there.

New tests in `quick-edit-model.spec.ts` and `lotaje-view.quick-edit.spec.ts`. Five mutations (header not rebuilt, others
keep their own text, editor opens on the account's own risk, header showing a draft split, no viewport) each fail them.
Gates (2026-12-30): tsc 0/0, lint 0, format 0, build 0 (initial 681.21 kB, unchanged), ng test 225 files / 3176 exit 0.

## Zoom on iPhone, whole app (2026-12-30, same branch)

Owner, before merging PR 84: «Corrige antes el zoom». The 16 px rule moved from `lotaje-movil.css` (calculator only) to
`styles.css`: 30 of the 35 text fields in 14 other components were 10-13 px. `:not(#_)` gives the rule an id's weight, so component styles lose without `!important`. `touch-action: manipulation` on every control.

- Larger text did not fit in three places, fixed on touch: the risk slider's field (92 px), an order's three prices
  (two per line in the 286 px dock), the colour picker's hex field (`min-width: 0`).
- Measured in Chromium with `(hover: none)` forced: 35/35 fields at 16 px, none cut at the dock's and popover's real
  widths; calculator and mini at 320, 393 and 440 px without overflow. Not verified on a real iPhone.
- No unit test: jsdom does not evaluate the media query, and no spec here reads stylesheets. Checked in the built CSS.
- Gates: tsc 0/0, lint 0, format 0, build 0 (initial 681.45 kB, +0.24), ng test 225 files / 3176 exit 0.

## D.24.11 — the asset in the mini on a phone (2026-12-30, branch `feature/rfc-024-activo-en-mini`)

Owner, after trying `develop` on their iPhone: change the asset by tapping it in the phone's mini; the rest is approved,
then publish. That trial is the only real-iPhone evidence for D.24.10; this change was measured in Chromium only.

- `buildHeaderAsset` reuses the page's `buildAssetSelect` when `(hover: none)` matches; a computer keeps the text, so no
  pre-existing spec changed. The selector survives `syncCompanionHeader`.
- 8 tests in `lotaje-view.mini-asset.spec.ts`. Measured at 320, 360, 393 and 440 px and at 734 × 340: list inside the
  screen, options 44 px, no overflow. «7 de 8 activas» was cut at 320 px; fixed with tighter gaps under 390 px.
- D.24.9 to D.24.11 have no independent audit; told to the owner before the release.
- Deviation from the release playbook: the ROADMAP rows ship inside the release itself, not in a later docs PR, so `main`
  is deployed once.
- Gates: tsc 0/0, lint 0, format 0, build 0 (initial 684.68 kB, unchanged), ng test 227 files / 3200 exit 0.

## D.24.12 — «Editar cuentas» on a phone, broker names, one scroll (2026-12-30, branch `feature/rfc-024-editar-rapido-celular`)

Owner, after using production on their iPhone: the page sometimes gets stuck with a black area, and «Editar» should be a
quick window without the stop distance or the lots, with accounts named after their broker. Approved option A of section 17
of the design canvas, plus the scroll fix, with tests.

**Cause of the black area** (reproduced on an iPhone 16 simulator, Safari). With the editor open, its visually hidden labels
(absolute, no positioned ancestor) stretched the document to 1672 px over 695 visible, so the page scrolled past its content.
And the shell was `100vh` (735) with 695 visible: two nested scrolls that took turns.

- `.lotaje-page` is `position: relative`; the shell is `100dvh`. Up to 760 px the document scrolls, the bar is sticky, and
  pages read their height from `--page-height`. The breakpoint is the bar's own: at 900 px `/sesiones` widened to 733 px,
  because its header buttons already overflow a phone.
- A page starts at the top through the outlet's `activate`. `withInMemoryScrolling` did the same for 4.07 kB of initial bundle.
- `accounts-sheet-view.ts`: native `<dialog>` + `showModal` (the calculator's container would trap a fixed box). Same
  controls and callbacks as the table: `buildAccountControls`, `resetPrimaryFields` and `buildAccountsFoot` were taken out of
  `accounts-view.ts`, so both editors share them. Chosen by `(hover: none)` and a side under 600 px; that choice is part of
  the section's rebuild key.
- `chooseBroker` / `nameForBroker` in the model; the page editor, the single account and the pencil's form use them.
- The simulator found what tests could not: the keyboard covered the last account, and iOS sometimes slides the page as well.
  `fitAccountsSheet` keeps the dialog on `visualViewport`.
- Enter in the window only closes the keyboard: elsewhere it copies a lot, and here none is on screen.
- Tests: `accounts-model.broker-name.spec.ts`, `lotaje-view.phone-editor.spec.ts`, `app.scroll.spec.ts`. No pre-existing spec
  changed. Seven behaviours were broken on purpose, one at a time; the tests caught all seven. The single scroll itself is
  layout: no automated test covers it.
- Checked on the simulator with the real app and a fake signed-in user: 1, 2 and 8 accounts, both risk modes, add, remove,
  keyboard on the last of 2, the fourth of 8 and the last of 8, landscape, menu while scrolled. In Chromium: 320 × 568.
  Not checked on a real iPhone.
- Seen, not touched: at 393 px the «Sesiones» header buttons and the chart workspace overflow the screen.
- No independent audit.

### Release of D.24.12 (2026-12-30)

- PR #89 merged to `develop` (`ebb2b38`) after the owner tried its preview; release PR #90 merged to `main` (`082a813`), same tree.
- Gates on `ebb2b38`: tsc 0/0, lint 0, format 0, build 0 (initial 685.05 kB), ng test 230 files / 3242 exit 0.
- The status rows of the RFC and `ROADMAP.md` ship with the back-merge, so `main` gets them in the next release.

## D.24.13 — the risk mode from the mini (2027-01-01, branch `feature/rfc-024-modo-riesgo-mini`)

Owner: the mini could not switch between one risk for all and one per account. No mockup wanted: explain the options, pick
the best, build it. Three options, weighed with UI UX Pro Max (discoverability, touch target, focus management, consistency):

- **Chosen:** the page's selector in the heading of both risk surfaces, which the same header button opens.
- A header button of its own: no room at 320 px next to «7 de 8 activas», and it would move every lot unseen.
- A «same for all» link in the per-account list only: the way in would stay hidden in the rows.

- `buildModeSwitch` (`accounts-view.ts`): two `aria-pressed` buttons with the page control's look. Not radios: choosing
  swaps the surface, which an arrow key must not do.
- `switchCompanionRiskMode` (`lotaje-view.ts`): drops the draft, closes the settings, applies `setRiskMode`, opens the other
  surface and focuses the pressed option. `setRiskMode`, as on the page, and not D.24.9's `splitCommonRisk`, which
  overwrites each account's own risk: here the way back must lose nothing.
- It opens the surface directly, not through the header button's handler: that one focuses a field, which on a phone would
  raise the keyboard on the way.
- The list lost its «riesgo $» caption to make room. Eight accounts at 320 x 340 use closer lines: «Listo» ends at 338 px;
  before this change it ended at 355 and was cut.
- Supersedes «the mode is changed on the page only» (RFC-022 D.22.8, D.24.9 item 7). No pre-existing spec changed. One in
  `lotaje-view.companion-c.spec.ts` is still titled «has no … mode radios»: true to the letter, no longer the intent.
- Tests: `lotaje-view.mini-risk-mode.spec.ts` (11). Six behaviours were broken on purpose, one at a time; they caught all six.
- Checked on a local build of the real view: 1, 2, 3, 4, 7 and 8 accounts at 320 x 340, dark and light, mouse and keyboard;
  320 x 568 touch; Safari on an iPhone 16 simulator, both ways. Not checked on a real iPhone, nor in the real floating window.
- No independent audit.

## D.24.14 — the risk unit from the mini (2027-01-01, same branch)

Owner, testing D.24.13 on the phone: an account in % could not be given $100 there; only the page changed the unit. Proposed
pressing the «%» / «$» itself. Built as proposed.

- `buildRiskUnitSwitch` / `syncRiskUnitSwitch` (`accounts-view.ts`): one button where the static suffix was, in the per-account
  lines, the bottom panel and the single account's field. It keeps the `lotaje-field-suffix` class, so what the suffix says is
  still found in the same place. Name: «Riesgo de X en %. Cambiar a $» (holds the visible text, WCAG 2.5.3).
- Not the page's radio pair: two options leave the 96 px field no room for «1000.00» (the input keeps its 55 px).
- Model untouched: RFC-023 P4, each unit keeps its own text. A blank one takes the focus; otherwise focus stays on the button.
- Found on the iPhone 16 simulator, and older than this change (D.24.9): the keyboard covered the whole bottom panel, and the
  last accounts of the list. `fitMiniToVisibleArea` gives the mount the height `visualViewport` leaves, only while a risk is
  being edited; typing the stop is untouched. Same idea as `fitAccountsSheet`. A first version moved only the panel; replaced,
  because the list needed it too.
- Supersedes RFC-023 D.23.6 «the unit is changed on the page only». The broker still is. No pre-existing spec changed; the
  «page-only controls» block of `companion-rfc023.spec.ts` still holds: it forbids the page's pair, not this button.
- Tests: `lotaje-view.mini-risk-unit.spec.ts` (10). Broken on purpose, one at a time: six unit behaviours and three of the
  keyboard fit; all caught.
- Checked: 1, 2, 4, 7 and 8 accounts at 320 x 340, dark and light; 320 x 568 touch; Safari on the iPhone 16 simulator with the
  keyboard open (common panel, last row's panel, last of 8 in the list, closing). Not checked on a real iPhone, nor in the real
  floating window. At 320 px wide a name over 13 characters is cut.
- No independent audit.
