/**
 * Quick edit of one account from the answer itself: only its risk, or its name,
 * broker, size and risk. Pure state, no DOM.
 *
 * An edit is a DRAFT beside the calculator's state, never a write to it: while it
 * is open the view derives from `applyQuickEdit(state, accounts, edit)`, so the lot
 * updates live, and nothing is persisted. Saving applies that same result through
 * the view's choke point; cancelling drops the draft. Only the fields that differ
 * from what the edit opened with are applied, so saving an untouched draft returns
 * the SAME references (no render difference, no write).
 *
 * Framework-free like every sibling under `lotaje/` (RFC-020 §7.1 item 6).
 */
import {
  PRIMARY_ACCOUNT_ID,
  extraSizing,
  isMultiAccount,
  primarySizing,
  setPrimaryBroker,
  setPrimaryName,
  setPrimaryRiskUnit,
  setPrimaryRiskUsdText,
  setRiskMode,
  updateExtraAccount,
  type AccountsState,
  type ExtraAccountPatch,
} from './accounts-model';
import type { CalculatorBrokerId } from './brokers';
import { parseDecimal } from './parse-decimal';
import type { LotajeState, RiskUnit } from './sizing-view-model';

/**
 * - `risk`: one account's own risk. While all share one, changing it splits them (`splitsCommonRisk`).
 * - `common`: the risk every account shares (shared mode only); held by account 1.
 * - `account`: name, broker, size and risk; the risk splits the same way.
 */
export type QuickEditKind = 'risk' | 'common' | 'account';

/** Every text is raw user input, parsed only at derivation (like the state it drafts). */
export interface AccountDraft {
  readonly name: string;
  readonly broker: CalculatorBrokerId | null;
  readonly balanceText: string;
  readonly riskUnit: RiskUnit;
  readonly riskPctText: string;
  readonly riskUsdText: string;
}

export interface QuickEdit {
  readonly kind: QuickEditKind;
  /** The account being edited; account 1 for `common`. */
  readonly accountId: string;
  readonly initial: AccountDraft;
  readonly draft: AccountDraft;
}

/** One press of − / + in the risk field. */
export const RISK_STEP: Readonly<Record<RiskUnit, number>> = { pct: 0.25, usd: 25 };

function readAccount(state: LotajeState, a: AccountsState, id: string): AccountDraft | null {
  if (id === PRIMARY_ACCOUNT_ID) {
    return {
      name: a.primaryName,
      balanceText: state.balanceText,
      riskPctText: state.riskPctText,
      ...primarySizing(a),
    };
  }
  const extra = a.extras.find((e) => e.id === id);
  if (!extra) return null;
  return {
    name: extra.name,
    balanceText: extra.balanceText,
    riskPctText: extra.riskPctText,
    ...extraSizing(extra),
  };
}

type CommonRisk = Pick<AccountDraft, 'riskUnit' | 'riskPctText' | 'riskUsdText'>;

/** The risk every account shares in shared mode: account 1's (RFC-023 D.23.6). */
function commonRiskOf(state: LotajeState, accounts: AccountsState): CommonRisk {
  const { riskUnit, riskUsdText } = primarySizing(accounts);
  return { riskUnit, riskPctText: state.riskPctText, riskUsdText };
}

/** `null` when there is nothing to edit that way: a single account, a missing one, no common risk. */
export function startQuickEdit(
  state: LotajeState,
  accounts: AccountsState,
  kind: QuickEditKind,
  accountId: string,
): QuickEdit | null {
  if (!isMultiAccount(accounts)) return null;
  if (kind === 'common' && accounts.riskMode !== 'shared') return null;
  const id = kind === 'common' ? PRIMARY_ACCOUNT_ID : accountId;
  const own = readAccount(state, accounts, id);
  if (own === null) return null;
  // In shared mode an account risks the common value, whatever text of its own it still keeps.
  const initial =
    accounts.riskMode === 'shared' ? { ...own, ...commonRiskOf(state, accounts) } : own;
  return { kind, accountId: id, initial, draft: initial };
}

export function updateDraft(edit: QuickEdit, patch: Partial<AccountDraft>): QuickEdit {
  return { ...edit, draft: { ...edit.draft, ...patch } };
}

