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
| T1 Página en reposo | done, browser check pending | `3445efc` | 9 files +592/−112; lotaje-cuentas.css 14 951 → 17 007 B min; 16 new tests (`lotaje-view.rfc024-page.spec.ts`); full ng test 3015/3016 — the 1 failure is candles-writer «25k rows» under load (Dota 2 running, CPU 65 %), green alone |
| T2 Editor de cuentas | pending | | |
| T3 Página a 320 px | pending | | |
| T4 Mini calculadora | pending | | |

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
