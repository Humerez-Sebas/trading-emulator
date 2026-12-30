# RFC-023 implementation plan — broker per account and USD risk

- **RFC (authority on WHAT):** `docs/architecture/rfcs/023-broker-por-cuenta-y-riesgo-usd.md` (D.23.1–D.23.8, §5)
- **Ledger:** `.superpowers/rfc-023/dev-log.md`
- **Branch:** `feature/rfc-023-broker-y-riesgo-usd` from `origin/develop` @ `35b91e4`
- **Kernel:** `@humerez-sebas/sizing-kernel` 1.5.0 (bumped in `1f7c72c`; contract pins in
  `emulador/src/app/state/trading/sizing-kernel.contract.spec.ts`)
- **Baseline:** 211 files / 2919 tests after the bump.

All app code is under `emulador/src/app/lotaje/` and stays framework-free (no Angular, no NgRx,
no `state/*`, no `domain/chart`). Gates per task, from `emulador/`, raw, no pipes:
`npx tsc -p tsconfig.app.json --noEmit`, `npx tsc -p tsconfig.spec.json --noEmit`,
`npx ng test --watch=false` (NEVER bare `npx vitest run`), `npm run lint`, `npm run format:check`.
`npm ci` needs `NPM_GITHUB_TOKEN`; `node_modules` is already installed with kernel 1.5.0, so no
task installs anything.

## STOP rule (every task)

Pre-existing specs are authority (PHILOSOPHY §5.7). A pre-existing spec is any `*.spec.ts` that
exists at `1f7c72c`. If one fails, do NOT edit it: stop, and report the spec, the assertion and
why. The single anticipated exception (RFC §5: the three page-DOM baselines in
`lotaje-view.companion-c.spec.ts`) is T3's, and only if the ledger records the owner's
authorization. New assertions go in NEW spec files named `*.rfc023.spec.ts` (or new `describe`
blocks appended to a file this run created).

## Wave 0 — orchestrator (done)

Contract scaffold, zero runtime behaviour:
- `lotaje/brokers.ts`: `CalculatorBrokerId`, `CalculatorBroker`, `CALCULATOR_BROKERS`, `NO_BROKER_LABEL`.
- `lotaje/sizing-view-model.ts`: `RiskUnit`, `AccountSizing`, `DEFAULT_ACCOUNT_SIZING`.
- `lotaje/accounts-model.ts`: OPTIONAL `broker` / `riskUnit` / `riskUsdText` on `ExtraAccount`;
  OPTIONAL `primaryBroker` / `primaryRiskUnit` / `primaryRiskUsdText` on `AccountsState`.

**Canonical-absence rule (all tasks):** a new optional field is ABSENT when it holds its default
(«Sin broker» = absent, `'pct'` = absent, `''` = absent). Operations that set a field back to its
default REMOVE the property rather than writing `undefined`/`null`/`'pct'`/`''`. This is what
keeps every pre-RFC-023 object, fixture and stored payload equal (`toEqual`) to itself.

## Wave 1 — T1 derivation + model, T2 persistence (one implementer, two commits)

### T1 — `deriveLots(state, account?)` and the accounts model

**Files:** `lotaje/brokers.ts`, `lotaje/sizing-view-model.ts`, `lotaje/accounts-model.ts`, and
NEW specs `lotaje/sizing-view-model.rfc023.spec.ts`, `lotaje/accounts-model.rfc023.spec.ts`.

`brokers.ts` adds:
- `isCalculatorBrokerId(value: unknown): value is CalculatorBrokerId`: true only for an id in
  `CALCULATOR_BROKERS` that the kernel also knows (`isBrokerId`).
- `calculatorBrokerLabel(id: CalculatorBrokerId): string`.

`sizing-view-model.ts`:
- `deriveLots(state: LotajeState, account: AccountSizing = DEFAULT_ACCOUNT_SIZING)`.
  `LotajeDerived` gains:
  - `broker: CalculatorBrokerId | null`;
  - `brokerSymbol: string | null`: `toBrokerSymbol(broker, canonical)`, or `null` without a
    broker or a symbol;
  - `volumeMin: number`: 0.01 without a broker;
  - `riskUnit: RiskUnit`.
- **Default sizing ⇒ every pre-existing field is identical to today** for every state (write a
  test that compares all the pre-existing fields for a table of states in both methods).
- **Broker + non-empty symbol:** `spec = brokerSpec(broker, symbol)`.
  - If `spec` is `null`, fail closed: `invalidReason = msgNoBrokerData(label, CANONICAL)`, i.e.
    `` `${label} no tiene datos de ${CANONICAL}.` `` with `CANONICAL = resolveAsset(symbol).symbol`,
    and `lots = 0`. Export `msgNoBrokerData`.
  - Else `contractSize = spec.contractSize` and `volumeMin = spec.volumeMin`.
  - Unit and pip size stay from `resolveAsset` (the question is shared).
  - **Empty symbol: the broker is ignored entirely**: today's derivation, `brokerSymbol` `null`,
    `volumeMin` 0.01.
