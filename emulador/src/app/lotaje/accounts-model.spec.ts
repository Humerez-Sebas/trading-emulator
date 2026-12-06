import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_NAME_MAX,
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  PRIMARY_ACCOUNT_ID,
  addAccount,
  deriveAccounts,
  isMultiAccount,
  nextAccountId,
  removeExtraAccount,
  removePrimaryAccount,
  setPrimaryEnabled,
  setPrimaryName,
  setRiskMode,
  updateExtraAccount,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { INITIAL_STATE, deriveLots, type LotajeState } from './sizing-view-model';

const xau: LotajeState = {
  ...INITIAL_STATE,
  balanceText: '100000',
  riskPctText: '1',
  symbolText: 'XAUUSD',
  method: 'distance',
  distanceText: '5',
};

function extra(over: Partial<ExtraAccount> & { id: string }): ExtraAccount {
  return { name: 'X', balanceText: '', riskPctText: '1', enabled: true, ...over };
}

function withExtras(
  extras: readonly ExtraAccount[],
  over: Partial<AccountsState> = {},
): AccountsState {
  return { ...INITIAL_ACCOUNTS, extras, ...over };
}

describe('isMultiAccount / nextAccountId', () => {
  it('is single with no extras and multi otherwise', () => {
    expect(isMultiAccount(INITIAL_ACCOUNTS)).toBe(false);
    expect(isMultiAccount(withExtras([extra({ id: 'a1' })]))).toBe(true);
  });

  it('generates a1 when empty and max+1 otherwise (ignoring non a<n> ids)', () => {
    expect(nextAccountId(INITIAL_ACCOUNTS)).toBe('a1');
    expect(nextAccountId(withExtras([extra({ id: 'a1' }), extra({ id: 'a4' })]))).toBe('a5');
    expect(nextAccountId(withExtras([extra({ id: 'zz' }), extra({ id: 'a2x' })]))).toBe('a1');
  });

  it('does not reuse an id after removing the highest one then adding', () => {
    let a = addAccount(INITIAL_ACCOUNTS, '1');
    a = addAccount(a, '1');
    expect(a.extras.map((e) => e.id)).toEqual(['a1', 'a2']);
    a = removeExtraAccount(a, 'a1');
    a = addAccount(a, '1');
    expect(a.extras.map((e) => e.id)).toEqual(['a2', 'a3']);
  });
});

describe('addAccount', () => {
  it('appends an enabled blank account inheriting the risk text, named Cuenta 2', () => {
    const a = addAccount(INITIAL_ACCOUNTS, '0.75');
    expect(a.extras).toEqual([
      { id: 'a1', name: 'Cuenta 2', balanceText: '', riskPctText: '0.75', enabled: true },
    ]);
    expect(INITIAL_ACCOUNTS.extras).toEqual([]);
  });

  it('names the new account by its position (T5), skipping any name already taken, honouring primaryName', () => {
    let a = addAccount(INITIAL_ACCOUNTS, '1'); // Cuenta 2
    a = addAccount(a, '1'); // Cuenta 3
    a = addAccount(a, '1'); // Cuenta 4
    a = removeExtraAccount(a, 'a2'); // extras: Cuenta 2, Cuenta 4
    // Position 4 is taken by the surviving Cuenta 4, so the name moves on to 5
    // (it is no longer «the smallest free number»: Alt+N counts by position).
    expect(addAccount(a, '1').extras.at(-1)?.name).toBe('Cuenta 5');
    const b = setPrimaryName(INITIAL_ACCOUNTS, 'Cuenta 2');
    expect(addAccount(b, '1').extras[0].name).toBe('Cuenta 3');
  });

  it('is a same-reference no-op at the MAX_ACCOUNTS cap', () => {
    let a = INITIAL_ACCOUNTS;
    for (let i = 0; i < MAX_ACCOUNTS - 1; i++) a = addAccount(a, '1');
    expect(1 + a.extras.length).toBe(MAX_ACCOUNTS);
    expect(addAccount(a, '1')).toBe(a);
  });
});

