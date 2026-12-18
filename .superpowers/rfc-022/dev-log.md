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
| 2026-12-04 | Owner direction for the companion (mini calculadora): it keeps ONLY the stop-distance field (points); everything else is a copy button per account, as in the page's answer rows (risk, accounts and asset are edited on the page). Three mockups via ui-ux-pro-max in `.superpowers/rfc-022/mockups/mini-propuestas.html` (A big buttons · B two-column tiles · C the page's list, recommended); fit verified in a 320×340 frame (8 accounts: A scrolls, B and C fit). **Owner choice pending; implementation (T6) and the PR wait for the next session** (token budget) |
| 2026-12-04 | Owner revisions to the companion mockups: KEEP a settings button that edits risk only, in the page's mode (one % per account, or the common %), never account size; drop the «Alt+…» text and key badges (shortcuts keep working, unshown); drop «Riesgo total» (noise in the mini); show the CURRENT companion in the same file; polish styles. Done: `mini-actual.png` / `mini-actual-ajustes.png` captured from the real app (companion mounted into a 320×340 iframe by stubbing `documentPictureInPicture.requestWindow`). **Found:** the current companion's risk panel overflows its 320 px window on the left (total, checkboxes and the size field clipped) — T6 replaces that panel. Settings states drawn for C (per-account, shared); all 9 frames measured (only A-8 scrolls, as captioned) |
| 2026-12-05 | Owner chose companion proposal **C** («La lista de la página») and, asked about scope, chose **one design for single AND multi** — knowingly authorizing changes to the pre-run specs that pin the removed companion behaviours (asset selector, prices method, `Alt+M`, `Alt+S`, size editing, asset-trigger mount focus). Recorded as the RFC D.22.8 amendment + §5 «Segunda excepción»; executed as T6 (plan). The authorization is narrow: page behaviour and window lifecycle unchanged |
| 2026-12-05 | After testing PR #72's preview, the owner asked for bigger companion buttons with few accounts (2 accounts gave two 29 px rows and ~190 px of empty window), with the list kept for many accounts. ui-ux-pro-max mockups `.superpowers/rfc-022/mockups/mini-densidad.html`: A fill the window (1fr rows + container units), B three densities by count (recommended), C two-column tiles. The owner chose **B**: 1–2 accounts → 112 px cards, 3–4 → 56 px two-line rows, 5–8 → today's 29 px list. Recorded as the second D.22.8 amendment of 2026-12-05; executed as T7 (plan). Research: quantity queries (A List Apart, Bram.us, Ahmad Shadeed), Material density, Fitts's law (NN/g, Smashing) |
| 2026-12-04 | After the browser check, owner found the multi-account page repetitive ("repite demasiada información") and asked for redesign mockups via the ui-ux-pro-max skill; three proposals (`.superpowers/rfc-022/mockups/cuentas-propuestas.html`); owner chose **B · Respuesta primero**. Recorded as the RFC D.22.4 amendment; executed as T5. Companion review postponed by the owner |
| 2026-12-04 | **Owner-authorized spec amendment (STOP escalation from T3):** `lotaje-view.spec.ts` IN-01 and IN-10 read-count `toHaveBeenCalledTimes(1)` → `(2)` + `toHaveBeenCalledWith(LOTAJE_ACCOUNTS_STORAGE_KEY)`; no other pre-existing assertion may change |

## Orchestrator decisions

