/**
 * RFC-022 — multi-account sizing (docs/architecture/rfcs/022-calculadora-multicuenta.md).
 *
 * The contract of the model: the types and named limits, plus the pure
 * operations and `deriveAccounts` (RFC-022 Task 1); persistence (Task 2)
 * consumes the types. A type declared here changes only by an orchestrator
 * decision recorded in `.superpowers/rfc-022/dev-log.md` (RFC-023 additions:
 * `.superpowers/rfc-023/dev-log.md`).
 *
 * Framework-free like every sibling under `lotaje/` (RFC-020 §7.1 item 6):
 * no Angular, no NgRx, no `state/*`, no `domain/chart`.
 *
 * D.22.1 — account 1 is NOT modelled here. Its size and risk stay
 * `LotajeState.balanceText` / `riskPctText`, persisted under the unchanged
 * `emulador.calculadora` key. Only accounts 2…N, the risk mode and account 1's
 * name/enabled flag live in `AccountsState`.
 */
import { CALCULATOR_BROKERS, calculatorBrokerLabel, type CalculatorBrokerId } from './brokers';
import {
  DEFAULT_ACCOUNT_SIZING,
  deriveLots,
  type AccountSizing,
  type LotajeDerived,
  type LotajeState,
  type RiskUnit,
} from './sizing-view-model';

/**
 * D.22.2. `shared` = «Mismo riesgo para todas»: `LotajeState.riskPctText` is
 * applied to EACH enabled account (1 % of 100k = $1 000, 1 % of 50k = $500).
 * `per-account` = «Riesgo por cuenta»: account 1 uses `riskPctText`, every
 * extra account uses its own `riskPctText`.
 */
export type RiskMode = 'shared' | 'per-account';

/** One account beyond account 1. All text fields hold raw user input, parsed only at derivation. */
export interface ExtraAccount {
  /** `a<n>` (`a1`, `a2`, …): stable while the account exists, unique within `AccountsState.extras`. */
  readonly id: string;
  /** At most `ACCOUNT_NAME_MAX` characters. */
  readonly name: string;
  readonly balanceText: string;
  /** Read only in `per-account` mode; kept, never reset, while the mode is `shared` (D.22.2). */
  readonly riskPctText: string;
  readonly enabled: boolean;
  // ---- RFC-023 (D.23.1, D.23.2, D.23.5). Optional on purpose: ABSENT means
  // the default («Sin broker», «%», ''), so every pre-RFC-023 object — in
  // memory, in a spec fixture or in storage — is still a valid account and
  // derives exactly as before (D.23.5). Read only in `per-account` mode for
  // the risk fields, like `riskPctText`; the broker is read in both modes.
  /** D.23.1. Absent = «Sin broker». */
  readonly broker?: CalculatorBrokerId;
  /** D.23.2. Absent = `'pct'`. */
  readonly riskUnit?: RiskUnit;
  /** D.23.2. Absent = `''`. Kept while the unit is `'pct'` (P4). */
  readonly riskUsdText?: string;
}

export interface AccountsState {
  readonly riskMode: RiskMode;
  /** Account 1's display name. */
  readonly primaryName: string;
  /** Account 1's include flag. Always `true` when `extras` is empty (D.22.4). */
  readonly primaryEnabled: boolean;
  /** Accounts 2…N in display order. At most `MAX_ACCOUNTS - 1` entries. */
  readonly extras: readonly ExtraAccount[];
  // ---- RFC-023: account 1's broker and risk unit.
  // Account 1's size and % stay in `LotajeState` (D.22.1) and its key
  // `emulador.calculadora` does not change (D.23.5); these live here, beside
  // its name. In `shared` mode account 1's risk field IS the common field, so
  // `primaryRiskUnit` / `primaryRiskUsdText` are also the common unit and $.
  // Same optionality rule as on `ExtraAccount`.
  /** D.23.1. Absent = «Sin broker». */
  readonly primaryBroker?: CalculatorBrokerId;
  /** D.23.2. Absent = `'pct'`. */
  readonly primaryRiskUnit?: RiskUnit;
  /** D.23.2. Absent = `''`. */
  readonly primaryRiskUsdText?: string;
}

