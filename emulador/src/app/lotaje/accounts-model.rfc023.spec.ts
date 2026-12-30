import { describe, expect, it } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  addAccount,
  deriveAccounts,
  removePrimaryAccount,
  setPrimaryBroker,
  setPrimaryRiskUnit,
  setPrimaryRiskUsdText,
  setRiskMode,
  updateExtraAccount,
  primarySizing,
  extraSizing,
  type AccountsState,
} from './accounts-model';
import { DEFAULT_ACCOUNT_SIZING, INITIAL_STATE, type LotajeState } from './sizing-view-model';

/** RFC-023 T1 — accounts model: broker and risk unit per account. */
const us30: LotajeState = {
  ...INITIAL_STATE,
  balanceText: '10000',
  riskPctText: '1',
  symbolText: 'US30',
  method: 'distance',
  distanceText: '178.9',
};

function twoAccounts(): AccountsState {
  return addAccount(INITIAL_ACCOUNTS, '1');
}

describe('canonical absence (plan Wave 0)', () => {
  it('clearing a field that is absent returns the same reference', () => {
    expect(setPrimaryBroker(INITIAL_ACCOUNTS, null)).toBe(INITIAL_ACCOUNTS);
    expect(setPrimaryRiskUnit(INITIAL_ACCOUNTS, 'pct')).toBe(INITIAL_ACCOUNTS);
    expect(setPrimaryRiskUsdText(INITIAL_ACCOUNTS, '')).toBe(INITIAL_ACCOUNTS);
  });

  it('setting the same value returns the same reference', () => {
    const a = setPrimaryBroker(INITIAL_ACCOUNTS, 'exness');
    expect(setPrimaryBroker(a, 'exness')).toBe(a);
    const u = setPrimaryRiskUnit(INITIAL_ACCOUNTS, 'usd');
    expect(setPrimaryRiskUnit(u, 'usd')).toBe(u);
    const t = setPrimaryRiskUsdText(INITIAL_ACCOUNTS, '500');
    expect(setPrimaryRiskUsdText(t, '500')).toBe(t);
  });

  it('setting then clearing leaves no key behind', () => {
    const a = setPrimaryBroker(INITIAL_ACCOUNTS, 'exness');
    expect(a.primaryBroker).toBe('exness');
    const back = setPrimaryBroker(a, null);
    expect('primaryBroker' in back).toBe(false);
    expect(back).toEqual(INITIAL_ACCOUNTS);
    const u = setPrimaryRiskUnit(setPrimaryRiskUnit(INITIAL_ACCOUNTS, 'usd'), 'pct');
    expect('primaryRiskUnit' in u).toBe(false);
    const t = setPrimaryRiskUsdText(setPrimaryRiskUsdText(INITIAL_ACCOUNTS, '5'), '');
    expect('primaryRiskUsdText' in t).toBe(false);
  });

  it('extra patches follow the same rule', () => {
    const a = twoAccounts();
    const id = a.extras[0].id;
    const set = updateExtraAccount(a, id, { broker: 'ftmo', riskUnit: 'usd', riskUsdText: '7' });
    expect(set.extras[0]).toMatchObject({ broker: 'ftmo', riskUnit: 'usd', riskUsdText: '7' });
    const cleared = updateExtraAccount(set, id, { broker: null, riskUnit: 'pct', riskUsdText: '' });
    expect('broker' in cleared.extras[0]).toBe(false);
    expect('riskUnit' in cleared.extras[0]).toBe(false);
    expect('riskUsdText' in cleared.extras[0]).toBe(false);
    expect(cleared).toEqual(a);
  });

  it('a patch that does not touch the new fields keeps them', () => {
    const a = updateExtraAccount(twoAccounts(), 'a1', { broker: 'exness' });
    const b = updateExtraAccount(a, 'a1', { name: 'X' });
    expect(b.extras[0].broker).toBe('exness');
  });
});

describe('sizing helpers', () => {
  it('map absence to the defaults', () => {
    expect(primarySizing(INITIAL_ACCOUNTS)).toEqual(DEFAULT_ACCOUNT_SIZING);
    expect(extraSizing(twoAccounts().extras[0])).toEqual(DEFAULT_ACCOUNT_SIZING);
    const a = setPrimaryRiskUsdText(
      setPrimaryRiskUnit(setPrimaryBroker(INITIAL_ACCOUNTS, 'exness'), 'usd'),
      '50',
    );
    expect(primarySizing(a)).toEqual({ broker: 'exness', riskUnit: 'usd', riskUsdText: '50' });
  });
});

describe('addAccount inheritance (D.23.2)', () => {
  it('inherits account 1 unit and $ text when not default, never the broker', () => {
    let a = setPrimaryBroker(INITIAL_ACCOUNTS, 'exness');
    a = setPrimaryRiskUnit(a, 'usd');
    a = setPrimaryRiskUsdText(a, '250');
    const b = addAccount(a, '1');
    expect(b.extras[0].riskUnit).toBe('usd');
    expect(b.extras[0].riskUsdText).toBe('250');
    expect('broker' in b.extras[0]).toBe(false);
  });

  it('with defaults the new extra has no new keys', () => {
    const e = twoAccounts().extras[0];
    expect(Object.keys(e).sort()).toEqual(['balanceText', 'enabled', 'id', 'name', 'riskPctText']);
  });
});