| ID | Decision |
| :--- | :--- |
| O1 | T3 STOP #1 (`companion-window.spec.ts:501`, header-actions buttons gained `lotaje-add-account`) resolved by DESIGN, not by a spec edit: «Agregar cuenta» is page-only (D.22.8 amended in the RFC). Rationale: account creation is a rare context change (product design §11.3); RFC-020 Q2 says the companion is for copying |
| O5 | F10: a floor warning counts as a row when choosing the companion density (`enabled.length` + rows that render `.lotaje-floor-warning`), and cards are 108 px instead of 112. Rationale: the browser check found three T7 states that scrolled where the compact list fit (2 cards + floor warning +28 px, 4 comfortable rows + invalid + warning +27 px, 2 cards + copy-failure line +4 px). The owner's goal (bigger buttons that still fit the window) wins over the literal account count. RFC + plan updated in `9d990c8`; the owner may veto |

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
| W0 contract + docs | done | `45003a2` | 202 / 2673 | — |
| T1 model + derivation | done | `7ff81bc` (cherry-pick of `211ea25`) | 203 / 2718 in its worktree (+45) | 3 inert deviations, below |
| T2 persistence | done | `3e0ce09` (cherry-pick of `b11421d`) | 203 / 2700 in its worktree (+27) | 1 inert interpretation, below |
| Wave 1 integrated | done | `3e0ce09` | **204 / 2745** (= 2673 + 45 + 27) | orchestrator re-ran all gates: tsc app 0, tsc spec 0, ng test 0, lint 0, prettier 0, import-only framework-free grep empty |
| T3 page integration | done | `91354ce` (one commit: the owner-authorized IN-01/IN-10 amendment could not be split out green) | **205 / 2793** (+1 file, +48) | first dispatch STOPPED on 3 pre-existing specs → O1 (design) + owner amendment; orchestrator re-ran all gates: tsc app 0, tsc spec 0, ng test 0, lint 0, format:check 0, import grep empty; pre-existing companion/persistence/sizing/page-css/page-spec/package files zero-diff |
| T4 companion | done | `3b8b392` | **207 / 2809** (+2 files, +16) | no STOP; orchestrator re-ran all gates: tsc app 0, tsc spec 0, ng test 0, lint 0, format:check 0, import grep empty; only NEW spec files among specs in the diff |
| Final audit #1 | **NOT PASS** (1 High, 4 Low) | audited `26632fd` | re-verified 207 / 2809; base build + base tests run by the auditor (202 / 2673, 676.11 kB) | see "Final audit #1" below |
| F1 audit fixes | done | `5d4c7e7` (one commit: F1-c shares files with F1-a/b) | **208 / 2824** (+1 file, +15) | H-1 + O2 + O3; orchestrator re-ran all gates: tsc app 0, tsc spec 0, ng test 0, lint 0, format:check 0; pre-run specs zero-diff; one this-run assertion changed (below) |
| Final audit #2 | **PASS** (1 Low, docs) | audited `add4723` | re-verified 208 / 2824; build 0 (only the known 676.11 kB initial warning; lazy calculadora chunk 66.54 → 67.38 kB) | see "Final audit #2" below |
| T5 page redesign B | done | `33d4d11` | **209 / 2856** (+1 file, +32) | owner-chosen redesign (D.22.4 amendment); orchestrator re-ran tsc app 0, tsc spec 0, ng test 0, lint 0, format:check 0, import grep empty; no pre-run spec in the T5 diff; 7 this-run assertions changed (below) |
| F2 T5 browser fixes | done | `8c621fc` | **209 / 2857** (+1) | toggle look, total alignment, status row, narrow units; desktop re-verified in the browser |
| F3 narrow editor row | done | `3ca9ca6` (browser NOT PASS) + `5c76748` | 209 / 2857 | size field clipped at a 327 px root; the first fix's `auto` track was inflated by the spanning % field (size input 0 px); `5c76748` fixed track `16px 1fr 5.5rem 28px` — browser PASS both modes, ≥ 560 px unchanged; orchestrator re-ran tsc app 0, tsc spec 0, lint 0, format:check 0 |
| Final audit #3 | **NOT PASS** (1 High, 1 Medium, 3 Low) | audited `ce869c9` | re-verified 209 / 2857 (only failure: pre-existing `candles-writer` 25k timeout, reproduced at `bea7fac`); build 0, 676.11 kB initial (= base); 13 mutation checks all red | see "Final audit #3" below |
| F4 audit #3 fixes | done | `2f8f710` (H-1) · `e1b842b` (L-1) · `059b3d4` (M-1 / O4) | **209 / 2860** (+3) — 2859 pass; the only failure is the pre-existing `candles-writer` 25k timeout (orchestrator: 2 of 2 runs with the dev server stopped and no node process running; implementer 3 of 3) | browser PASS (below); F4-b red → green (2 red against the old code); `lotaje-cuentas.css` 13 688 B minified |
| Final audit #4 | **PASS** (3 Low) | audited `07b1e8b` | re-verified 209 / 2860: run 1 exit 1 (only `candles-writer` 25k, 5053 ms), run 2 exit 0 (2860/2860), file alone 9/9; build 0 (676.11 kB initial = base; calculadora chunk 78.02 kB); 3 mutation checks red | see "Final audit #4" below |
| F5 audit #4 Lows | done | `1169a25` (L4-1, L4-2) · `6541af8` (L4-3, docs) | **209 / 2860** | orchestrator re-ran ALL gates fresh: tsc app 0, tsc spec 0, ng test 0 (2860/2860, flake did not fire), lint 0, format:check 0, build 0 (676.11 kB initial, calculadora chunk 78.00 kB, no vitest in `dist`), import grep empty; built chunk keeps `@container lotaje (width < 560px)`; browser: narrow rows still apply at a 327 px root (`144px 118px`, all right edges = body right); `lotaje-cuentas.css` 13 665 B minified. Per audit #4, no re-audit needed for these Lows |
| T6 companion redesign C | done (browser **NOT PASS** → F6) | `1c0bcef` (feat) · `29c3d18` (specs) | **210 / 2898** (+1 file, +38) | owner decision 2026-12-05; plan T6. The implementer reported all gates 0 (tsc app, tsc spec, ng test, lint, format:check, build) and an empty import grep. New spec 41 tests: red 28 / green 41. `lotaje-cuentas.css` 13 665 → 18 092 B minified; page CSS untouched. The browser check found 2 High, 3 Medium and 3 Low defects (see «T6 notes») |
| F6 T6 browser fixes | done (browser **NOT PASS** → F7) | `b423782` | **210 / 2900** (+2: F6-5 empty-stop hint, red 1 → green) | F6-1 (stop field single column), F6-3 (name 117 px), F6-4 (copied row 29 px), F6-5/6/7 fixed. The browser showed EVERY row at 50 px: the empty inline live region made a ~21 px line box, so 8 accounts measured 494. The invalid-row name was 0 px (a reason spanning an `auto` track). The stepper visual order didn't match focus order. `lotaje-cuentas.css` reached 19 933 B (67 B of headroom). One this-run assertion changed: the «same reason once» test uses stop `-5`, because `''` now shows the F6-5 hint |
| F7 T6 browser fixes | done (browser NOT PASS, F7-5 only → F8) | `42f3892` | **210 / 2900** | The companion rules moved to the new `lotaje-companion.css`, listed third in `styleUrls`. Minified: companion 9 894 B · cuentas 11 542 B · page 19 903 B (untouched), with no component-style warning. Every companion selector carries `#lotaje-mount`. Measured (dark + light): 8 accounts in both modes fit (root bottom 326, rows 29); names full; steppers −/label/field/+ match focus order; invalid row 2 lines; «Sin activo» in the UI font. NOT fixed: F7-5. The note and «Listo» rules targeted the panel, but they live inside `.lotaje-accounts-section`, so 8-account settings still scroll (364) and «Listo» went full-width |
| F8 settings footer | done — browser **PASS** | `f2967df` | **210 / 2900** | `lotaje-companion.css` 10 049 B minified. All 13 harness states have no scroll and no horizontal overflow (scrollHeight 340 / scrollWidth 320 in each). 8-account per-account settings: «Listo» 250..308, bottom 332 ≤ 340, compact in all three modes. The rows are 29 px, except a failure row (47) and invalid / floor rows (64 / 73) by design. Evidence: `mockups/mini-c-implementada.jpg`. Orchestrator gates fresh at `f2967df`, all exit 0: tsc app, tsc spec, ng test (**210 / 2900**, flake did not fire), lint, format:check, build (676.11 kB initial = base; calculadora chunk 90.00 kB; no component-style warning); import grep empty |
| Final audit #5 | **PASS** (4 Low) | audited `626005e` | re-verified 210 / 2900 (flake did not fire); build 0 (676.11 kB = base, no `anyComponentStyle` warning, calculadora 90.00 kB); 18 of 19 mutations red (m10 survived → L5-2) | see "Final audit #5" below |
| F9 audit #5 Lows | done — browser **PASS** | `9cc473c` (L5-3, docs) · `9b76e24` (L5-1, CSS) · `81f312f` (L5-2 + L5-4) | **210 / 2904** (+4) | L5-1 re-measured: in 8-account per-account settings the note (x 12..242) and «Listo» (x 250..308) share one row, y 275..308; root bottom 316 / 340; all 13 states have no overflow. L5-2: the asset-trigger press test goes red under the m10 mutation. L5-4 option A (`copyFromKeyboard`): red first, 2 tests. `lotaje-companion.css` 10 137 B. No existing assertion changed. Orchestrator gates fresh at `81f312f`, all exit 0: tsc app, tsc spec, ng test (**210 / 2904**), lint, format:check, build (676.11 kB = base; calculadora 90.11 kB; no component-style warning); import grep empty. Per audit #5, no re-audit is needed for these Lows. **Branch ready for PR** |
| T7 companion density by count | done (browser **NOT PASS** → F10) | `64f110e` (feat) · `dbcb25a` (specs) | **211 / 2910** (+1 file, +6) | owner decision 2026-12-05 (option B); plan T7. `companionDensity` + `data-density` on the companion list only; CSS in `lotaje-companion.css` (10 137 → 14 764 B minified). Red: TS2305 (no export) → green 6/6. Browser (headless Edge, real markup + stylesheets, 320×340, dark + light, 20 states): cards 112 px, comfortable 56 px, compact unchanged (8 rows, root bottom 326 as at F9); 3 states scrolled (see O5) |
| F10 density fit | done — browser **PASS** | `c4e380d` | **211 / 2914** (+4) | O5. Red 2 / green 10 in the density spec. Re-measured 21 states × 2 themes: no vertical scroll, no horizontal overflow (only intended name ellipses). Cards 108 px (2 cards: root bottom 318; + failure line: 336), comfortable 56 px (4 rows: 318), n2 + floor → comfortable (248), n4 + invalid + floor → compact (286), compact 8 rows unchanged (326). Screenshot `.superpowers/rfc-022/mockups/mini-densidad-implementada.png`. Orchestrator gates fresh at `c4e380d`, all exit 0: tsc app, tsc spec, ng test (**211 / 2914**), lint, format:check, build (676.11 kB = base; calculadora 94.93 kB; no component-style warning); import grep empty |
| Audit #6 (T7 + F10) | **NOT PASS** (1 Medium, 3 Low) | audited `5810e58` | re-verified 211 / 2914, all gates exit 0, build 676.11 kB = base; 15 mutations: 12 red, 2 survived (L-1), 1 equivalent; browser 50 states × 2 themes | **M-1** card «Copiado» bottom-anchored to the `li`, so with 1 account + a floor warning it drew over the warning; **L-1** the disabled-account test could not tell 3 from 4 rows (mutations `multi.rows.length` and warnings over `multi.rows` survived); **L-2** comfortable invalid row 63 px, so 4 rows + invalid + copy failure scrolled (343); **L-3** (docs, ruled no-fix) the RFC does not attribute O5. Note for the owner: since warnings count, a 1–2 account layout can switch cards ↔ comfortable while the stop is typed |
| F11 audit #6 fixes | done — browser **PASS** | `1ad9126` | **211 / 2914** (L-1 reworked one this-run assertion, no count change) | M-1: top anchor `calc(108px - --space-3 - 1px - --text-lg*1.5)` = 65 px; L-2: comfortable invalid padding `0 --space-3` (min-height 56 kept); L-1: 2 enabled + 1 disabled → cards, plus a disabled TINY account → cards with 0 warnings; both surviving mutations now red. Re-measured 113 states × 2 themes (my harness + both auditor harnesses): 0 scroll, 0 overflow, 0 «Copiado»/warning overlap (1 account + floor + copied: «Copiado» y 151..181, warning 194..232). `lotaje-companion.css` 14 782 B. Orchestrator gates fresh at `1ad9126`, all exit 0: tsc app, tsc spec, ng test (**211 / 2914**), lint, format:check, build (676.11 kB = base; calculadora 94.95 kB); import grep empty |
| Audit #7 (F11) | **PASS** (0 findings) | audited `5c2ebfc` | re-verified 211 / 2914, all gates exit 0, build 676.11 kB = base, CSS 14 782 B; m7 and m13 now red (m9 equivalent); browser 57 states × 2 themes with an added overlap check (proven by a control run with the pre-F11 anchor): 0 problems; 40 states identical before/after F11, 10 changed exactly as intended | L-3 no-fix ruling stands. **T7 ready to push to PR #72** |