- **USD risk** (`riskUnit === 'usd'`):
  - `requestedRiskUsd = parseDecimal(riskUsdText)`;
  - `lots = requestedRiskUsd > 0 ? lotsForRiskDistance(requestedRiskUsd, distance, contractSize) : 0`
    in BOTH methods (`distance` is already `priceDistance(entry, sl)` in prices);
  - validity: `distance === 0` → `MSG_SL_EQUALS_ENTRY`; else `!(requestedRiskUsd > 0) ||
    !positiveQuestion` → `MSG_NON_POSITIVE`. **The balance is not required** in USD.
- **Broker minimum (D.23.4):** after the kernel's lots, if a spec is present and
  `0 < lots < spec.volumeMin`, then `lots = spec.volumeMin`. `actualRiskUsd` is still
  `riskForLots(lots, distance, 0, contractSize)`. The min-lot warning cause becomes
  `` `El mínimo de ${volumeMin.toFixed(2)} lotes` `` with `atFloor = lots === volumeMin &&
  actual > requested`. Without a broker the string is byte-identical to today's.
- `switchMethod` is unchanged.

`accounts-model.ts`:
- `primarySizing(a: AccountsState): AccountSizing` and `extraSizing(e: ExtraAccount): AccountSizing`,
  which map absence to the defaults.
- `deriveAccounts`:
  - account 1 → `deriveLots(state, primarySizing(a))`;
  - each extra:
    - broker from the extra, always;
    - risk in `shared` mode = the common field: `state.riskPctText` + account 1's unit and $;
    - risk in `per-account` mode = its own.
  - `AccountRow` gains `effectiveRiskUnit: RiskUnit`, `effectiveRiskUsdText: string` and
    `broker: CalculatorBrokerId | null`.
- New operations, each returning the SAME reference when nothing changes, and each obeying the
  canonical-absence rule: `setPrimaryBroker(a, CalculatorBrokerId | null)`,
  `setPrimaryRiskUnit(a, RiskUnit)` and `setPrimaryRiskUsdText(a, string)`.
  `ExtraAccountPatch` gains `broker` (`CalculatorBrokerId | null`), `riskUnit` and
  `riskUsdText`, with the same rule.
- `addAccount`: the new extra also inherits account 1's unit and $ text (only when not default);
  no broker.
- `removePrimaryAccount`:
  - the promoted extra's broker becomes `primaryBroker`;
  - in `per-account` mode its unit and $ become account 1's;
  - in `shared` mode account 1's unit and $ stay, because they are the common field (mirrors
    D.22.2).
- `setRiskMode` never touches any unit or text.

**Tests first.** These are the owner's cases from RFC §7.2, through `deriveLots` and, for the
multi rows, through `deriveAccounts`:

| Case | Expected |
| :--- | :--- |
| Exness US30, 1 % of 10 000, 178.9 pts | 0.56 |
| FundedNext US30, same | 0.06 |
| Exness US30, USD 1000, 50 pts | 20.00 |
| Prices 48446.7 / 48346.1 at 1 % of 503 000 (no broker and Exness) | 50 lots, actual $5 030.00 |
| Prices 48446.7 / 48346.1, USD 5030 | 50.00 |
| Exness US30, USD 5, 178.9 pts | lots 0.05; warning `El mínimo de 0.05 lotes arriesga $8.95, por encima de los $5.00 solicitados.` |
| Exness SP500, below 0.14 | 0.14 and its warning |
| Exness EURUSD | `Exness no tiene datos de EURUSD.`, lots 0 |
| Broker with an empty symbol | identical to the default |
| USD with an empty balance | valid |
| USD `0` / `-5` / `abc` | `MSG_NON_POSITIVE` |
| Switching unit and back (model operations) | no text lost (P4) |
| `shared` mode with USD | each account gets the same USD |
| Canonical absence | `setPrimaryBroker(a, null)` on an account without a broker returns `a`; setting then clearing leaves no `primaryBroker` key |

**Out of scope:** any DOM, `persistence.ts`, `accounts-persistence.ts`, CSS.

### T2 — persistence of the new fields

**Files:** `lotaje/accounts-persistence.ts` and NEW `lotaje/accounts-persistence.rfc023.spec.ts`.
`lotaje/persistence.ts` (key `emulador.calculadora`) MUST be zero-diff.

**Load:**
- read `primaryBroker` / `primaryRiskUnit` / `primaryRiskUsdText`, and on each extra
  `broker` / `riskUnit` / `riskUsdText`;
- each is set ONLY when present and valid, and only when not default:
  - broker passes `isCalculatorBrokerId`;
  - unit is exactly `'usd'`;
  - text is a non-empty string;
- anything else is dropped field by field, and the account itself is kept.

**Save:**
- the existing keys first, in the existing order;
- then, only when present, `primaryBroker`, `primaryRiskUnit` and `primaryRiskUsdText` after
  `extras`;
- on each extra, `broker`, `riskUnit` and `riskUsdText` after `enabled`.

**Tests first:**
- a payload saved by today's code (literal JSON string) loads `toEqual` the same state as before
  and re-saves byte-identical;