/** `AccountRow.id` of account 1. Never a valid `ExtraAccount.id` (those are `a<n>`). */
export const PRIMARY_ACCOUNT_ID = 'primary';

/**
 * D.22.6 — hard cap on accounts INCLUDING account 1. Eight compact rows fit the
 * 320×340 companion with a short scroll, and each row gets a one-digit
 * companion shortcut (`Alt+1`…`Alt+8`, D.22.7).
 */
export const MAX_ACCOUNTS = 8;

/** D.22.6 — longest account name, in characters. */
export const ACCOUNT_NAME_MAX = 24;

export const DEFAULT_PRIMARY_NAME = 'Cuenta 1';

/** Cold start and the degrade target of every persistence failure: exactly today's single-account tool. */
export const INITIAL_ACCOUNTS: AccountsState = {
  riskMode: 'shared',
  primaryName: DEFAULT_PRIMARY_NAME,
  primaryEnabled: true,
  extras: [],
};

/** Shown in the answer zone instead of figures when no account is enabled (D.22.4). */
export const MSG_NO_ENABLED_ACCOUNT = 'Activa al menos una cuenta.';

/** One account's derived answer. */
export interface AccountRow {
  /** `PRIMARY_ACCOUNT_ID` for account 1, otherwise the `ExtraAccount.id`. */
  readonly id: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly balanceText: string;
  /** The risk % text this row was actually derived with, after applying the mode (D.22.2). */
  readonly effectiveRiskPctText: string;
  /** RFC-023. The unit this row was derived with, after applying the mode. */
  readonly effectiveRiskUnit: RiskUnit;
  /** RFC-023. The $ text this row was derived with (only read when the unit is `usd`). */
  readonly effectiveRiskUsdText: string;
  /** RFC-023. This account's broker; `null` = «Sin broker». */
  readonly broker: CalculatorBrokerId | null;
  /** Exactly what `deriveLots` returns for this account's size and effective risk (D.22.3). */
  readonly derived: LotajeDerived;
}

export interface MultiAccountDerived {
  /** Every account, enabled or not: account 1 first, then `extras` in order. */
  readonly rows: readonly AccountRow[];
  readonly enabledCount: number;
  /**
   * Enabled rows that show a figure: `derived.invalidReason === null` AND
   * `Number.isFinite(derived.lots)` — the same validity test the view's
   * answer zone already applies (`buildZoneAnswerBody`, Wave 4 audit L-4).
   */
  readonly validEnabledCount: number;
  /** Sum of `derived.requestedRiskUsd` over the valid enabled rows. */
  readonly totalRequestedRiskUsd: number;
  /** Sum of `derived.actualRiskUsd` (after 0.01 rounding) over the valid enabled rows. */
  readonly totalActualRiskUsd: number;
}

// ---------------------------------------------------------------------------
// Task 1 — pure operations and `deriveAccounts`. Every operation returns the
// SAME reference when nothing changes, so callers can compare by identity.
// ---------------------------------------------------------------------------

const EXTRA_ID_PATTERN = /^a(\d+)$/;

/** D.22.4 — the section stays hidden (today's single-account tool) until an extra exists. */
export function isMultiAccount(a: AccountsState): boolean {
  return a.extras.length > 0;
}

/** `a<max+1>` over the existing `a<n>` ids; `a1` when there are none. */
export function nextAccountId(a: AccountsState): string {
  let max = 0;
  for (const e of a.extras) {
    const m = EXTRA_ID_PATTERN.exec(e.id);
    if (m !== null) max = Math.max(max, Number(m[1]));
  }
  return `a${max + 1}`;
}