## Wave 1 notes

- **T1 deviations (all inert):** (1) the contract's import line became
  `import { deriveLots, type LotajeDerived, type LotajeState } from './sizing-view-model'` (runtime
  need); no declared type/constant/doc changed — verified by the orchestrator with
  `git diff --ignore-cr-at-eol 45003a2 HEAD -- accounts-model.ts` (only that line removed).
  (2) New exported alias `ExtraAccountPatch`. (3) `setPrimaryName`/`setPrimaryEnabled` return the
  same reference when unchanged.
- **T2 interpretation (inert):** an empty-string `primaryName` is kept; names are cut, not trimmed.
- **Line endings:** the implementers wrote CRLF, matching the repo's existing blobs
  (`sizing-view-model.ts` is CRLF in git); the orchestrator's scaffold was LF, so the raw diff of
  `accounts-model.ts` shows a whole-file rewrite. Use `--ignore-cr-at-eol` when reviewing it.
- **Plan detector correction:** shared rule 2's grep matches prose comments (`no \`state/*\``) in
  three files. The import-only form is the real detector:
  `grep -rnE "^import .*from '(@angular|@ngrx|[./]*(state|components|domain/chart)/)" emulador/src/app/lotaje/ --include=*.ts | grep -v '\.spec\.ts'` → empty.

## T3 notes

