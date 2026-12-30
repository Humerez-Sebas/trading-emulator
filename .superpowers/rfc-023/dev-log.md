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
| 2026-12-18 | **Owner-authorized spec amendment (RFC §5):** re-capture the three whole-page DOM baselines of `lotaje-view.companion-c.spec.ts` (`PAGE_SINGLE`, `PAGE_PER_ACCOUNT`, `PAGE_SHARED`) with the RFC-023 controls — «Sí, retómalas». Every changed line must be a D.23.6 control and is listed in this ledger; no other pre-existing assertion may change |
| 2026-12-18 | **Second owner-authorized spec amendment (STOP escalation from T3):** three assertions of `lotaje-view.redesign-b.spec.ts` that pin what D.23.6 replaces — (1) per-account head `toContain('Riesgo · %')` → caption «Riesgo» without «%» (keep `Riesgo · $`); (2) shared common field `.lotaje-field-suffix` «%» → the «Unidad del riesgo» control with «%» checked; (3) extra row suffixes `['USD','%']` → `['USD']` + «Unidad del riesgo de Cuenta 2» with «%» checked — «Sí, cámbialas». No other assertion in that file may change |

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
  RFC §5 exception, **authorized by the owner on 2026-12-18** (see Owner decisions).
- Contract scaffold (types only, zero behaviour): `brokers.ts` (new), `sizing-view-model.ts`
  (`RiskUnit`, `AccountSizing`, `DEFAULT_ACCOUNT_SIZING`), `accounts-model.ts` (optional fields).
  Same inert deviation as RFC-022 W0: the orchestrator authors declarations only.

## Tasks

| Task | Status | Commit(s) | Tests (files / tests) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| W0 kernel bump | done | `1f7c72c` | 211 / 2919 | — |
| W0 contract + docs | done | `6dd09ae` | 211 / 2919 | — |
| T1 derivation + model | done | `39e6307` | 213 / 2955 (+2 files, +36) | 3 inert deviations, below |
| T2 persistence | done | `ca7b87f` | **214 / 2962** (+1 file, +7) | 1 inert deviation, below; `persistence.ts` zero-diff |
| T3 page | done | `1b23afd` | **215 / 2988** (+1 file, +26) | first dispatch STOPPED on 3 redesign-b assertions → second owner authorization; both §5 amendments in this commit; see below |
| T4 companion | done | `4883ded` | **216 / 2998** (+1 file, +10) | no STOP; pre-existing specs zero-diff |
| Final audit | pending | | | |

## Wave 1 — T1 + T2 (one implementer dispatch)

- Implementer committed `9558da0` (T1) and `ec233cc` (T2); no STOP, no pre-existing spec touched.
- **Orchestrator re-ran every gate on `ec233cc`:** tsc app 0, tsc spec 0, lint 0, format:check 0,
  ng test **214 / 2962**. Scope scan: only the plan's files; pre-existing specs zero-diff
  (`git diff 1f7c72c..HEAD -- '*.spec.ts'` lists only new `*.rfc023.spec.ts`); `persistence.ts`
  zero-diff; broker-id literals outside specs only in `brokers.ts`; no `@angular` / `@ngrx` /
  `state/` / `domain/chart` import under `lotaje/`.
- **Orchestrator fix (O6):** the implementer converted two LF files to CRLF
  (`sizing-view-model.ts`, `accounts-persistence.ts`; `accounts-model.ts` was already CRLF on
  `develop` and stays so), which made 610 + 284 lines read as changed. The unpushed T1/T2
  commits were rewritten with `git rebase 6dd09ae --exec` to restore LF in exactly those two
  files: T1 `9558da0` → `39e6307`, T2 `ec233cc` → `ca7b87f`. Net branch diff 1246/417 →
  853/24 lines. **Gates re-run on `ca7b87f`: tsc app 0, tsc spec 0, lint 0, format:check 0, ng test
  214 / 2962.** Later briefs require preserving each file's
  existing line endings.
- Deviations (all inert, from the report, checked against the diff):
  1. `LotajeDerived.broker` is the broker APPLIED (`null` without a symbol). The account's
     declared broker is `AccountRow.broker` / `primarySizing` / `extraSizing`.
  2. Fail closed: `contractSize` falls back to the registry value while `lots` is 0 and
     `invalidReason` is `msgNoBrokerData`, which takes precedence over the other reasons.
  3. `brokers.ts` header reworded to describe its helpers.
  4. Saving an explicit non-canonical `riskUnit: 'pct'` or `riskUsdText: ''` writes it and load
     drops it; the model operations never produce that state (canonical-absence rule).