describe('updateExtraAccount', () => {
  const base = withExtras([extra({ id: 'a1', name: 'A' }), extra({ id: 'a2', name: 'B' })]);

  it('patches only the targeted account', () => {
    const a = updateExtraAccount(base, 'a2', { balanceText: '5000', enabled: false });
    expect(a.extras[0]).toBe(base.extras[0]);
    expect(a.extras[1]).toEqual({ ...base.extras[1], balanceText: '5000', enabled: false });
  });

  it('cuts names to ACCOUNT_NAME_MAX', () => {
    const a = updateExtraAccount(base, 'a1', { name: 'x'.repeat(ACCOUNT_NAME_MAX + 10) });
    expect(a.extras[0].name).toHaveLength(ACCOUNT_NAME_MAX);
  });

  it('returns the same reference for an unknown id', () => {
    expect(updateExtraAccount(base, 'a9', { name: 'Z' })).toBe(base);
  });
});

describe('removeExtraAccount', () => {
  it('removes the account and keeps order', () => {
    const base = withExtras([extra({ id: 'a1' }), extra({ id: 'a2' }), extra({ id: 'a3' })]);
    expect(removeExtraAccount(base, 'a2').extras.map((e) => e.id)).toEqual(['a1', 'a3']);
  });

  it('resets primaryEnabled to true when the last extra goes (D.22.4)', () => {
    const base = withExtras([extra({ id: 'a1' })], { primaryEnabled: false });
    const a = removeExtraAccount(base, 'a1');
    expect(a.extras).toEqual([]);
    expect(a.primaryEnabled).toBe(true);
  });

  it('returns the same reference for an unknown id', () => {
    const base = withExtras([extra({ id: 'a1' })]);
    expect(removeExtraAccount(base, 'nope')).toBe(base);
  });
});

describe('removePrimaryAccount', () => {
  it('is a no-op (same refs) when there are no extras', () => {
    const r = removePrimaryAccount(xau, INITIAL_ACCOUNTS);
    expect(r.state).toBe(xau);
    expect(r.accounts).toBe(INITIAL_ACCOUNTS);
  });

  it('promotes extras[0] in shared mode and keeps the shared risk %', () => {
    const a = withExtras(
      [
        extra({
          id: 'a1',
          name: 'Fondeo',
          balanceText: '50000',
          riskPctText: '0.5',
          enabled: false,
        }),
        extra({ id: 'a2', name: 'Otra', balanceText: '9', enabled: true }),
      ],
      { primaryName: 'Vieja' },
    );
    const r = removePrimaryAccount(xau, a);
    expect(r.state.balanceText).toBe('50000');
    expect(r.state.riskPctText).toBe('1');
    expect(r.accounts.primaryName).toBe('Fondeo');
    expect(r.accounts.primaryEnabled).toBe(false);
    expect(r.accounts.extras.map((e) => e.id)).toEqual(['a2']);
  });

  it('takes the promoted risk % in per-account mode', () => {
    const a = withExtras(
      [
        extra({ id: 'a1', name: 'F', balanceText: '50000', riskPctText: '0.5' }),
        extra({ id: 'a2' }),
      ],
      { riskMode: 'per-account' },
    );
    expect(removePrimaryAccount(xau, a).state.riskPctText).toBe('0.5');
  });

  it('forces primaryEnabled true when the promoted account was the only extra', () => {
    const a = withExtras([extra({ id: 'a1', enabled: false })], { primaryEnabled: true });
    const r = removePrimaryAccount(xau, a);
    expect(r.accounts.extras).toEqual([]);
    expect(r.accounts.primaryEnabled).toBe(true);
  });

  it('does not touch the other LotajeState fields', () => {
    const a = withExtras([extra({ id: 'a1', balanceText: '7' })]);
    const r = removePrimaryAccount(xau, a);
    expect({ ...r.state, balanceText: xau.balanceText }).toEqual(xau);
  });
});