- Inert deviations reported: `hasContextChange(prev, next)` extracted from `transitionState`
  (same behaviour, shared with `transitionBoth`); include-toggle syncs in place (keeps checkbox
  focus); mode control uses its own classes (`lotaje-mode-toggle`/`lotaje-mode-option`) so
  pre-existing `.lotaje-method-option` queries stay unambiguous; 4th `mount` arg guarded as a
  non-null object with an `extras` array; footer count is `validEnabledCount`, omitted when none
  valid; multi-account `mount` renders once after wiring.
- TDD note (implementer's own): spec written before the implementation but not run red first;
  mutation checks were run instead (two mutations caught; one initially survived and the test was
  reordered to catch it).
- Build: exit 0, only warning `bundle initial exceeded maximum budget … total of 676.11 kB`. The
  calculadora page is a lazy chunk; Wave 2's ledger already records the initial bundle at ~670 kB
  (from 651.60 kB), so the CLAUDE.md "648 kB" figure is stale. Final audit must confirm
  pre-existence by building `origin/develop`. `calculadora-page.component.css` 19 903 B minified
  (untouched); `lotaje-cuentas.css` 4 657 B.
- Interim gap handed to T4: `companion-window.ts` mounts with 3 args → companion opens with
  `INITIAL_ACCOUNTS`; focus after removing an account in the companion is unmanaged
  (`addButton` is null there).

## T4 notes

- Inert: `Alt+N` reads the digit from `event.code` (`Digit1`…`Digit8`) first, then `event.key`
  (macOS rewrites `event.key` under Alt); returns null with Shift held (Alt+Shift+1 untested).
- **Requires attention (UX, owner-visible):** in COMPANION multi-account answer rows the
  «Copiado» word is visually clipped (still announced by the aria-live region); the visible
  success cue is the existing `--copied` accent on figure + glyph, to keep each row on one line.
  A copy FAILURE message still shows, on its own line. Product design §7.5 says «Copiado» appears
  beside the figure — this deviates in companion multi mode only (page and single-account
  companion unchanged). Surface to owner.
- Inert: a transient CRLF rewrite of `companion-window.ts` was reverted before commit; committed
  diff is minimal.
- Not provable in jsdom (browser check list): one-line rows at ~304 px incl. long names and
  7-digit figures; total line fit; failure line placement; `display: contents` on
  `.lotaje-answer-figure`; panel width `calc(100cqw - 2 * var(--space-3))` via `:has()`; 8 rows
  scroll without clipping the total; focus ring after remove; Alt+1…8 vs browser shortcuts in a
  real PiP window; real clipboard write from keydown.

## Final audit #1 (branch-auditor, `26632fd`) — NOT PASS

All gates re-run green by the auditor; test arithmetic verified per spec file; bundle 676.11 kB
proven PRE-EXISTING (base build identical initial chunks; RFC-022 strings only in the lazy
`calculadora-page-component` chunk, 47.28 → 66.54 kB). CLAUDE.md's "648 kB" is stale (owner doc
follow-up; protected file).