- round trips for each new field, on account 1 and on an extra;
- invalid values are dropped: an unknown broker, `'EXNESS'`, `42`, unit `'eur'`, text `5`;
- a state with no new fields serializes with exactly the pre-existing key lists.

## Wave 2 — T3 page

**Pre-condition:** the ledger records the owner's answer on RFC §5. Without it, T3 must not touch
`lotaje-view.companion-c.spec.ts`; if those three tests are the only failures, STOP and report.

**Files:** `lotaje/lotaje-view.ts`, `lotaje/accounts-view.ts`, the calculator stylesheet(s) under
`pages/calculadora/` (new sheet allowed), NEW specs `lotaje/*.rfc023.spec.ts`, and, ONLY under
the owner's authorization, the three baselines in `lotaje/lotaje-view.companion-c.spec.ts`
(`PAGE_SINGLE`, `PAGE_PER_ACCOUNT`, `PAGE_SHARED`).

What to build (RFC D.23.6, D.23.7):

1. **Account 1's broker `<select>`, built once.**
   - Options: «Sin broker», then `CALCULATOR_BROKERS` in order.
   - Single mode: its own summary cell `lotaje-summary-cell--broker` right after the asset cell,
     labelled «Broker». With a broker and an asset, the cell also shows the broker's symbol name
     as muted text.
   - Several accounts: reparented into account 1's editor row, exactly like the balance and risk
     fields (D.22.1 pattern: never recreated; returned to its cell before a section re-render).
2. **Extra accounts:** each editor row gets its own broker `<select>` (accessible name «Broker de
   {name}»). The column head adds «Broker» once, after «Cuenta». The risk column caption no
   longer says «%», because the unit is per field.
3. **Unit control in every risk field** (account 1's `#lotaje-risk` field, the common field in
   `shared` mode, each extra's risk field in `per-account` mode).
   - Preferred: a compact two-option radiogroup «%» | «$», with the same mechanics as the mode
     control (`role=radiogroup`, `role=radio`, `aria-checked`, roving tabindex, arrow keys). It
     replaces the static «%» suffix.
   - Accessible name: «Unidad del riesgo» (single mode or common field) / «Unidad del riesgo de
     {name}».
   - The input shows the text of the selected unit and writes only that text.
   - Switching unit never clears either text (P4).
4. **Answer rows on the page:** an account with a broker shows `{label} · {brokerSymbol}` as muted
   text with its name (e.g. «Exness · US30m»). An account without a broker is unchanged.
5. **Status line:** in `shared` mode with USD, «N cuentas · $X.XX cada una» (`formatMoney`), or
   «mismo riesgo» when the $ is not positive.
6. **Wiring:** every change goes through the existing choke points and persists via
   `saveLotajeAccounts`. Single mode now derives with `deriveLots(currentState,
   primarySizing(currentAccounts))`. Enter / copy / `Alt+N` semantics are unchanged.
7. **Fail-closed rows** (`msgNoBrokerData`) render like any invalid row: the reason, no figure, no
   copy.

**Invariants (grep):**
- `rg -n "'(five-percent-online|ftmo|fundednext|audacity|exness)'" emulador/src/app/lotaje --glob '!*.spec.ts'`
  matches only `brokers.ts`;
- no import of `state/`, `domain/chart`, `@angular` or `@ngrx` under `lotaje/`;
- `persistence.ts` is zero-diff.

**CSS:** the calculator sheet is near its 20 kB `anyComponentStyle` budget (minified, decimal kB).
Measure with `npm run build` before and after; put new rules in a new sheet if needed.

**Tests first** (new spec files):
- single mode shows the broker cell and the unit control;
- with defaults the lot, warnings and copy payload are today's;
- choosing Exness + US30 + 178.9 pts at 1 % of 10 000 shows 0.56 and «US30m»;
- switching % → $ → % keeps both texts in the input across switches;
- per-account rows each have a broker select and a unit control;
- shared $ status line;
- answer row «Exness · US30m»;
- the broker persists across a remount (via the accounts key).

## Wave 3 — T4 companion

**Files:** `lotaje/lotaje-view.ts` (companion branch only), `lotaje/accounts-view.ts`
(`renderCompanionRisk`, `syncRiskRow`), the companion stylesheet if needed, NEW
`lotaje/*.rfc023.spec.ts`.

- **Risk settings:** each risk line shows its unit as a STATIC suffix («%» or «$») and edits only
  that unit's text. No unit control and no broker select in the companion (D.23.6). If account 1's
  risk field (with T3's unit control inside) is reparented into the companion, the control must not
  be rendered or focusable there.
- **Answer rows, densities and shortcuts:** unchanged. The figure is already per broker through
  `deriveAccounts`.
- **With defaults, the companion DOM is unchanged.** The pre-existing companion specs must pass
  untouched.

## Wave 4 — final

- Whole-branch audit (`branch-auditor`) that re-runs every gate plus `npm run build` and the greps.
- Browser check of the page and the companion with 1, 2 and 5 accounts, including an Exness
  account in $ and a FundedNext account.
- PR → `develop` with gate evidence. No merge without the owner.