describe('setRiskMode / setPrimaryName / setPrimaryEnabled', () => {
  it('setRiskMode returns the same ref when equal and never touches risk texts', () => {
    const a = withExtras([extra({ id: 'a1', riskPctText: '0.3' })]);
    expect(setRiskMode(a, 'shared')).toBe(a);
    const b = setRiskMode(a, 'per-account');
    expect(b.riskMode).toBe('per-account');
    expect(b.extras).toBe(a.extras);
    const c = setRiskMode(b, 'shared');
    expect(c.extras[0].riskPctText).toBe('0.3');
  });

  it('setPrimaryName cuts to ACCOUNT_NAME_MAX', () => {
    const a = setPrimaryName(INITIAL_ACCOUNTS, 'y'.repeat(100));
    expect(a.primaryName).toHaveLength(ACCOUNT_NAME_MAX);
  });

  it('setPrimaryEnabled is ignored while extras is empty, applies otherwise', () => {
    expect(setPrimaryEnabled(INITIAL_ACCOUNTS, false)).toBe(INITIAL_ACCOUNTS);
    const a = withExtras([extra({ id: 'a1' })]);
    expect(setPrimaryEnabled(a, false).primaryEnabled).toBe(false);
    expect(setPrimaryEnabled(a, true)).toBe(a);
  });
});

describe('deriveAccounts — golden values (XAUUSD, distance 5)', () => {
  it('shared 1%: 100k -> 2 lots, 50k -> 1 lot, total actual $1 500', () => {
    const a = withExtras([extra({ id: 'a1', balanceText: '50000', riskPctText: '9' })]);
    const d = deriveAccounts(xau, a);
    expect(d.rows.map((r) => r.derived.lots)).toEqual([2, 1]);
    expect(d.rows[1].effectiveRiskPctText).toBe('1');
    expect(d.enabledCount).toBe(2);
    expect(d.validEnabledCount).toBe(2);
    expect(d.totalRequestedRiskUsd).toBe(1500);
    expect(d.totalActualRiskUsd).toBe(1500);
  });

  it('per-account: extra at 0.5% -> 0.5 lots, total $1 250', () => {
    const a = withExtras([extra({ id: 'a1', balanceText: '50000', riskPctText: '0.5' })], {
      riskMode: 'per-account',
    });
    const d = deriveAccounts(xau, a);
    expect(d.rows.map((r) => r.derived.lots)).toEqual([2, 0.5]);
    expect(d.rows[0].effectiveRiskPctText).toBe('1');
    expect(d.rows[1].effectiveRiskPctText).toBe('0.5');
    expect(d.totalActualRiskUsd).toBe(1250);
  });

  it('10 000 at 1% -> 0.2 lots', () => {
    const a = withExtras([extra({ id: 'a1', balanceText: '10000' })]);
    expect(deriveAccounts(xau, a).rows[1].derived.lots).toBe(0.2);
  });

  it('switching modes back and forth restores the per-account figures', () => {
    const a = withExtras([extra({ id: 'a1', balanceText: '50000', riskPctText: '0.5' })], {
      riskMode: 'per-account',
    });
    const perBefore = deriveAccounts(xau, a);
    const shared = deriveAccounts(xau, setRiskMode(a, 'shared'));
    expect(shared.rows[1].derived.lots).toBe(1);
    const perAfter = deriveAccounts(xau, setRiskMode(setRiskMode(a, 'shared'), 'per-account'));
    expect(perAfter).toEqual(perBefore);
  });
});