| ID | Sev | Finding | Disposition |
| :--- | :--- | :--- | :--- |
| H-1 | High | `Alt+N` indexed the Nth `.lotaje-copy-action`, so an honest-state row shifted later figures: `Alt+2` copied account 3's lots (reproduced) | F1-a: resolve ROW N, copy only its own figure |
| L-1 | Low | Companion multi rows hide «Copiado»; colour-only success cue | F1-c (O3): `check` glyph while copied; visible-word question surfaced to owner |
| L-2 | Low | Single-account companion `Alt+1` now copies the hero (was inert) — unrecorded | Recorded as intended: single-account `Alt+1` copies the only figure, `Alt+2…8` inert; RFC D.22.7 now says so (wording fixed after audit #2, L2-1) |
| L-3 | Low | Removing account 1 in shared mode drops the promoted extra's own % | Docs: RFC D.22.2 exception sentence (contract-frozen consequence of D.22.1) |
| L-4 | Low | Over-long stored ids (`/^a\d+$/`, `Number()` > 2^53) | **Ruled no-fix:** unreachable via product paths (ids grow by 1 per add); only hand-edited same-origin storage reaches it; damage is one in-session duplicate dropped on next load |

| ID | Orchestrator decision |
| :--- | :--- |
| O2 | `Enter` in an account's OWN input copies that account's figure (or nothing); shared fields keep "first visible figure". Same wrong-account class as H-1, surfaced by the auditor's owner note. RFC D.22.7 amended |
| O3 | Non-colour success cue in compact companion rows: `check` glyph while `--copied` (audit L-1 suggestion) |

## F1 notes (`5d4c7e7`)

- F1-a: `answerRowCopyAction(index)` resolves `.lotaje-answer-row[index]`, then THAT row's own
  `.lotaje-copy-action`; honest-state row → null → no copy, no `preventDefault`. Single-account:
  `Alt+1` = hero, other digits inert.
- F1-b (O2): `enterCopyAction(root, target)` — inside `.lotaje-account` (multi mode) it matches the
  answer row by `data-account-id`, else null; shared fields keep the first visible figure.
- F1-c (O3): companion multi rows carry `--copy` + `--check` glyphs (`aria-hidden`); CSS in
  `lotaje-cuentas.css` swaps them on `--copied`, scoped to `html[data-lotaje-companion]
  .lotaje-answer-row`. Visibility of the swap is browser-only (no layout engine).
- **This-run assertion changed (one):** `lotaje-view.accounts.spec.ts` «Enter in account inputs
  copies the first visible figure» → «…copies that account figure»; expected payloads
  `formatLots(2)` → `formatLots(0.5)` (Cuenta 2 = 50 000 @ 0.5 %). Required by O2; pre-run specs
  untouched.
- TDD: new spec `lotaje-view.copy-targeting.spec.ts` run red against the stashed implementation
  (8 of 15 red for the right reasons; 7 are guards that hold both ways).

## Final audit #2 (branch-auditor, `add4723`) — PASS

All gates re-run raw, exit 0 (tsc app, tsc spec, ng test 208 / 2824, lint, format:check, build).
H-1 independently reproduced closed (13 throwaway scenarios, deleted after). Builder predicate
and `answerRowCopyAction` share `isMultiAccount(currentAccounts)` and every write to it is
followed by `render()`. Mutation checks: Nth-action revert → 3 H-1 specs red; first-action Enter
revert → 5 red; always-multi branch → T4 single-account `Alt+1` spec red. CSS swap scoped to
companion rows; `lotaje-cuentas.css` 6 657 B minified; `calculadora-page.component.css` zero-diff.
Scope: protected paths, package files and pre-run specs (besides the audited IN-01/IN-10
amendment) zero-diff vs `origin/develop`.

| ID | Sev | Finding | Disposition |
| :--- | :--- | :--- | :--- |
| L2-1 | Low (docs) | Ledger L-2 cell said "inert"; code + RFC copy the only figure on `Alt+1` | Fixed in this ledger commit |

- **Owner-visible semantics:** `Alt+N` addresses row N of the ACTIVE accounts (disabled accounts
  render no row), not the account's position in the settings list. Matches D.22.7 «fila N de las
  cuentas activas»; the row shows the account name.
- **L-4 re-affirmed:** id duplicates (hand-edited storage only) would also make `Enter` match the
  first duplicate — same accepted risk; every id-keyed path already behaves this way.
- Browser-only: glyph swap in a real companion; real clipboard from `Alt+N`/`Enter`; `Alt+digit`
  vs browser/OS shortcuts.

## T5 notes (`33d4d11`)

- **This-run assertions changed (8, none removed; count corrected by audit #3 L-2, was "7"):**
  `accounts-model.spec.ts` default-name case
  now expects `Cuenta 5` (extras `[Cuenta 2, Cuenta 4]`: position 4 taken → 5; deliberate rule
  change); `lotaje-view.accounts.spec.ts` `totalLine` helper reads label + value; four total-text
  expectations `Riesgo total: $X en N cuenta(s)` → `Riesgo total · N cuenta(s) $X`; summary risk
  cell `hidden` false → true in page multi mode in TWO tests (`lotaje-view.accounts.spec.ts:243`
  and `:307`; + risk-USD cell hidden, + shared `#lotaje-risk` lives in the
  editor); `lotaje-view.copy-targeting.spec.ts` «page host renders no check glyph» selector
  `.lotaje-copy-glyph` → `.lotaje-copy-glyph--check` (page rows now carry a decorative copy glyph).
- **F2 changed one T5 (this-run) assertion** (missed in the ledger, audit #3 L-2):
  `lotaje-view.redesign-b.spec.ts:299` «extra accounts carry no per-field unit suffix»
  (`toBeNull()`) → «extra accounts build their unit suffixes» (`toEqual(['USD','%'])`) — the narrow
  editor needs the units (F2 defect «narrow editor loses the units»).
- Deviations (inert): visible «Riesgo común» `<label for="lotaje-risk">` besides the aria-label;
  status bar is built per structure and attached to the summary row (single mode has no extra DOM);
  TDD red step not run against missing implementation (spec written first, first run after).
- **Browser check (orchestrator, 800 px and 375 px):** rest state, editor open/close, `Escape`,
  shared ↔ per-account, position names (`Cuenta 5…8`), visible «Máximo 8 cuentas», auto-open +
  focus on add, actual risk per row, total once — all correct. Defects sent back as F2: toggle
  looks disabled (muted text + `--border`), total value 19 px off the risk column, status wraps
  at desktop and overlaps the toggle below 560 px, narrow editor loses the units.
- Copy shows «No se pudo copiar» in the orchestrator's tab: a trusted-click
  `navigator.clipboard.writeText` probe fails there too (`NotAllowedError`), so it is the tab's
  clipboard permission, not the code; the honest failure path rendered correctly.
- **F2 (`8c621fc`) browser re-check:** status on one line at desktop; toggle `--text` on
  `--border-strong`; every risk value's right edge = total value's right edge (501 px); below
  560 px the status takes the full row with no toggle overlap and the units are visible.
- **F3 (narrow editor row):** at a 327 px root the editor row fell back to the base card grid
  (`16px 80px 67px 88px`), so a 6-digit size showed as «100(». First fix (`3ca9ca6`) used
  `16px minmax(0,1fr) auto 28px`; the % field spans the `auto` track and its input's intrinsic
  width grew that track to 159 px, leaving the size input at 0 px — browser NOT PASS, sent back
  with a fixed track. Lesson: a spanning item that crosses no flexible track sizes `auto` tracks
  with its max-content width, and inputs have a ~150 px intrinsic width.
- **F3 (`5c76748`) browser re-check at a 327 px root:** grid `16px 119px 88px 28px`. Per-account:
  size input 70/70 (client/scroll) for «100000» and «200000», % 87/87, name 101 px, units
  visible. Shared: size spans to 202/202, common % 59/59. At 771 px the editor grid is still
  `18px 1fr 136px 88px 88px 28px`. Minified `lotaje-cuentas.css` 12 794 B.
- Out of scope, pre-existing: at 375 px the app top nav (`.user-menu`) overflows the viewport
  (document scrollWidth 702). Not RFC-022.

## Final audit #3 (branch-auditor, `ce869c9`) — NOT PASS

Gates re-run raw: tsc app 0, tsc spec 0, lint 0, format:check 0, build 0 (initial 676.11 kB =
base build; lazy calculadora chunk 47.28 kB at base → 77.03 kB; 40 JS files both, no vitest
string in `dist`), import grep empty. `ng test` 209 / 2857 with exit 1 in 4 of 4 runs, always
and only `workers/candles-writer.spec.ts` «25k rows» timing out at ~5 s; reproduced at `bea7fac`
and with all RFC-022 specs excluded, under a loaded machine (dev server running) — pre-existing,
not RFC-022. 13 mutation checks (H-1, O2, T3 reparenting, Escape scope, auto-open, risk cell,
persistence, remove focus, default names, companion class, open-state on rebuild, Escape focus,
status sync) all red. Companion DOM byte-identical to `add4723` in 5 scenarios; companion CSS
section byte-identical; `calculadora-page.component.css` zero-diff; protected/package files and
pre-run specs (besides IN-01/IN-10) zero-diff vs `origin/develop`.

| ID | Sev | Finding | Disposition |
| :--- | :--- | :--- | :--- |
| H-1 | High | Page answer-row tracks (`minmax(0,1fr) 6.5rem 9rem 5rem`) are outside any container query: below a ~417 px root the name column is 0 px, feedback and the honest message are clipped by `.lotaje-result { overflow:hidden }` — lots with no account names on a phone (RFC §8 «right figure, wrong row»). The T5 375 px check ran with a blank stop, so no rows rendered | F4-a: tracks move into `@container (min-width: 560px)`; narrow rows get their own two-line arrangement; browser re-check with a stop set |
| M-1 | Medium | `!restored` mount focus targets `#lotaje-balance`, which in page multi mode lives inside the editor that is `hidden` at mount → no-op in a real browser (jsdom accepts it) | F4-b + **O4**: page multi + `!restored` → asset trigger if the asset is missing, else the «Editar cuentas» toggle; reachable-focus spec (no `[hidden]` ancestor) |
| L-1 | Low | < 560 px the accounts bar is 12 px narrower than the asset cell (page `span 2` meets the one-column narrow grid → implicit 0 px column) | F4-c, page-scoped CSS |
| L-2 | Low (ledger) | Changed-assertion list incomplete (8 in T5, +1 inverted by F2) | Fixed in this ledger commit (T5 notes) |
| L-3 | Low (test realism) | Page-mode T3/F1 specs act on controls inside the hidden editor; two tests name CSS behaviour jsdom can't see | **No-fix** (§3.5, logic coverage valid), on condition F4-b adds the reachable-focus assertion |

| ID | Orchestrator decision |
| :--- | :--- |
| O4 | Page multi mode keeps the editor closed at mount (D.22.4); an unrestored context focuses the first VISIBLE control that leads to the missing piece: asset trigger if no asset, else the «Editar cuentas» toggle. Single-account page and companion unchanged |

- **Lesson:** a browser check is only as good as the state it runs in. T5's 375 px pass had no
  stop value, so the rows the defect lives in never rendered.
- `candles-writer` 25k timeout: no-fix in RFC-022 (pre-run spec, untouched file, pre-existing);
  follow-up outside the run = an explicit timeout on that test.

## F4 notes (`2f8f710`, `e1b842b`, `059b3d4`)

- **Browser check (orchestrator), 8 accounts per-account, stop distance 150 set, rows rendered:**
  - 327 px root: rows `144px 118px` (name · lots, then risk · feedback); every row's and the
    total's right edge = result body's right edge (325); names 144/144 (client/scroll); the
    honest-state row wraps in full; «No se pudo copiar — selecciona y copia» on its own full-width
    line below the risk (top 471 > risk bottom 467); «Copiado» (clipboard stubbed in-page for
    the check) on line 2 right, 207–325 vs risk 51–195 — no overlap.
  - 430 px root: names 247/247, all right edges = body right (428); summary grid one 378 px
    column, asset cell = accounts bar = 378 px (L-1 closed).
  - 857 px root: rows and total `400px 104px 144px 80px`; every risk right edge = total value
    right edge (767) — ≥ 560 px unchanged.
  - Cold start (M-1/O4): no asset → `BUTTON.lotaje-asset-trigger`; asset set + account 1 size
    blank → `BUTTON.lotaje-accounts-toggle`; both visible, no `[hidden]` ancestor.
- **This-run assertions changed:** none; F4-b adds 3 tests to `lotaje-view.redesign-b.spec.ts`
  (2 red against the old code, single-account guard green both ways).
- The owner's calculator storage was restored after the checks.

## Final audit #4 (branch-auditor, `07b1e8b`) — PASS

H-1, L-1 and M-1/O4 verified closed. Narrow grid placement proven collision-free for every row
variant (normal, honest, copied, copy-failed, floor warning, failure + floor). Companion DOM
md5-identical to `add4723` in 8 scenarios, companion CSS section md5-identical; single-account page
DOM identical to `bea7fac` in 7 scenarios except the intended «Agregar cuenta» section (D.22.8).
10-case mount-focus matrix pass. Mutations: revert to `balanceInput` → 2 F4 tests red; always
toggle → 1 red; drop the `bar !== null` guard → F4 single guard + 4 pre-run cold-start tests red.
Whole-branch invariants clean (protected/package files, pre-run specs except IN-01/IN-10, no
vitest in app code, no new dependency, 22 conventional commits, ledger hashes/counts match).

**`candles-writer` 25k timeout classified:** pre-existing, load-sensitive timing flake — not
deterministic (failed by 53 ms, then passed), passes alone in 1.98 s, branch touches nothing it
imports, reproduced at `bea7fac` in audit #3. CI has passed this unchanged spec on every recent
run. Follow-up outside RFC-022: explicit timeout on that one test (pre-run spec → not in this run).

| ID | Sev | Finding | Disposition |
| :--- | :--- | :--- | :--- |
| L4-1 | Low | Narrow `.lotaje-copy-feedback { text-align: right }` is dead (a later same-specificity rule sets `left`) | F5: delete the dead declaration (no visual change; browser check was taken with the effective `left`) |
| L4-2 | Low | `(max-width: 559px)` / `(min-width: 560px)` leave a fractional band (e.g. 559.09 px at zoom) where neither query matches | F5: `(width < 560px)` range syntax for every page pair in `lotaje-cuentas.css`; the page CSS's own 299/300 band is out of scope |
| L4-3 | Low (docs) | O4 lived only in the ledger; RFC said nothing about cold-start focus in multi mode | Fixed: D.22.4 amendment now states the O4 rule and the narrow two-line answer layout; §6's stale «648 kB» → 676.11 kB measured at base |

## T6 notes (`1c0bcef`, `29c3d18`)

**Implementation, as reported by the implementer and checked against the diff stat.**

- `lotaje-view.ts`:
  - companion header: a visually-hidden identity `h1`, `.lotaje-header-asset` (mark + ticker, or a muted «Sin activo»), ⚙, ×;
  - no asset trigger/menu, no method toggle, no context zone (`Refs.assetTrigger` / `assetMenu` / `methodOptions` are now nullable);
  - a carried `prices` method converts through `switchMethod` + `transitionState` before the DOM exists, so there is exactly one write;
  - `Alt+M` / `Alt+S` removed (inert, no `preventDefault`);
  - companion mount focus = the stop field;
  - the risk panel is a sibling of the zones (the zones get `hidden` while it is open);
  - `addOutsidePressHandler` now takes an `insideOf` getter.
- `accounts-view.ts`:
  - `renderCompanionRisk` (per-account / shared / single);
  - `buildCompanionAnswerRow`: the whole row is the button, «Copiar {lots} lotes de {name}», «Copiado» + check while `--copied`, the failure line under the row, an invalid row = muted name + reason, the floor warning on its own line, no total.
  - The page `buildAnswerRow` was edited (the risk span is now unconditional). The page DOM is proven by 3 baseline dumps from `ad4fc9f` (single / per-account / shared) in the new spec.
- «Valor aproximado…» was never in the companion: it is the page-only `lotaje-result-note`, and a pre-run spec pins its absence in the companion. Nothing changed.
- Commit trailers read «Claude Sonnet 5.5» (the implementer's own harness attribution); recorded, not rewritten.

**Pre-run spec assertions changed (§5 second exception).** Every one pins a removed companion behaviour.

- `companion-window.spec.ts`:
  - «mounts the companion with the live carried state»: `.lotaje-asset-trigger .lotaje-symbol-value` → `.lotaje-header-asset .lotaje-symbol-value`, and the trigger is null (asset selector);
  - «inherits the page account/risk»: `input[name="balance"]` '40000' → null (size editing);
  - «an account/risk edit inside the companion settings…»: the balance edit is removed and the riskPct edit kept (size editing).
- `lotaje-view.spec.ts`:
  - «renders no asset-specification trigger…»: the companion trigger is null, the page's is still non-null (asset selector);
  - `Alt+M` «converts distance to prices» → «Alt+M is inert in the companion» (Alt+M);
  - `Alt+M` «alternates… pick-not-flip» → «a Prices state arrives converted to Distancia…» (Alt+M + prices);
  - «Alt+A inert» and «ignores Ctrl/Meta»: `checkedMethod` 'distance' → null, with no entry field (method toggle / prices);
  - «Alt+S moves focus to the asset trigger» → «Alt+S is inert» (Alt+S);
  - IN-08 (asset trigger click ×2) → the trigger is null (asset selector);
  - «omits everything the compact composition drops»: header text 'US30', 0 method options, no entry/SL (asset selector + prices);
  - the settings tests (open / move focus / edit / Escape / outside press): the balance target → the riskPct input, and the panel has no balance input (size editing).
- `calculadora-page.component.spec.ts` and the format / parse-decimal / persistence / sizing-view-model specs: unchanged.

**This-run spec assertions changed.**

- `lotaje-view.redesign-b.spec.ts`: «companion is unchanged» → «companion keeps none of the page chrome».
- `lotaje-view.accounts.spec.ts`: 2 companion tests → risk-only settings, and typing the shared risk in the panel.
- `companion-window.accounts.spec.ts`: the carried extra balance is now read from lots (0.80), not from a balance field; the risk typed in the companion travels back.
- `lotaje-view.companion-accounts.spec.ts`: 4 «focus after removing» companion tests → one «no remove control» test; the page test is kept.
- `lotaje-view.copy-targeting.spec.ts`: the 6 O2 tests that type into size inputs now mount on the page host.

**Browser check (orchestrator), NOT PASS.**

- Method: the dev-server route needs auth (the pane had no session), so I used the dump-the-DOM recipe, upgraded. A temporary spec (not committed) mounted the real companion in 13 states. Each dump was rendered with the four real stylesheets inlined, in a real 320×340 `srcdoc` iframe (a true viewport, so container queries are live). Then I measured.
- Findings:
  - **F6-1 High:** the page's `@container lotaje (min-width: 300px)` two-column question grid still applies, so the stop input is **0 px** wide whenever there is no scrollbar.
  - **F6-2 High:** 8 accounts overflow by 48 px (`scrollHeight` 388; card-in-card chrome, 37 px header, 59.5 px question zone).
  - **F6-3 Medium:** the name column is 57.6 px; «The 5%ers 100k» truncates even with 3 accounts.
  - **F6-4 Medium:** `--copied` wraps the check glyph onto a second grid row (29 → 39 px).
  - **F6-5 Medium:** an empty stop shows MSG_NON_POSITIVE, which mentions «entrada»; mockup c3 has the stop hint instead.
  - **F6-6 Low:** invalid rows are centered.
  - **F6-7 Low:** the page's risk label is heading-sized in the shared/single settings.
  - **F6-8 Low (optional):** per-account settings with 8 accounts scroll (434 px; acceptable, «Listo» reachable).
- After F6 / F7 / F8 (`b423782`, `42f3892`, `f2967df`), the harness was re-measured each round (the implementer could not render). Final result: **PASS** in all 13 states, dark, plus 4 in light. See the Tasks rows F6–F8.
  - Lesson: across three rounds, the implementer's CSS-only fixes were wrong twice when judged by arithmetic: the inline empty live region (+21 px per row), and the grid rule aimed at the wrong parent. Only measurement caught them.
- Not verified: a real Document PiP / `window.open` companion window. The pane had no Supabase session (owner sign-in needed). The third stylesheet travels through the same `copyStylesheets` path; ViewEncapsulation.None injects it as a document `<style>`.
- Confirmed OK on the first pass:
  - the header;
  - no asset;
  - prices → distance (value 5, no toggle, focus on `#lotaje-distance`);
  - single «Cuenta 1»;
  - per-account settings with no horizontal overflow;
  - the failure line and floor warning placement.

## Final audit #5 (branch-auditor, `626005e`) — PASS

Gates fresh, all 0 (210 / 2900); build 676.11 kB = base, no component-style warning.

**Pre-run specs.** Only `companion-window.spec.ts` (3 hunks) and `lotaje-view.spec.ts` (12 hunks plus the earlier IN-01/IN-10) differ from `bea7fac`. Every hunk is companion-only, inside the §5 second-exception class, and listed in «T6 notes».

**The page is unchanged.**
- `calculadora-page.component.css` is byte-identical to the base.
- The dead `.lotaje-settings-panel .lotaje-accounts-section` rule is proven page-dead.
- The page-DOM baselines were re-run at `ad4fc9f` and pass.
- `companion-window.ts` is zero-diff `ad4fc9f..626005e`.

**Layout.** Re-measured independently in headless Edge, dark + light, 15 states, all with no overflow.

**Mutations.** 18 of 19 red.

**Not verified:** a real PiP / `window.open` window (no Supabase session in the pane).

| ID | Sev | Finding | Disposition |
| :--- | :--- | :--- | :--- |
| L5-1 | Low | F8's note/«Listo» placement was dead: the spanning `> *` rule (1,3,1) outranked (1,2,1), so they stacked; 1.5 px of headroom with 8 per-account accounts | F9 `9b76e24`: (1,4,1) selectors. Re-measured on one row; root bottom 316 / 340 |
| L5-2 | Low | m10 survived: no test pressed the page asset trigger while its menu is open (`insideOf` region) | F9 `81f312f`: page test; red under m10 |
| L5-3 | Low (docs) | RFC §7.1 and D.22.4 still said the companion doesn't change | Fixed in `9cc473c` |
| L5-4 | Low (UX) | Enter / `Alt+N` with ⚙ open copied silently (the answer zone is hidden) | Orchestrator default, option A (never write the clipboard without visible feedback). F9 `81f312f`: the keyboard copy closes the panel first, exactly as «Listo» does (focus ⚙, no write), then copies the same figure. The owner may veto in favour of «inert» |

## FINAL-AUDIT ATTENTION

- T7/F10:
  - `buildMultiAnswerBody`: `data-density` on the companion list only; the count adds the rows that render a floor warning (it must match the exact condition in `buildCompanionAnswerRow`);
  - the density block in `lotaje-companion.css`: specificity against the base copied, hover and `--copied + .lotaje-copy-feedback` rules; `compact` writes no rules; the page stylesheets have zero diff since `6a6e513`.

- T6:
  - `mount()`'s prices → distance conversion ordering (`transitionState` before the refs/DOM exist; exactly one write);
  - the `addOutsidePressHandler` `insideOf` signature (the settings panel AND the page asset menu);
  - `renderCompanionRisk` reparenting account 1's risk field (T3 reparent-before-clear);
  - `enterCopyAction`'s `closest('.lotaje-account, .lotaje-risk-row')` (O2);
  - the nullable `Refs` (`assetTrigger`, `assetMenu`, `methodOptions`);
  - the page `buildAnswerRow` edit;
  - `.lotaje-risk-usd` reused in the companion;
  - every pre-run spec edit above must stay inside the §5 second-exception class.
- Known gap: Enter in a per-account % input while the settings are open copies that account, but the answer zone is hidden, so «Copiado» is not visible.
- F6–F8:
  - `companionNotice()` in `lotaje-view.ts` (the empty-stop hint: companion only, the no-asset message wins, a typed `-5` / `0` keeps its honest message);
  - the new `lotaje-companion.css` and the third `styleUrls` entry in `calculadora-page.component.ts`;
  - the dead rule `.lotaje-settings-panel .lotaje-accounts-section` removed from `lotaje-cuentas.css` (it must truly be dead on the page);
  - every companion selector prefixed `#lotaje-mount` (the `[hidden]` rules must still win);
  - `:has()` and selector-list `:not()` (modern Chromium only; Document PiP is Chromium anyway);
  - the settings grid depends on `#lotaje-risk-settings > .lotaje-accounts-section`;
  - `.lotaje-distance-control { display: contents }` + `order`: focus order = visual order.
- Follow-up outside T6: dead companion rules in `calculadora-page.component.css` (`.lotaje-settings*`, method-option / asset-trigger companion rules).

- T4 `onRootKeyDown` companion Alt branch + `answerShortcutIndex`: ordering vs Alt+M/Alt+S;
  `preventDefault` only when an enabled action exists; selector scoped to `refs.answerContainer`.
- T4 `onAccountRemove` / `focusAfterCompanionRemove`: index read BEFORE the rebuild; page path
  unchanged (early return on `addButton`); primary-removal path also flows through it.
- T4 `companion-window.ts`: exactly two `getMountedAccounts()` reads, each beside an existing
  `getMountedState()` read, passed as `mount`'s 4th argument on both legs.

- T3 reparenting: `buildAccountsStructure` (`lotaje-view.ts`) + `renderAccountsSection`
  (`accounts-view.ts`) — account 1's field wrappers must return to their summary cells before the
  section is cleared, or `#lotaje-balance`/`#lotaje-risk` and their listeners die.
- T3 rebuild-vs-sync: `accountsStructureKey` (`'single'` | `riskMode|ids`) and `render()`; manual
  focus restoration after add/remove/mode switch; `.lotaje-summary-cell[hidden]{display:none}`.
- T3 copy feedback: `clearCurrentCopyFeedback` now clears ALL rows (also runs on the single path).
- T3 persistence choke points: `transitionAccounts`, `transitionBoth`, `mount` arity rule.
- T3 owner-authorized spec amendment: `lotaje-view.spec.ts` IN-01/IN-10, exactly 4 changed lines +
  1 import (`git show --ignore-cr-at-eol 91354ce -- emulador/src/app/lotaje/lotaje-view.spec.ts`).

- `accounts-model.ts` `deriveAccounts` — the only arithmetic in the run (sums over valid enabled rows).
- `accounts-model.ts` `removePrimaryAccount` — promotion semantics (per-account vs shared %, `primaryEnabled` when no extras remain) and `updateExtraAccount` (name cut after the patch spread).
- `accounts-persistence.ts` `guardExtras` — the cap counts only VALID entries (junk never consumes slots); `primaryEnabled` read after extras are guarded; degrade paths return the shared `INITIAL_ACCOUNTS` reference.
