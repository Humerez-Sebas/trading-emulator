/**
 * RFC-022 Task T2 (D.22.5). Framework-free persistence of `AccountsState`
 * (accounts 2…N, the risk mode and account 1's name/enabled flag) under its
 * OWN key. Account 1's balance and risk % stay in `emulador.calculadora`
 * (D.22.1, `persistence.ts`), which this module never reads or writes — a
 * downgrade or a failure here cannot corrupt the single-account context.
 *
 * Same discipline as `persistence.ts`: storage is reached only through the
 * caller-supplied `Window` (never ambient globals), every access / parse /
 * stringify is inside `try/catch`, a load failure degrades to
 * `INITIAL_ACCOUNTS` (exactly today's single-account tool), a save failure
 * is silent. The parsed root is never spread and indexed only by the named
 * fields (PHILOSOPHY §2.4: parse, don't trust); invalid extras are dropped
 * one by one rather than poisoning the whole state.
 *
 * `v` is a reserved schema-version field (PHILOSOPHY §2.6): written once as
 * the literal `1`, never read, branched on, compared or destructured.
 */
import {
  ACCOUNT_NAME_MAX,
  DEFAULT_PRIMARY_NAME,
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  type AccountsState,
  type ExtraAccount,
  type RiskMode,
} from './accounts-model';
import { isCalculatorBrokerId } from './brokers';

export const LOTAJE_ACCOUNTS_STORAGE_KEY = 'emulador.calculadora.cuentas';

const EXTRA_ID = /^a\d+$/;

type Loose = Partial<Record<string, unknown>>;

function isPlainObject(value: unknown): value is Loose {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * RFC-023 D.23.5: each new field is kept ONLY when present, valid and not the
 * default («Sin broker», «%», ''); anything else is dropped field by field.
 */
function guardOptionals(
  raw: Loose,
  keys: readonly [string, string, string],
): Partial<Record<string, string>> {
  const [brokerKey, unitKey, textKey] = keys;
  const out: Partial<Record<string, string>> = {};
  const broker = raw[brokerKey];
  if (isCalculatorBrokerId(broker)) out[brokerKey] = broker;
  if (raw[unitKey] === 'usd') out[unitKey] = 'usd';
  const text = raw[textKey];
  if (typeof text === 'string' && text !== '') out[textKey] = text;
  return out;
}

function guardExtra(entry: unknown, seen: ReadonlySet<string>): ExtraAccount | null {
  if (!isPlainObject(entry)) return null;
  const { id, name, balanceText, riskPctText, enabled } = entry;
  if (typeof id !== 'string' || !EXTRA_ID.test(id) || seen.has(id)) return null;
  if (typeof name !== 'string') return null;
  if (typeof balanceText !== 'string') return null;
  if (typeof riskPctText !== 'string') return null;
  if (typeof enabled !== 'boolean') return null;
  return {
    id,
    name: name.slice(0, ACCOUNT_NAME_MAX),
    balanceText,
    riskPctText,
    enabled,
    ...guardOptionals(entry, ['broker', 'riskUnit', 'riskUsdText']),
  };
}

function guardExtras(raw: unknown): readonly ExtraAccount[] {
  if (!Array.isArray(raw)) return [];
  const kept: ExtraAccount[] = [];
  const seen = new Set<string>();
  for (const entry of raw as unknown[]) {
    if (kept.length >= MAX_ACCOUNTS - 1) break;
    const extra = guardExtra(entry, seen);
    if (extra === null) continue;
    seen.add(extra.id);
    kept.push(extra);
  }
  return kept;
}

/**
 * Reads and per-field-guards the stored accounts. A missing key, malformed
 * JSON, a non-object root or any thrown access degrades to
 * `INITIAL_ACCOUNTS`.
 */
export function loadLotajeAccounts(win: Window): AccountsState {
  try {
    const raw = win.localStorage.getItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
    if (raw === null) return INITIAL_ACCOUNTS;

    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return INITIAL_ACCOUNTS;

    const riskMode: RiskMode = parsed['riskMode'] === 'per-account' ? 'per-account' : 'shared';
    const primaryName =
      typeof parsed['primaryName'] === 'string'
        ? parsed['primaryName'].slice(0, ACCOUNT_NAME_MAX)
        : DEFAULT_PRIMARY_NAME;
    const extras = guardExtras(parsed['extras']);
    // D.22.4: with no extras account 1 is the only account and cannot be off.
    const primaryEnabled =
      extras.length === 0
        ? true
        : typeof parsed['primaryEnabled'] === 'boolean'
          ? parsed['primaryEnabled']
          : true;

    return {
      riskMode,
      primaryName,
      primaryEnabled,
      extras,
      ...guardOptionals(parsed, ['primaryBroker', 'primaryRiskUnit', 'primaryRiskUsdText']),
    };
  } catch {
    return INITIAL_ACCOUNTS;
  }
}

/**
 * Best-effort save. Serializes exactly the named fields, in this order, plus
 * the reserved unread `v: 1`.
 */
export function saveLotajeAccounts(win: Window, accounts: AccountsState): void {
  try {
    const payload = JSON.stringify({
      v: 1,
      riskMode: accounts.riskMode,
      primaryName: accounts.primaryName,
      primaryEnabled: accounts.primaryEnabled,
      extras: accounts.extras.map((e) => ({
        id: e.id,
        name: e.name,
        balanceText: e.balanceText,
        riskPctText: e.riskPctText,
        enabled: e.enabled,
        ...(e.broker !== undefined ? { broker: e.broker } : {}),
        ...(e.riskUnit !== undefined ? { riskUnit: e.riskUnit } : {}),
        ...(e.riskUsdText !== undefined ? { riskUsdText: e.riskUsdText } : {}),
      })),
      ...(accounts.primaryBroker !== undefined ? { primaryBroker: accounts.primaryBroker } : {}),
      ...(accounts.primaryRiskUnit !== undefined
        ? { primaryRiskUnit: accounts.primaryRiskUnit }
        : {}),
      ...(accounts.primaryRiskUsdText !== undefined
        ? { primaryRiskUsdText: accounts.primaryRiskUsdText }
        : {}),
    });
    win.localStorage.setItem(LOTAJE_ACCOUNTS_STORAGE_KEY, payload);
  } catch {
    // Quota, private mode, or storage disabled — silently ignored; the
    // in-memory state stays correct.
  }
}
