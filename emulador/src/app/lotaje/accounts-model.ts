/**
 * RFC-022 — multi-account sizing (docs/architecture/rfcs/022-calculadora-multicuenta.md).
 *
 * CONTRACT SCAFFOLD (Wave 0, orchestrator): types and named limits only, zero
 * runtime behaviour. Task 1 adds the pure operations and `deriveAccounts` to
 * this file; Task 2 consumes these types for persistence. Neither task may
 * change a type declared here without an orchestrator decision recorded in
 * `.superpowers/rfc-022/dev-log.md`.
 *
 * Framework-free like every sibling under `lotaje/` (RFC-020 §7.1 item 6):
 * no Angular, no NgRx, no `state/*`, no `domain/chart`.
 *
 * D.22.1 — account 1 is NOT modelled here. Its size and risk stay
 * `LotajeState.balanceText` / `riskPctText`, persisted under the unchanged
 * `emulador.calculadora` key. Only accounts 2…N, the risk mode and account 1's
 * name/enabled flag live in `AccountsState`.
 */
import type { LotajeDerived } from './sizing-view-model';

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
}

export interface AccountsState {
  readonly riskMode: RiskMode;
  /** Account 1's display name. */
  readonly primaryName: string;
  /** Account 1's include flag. Always `true` when `extras` is empty (D.22.4). */
  readonly primaryEnabled: boolean;
  /** Accounts 2…N in display order. At most `MAX_ACCOUNTS - 1` entries. */
  readonly extras: readonly ExtraAccount[];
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