/** What the risk field shows: the selected unit's own text, never converted (RFC-023 P4). */
export function draftRiskText(draft: AccountDraft): string {
  return draft.riskUnit === 'usd' ? draft.riskUsdText : draft.riskPctText;
}

/** Writes the selected unit's text; the other one is kept, so switching unit loses nothing. */
export function withRiskText(edit: QuickEdit, text: string): QuickEdit {
  return updateDraft(
    edit,
    edit.draft.riskUnit === 'usd' ? { riskUsdText: text } : { riskPctText: text },
  );
}

/** − / + by `RISK_STEP`. A step that would reach zero is refused: zero risk is not a risk. */
export function stepRisk(edit: QuickEdit, direction: -1 | 1): QuickEdit {
  const parsed = parseDecimal(draftRiskText(edit.draft));
  const base = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  const next = Math.round((base + direction * RISK_STEP[edit.draft.riskUnit]) * 1e8) / 1e8;
  return next > 0 && Number.isFinite(next) ? withRiskText(edit, String(next)) : edit;
}

export function hasPositiveRisk(draft: AccountDraft): boolean {
  const risk = parseDecimal(draftRiskText(draft));
  return Number.isFinite(risk) && risk > 0;
}

/**
 * Risk-only edits save a positive risk or nothing: the mini lists an account without a figure
 * without its risk button, so saving a blank there would leave no quick way back. The full form
 * has no such gate, like the accounts table: a size may be missing while the name is changed.
 */
export function canSaveQuickEdit(edit: QuickEdit): boolean {
  return edit.kind === 'account' || hasPositiveRisk(edit.draft);
}

/** Changing ONE account's risk while they all share one: the accounts stop sharing it. */
export function splitsCommonRisk(accounts: AccountsState, edit: QuickEdit): boolean {
  return (
    accounts.riskMode === 'shared' &&
    edit.kind !== 'common' &&
    (edit.draft.riskUnit !== edit.initial.riskUnit ||
      draftRiskText(edit.draft) !== draftRiskText(edit.initial))
  );
}

/** Per-account mode with every account starting from the common risk, so nobody else's lot moves. */
function splitCommonRisk(state: LotajeState, accounts: AccountsState): AccountsState {
  const common = commonRiskOf(state, accounts);
  return accounts.extras.reduce(
    (next, extra) => updateExtraAccount(next, extra.id, common),
    setRiskMode(accounts, 'per-account'),
  );
}

/** The state and accounts with the draft in place. Unchanged sides keep their reference. */
export function applyQuickEdit(
  state: LotajeState,
  accounts: AccountsState,
  edit: QuickEdit,
): { readonly state: LotajeState; readonly accounts: AccountsState } {
  const changed: { -readonly [K in keyof AccountDraft]?: AccountDraft[K] } = {};
  const take = <K extends keyof AccountDraft>(key: K): void => {
    if (edit.draft[key] !== edit.initial[key]) changed[key] = edit.draft[key];
  };
  if (edit.kind === 'account') {
    take('name');
    take('broker');
    take('balanceText');
  }
  const splits = splitsCommonRisk(accounts, edit);
  if (splits || edit.kind === 'common' || accounts.riskMode === 'per-account') {
    take('riskUnit');
    take('riskPctText');
    take('riskUsdText');
  }
  if (Object.keys(changed).length === 0) return { state, accounts };

  const base = splits ? splitCommonRisk(state, accounts) : accounts;
  if (edit.accountId !== PRIMARY_ACCOUNT_ID) {
    const patch: ExtraAccountPatch = changed;
    return { state, accounts: updateExtraAccount(base, edit.accountId, patch) };
  }

  // Account 1's size and % live in `LotajeState` (D.22.1), the rest beside its name.
  let next = base;
  if (changed.name !== undefined) next = setPrimaryName(next, changed.name);
  if (changed.broker !== undefined) next = setPrimaryBroker(next, changed.broker);
  if (changed.riskUnit !== undefined) next = setPrimaryRiskUnit(next, changed.riskUnit);
  if (changed.riskUsdText !== undefined) next = setPrimaryRiskUsdText(next, changed.riskUsdText);
  const sized =
    changed.balanceText === undefined && changed.riskPctText === undefined
      ? state
      : {
          ...state,
          balanceText: changed.balanceText ?? state.balanceText,
          riskPctText: changed.riskPctText ?? state.riskPctText,
        };
  return { state: sized, accounts: next };
}