/**
 * `Cuenta {position}`: the new account's 1-based position in the list (account 1
 * is 1, so the first extra is 2) because `Alt+N` counts by position; incremented
 * only while the name is already taken by account 1 or any extra.
 */
function nextDefaultName(a: AccountsState): string {
  const used = new Set<string>([a.primaryName, ...a.extras.map((e) => e.name)]);
  let n = 2 + a.extras.length;
  while (used.has(`Cuenta ${n}`)) n++;
  return `Cuenta ${n}`;
}

/**
 * RFC-023 canonical absence: a field holding its default is REMOVED, never
 * written as `undefined` / `null` / `'pct'` / `''`, so every pre-RFC-023 object
 * stays `toEqual` to itself.
 */
function withOptional<T extends object>(obj: T, key: string, value: string | undefined): T {
  if ((obj as Record<string, unknown>)[key] === value) return obj;
  const copy = { ...obj } as Record<string, unknown>;
  if (value === undefined) delete copy[key];
  else copy[key] = value;
  return copy as T;
}

const canonBroker = (b: CalculatorBrokerId | null): string | undefined => b ?? undefined;
const canonUnit = (u: RiskUnit): string | undefined => (u === 'usd' ? u : undefined);
const canonText = (t: string): string | undefined => (t === '' ? undefined : t);

/** Account 1's broker, unit and $ text, with absence mapped to the defaults. */
export function primarySizing(a: AccountsState): AccountSizing {
  return {
    broker: a.primaryBroker ?? DEFAULT_ACCOUNT_SIZING.broker,
    riskUnit: a.primaryRiskUnit ?? DEFAULT_ACCOUNT_SIZING.riskUnit,
    riskUsdText: a.primaryRiskUsdText ?? DEFAULT_ACCOUNT_SIZING.riskUsdText,
  };
}

/** An extra account's own broker, unit and $ text, with absence mapped to the defaults. */
export function extraSizing(e: ExtraAccount): AccountSizing {
  return {
    broker: e.broker ?? DEFAULT_ACCOUNT_SIZING.broker,
    riskUnit: e.riskUnit ?? DEFAULT_ACCOUNT_SIZING.riskUnit,
    riskUsdText: e.riskUsdText ?? DEFAULT_ACCOUNT_SIZING.riskUsdText,
  };
}

export function setPrimaryBroker(
  a: AccountsState,
  broker: CalculatorBrokerId | null,
): AccountsState {
  return withOptional(a, 'primaryBroker', canonBroker(broker));
}

export function setPrimaryRiskUnit(a: AccountsState, unit: RiskUnit): AccountsState {
  return withOptional(a, 'primaryRiskUnit', canonUnit(unit));
}

export function setPrimaryRiskUsdText(a: AccountsState, text: string): AccountsState {
  return withOptional(a, 'primaryRiskUsdText', canonText(text));
}

/** Appends a blank enabled account that inherits the current risk text. No-op at `MAX_ACCOUNTS`. */
export function addAccount(a: AccountsState, inheritedRiskPctText: string): AccountsState {
  if (1 + a.extras.length >= MAX_ACCOUNTS) return a;
  const added: ExtraAccount = {
    id: nextAccountId(a),
    name: nextDefaultName(a),
    balanceText: '',
    riskPctText: inheritedRiskPctText,
    enabled: true,
    // RFC-023: inherits account 1's unit and $ text (only when not default); never the broker.
    ...(a.primaryRiskUnit !== undefined ? { riskUnit: a.primaryRiskUnit } : {}),
    ...(a.primaryRiskUsdText !== undefined ? { riskUsdText: a.primaryRiskUsdText } : {}),
  };
  return { ...a, extras: [...a.extras, added] };
}

export type ExtraAccountPatch = Partial<
  Pick<ExtraAccount, 'name' | 'balanceText' | 'riskPctText' | 'enabled'>
> & {
  /** RFC-023. `null` = «Sin broker» (removes the property). */
  readonly broker?: CalculatorBrokerId | null;
  readonly riskUnit?: RiskUnit;
  readonly riskUsdText?: string;
};

