# RFC-022 run ledger — Calculadora multicuenta

- **RFC:** `docs/architecture/rfcs/022-calculadora-multicuenta.md`
- **Plan:** `docs/superpowers/plans/2026-12-04-rfc-022-calculadora-multicuenta.md`
- **Branch:** `feature/rfc-022-calculadora-multicuenta` from `origin/develop` @ `bea7fac`
- **Baseline:** 202 files / 2673 tests (`npx ng test --watch=false`, exit 0, 2026-12-04)
- **Run mode:** BATCHED-PARALLEL. Owner asked (2026-12-04) for parallel subagent dispatch. Wave 1
  runs T1 ∥ T2 in two separate git worktrees (disjoint files; `node_modules` junctioned from the
  main checkout). T3 and T4 run sequentially (both touch `lotaje-view.ts`). No per-task audits:
  the orchestrator re-runs the gates after each merge-back; ONE final whole-branch audit gates the
  PR (precedent: RFC-013, PHILOSOPHY §5.2).

## Owner decisions

| Date | Decision |
| :--- | :--- |
| 2026-12-04 | Multi-account = mix of proposals B and C: shared risk OR per-account risk |
| 2026-12-04 | «1 % para todas» means 1 % OF EACH account (option A of three); fixed USD and equal split rejected |
| 2026-12-04 | Write the freeze revocation as RFC-022 and start; dispatch subagents in parallel |
| 2026-12-04 | Final step: review the git workflow for the release path (develop → main + back-merge) |

## Wave 0 — orchestrator

- Repo synced: local `develop` fast-forwarded 215 commits to `origin/develop` @ `bea7fac`; local
  `main` to `origin/main` @ `d371502`. The previously untracked `.superpowers/audit-2026-08-10/`
  copies were byte-identical to the tracked versions (backup kept outside the repo).
- `npm ci` with the private kernel: OK (`NPM_GITHUB_TOKEN` from `gh auth token`, after the owner
  added `read:packages`).
- **Deviation (inert):** the orchestrator authored the contract scaffold
  `emulador/src/app/lotaje/accounts-model.ts` (types + named constants, zero runtime behaviour) so
  T1 and T2 can run in parallel against one frozen type contract. sdd-orchestration says the
  orchestrator never implements; this is declarations only, and T1 owns every function in it.
- Doc annotations of the freeze revocation: RFC-020 §7.1 items 1 and 8; product design P2 and §12
  row 13; ROADMAP product-track row.

## Tasks

| Task | Status | Commit(s) | Tests (files / tests) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| W0 contract + docs | done | (this commit) | 202 / 2673 | — |
| T1 model + derivation | pending | | | |
| T2 persistence | pending | | | |
| T3 page integration | pending | | | |
| T4 companion | pending | | | |
| Final audit | pending | | | |

## FINAL-AUDIT ATTENTION

(filled as tasks report)
