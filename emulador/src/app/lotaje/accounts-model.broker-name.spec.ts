import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_NAME_MAX,
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  PRIMARY_ACCOUNT_ID,
  chooseBroker,
  nameForBroker,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { CALCULATOR_BROKERS } from './brokers';

/** RFC-024 D.24.12 — choosing a broker names the account, unless the trader already did. */
describe('accounts-model: the name a broker gives (RFC-024 D.24.12)', () => {
  const extra = (n: number, over: Partial<ExtraAccount> = {}): ExtraAccount => ({
    id: `a${n}`,
    name: `Cuenta ${n + 1}`,
    balanceText: '',
    riskPctText: '1',
    enabled: true,
    ...over,
  });
  const accountsOf = (primaryName: string, ...extras: ExtraAccount[]): AccountsState => ({
    ...INITIAL_ACCOUNTS,
    primaryName,
    extras,
  });

  it('names account 1 and an extra after their broker', () => {
    let a = accountsOf('Cuenta 1', extra(1));
    a = chooseBroker(a, PRIMARY_ACCOUNT_ID, 'ftmo');
    a = chooseBroker(a, 'a1', 'exness');

    expect([a.primaryBroker, a.primaryName]).toEqual(['ftmo', 'FTMO Demo']);
    expect([a.extras[0].broker, a.extras[0].name]).toEqual(['exness', 'Exness Demo']);
  });

  it('numbers the second and third account of a broker, account 1 included', () => {
    let a = accountsOf('Cuenta 1', extra(1), extra(2));
    a = chooseBroker(a, PRIMARY_ACCOUNT_ID, 'exness');
    a = chooseBroker(a, 'a1', 'exness');
    a = chooseBroker(a, 'a2', 'exness');

    expect([a.primaryName, ...a.extras.map((e) => e.name)]).toEqual([
      'Exness Demo',
      'Exness Demo 2',
      'Exness Demo 3',
    ]);
  });

  it('an account never counts as a namesake of itself', () => {
    const a = accountsOf('Cuenta 1', extra(1, { name: 'Exness Demo', broker: 'ftmo' }));
    expect(chooseBroker(a, 'a1', 'exness').extras[0].name).toBe('Exness Demo');
  });

  it.each(['', '  ', 'Cuenta 2', 'FTMO Demo', 'FTMO Demo 4'])(
    'replaces «%s», which nobody typed',
    (name) => {
      const a = accountsOf('Uno', extra(1, { name }));
      expect(chooseBroker(a, 'a1', 'exness').extras[0].name).toBe('Exness Demo');
    },
  );

  it.each([
    'Exness personal',
    'Cuenta principal',
    'Cuenta 2 real',
    'Mi FTMO Demo',
    'FTMO Demo real',
  ])('keeps «%s», which the trader typed', (name) => {
    const a = accountsOf(name, extra(1, { name }));
    expect(chooseBroker(a, PRIMARY_ACCOUNT_ID, 'exness').primaryName).toBe(name);
    expect(chooseBroker(a, 'a1', 'exness').extras[0].name).toBe(name);
  });

  it('taking the broker away leaves the name', () => {
    const a = accountsOf('Uno', extra(1, { name: 'Exness Demo', broker: 'exness' }));
    const [account] = chooseBroker(a, 'a1', null).extras;
    expect(account.name).toBe('Exness Demo');
    expect(account.broker).toBeUndefined();
  });

  it('an unknown account changes nothing', () => {
    const a = accountsOf('Uno', extra(1));
    expect(chooseBroker(a, 'a9', 'exness')).toBe(a);
  });

  it('every name it can give fits the name field', () => {
    for (const { id } of CALCULATOR_BROKERS) {
      let a = accountsOf(
        'Cuenta 1',
        ...Array.from({ length: MAX_ACCOUNTS - 1 }, (_, i) => extra(i + 1)),
      );
      a = chooseBroker(a, PRIMARY_ACCOUNT_ID, id);
      for (const e of a.extras) a = chooseBroker(a, e.id, id);
      const names = [a.primaryName, ...a.extras.map((e) => e.name)];
      expect(new Set(names).size).toBe(MAX_ACCOUNTS);
      expect(Math.max(...names.map((n) => n.length))).toBeLessThanOrEqual(ACCOUNT_NAME_MAX);
      // Each one is still recognised as automatic when the broker changes again.
      expect(nameForBroker(INITIAL_ACCOUNTS, 'a1', names[MAX_ACCOUNTS - 1], 'ftmo')).toBe(
        'FTMO Demo',
      );
    }
  });
});
