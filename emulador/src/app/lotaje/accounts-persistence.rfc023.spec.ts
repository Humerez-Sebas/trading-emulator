import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_ACCOUNTS, type AccountsState } from './accounts-model';
import {
  LOTAJE_ACCOUNTS_STORAGE_KEY,
  loadLotajeAccounts,
  saveLotajeAccounts,
} from './accounts-persistence';

/** RFC-023 T2 (D.23.5): additive persistence of broker and risk unit. */
describe('lotaje accounts persistence — RFC-023 fields', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(LOTAJE_STORAGE_KEY);
    localStorage.removeItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
  });

  function winWith(stored?: string): { win: Window; written: () => string | null } {
    const store = new Map<string, string>();
    if (stored !== undefined) store.set(LOTAJE_ACCOUNTS_STORAGE_KEY, stored);
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as unknown as Storage;
    return {
      win: { localStorage: storage } as unknown as Window,
      written: () => store.get(LOTAJE_ACCOUNTS_STORAGE_KEY) ?? null,
    };
  }

  // Literal payload exactly as the pre-RFC-023 code wrote it.
  const LEGACY =
    '{"v":1,"riskMode":"per-account","primaryName":"Cuenta 1","primaryEnabled":true,' +
    '"extras":[{"id":"a1","name":"Cuenta 2","balanceText":"50000","riskPctText":"0.5","enabled":false}]}';

  it('a legacy payload loads with no new key and re-saves byte-identical', () => {
    const { win, written } = winWith(LEGACY);
    const loaded = loadLotajeAccounts(win);
    expect(loaded).toEqual({
      riskMode: 'per-account',
      primaryName: 'Cuenta 1',
      primaryEnabled: true,
      extras: [
        { id: 'a1', name: 'Cuenta 2', balanceText: '50000', riskPctText: '0.5', enabled: false },
      ],
    });
    expect(Object.keys(loaded)).toEqual(['riskMode', 'primaryName', 'primaryEnabled', 'extras']);
    expect(Object.keys(loaded.extras[0])).toEqual([
      'id',
      'name',
      'balanceText',
      'riskPctText',
      'enabled',
    ]);
    saveLotajeAccounts(win, loaded);
    expect(written()).toBe(LEGACY);
  });

  it('a state with no new fields serializes with exactly the pre-existing key lists', () => {
    const { win, written } = winWith();
    saveLotajeAccounts(win, {
      ...INITIAL_ACCOUNTS,
      extras: [{ id: 'a1', name: 'B', balanceText: '1', riskPctText: '1', enabled: true }],
    });
    const parsed = JSON.parse(written() as string) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual([
      'v',
      'riskMode',
      'primaryName',
      'primaryEnabled',
      'extras',
    ]);
    expect(Object.keys((parsed['extras'] as object[])[0])).toEqual([
      'id',
      'name',
      'balanceText',
      'riskPctText',
      'enabled',
    ]);
  });

  const full: AccountsState = {
    ...INITIAL_ACCOUNTS,
    primaryBroker: 'exness',
    primaryRiskUnit: 'usd',
    primaryRiskUsdText: '500',
    extras: [
      {
        id: 'a1',
        name: 'Cuenta 2',
        balanceText: '100',
        riskPctText: '1',
        enabled: true,
        broker: 'fundednext',
        riskUnit: 'usd',
        riskUsdText: '250',
      },
    ],
  };

  it('round-trips every new field, on account 1 and on an extra', () => {
    const { win } = winWith();
    saveLotajeAccounts(win, full);
    expect(loadLotajeAccounts(win)).toEqual(full);
  });

  it('writes the new keys after the existing ones', () => {
    const { win, written } = winWith();
    saveLotajeAccounts(win, full);
    const parsed = JSON.parse(written() as string) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual([
      'v',
      'riskMode',
      'primaryName',
      'primaryEnabled',
      'extras',
      'primaryBroker',
      'primaryRiskUnit',
      'primaryRiskUsdText',
    ]);
    expect(Object.keys((parsed['extras'] as object[])[0])).toEqual([
      'id',
      'name',
      'balanceText',
      'riskPctText',
      'enabled',
      'broker',
      'riskUnit',
      'riskUsdText',
    ]);
  });

  it('round-trips each field alone', () => {
    for (const patch of [
      { primaryBroker: 'ftmo' },
      { primaryRiskUnit: 'usd' },
      { primaryRiskUsdText: '9' },
    ] as const) {
      const { win } = winWith();
      const state = { ...INITIAL_ACCOUNTS, ...patch } as AccountsState;
      saveLotajeAccounts(win, state);
      expect(loadLotajeAccounts(win)).toEqual(state);
    }
  });

  it('drops invalid values field by field and keeps the account', () => {
    const payload = JSON.stringify({
      v: 1,
      riskMode: 'shared',
      primaryName: 'Cuenta 1',
      primaryEnabled: true,
      primaryBroker: 'EXNESS',
      primaryRiskUnit: 'eur',
      primaryRiskUsdText: 5,
      extras: [
        {
          id: 'a1',
          name: 'B',
          balanceText: '1',
          riskPctText: '1',
          enabled: true,
          broker: 42,
          riskUnit: 'pct',
          riskUsdText: '',
        },
        {
          id: 'a2',
          name: 'C',
          balanceText: '1',
          riskPctText: '1',
          enabled: true,
          broker: 'unknown-broker',
          riskUnit: 'usd',
          riskUsdText: 7,
        },
      ],
    });
    const loaded = loadLotajeAccounts(winWith(payload).win);
    expect(loaded).toEqual({
      riskMode: 'shared',
      primaryName: 'Cuenta 1',
      primaryEnabled: true,
      extras: [
        { id: 'a1', name: 'B', balanceText: '1', riskPctText: '1', enabled: true },
        { id: 'a2', name: 'C', balanceText: '1', riskPctText: '1', enabled: true, riskUnit: 'usd' },
      ],
    });
    expect('primaryBroker' in loaded).toBe(false);
  });

  it('does not touch the legacy calculator key', () => {
    const { win } = winWith();
    const spy = vi.spyOn(win.localStorage, 'setItem');
    saveLotajeAccounts(win, full);
    expect(spy.mock.calls.map((c) => c[0])).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
  });
});
