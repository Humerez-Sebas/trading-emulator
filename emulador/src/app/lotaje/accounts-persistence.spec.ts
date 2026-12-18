import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOTAJE_STORAGE_KEY } from './persistence';
import {
  ACCOUNT_NAME_MAX,
  DEFAULT_PRIMARY_NAME,
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import {
  LOTAJE_ACCOUNTS_STORAGE_KEY,
  loadLotajeAccounts,
  saveLotajeAccounts,
} from './accounts-persistence';

/**
 * RFC-022 Task T2 (D.22.5). Specs for the framework-free persistence of
 * `AccountsState` under its own key: per-field load guards (parse, don't
 * trust), best-effort save, the reserved-unread `v`, and the guarantee that
 * the legacy `emulador.calculadora` key is never touched.
 */
describe('lotaje accounts persistence', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    // isolate:false — never leak real-localStorage state across spec files.
    localStorage.removeItem(LOTAJE_STORAGE_KEY);
    localStorage.removeItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
  });

  function fakeStorage(initial?: Record<string, string>): Storage {
    const store = new Map<string, string>(initial ? Object.entries(initial) : []);
    return {
      getItem: vi.fn((key: string) => (store.has(key) ? (store.get(key) as string) : null)),
      setItem: vi.fn((key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() {
        return store.size;
      },
    } as unknown as Storage;
  }

  function fakeWindow(storage: Storage): Window {
    return { localStorage: storage } as unknown as Window;
  }

  function extra(n: number, over: Partial<ExtraAccount> = {}): ExtraAccount {
    return {
      id: `a${n}`,
      name: `Fondeo ${n}`,
      balanceText: '50000',
      riskPctText: '0.5',
      enabled: true,
      ...over,
    };
  }

  function multi(): AccountsState {
    return {
      riskMode: 'per-account',
      primaryName: 'Principal',
      primaryEnabled: false,
      extras: [extra(2), extra(3, { enabled: false, riskPctText: '2' })],
    };
  }

  function withRoot(root: unknown): Window {
    return fakeWindow(fakeStorage({ [LOTAJE_ACCOUNTS_STORAGE_KEY]: JSON.stringify(root) }));
  }

  it('exposes the dedicated key, distinct from the legacy one', () => {
    expect(LOTAJE_ACCOUNTS_STORAGE_KEY).toBe('emulador.calculadora.cuentas');
    expect(LOTAJE_ACCOUNTS_STORAGE_KEY).not.toBe(LOTAJE_STORAGE_KEY);
  });

  describe('load degrade', () => {
    it('missing key returns INITIAL_ACCOUNTS and reads exactly the new key', () => {
      const storage = fakeStorage();
      expect(loadLotajeAccounts(fakeWindow(storage))).toEqual(INITIAL_ACCOUNTS);
      expect(storage.getItem).toHaveBeenCalledTimes(1);
      expect(storage.getItem).toHaveBeenCalledWith(LOTAJE_ACCOUNTS_STORAGE_KEY);
    });

    it('malformed JSON returns INITIAL_ACCOUNTS without throwing', () => {
      const win = fakeWindow(fakeStorage({ [LOTAJE_ACCOUNTS_STORAGE_KEY]: 'not json {' }));
      expect(() => loadLotajeAccounts(win)).not.toThrow();
      expect(loadLotajeAccounts(win)).toEqual(INITIAL_ACCOUNTS);
    });

    it('null, array and primitive roots return INITIAL_ACCOUNTS', () => {
      for (const root of [null, [1, 2], 'oops', 42, true]) {
        expect(loadLotajeAccounts(withRoot(root))).toEqual(INITIAL_ACCOUNTS);
      }
    });

    it('a throwing localStorage getter returns INITIAL_ACCOUNTS', () => {
      const win = {
        get localStorage(): Storage {
          throw new Error('SecurityError');
        },
      } as unknown as Window;
      expect(loadLotajeAccounts(win)).toEqual(INITIAL_ACCOUNTS);
    });

    it('a throwing getItem returns INITIAL_ACCOUNTS', () => {
      const storage = fakeStorage();
      vi.mocked(storage.getItem).mockImplementation(() => {
        throw new Error('boom');
      });
      expect(loadLotajeAccounts(fakeWindow(storage))).toEqual(INITIAL_ACCOUNTS);
    });
  });

  describe('load per-field guards', () => {
    it('invalid riskMode falls back to shared; valid ones are kept', () => {
      expect(loadLotajeAccounts(withRoot({ riskMode: 'weird' })).riskMode).toBe('shared');
      expect(loadLotajeAccounts(withRoot({ riskMode: 3 })).riskMode).toBe('shared');
      expect(loadLotajeAccounts(withRoot({ riskMode: 'per-account' })).riskMode).toBe(
        'per-account',
      );
      expect(loadLotajeAccounts(withRoot({ riskMode: 'shared' })).riskMode).toBe('shared');
    });

    it('primaryName: non-string falls back, long string is cut to ACCOUNT_NAME_MAX', () => {
      expect(loadLotajeAccounts(withRoot({ primaryName: 7 })).primaryName).toBe(
        DEFAULT_PRIMARY_NAME,
      );
      const long = 'x'.repeat(ACCOUNT_NAME_MAX + 10);
      expect(loadLotajeAccounts(withRoot({ primaryName: long })).primaryName).toBe(
        'x'.repeat(ACCOUNT_NAME_MAX),
      );
      expect(loadLotajeAccounts(withRoot({ primaryName: 'Mi cuenta' })).primaryName).toBe(
        'Mi cuenta',
      );
    });

    it('primaryEnabled: non-boolean falls back to true', () => {
      const extras = [extra(2)];
      expect(loadLotajeAccounts(withRoot({ primaryEnabled: 'no', extras })).primaryEnabled).toBe(
        true,
      );
      expect(loadLotajeAccounts(withRoot({ primaryEnabled: false, extras })).primaryEnabled).toBe(
        false,
      );
    });

    it('extras not an array becomes []', () => {
      expect(loadLotajeAccounts(withRoot({ extras: { a2: 1 } })).extras).toEqual([]);
      expect(loadLotajeAccounts(withRoot({ extras: 'x' })).extras).toEqual([]);
    });

    it('each malformed field drops only its own entry', () => {
      const good = extra(2);
      const bad: unknown[] = [
        { ...extra(3), id: 3 },
        { ...extra(3), id: 'b3' },
        { ...extra(3), id: 'a' },
        { ...extra(3), id: 'a3x' },
        { ...extra(3), name: 5 },
        { ...extra(3), balanceText: null },
        { ...extra(3), riskPctText: 1 },
        { ...extra(3), enabled: 'yes' },
        null,
        [],
        'a4',
        7,
      ];
      const result = loadLotajeAccounts(
        withRoot({ primaryEnabled: false, extras: [...bad, good] }),
      );
      expect(result.extras).toEqual([good]);
      expect(result.primaryEnabled).toBe(false);
    });

    it('drops duplicate ids, keeping the first', () => {
      const first = extra(2, { name: 'first' });
      const dup = extra(2, { name: 'dup' });
      const other = extra(3);
      expect(loadLotajeAccounts(withRoot({ extras: [first, dup, other] })).extras).toEqual([
        first,
        other,
      ]);
    });

    it('cuts extra names to ACCOUNT_NAME_MAX', () => {
      const long = 'y'.repeat(ACCOUNT_NAME_MAX + 5);
      const result = loadLotajeAccounts(withRoot({ extras: [extra(2, { name: long })] }));
      expect(result.extras[0].name).toBe('y'.repeat(ACCOUNT_NAME_MAX));
    });

    it('keeps at most MAX_ACCOUNTS - 1 extras (the first ones)', () => {
      const many = Array.from({ length: MAX_ACCOUNTS + 3 }, (_, i) => extra(i + 2));
      const result = loadLotajeAccounts(withRoot({ extras: many }));
      expect(result.extras).toHaveLength(MAX_ACCOUNTS - 1);
      expect(result.extras).toEqual(many.slice(0, MAX_ACCOUNTS - 1));
    });

    it('invalid entries do not consume cap slots', () => {
      const junk = Array.from({ length: 5 }, () => null);
      const many = Array.from({ length: MAX_ACCOUNTS - 1 }, (_, i) => extra(i + 2));
      const result = loadLotajeAccounts(withRoot({ extras: [...junk, ...many] }));
      expect(result.extras).toEqual(many);
    });

    it('forces primaryEnabled true when no extra survives', () => {
      expect(loadLotajeAccounts(withRoot({ primaryEnabled: false })).primaryEnabled).toBe(true);
      expect(
        loadLotajeAccounts(withRoot({ primaryEnabled: false, extras: [null, { id: 'zz' }] }))
          .primaryEnabled,
      ).toBe(true);
    });

    it('never reads or returns unknown root properties (incl. v and extra entry props)', () => {
      const result = loadLotajeAccounts(
        withRoot({ v: 99, evil: 1, extras: [{ ...extra(2), junk: 'x' }] }),
      );
      expect(Object.keys(result).sort()).toEqual(
        ['extras', 'primaryEnabled', 'primaryName', 'riskMode'].sort(),
      );
      expect(Object.keys(result.extras[0]).sort()).toEqual(
        ['balanceText', 'enabled', 'id', 'name', 'riskPctText'].sort(),
      );
    });
  });

  describe('save', () => {
    it('writes the exact payload, in order, under the new key', () => {
      const storage = fakeStorage();
      saveLotajeAccounts(fakeWindow(storage), multi());
      expect(storage.setItem).toHaveBeenCalledTimes(1);
      expect(storage.setItem).toHaveBeenCalledWith(
        LOTAJE_ACCOUNTS_STORAGE_KEY,
        '{"v":1,"riskMode":"per-account","primaryName":"Principal","primaryEnabled":false,' +
          '"extras":[{"id":"a2","name":"Fondeo 2","balanceText":"50000","riskPctText":"0.5","enabled":true},' +
          '{"id":"a3","name":"Fondeo 3","balanceText":"50000","riskPctText":"2","enabled":false}]}',
      );
    });

    it('serializes only the named fields even if the input carries extras', () => {
      const storage = fakeStorage();
      const fat = {
        ...multi(),
        stray: 1,
        extras: [{ ...extra(2), stray: 2 }],
      } as unknown as AccountsState;
      saveLotajeAccounts(fakeWindow(storage), fat);
      const payload = JSON.parse(vi.mocked(storage.setItem).mock.calls[0][1] as string);
      expect(Object.keys(payload)).toEqual([
        'v',
        'riskMode',
        'primaryName',
        'primaryEnabled',
        'extras',
      ]);
      expect(Object.keys(payload.extras[0])).toEqual([
        'id',
        'name',
        'balanceText',
        'riskPctText',
        'enabled',
      ]);
    });

    it('swallows a throwing setItem', () => {
      const storage = fakeStorage();
      vi.mocked(storage.setItem).mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      expect(() => saveLotajeAccounts(fakeWindow(storage), multi())).not.toThrow();
    });

    it('swallows a throwing localStorage getter', () => {
      const win = {
        get localStorage(): Storage {
          throw new Error('SecurityError');
        },
      } as unknown as Window;
      expect(() => saveLotajeAccounts(win, multi())).not.toThrow();
    });

    it('swallows a throwing JSON.stringify (e.g. a throwing toJSON getter)', () => {
      const storage = fakeStorage();
      const hostile = {
        ...multi(),
        get primaryName(): string {
          throw new Error('hostile');
        },
      } as unknown as AccountsState;
      expect(() => saveLotajeAccounts(fakeWindow(storage), hostile)).not.toThrow();
      expect(storage.setItem).not.toHaveBeenCalled();
    });
  });

  describe('round trip', () => {
    it('single-account state', () => {
      const win = fakeWindow(fakeStorage());
      saveLotajeAccounts(win, INITIAL_ACCOUNTS);
      expect(loadLotajeAccounts(win)).toEqual(INITIAL_ACCOUNTS);
    });

    it('single-account state with custom name and shared mode', () => {
      const win = fakeWindow(fakeStorage());
      const state: AccountsState = { ...INITIAL_ACCOUNTS, primaryName: 'Live' };
      saveLotajeAccounts(win, state);
      expect(loadLotajeAccounts(win)).toEqual(state);
    });

    it('multi-account state', () => {
      const win = fakeWindow(fakeStorage());
      saveLotajeAccounts(win, multi());
      expect(loadLotajeAccounts(win)).toEqual(multi());
    });

    it('works against the real localStorage', () => {
      saveLotajeAccounts(window, multi());
      expect(loadLotajeAccounts(window)).toEqual(multi());
      expect(localStorage.getItem(LOTAJE_STORAGE_KEY)).toBeNull();
    });
  });

  describe('isolation from the legacy key', () => {
    it('load and save never read or write emulador.calculadora', () => {
      const storage = fakeStorage({ [LOTAJE_STORAGE_KEY]: '{"balanceText":"1"}' });
      const win = fakeWindow(storage);
      saveLotajeAccounts(win, multi());
      loadLotajeAccounts(win);
      const touched = [
        ...vi.mocked(storage.getItem).mock.calls.map((c) => c[0]),
        ...vi.mocked(storage.setItem).mock.calls.map((c) => c[0]),
      ];
      expect(touched.length).toBeGreaterThan(0);
      expect(touched.every((k) => k === LOTAJE_ACCOUNTS_STORAGE_KEY)).toBe(true);
      expect(storage.getItem(LOTAJE_STORAGE_KEY)).toBe('{"balanceText":"1"}');
    });
  });
});
