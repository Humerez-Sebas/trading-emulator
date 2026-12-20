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
| T1 Página en reposo | done, verified in the harness |  `3445efc` | 9 files +592/−112; lotaje-cuentas.css 14 951 → 17 007 B min; 16 new tests (`lotaje-view.rfc024-page.spec.ts`); full ng test 3015/3016 — the 1 failure is candles-writer «25k rows» under load (Dota 2 running, CPU 65 %), green alone |
| T2 Editor de cuentas | done, orchestrator harness check below | `ec957d0` | 11 files +1460/−462; 36 new tests (`lotaje-view.rfc024-editor.spec.ts`); lotaje-cuentas.css 14 041 B min; build exit 0 |
| T3 Página a 320 px | done | `a8eb2a0`, `ca865e2` | AA fixes scoped to page zones (min 4.9:1 both themes); card header include/×, full-width name; heading «Editar cuentas» while open; «Distancia del stop» (page only); wide column widths retuned for 24-char names; ng test 3065/3066 (candles-writer load timeout, green alone); lotaje-cuentas.css 14 772 B, lotaje-pagina.css 7 780 B |
| T4 Mini calculadora | done | `6a98727` | header counter (O3), subline per O8, compact keeps the symbol, copied wash + 2 px bar, settings AA; 15 new tests, no rewritten assertions; ng test 3080/3081 (candles-writer load timeout, green alone); lotaje-companion.css 16 158 B |

## Rewritten pre-existing assertions (D.24.8)

(one line per test: file — test — old → new)

### T1 (`3445efc`)

- lotaje-view.spec.ts — helpers methodOption/checkedMethod — button + [aria-checked=true] → label + .lotaje-method-input:checked (new methodRadio helper)
- lotaje-view.spec.ts — «the mode control is a two-option radio group…» — role=radio/aria-checked → native type=radio/.checked
- lotaje-view.spec.ts — «the mode group is one tab stop and an arrow key both moves and switches» → «…a native radio group: one name, change switches, re-picking is a no-op (O6)» — weaker in jsdom (no native arrow navigation); arrow keys verified in a real browser instead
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