describe('deriveAccounts with brokers and USD (owner cases, multi rows)', () => {
  it('Exness vs FundedNext for the same question: 0.56 vs 0.06', () => {
    let a = twoAccounts();
    a = setPrimaryBroker(a, 'exness');
    a = updateExtraAccount(a, 'a1', { broker: 'fundednext', balanceText: '10000' });
    const d = deriveAccounts(us30, a);
    expect(d.rows[0].derived.lots).toBe(0.56);
    expect(d.rows[0].broker).toBe('exness');
    expect(d.rows[1].derived.lots).toBe(0.06);
    expect(d.rows[1].broker).toBe('fundednext');
  });

  it('the broker applies in shared mode too', () => {
    let a = twoAccounts();
    a = updateExtraAccount(a, 'a1', { broker: 'fundednext', balanceText: '10000' });
    expect(a.riskMode).toBe('shared');
    expect(deriveAccounts(us30, a).rows[1].derived.contractSize).toBe(10);
  });

  it('shared mode with USD: every account gets the same USD', () => {
    let a = twoAccounts();
    a = setPrimaryRiskUnit(setPrimaryRiskUsdText(a, '1000'), 'usd');
    a = updateExtraAccount(a, 'a1', { balanceText: '', riskPctText: '5', riskUnit: 'pct' });
    const s = { ...us30, distanceText: '50' };
    const d = deriveAccounts(s, a);
    expect(d.rows[0].derived.lots).toBe(20);
    expect(d.rows[1].derived.lots).toBe(20);
    expect(d.rows[1].effectiveRiskUnit).toBe('usd');
    expect(d.rows[1].effectiveRiskUsdText).toBe('1000');
    expect(d.rows[1].derived.invalidReason).toBeNull();
  });

  it('per-account mode uses each account own unit and text', () => {
    let a = setRiskMode(twoAccounts(), 'per-account');
    a = updateExtraAccount(a, 'a1', {
      balanceText: '10000',
      riskUnit: 'usd',
      riskUsdText: '500',
      riskPctText: '2',
    });
    const s = { ...us30, distanceText: '50' };
    const d = deriveAccounts(s, a);
    expect(d.rows[0].effectiveRiskUnit).toBe('pct');
    expect(d.rows[0].derived.lots).toBe(2);
    expect(d.rows[1].effectiveRiskUnit).toBe('usd');
    expect(d.rows[1].effectiveRiskUsdText).toBe('500');
    expect(d.rows[1].derived.lots).toBe(10);
  });

  it('with defaults rows carry neutral new fields', () => {
    const d = deriveAccounts(us30, twoAccounts());
    for (const r of d.rows) {
      expect(r.broker).toBeNull();
      expect(r.effectiveRiskUnit).toBe('pct');
      expect(r.effectiveRiskUsdText).toBe('');
    }
  });
});

describe('unit switch never loses a text (P4)', () => {
  it('pct -> usd -> pct keeps both', () => {
    const a = setPrimaryRiskUnit(
      setPrimaryRiskUsdText(setPrimaryRiskUnit(INITIAL_ACCOUNTS, 'usd'), '300'),
      'pct',
    );
    expect(a.primaryRiskUsdText).toBe('300');
    const e = updateExtraAccount(twoAccounts(), 'a1', {
      riskPctText: '2',
      riskUsdText: '9',
      riskUnit: 'usd',
    });
    const back = updateExtraAccount(e, 'a1', { riskUnit: 'pct' });
    expect(back.extras[0].riskPctText).toBe('2');
    expect(back.extras[0].riskUsdText).toBe('9');
  });

  it('setRiskMode never touches any unit or text', () => {
    let a = setPrimaryRiskUnit(setPrimaryRiskUsdText(twoAccounts(), '40'), 'usd');
    a = updateExtraAccount(a, 'a1', { riskUnit: 'usd', riskUsdText: '9' });
    const b = setRiskMode(a, 'per-account');
    expect(b.primaryRiskUnit).toBe('usd');
    expect(b.primaryRiskUsdText).toBe('40');
    expect(b.extras[0].riskUnit).toBe('usd');
    expect(b.extras[0].riskUsdText).toBe('9');
  });
});

describe('removePrimaryAccount (D.22.1 mirror)', () => {
  const state = us30;

  it('promotes the broker; clears primaryBroker when the promoted has none', () => {
    let a = setPrimaryBroker(twoAccounts(), 'exness');
    expect(removePrimaryAccount(state, a).accounts.primaryBroker).toBeUndefined();
    expect('primaryBroker' in removePrimaryAccount(state, a).accounts).toBe(false);
    a = updateExtraAccount(a, 'a1', { broker: 'ftmo' });
    expect(removePrimaryAccount(state, a).accounts.primaryBroker).toBe('ftmo');
  });

  it('per-account mode: promoted unit and $ become account 1s', () => {
    let a = setRiskMode(twoAccounts(), 'per-account');
    a = setPrimaryRiskUnit(a, 'usd');
    a = updateExtraAccount(a, 'a1', { riskUnit: 'usd', riskUsdText: '77' });
    const r = removePrimaryAccount(state, a).accounts;
    expect(r.primaryRiskUnit).toBe('usd');
    expect(r.primaryRiskUsdText).toBe('77');
    const b = updateExtraAccount(a, 'a1', { riskUnit: 'pct', riskUsdText: '' });
    const r2 = removePrimaryAccount(state, b).accounts;
    expect('primaryRiskUnit' in r2).toBe(false);
    expect('primaryRiskUsdText' in r2).toBe(false);
  });

  it('shared mode: account 1 unit and $ stay (they are the common field)', () => {
    let a = setPrimaryRiskUnit(setPrimaryRiskUsdText(twoAccounts(), '40'), 'usd');
    a = updateExtraAccount(a, 'a1', { riskUnit: 'pct', riskUsdText: '' });
    const r = removePrimaryAccount(state, a).accounts;
    expect(r.primaryRiskUnit).toBe('usd');
    expect(r.primaryRiskUsdText).toBe('40');
  });
});