- FINAL-AUDIT ATTENTION: `withOptional` in `accounts-model.ts` (the one add/delete point for
  optional keys); in `deriveLots` the broker-minimum raise and the fail-closed `lots = 0` run
  before `actualRiskUsd`; `updateExtraAccount` destructures the new patch keys so `null` never
  lands on an extra.

## Wave 2 — T3 page

- First dispatch STOPPED (correctly) on three pre-existing `lotaje-view.redesign-b.spec.ts`
  assertions that pin the «%» suffix / «Riesgo · %» caption D.23.6 replaces; my §5 sweep had
  missed them. Owner authorized the three amendments («Sí, cámbialas», RFC §5 second exception,
  `231020c`); the same implementer applied exactly them and committed `1b23afd`.
- **Orchestrator review of `1b23afd`:** scope = `accounts-view.ts`, `lotaje-view.ts`,
  `lotaje-cuentas.css`, new `lotaje-view.rfc023.spec.ts`, and the two authorized spec files;
  LF endings kept; `persistence.ts`, `sizing-view-model.ts`, `accounts-model.ts`,
  `accounts-persistence.ts`, `brokers.ts`, `calculadora-page.component.css`, `package.json`
  zero-diff; broker-id literals only in `brokers.ts`; no forbidden imports.
- **Baseline re-capture (authorized), every changed line classified:** PAGE_SINGLE +14/−1 (broker
  cell: label, field, select, 6 options, hidden symbol span; «%» suffix → unit radiogroup + 2
  options); PAGE_PER_ACCOUNT +27/−3 [corrected by audit #1, L-3] (hidden broker cell; head «Broker»; «Riesgo · %» → «Riesgo»;
  account 1 and account 2 broker fields + selects + options; both «%» suffixes → unit
  radiogroups); PAGE_SHARED +23/−1 [corrected by audit #1, L-3] (hidden broker cell; common «%» → unit radiogroup; head
  «Broker»; both accounts' broker fields). Plus a 2-line comment noting the re-capture. No other
  difference (orchestrator read every changed line).
- **redesign-b diff** = exactly the three authorized assertions (17 lines).
- Gates on `1b23afd`: tsc app 0, tsc spec 0, lint 0, format:check 0, build 0 (initial 681.21 kB,
  identical to `c23f774`; [WRONG, corrected by audit #1 M-2: the +5.10 kB over 676.11 is RFC-023 code making the kernel broker map live in the shared initial chunk, see O8]; no component-style
  warning). ng test **2987 / 2988**: the single failure is `workers/candles-writer.spec.ts` «25k
  rows @ 10k» (5000 ms timeout) — see O7.
- **O7 — the candles-writer timeout is machine load, not T3.** Investigation: the test passes alone
  (9/9) and paired with the new spec (2216 ms); at T3 without the new spec it still times out
  (5028 ms); and **pre-T3 code (`231020c`) in the same checkout now also times out (5027 ms)**,
  after passing 3/3 earlier in the run. Cause found: a game started at 14:35 (≈5 GB RAM, CPU at
  69%) competes with the 15 vitest workers; the test inserts 25 000 rows into fake-indexeddb under
  a fixed 5 s timeout. No code change; the pre-existing spec is not touched (STOP rule). The final
  green full run must be taken on an unloaded machine (or CI).
- Deviations (inert): unit options carry `aria-label` «Porcentaje» / «Dólares»; account 1's input
  value is synced in `render()` by `syncPrimaryAccountControls`, which also sets the companion's
  static suffix to «$»/«%» (overlap with T4, no effect with defaults).
- Requires attention → T4: the companion's per-account risk lines (`renderCompanionRisk`,
  `syncRiskRow`) still read `effectiveRiskPctText` with a static «%»; a $ extra would show the %
  text while `onRisk` writes the $ text.
- Not verifiable in jsdom (no layout): the 6/7-column editor grid, the 5-track single-mode summary
  row, the unit toggle width in narrow rows → Wave 4 browser check.
- FINAL-AUDIT ATTENTION: `syncPrimaryAccountControls` and `onRiskPctInput` (routes typing to the
  % text in `LotajeState` or the $ text in `AccountsState`); `buildAccountsStructure` reparenting
  (`insertBefore(brokerField, brokerSymbol)`); `buildRiskUnitControl` keydown; `buildAccountRow` /
  `syncAccountRow`; the editor grid in `lotaje-cuentas.css`.

## Wave 3 — T4 companion

- Implementer committed `4883ded` (`accounts-view.ts` +30/−9, companion paths only; new
  `lotaje-view.companion-rfc023.spec.ts`, 10 tests). `lotaje-view.ts` and the companion CSS needed
  no change: account 1's / the common line already followed `primaryRiskUnit` through T3's
  `syncPrimaryAccountControls`; only the per-account EXTRA lines read the % text with a literal «%».
  Fixed with `riskUnitSuffix(row)` + `riskText(row)` and a `riskSuffix` ref synced in place.
- Implementer's red/green check: with the fix stashed exactly the two extra-line tests fail.
- **Orchestrator scan of `4883ded`:** two files; LF; no pre-existing spec changed since `1b23afd`;
  broker-id literals only in `brokers.ts`.
- Gates reported: tsc app 0, tsc spec 0, lint 0, format:check 0, build 0 (681.21 kB, no new
  warning); ng test 2997 / 2998, the single failure again `candles-writer` «25k rows» (O7; the file
  passes alone 9/9). Machine still under load at the time (CPU 80%, the game open).

## Wave 4 — final audit #1 (NOT PASS)

- Auditor (branch-auditor) on `7ae4eb5`. Interrupted once by an API rate limit, resumed with its
  state intact. Gates it ran itself: tsc app 0, tsc spec 0, lint 0, format:check 0, build 0
  (initial 681.21 kB), **ng test 216 / 2998 all green on the unloaded machine** (exit 0). Under
  the earlier load HEAD failed 3/3 and pre-RFC `1f7c72c` 2/3 on the same candles-writer test, which
  confirms O7 (load-sensitive, pre-existing).
- Verdict **NOT PASS**: 1 High, 2 Medium, 5 Low. Model, persistence, keyboard, copy and companion
  logic all checked correct line by line; the owner's §7.2 cases are pinned with exact values.
  - **H-1** single-account page, 560 ≤ container < ~800 px: the 5-track summary row
    (`lotaje-cuentas.css:690-694`) plus the 2×26 px unit toggle squeeze `#lotaje-risk` to 0–45 px
    (base 51–128), the balance shows «1000» for 10000, the broker select «Exnes». Measured in headless
    Edge with the real DOM + stylesheets; orchestrator confirmed on the auditor's screenshot.
  - **M-1** per-account editor at C ≤ 720: fixed 9rem broker + 9rem risk tracks overflow the editor by
    18–138 px, the page scrolls sideways at C ≤ 600, the name input is 0 px. Confirmed on screenshot.
  - **M-2** initial bundle +5.10 kB is RFC-023 code, NOT the kernel bump (my T3 ledger line and the
    auditor brief were wrong): `1f7c72c` (kernel 1.5.0, pre-RFC code) builds 676.11 kB. Cause, confirmed
    by the orchestrator: the eager `state/trading/trading.models.ts` re-exports from the kernel, so the
    kernel's shared chunk is initial, and T1's `brokerSpec`/`toBrokerSymbol`/`isBrokerId` make the
    symbol-map data live in that chunk (1.44 → 6.54 kB). See O8.
  - **L-1** invalid UTF-8 bytes in a comment at `accounts-view.ts:125` and U+FFFD in two test names of
    `lotaje-view.companion-rfc023.spec.ts` (T4) — fix.
  - **L-2** RFC-023 §3 misses RFC-022 D.22.1 and D.22.4; RFC-022 lacks «Enmendado por RFC-023» notes at
    §2 option C, §3 row 2 and §7.1 — fix (docs).
  - **L-3** ledger baseline counts wrong: PAGE_PER_ACCOUNT is +27/−3, PAGE_SHARED +23/−1 — fix.
  - **L-4** stale comments (`lotaje-view.ts` row-0 comment; Wave 0 scaffold notes) — fix with L-1.
  - **L-5** initial focus ignores $ risk (`restored` requires `riskPct > 0`) — fix, cheap and unit-aware.
- **O8 — the +5.10 kB initial growth is accepted, measured, not explained away.** The only ways to keep
  the broker map out of the initial chunk are a kernel subpath export (a kernel release and publish,
  owner-gated) or restructuring the eager trading import; both cost far more than the growth
  (+0.71 kB transferred). The initial budget warning existed before; the new figure is 681.21 kB.
  Vetoable by the owner in the PR summary.

## Wave 4 — fix wave after audit #1

- Orchestrator (docs, `a23495e`): M-2 attribution corrected in the T3 record and RFC §6 (O8
  acceptance written into §6); L-2 RFC-022 annotated at §2 option C, §3 row 2, D.22.1, D.22.4 and §7
  point 1, RFC-023 header + §3 gain D.22.1 / D.22.4; L-3 counts corrected.
- Implementer: `ad8cee5` (H-1, M-1 — `lotaje-cuentas.css` only, +55/−5, minified 14 617 B of 20 000)
  and `09362ac` (L-1 characters, L-4 comments, L-5 unit-aware `restored` + new
  `lotaje-view.rfc023-fixes.spec.ts`, 4 tests; the $-with-empty-size test failed before the fix).
  - Single account, container ≥ 560: a 6-track grid in two rows (asset · broker · size / risk ·
    risk in USD). `#lotaje-risk` 224–432 px (base 51–128, HEAD 0–45); «100000», «FundedNext»,
    «1000.00» all fit.
  - Accounts editor: the stacked row layout now runs up to 839 px; one line per account from 840.
    Name input ≥ 132 px everywhere ≥ 560 (HEAD 0 at ≤ 720); no child past the editor, no page
    horizontal scroll; companion geometry identical to HEAD (70 + 50 rects compared).
  - Measured in headless Edge with the real DOM + stylesheets at 14 widths; screenshots in the
    scratchpad `layout\fix\`; orchestrator viewed single and per-account at C=640.
  - Reported, not fixed: below 560 the per-account $ risk input is 44 px («1000.00» clips; «500»
    fits) and single-account $ at C=320 is 40 px. **My brief said «no regression versus HEAD» below
    560 — it should have said versus BASE `1f7c72c`;** the in-field unit toggle is new in RFC-023, so
    audit #2 must judge these against base.
- Orchestrator gates on `09362ac` (raw): tsc app 0, tsc spec 0, lint 0, format:check 0, ng test 0
  (**217 / 3002**), build 0 (initial 681.21 kB, only the known budget warning). Scope: no file
  existing at `1f7c72c` among the changed specs; the companion-rfc023 spec diff is the two test
  names only (’ and «»); `calculadora-page.component.css`, `lotaje-companion.css`, the page
  baselines and `persistence.ts` zero-diff; `accounts-model.ts` stays CRLF.

## Wave 4 — final audit #2 (PASS with three Lows to resolve)

- Auditor on `f358672`: tsc app 0, tsc spec 0, ng test 0 (**217 / 3002**, CPU 17%, candles-writer
  passed), lint 0, format:check 0, build 0 (initial 681.21 kB vs base 676.11; no vitest in dist);
  `lotaje-cuentas.css` 14 617 B. All audit #1 findings verified fixed with its own headless-Edge
  measurements (real `mount()` DOM with real $ state, Inter loaded); L-5's new test fails on
  `7ae4eb5`'s view and passes at HEAD. O8 judged properly recorded. Verdict **PASS**, with three
  Lows on production paths that must be resolved before merge:
  - **L-1** stacked editor rows (< 840): broker on grid row 3 but before size/risk in the DOM, so the
    tab order jumps down and back up; the remove × on row 1 is last in tab order (on base this
    already happened below 560 — the RFC-022 narrow pattern — and `ad8cee5` extended it to 560–839).
  - **L-2** RFC-023's in-field %/$ toggle takes ~43 px: per-account risk input below 560 drops from
    87 px (base) to 44 px, the single page at C=320 from 83 to 40, the companion $ line is 43 px —
    «1000.00» shows as «1000.0». The full amount is always visible beside the field.
  - **L-3** RFC-022 §3 row 3 lacked the RFC-023 pointer — **fixed by the orchestrator in this commit**
    (cell annotated; RFC-023 «Modifica» now says §3 filas 2 y 3).
- **O9 — the remove × stays at the top right of a stacked account card** (row 1, last in tab order),
  the RFC-022 narrow-layout pattern, now used up to 839 px. A destructive control placed last in
  the tab sequence is deliberate; only the broker/size/risk order is corrected (L-1). Vetoable by
  the owner.
- Audit #2 observations, no action: «Broker» caption right-aligned over a left-aligned select from
  840 (cosmetic); CLAUDE.md's 651.60 kB bundle figure is stale on develop already (676.11) —
  pre-existing, owner item.

## Wave 4 — audit #2 Lows resolved

- Implementer `2c5aab7` (CSS only: `lotaje-cuentas.css` +27/−6 → 14 951 B minified;
  `lotaje-companion.css` +5/−2 → 14 782 B; `calculadora-page.component.css` and every spec zero-diff).
  - **L-1:** below 840 the stacked account row is name / broker / size + risk, so visual order =
    DOM order (focus order measured at 320, 400, 559, 560, 640, 720, 839 for primary, a1, a2 in
    per-account and shared); the remove × stays on row 1 (O9).
  - **L-2:** «1000.00» fits every $ risk input: per-account rows below 560 go from 44 to 56 px
    (risk track 6.25rem), the single page below 400 puts size and risk on their own rows (40 → 180
    px at C=320), the companion risk-settings field 84/90 → 96 px (input 43/49 → 55 px; the name
    column in the 320 px window 132 → 120 px; 8 accounts still fit, 315 of 340 px, no scrollbar).
  - Non-regression measured at the 14 widths: geometry from 560 to 872 identical to `ac1b54d`; the
    companion's default closed state identical; open state differs only in the risk-settings field.
  - Accepted trade-off (orchestrator): at C=320 per-account, names lose 12 px (94 → 82), so «Audacity
    50k» clips by 4 px; longer names already clipped on base. A 320 px container is a phone held
    upright; the risk amount is the figure that sizes the trade, the name is identity. Shared rows
    unchanged.
- Orchestrator: viewed the companion (8 accounts in $) and per-account C=400 screenshots; scope
  two CSS files, LF; gates on `2c5aab7` raw — tsc app 0, tsc spec 0, lint 0, format:check 0,
  ng test 0 (**217 / 3002**), build 0 (initial 681.21 kB, only the known budget warning).
  Audit #2 required only a check of this small diff (its words); done here.

## Design pass on the broker selector and the risk unit (owner request, 2026-12-19)

- Owner asked for a `ui-ux-pro-max` pass on how brokers are chosen and how % ↔ $ is switched, with
  options to review next to the current state and comment on. The skill was updated by the owner
  from v2.5.0 to v2.15.0 first; the first design agent (on 2.5.0, no output yet) was stopped and
  re-run on 2.15.0.
- Mockups (current state «Actual» first, then A/B/C, same width and data, real DOM + real CSS minus
  the Inter @import): `.superpowers/rfc-023/mockups/broker-propuestas.html` and
  `unidad-riesgo-propuestas.html` (+ PNG renders), also created as private claude.ai artifacts for
  the owner's comments.
- Designer's recommendations (NOT decided — owner to choose):
  - **Broker B** — option A's layout polish (Solo CSS) + a broker sheet «US30 · contrato 10» next to
    each select and in each answer row (Cambia el DOM: page baselines + two rfc023 assertions).
    A alone is the no-DOM fallback; C (custom listbox) amends D.23.7.
  - **Unidad A** — one segmented track with a filled pill, +11 px for the number, selected label in
    `--text` (Solo CSS, `:has()` keeps the companion untouched). B (native select suffix) and C (32 px
    segmented outside the field) change the DOM and re-break owner-amended assertions.
- Pre-existing issues the designer found (not fixed, owner to triage): selected unit text
  `--accent` on `--accent-subtle` 3.66:1 (and «Modo de riesgo» 3.22:1) < 4.5:1; `--text-muted` on
  `--surface-2` 4.21:1; risk % has no upper bound (500 typed as % meant as $); names clipped at
  320 px; with one account in $, «Riesgo en USD» repeats the typed amount.

### Owner decisions on the design pass (2026-12-19)

- **Unidad A chosen** («coincido con la opción A … que sea como un interruptor»): one segmented
  track with a filled pill, selected label in `--text`, `:has()` keeps the companion untouched
  (Solo CSS). Not implemented yet — it goes in one wave with the broker / active-account choice,
  so the page baselines and the audit run once.
- Owner wants the **broker selector** and the **active-account selection** (today a native
  `<select>` and a checkbox per row) to look better, researched against current best practice.
  Research runs in the owner's Claude Duet; its findings feed a second mockup round (with Unidad A
  baked in, «Actual» still first). Context for that round: no switch primitive exists in
  `DESIGN_SYSTEM.md` / `ui-primitives.css`; `MAX_ACCOUNTS = 8`; 5 brokers + «Sin broker».
