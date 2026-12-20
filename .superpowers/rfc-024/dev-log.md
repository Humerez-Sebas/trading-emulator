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
| T1 Página en reposo | pending | | |
| T2 Editor de cuentas | pending | | |
| T3 Página a 320 px | pending | | |
| T4 Mini calculadora | pending | | |

## Rewritten pre-existing assertions (D.24.8)

(one line per test: file — test — old → new)