describe('deriveAccounts — D.22.3 single formula', () => {
  const states: LotajeState[] = [
    xau,
    { ...xau, symbolText: 'EURUSD', distanceText: '20' },
    { ...xau, method: 'prices', entryText: '2000', slText: '1995' },
    { ...xau, riskPctText: 'abc' },
    INITIAL_STATE,
  ];
  const accounts: AccountsState[] = [
    INITIAL_ACCOUNTS,
    withExtras([
      extra({ id: 'a1', balanceText: '50000', riskPctText: '0.5' }),
      extra({ id: 'a2', balanceText: '', enabled: false }),
      extra({ id: 'a3', balanceText: '1e400' }),
    ]),
    withExtras([extra({ id: 'a1', balanceText: '123.45', riskPctText: '2' })], {
      riskMode: 'per-account',
    }),
  ];

  for (const [si, state] of states.entries()) {
    for (const [ai, acc] of accounts.entries()) {
      it(`every row deep-equals deriveLots (state ${si}, accounts ${ai})`, () => {
        const d = deriveAccounts(state, acc);
        expect(d.rows[0].derived).toEqual(deriveLots(state));
        for (const row of d.rows) {
          expect(row.derived).toEqual(
            deriveLots({
              ...state,
              balanceText: row.balanceText,
              riskPctText: row.effectiveRiskPctText,
            }),
          );
        }
      });
    }
  }
});

describe('deriveAccounts — rows, enabled and validity', () => {
  it('single account: one enabled primary row with PRIMARY_ACCOUNT_ID', () => {
    const d = deriveAccounts(xau, INITIAL_ACCOUNTS);
    expect(d.rows).toHaveLength(1);
    expect(d.rows[0]).toMatchObject({
      id: PRIMARY_ACCOUNT_ID,
      name: INITIAL_ACCOUNTS.primaryName,
      enabled: true,
      balanceText: '100000',
      effectiveRiskPctText: '1',
    });
    expect(d.enabledCount).toBe(1);
    expect(d.validEnabledCount).toBe(1);
  });

  it('a lone primary is enabled even if primaryEnabled is false (D.22.4)', () => {
    const d = deriveAccounts(xau, { ...INITIAL_ACCOUNTS, primaryEnabled: false });
    expect(d.rows[0].enabled).toBe(true);
  });

  it('excludes disabled rows from counts and totals but keeps them in rows', () => {
    const a = withExtras([extra({ id: 'a1', balanceText: '50000', enabled: false })]);
    const d = deriveAccounts(xau, a);
    expect(d.rows).toHaveLength(2);
    expect(d.rows[1].enabled).toBe(false);
    expect(d.enabledCount).toBe(1);
    expect(d.totalActualRiskUsd).toBe(1000);
  });

  it('excludes invalid rows (blank balance, 1e400) from validEnabledCount and totals', () => {
    const a = withExtras([
      extra({ id: 'a1', balanceText: '' }),
      extra({ id: 'a2', balanceText: '1e400' }),
      extra({ id: 'a3', balanceText: '50000' }),
    ]);
    const d = deriveAccounts(xau, a);
    expect(d.rows).toHaveLength(4);
    expect(d.enabledCount).toBe(4);
    expect(d.validEnabledCount).toBe(2);
    expect(d.totalRequestedRiskUsd).toBe(1500);
    expect(d.totalActualRiskUsd).toBe(1500);
    for (const r of d.rows.slice(1, 3)) {
      const ok = r.derived.invalidReason === null && Number.isFinite(r.derived.lots);
      expect(ok).toBe(false);
    }
  });

  it('with primary disabled and no valid extras, totals are zero', () => {
    const a = withExtras([extra({ id: 'a1', balanceText: '' })], { primaryEnabled: false });
    const d = deriveAccounts(xau, a);
    expect(d.enabledCount).toBe(1);
    expect(d.validEnabledCount).toBe(0);
    expect(d.totalRequestedRiskUsd).toBe(0);
    expect(d.totalActualRiskUsd).toBe(0);
  });

  it('with nothing enabled, enabledCount is 0', () => {
    const a = withExtras([extra({ id: 'a1', enabled: false })], { primaryEnabled: false });
    const d = deriveAccounts(xau, a);
    expect(d.enabledCount).toBe(0);
    expect(d.validEnabledCount).toBe(0);
  });
});