export function updateExtraAccount(
  a: AccountsState,
  id: string,
  patch: ExtraAccountPatch,
): AccountsState {
  const index = a.extras.findIndex((e) => e.id === id);
  if (index < 0) return a;
  const { broker, riskUnit, riskUsdText, ...plain } = patch;
  let next: ExtraAccount = {
    ...a.extras[index],
    ...plain,
    ...(plain.name !== undefined ? { name: plain.name.slice(0, ACCOUNT_NAME_MAX) } : {}),
  };
  if (broker !== undefined) next = withOptional(next, 'broker', canonBroker(broker));
  if (riskUnit !== undefined) next = withOptional(next, 'riskUnit', canonUnit(riskUnit));
  if (riskUsdText !== undefined) next = withOptional(next, 'riskUsdText', canonText(riskUsdText));
  const extras = a.extras.map((e, i) => (i === index ? next : e));
  return { ...a, extras };
}

/**
 * A name nobody typed: blank, `Cuenta N`, or one `nameForBroker` gave. Told from the text itself,
 * so nothing new is stored and accounts saved before this rule follow it too.
 */
function isAutomaticName(name: string): boolean {
  const text = name.trim();
  if (text === '' || /^Cuenta \d+$/.test(text)) return true;
  const base = text.replace(/ \d+$/, '');
  return CALCULATOR_BROKERS.some((b) => base === `${b.label} Demo`);
}

/**
 * RFC-024 D.24.12 — what an account is called once `broker` is chosen for it: «Exness Demo», or
 * «Exness Demo 2» when another account already has that name. A name the trader typed is kept, and
 * so is any name when the broker is taken away. `name` is the current one (a draft may differ).
 */
export function nameForBroker(
  a: AccountsState,
  id: string,
  name: string,
  broker: CalculatorBrokerId | null,
): string {
  if (broker === null || !isAutomaticName(name)) return name;
  const taken = new Set(a.extras.filter((e) => e.id !== id).map((e) => e.name));
  if (id !== PRIMARY_ACCOUNT_ID) taken.add(a.primaryName);
  const base = `${calculatorBrokerLabel(broker)} Demo`;
  let candidate = base;
  for (let n = 2; taken.has(candidate); n++) candidate = `${base} ${n}`;
  return candidate;
}

/** Choosing a broker by hand: the broker, and the name that goes with it. */
export function chooseBroker(
  a: AccountsState,
  id: string,
  broker: CalculatorBrokerId | null,
): AccountsState {
  if (id === PRIMARY_ACCOUNT_ID) {
    return setPrimaryName(setPrimaryBroker(a, broker), nameForBroker(a, id, a.primaryName, broker));
  }
  const extra = a.extras.find((e) => e.id === id);
  if (!extra) return a;
  return updateExtraAccount(a, id, { broker, name: nameForBroker(a, id, extra.name, broker) });
}

export function removeExtraAccount(a: AccountsState, id: string): AccountsState {
  if (!a.extras.some((e) => e.id === id)) return a;
  const extras = a.extras.filter((e) => e.id !== id);
  return { ...a, extras, primaryEnabled: extras.length === 0 ? true : a.primaryEnabled };
}

/**
 * Removing account 1 promotes `extras[0]` into its place (D.22.1: account 1
 * lives in `LotajeState`). The shared risk % stays in `shared` mode; in
 * `per-account` mode the promoted account's own % moves into `riskPctText`.
 */
