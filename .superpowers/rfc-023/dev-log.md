# RFC-023 run ledger — Broker por cuenta y riesgo en dólares

- **RFC:** `docs/architecture/rfcs/023-broker-por-cuenta-y-riesgo-usd.md`
- **Plan:** `docs/superpowers/plans/2026-12-18-rfc-023-broker-y-riesgo-usd.md`
- **Branch:** `feature/rfc-023-broker-y-riesgo-usd` from `origin/develop` @ `35b91e4`
- **Baseline:** 211 files / 2914 tests at `35b91e4`; **211 / 2919** after the kernel bump (`1f7c72c`)
- **Run mode:** BATCHED. Wave 1 = one implementer for T1 + T2 (two task-scoped commits), then T3
  and T4 sequentially (both touch `lotaje-view.ts`). No per-task audits: the orchestrator re-runs
  every gate after each task; ONE final whole-branch audit gates the PR (precedent RFC-013,
  RFC-022).

## Owner decisions

| Date | Decision |
| :--- | :--- |
| 2026-12-18 | Brief (pasted): A broker per account (`brokerSpec` contract), B risk in USD via `lotsForRiskDistance`, C per-account broker minimum checked host-side (kernel K-D3 unchanged), D NO MT5-points converter. (a) broker = instrument DATA, one formula, amends RFC-020 §7.1-2; (b) USD risk revokes «ni importe fijo» (RFC-020 §7.1-3) and RFC-022's rejected option C |
| 2026-12-18 | Kernel: narrow the K-D3 data test (0.01 step + minimum a whole number of steps) — «Sí, acótalo»; merge + tag v1.5.0 — «Sí, mergea y etiqueta» (kernel PR #6, `f1dcf0a`, published) |
| 2026-12-18 | Install the private kernel with `gh auth token` as `NPM_GITHUB_TOKEN` — «Sí, usa el de gh» |

## Orchestrator decisions

| ID | Decision |
| :--- | :--- |
| O1 | The %/$ unit lives IN each risk field (single, common, per-account), not in the mode selector: one mechanism satisfies both of the owner's proposals and also works with a single account (RFC D.23.2) |
| O2 | Below a broker's `volumeMin` the row shows the broker's minimum plus the existing min-lot warning with the real risk at that minimum (RFC D.23.4). Alternative (show the kernel's 0.03 + separate warning) rejected: a figure the broker rejects. The owner may veto |
| O3 | New fields are OPTIONAL and ABSENT when default, in memory and in storage (canonical-absence rule, plan Wave 0). Reason: `accounts-persistence.spec.ts` pins the exact saved key lists and many specs build `ExtraAccount` literals; this keeps all of them untouched and makes today's saved data round-trip byte-identical |
| O4 | Broker ids are written only in `lotaje/brokers.ts` (grep-checked) so «no branch per broker» is verifiable |
| O5 | Lockfile: `npm install` pruned two optional `@emnapi` entries (npm 11.x); restored the lockfile and changed only the kernel entry by hand; `npm ci --dry-run` 0 |

## Wave 0 — orchestrator

- Kernel 1.5.0 bump + contract pins: `1f7c72c`. Gates: tsc app 0, tsc spec 0, lint 0, ng test
  211 / 2919.
- **Found during design:** `lotaje-view.companion-c.spec.ts` pins the WHOLE page DOM in three
  baselines (single, per-account, shared). RFC-023's page controls necessarily change them →
  RFC §5 «Excepción prevista», **owner authorization pending** (asked 2026-12-18). T3 is gated on it.
- Contract scaffold (types only, zero behaviour): `brokers.ts` (new), `sizing-view-model.ts`
  (`RiskUnit`, `AccountSizing`, `DEFAULT_ACCOUNT_SIZING`), `accounts-model.ts` (optional fields).
  Same inert deviation as RFC-022 W0: the orchestrator authors declarations only.

## Tasks

| Task | Status | Commit(s) | Tests (files / tests) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| W0 kernel bump | done | `1f7c72c` | 211 / 2919 | — |
| W0 contract + docs | done | (this commit) | 211 / 2919 | — |
| T1 derivation + model | pending | | | |
| T2 persistence | pending | | | |
| T3 page | blocked (owner §5) | | | |
| T4 companion | pending | | | |
| Final audit | pending | | | |