export function removePrimaryAccount(
  state: LotajeState,
  a: AccountsState,
): { readonly state: LotajeState; readonly accounts: AccountsState } {
  if (a.extras.length === 0) return { state, accounts: a };
  const [promoted, ...rest] = a.extras;
  // RFC-023: the broker always moves with the account; unit and $ move only in
  // `per-account` mode (in `shared` mode account 1's are the common field).
  let promotedAccounts: AccountsState = withOptional(a, 'primaryBroker', promoted.broker);
  if (a.riskMode === 'per-account') {
    promotedAccounts = withOptional(promotedAccounts, 'primaryRiskUnit', promoted.riskUnit);
    promotedAccounts = withOptional(promotedAccounts, 'primaryRiskUsdText', promoted.riskUsdText);
  }
  return {
    state: {
      ...state,
      balanceText: promoted.balanceText,
      riskPctText: a.riskMode === 'per-account' ? promoted.riskPctText : state.riskPctText,
    },
    accounts: {
      ...promotedAccounts,
      primaryName: promoted.name,
      primaryEnabled: rest.length === 0 ? true : promoted.enabled,
      extras: rest,
    },
  };
}

/** Never touches any `riskPctText` (D.22.2): switching back restores per-account figures. */
export function setRiskMode(a: AccountsState, mode: RiskMode): AccountsState {
  return a.riskMode === mode ? a : { ...a, riskMode: mode };
}

export function setPrimaryName(a: AccountsState, name: string): AccountsState {
  const cut = name.slice(0, ACCOUNT_NAME_MAX);
  return a.primaryName === cut ? a : { ...a, primaryName: cut };
}

/** Ignored while `extras` is empty: account 1 alone is always enabled (D.22.4). */
export function setPrimaryEnabled(a: AccountsState, enabled: boolean): AccountsState {
  if (a.extras.length === 0 || a.primaryEnabled === enabled) return a;
  return { ...a, primaryEnabled: enabled };
}

/**
 * D.22.3 — one formula: every row is exactly `deriveLots` of the shared
 * calculator state with that account's balance and effective risk %. No money
 * arithmetic of its own except summing the already-derived figures.
 */
export function deriveAccounts(state: LotajeState, a: AccountsState): MultiAccountDerived {
  const primary = primarySizing(a);
  const rows: AccountRow[] = [
    {
      id: PRIMARY_ACCOUNT_ID,
      name: a.primaryName,
      enabled: a.extras.length === 0 ? true : a.primaryEnabled,
      balanceText: state.balanceText,
      effectiveRiskPctText: state.riskPctText,
      effectiveRiskUnit: primary.riskUnit,
      effectiveRiskUsdText: primary.riskUsdText,
      broker: primary.broker,
      derived: deriveLots(state, primary),
    },
  ];
  for (const e of a.extras) {
    const effectiveRiskPctText = a.riskMode === 'shared' ? state.riskPctText : e.riskPctText;
    const own = extraSizing(e);
    // RFC-023: the broker is always the account's own; the risk unit and $ are
    // the common field (account 1's) in `shared` mode, the account's own otherwise.
    const sizing: AccountSizing =
      a.riskMode === 'shared'
        ? { broker: own.broker, riskUnit: primary.riskUnit, riskUsdText: primary.riskUsdText }
        : own;
    rows.push({
      id: e.id,
      name: e.name,
      enabled: e.enabled,
      balanceText: e.balanceText,
      effectiveRiskPctText,
      effectiveRiskUnit: sizing.riskUnit,
      effectiveRiskUsdText: sizing.riskUsdText,
      broker: sizing.broker,
      derived: deriveLots(
        {
          ...state,
          balanceText: e.balanceText,
          riskPctText: effectiveRiskPctText,
        },
        sizing,
      ),
    });
  }

  let enabledCount = 0;
  let validEnabledCount = 0;
  let totalRequestedRiskUsd = 0;
  let totalActualRiskUsd = 0;
  for (const row of rows) {
    if (!row.enabled) continue;
    enabledCount++;
    if (row.derived.invalidReason !== null || !Number.isFinite(row.derived.lots)) continue;
    validEnabledCount++;
    totalRequestedRiskUsd += row.derived.requestedRiskUsd;
    totalActualRiskUsd += row.derived.actualRiskUsd;
  }
  return { rows, enabledCount, validEnabledCount, totalRequestedRiskUsd, totalActualRiskUsd };
}
