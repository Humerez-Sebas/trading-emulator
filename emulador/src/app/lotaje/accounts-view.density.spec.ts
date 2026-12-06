import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  deriveAccounts,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { buildMultiAnswerBody, companionDensity } from './accounts-view';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/** RFC-022 T7: companion answer density by account count (D.22.8, second amendment). */
describe('companion answer density (RFC-022 T7)', () => {
  const frames: HTMLIFrameElement[] = [];
  const scrub = () => {
    window.localStorage.removeItem(LOTAJE_STORAGE_KEY);
    window.localStorage.removeItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
  };
  beforeEach(scrub);
  afterEach(() => {
    try {
      unmount();
    } finally {
      for (const frame of frames.splice(0)) frame.remove();
      scrub();
    }
  });

  const XAU: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'XAUUSD',
    method: 'distance',
    distanceText: '5',
  };

  const extras = (n: number, over: Partial<ExtraAccount> = {}): ExtraAccount[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `a${i + 1}`,
      name: `Cuenta ${i + 2}`,
      balanceText: '50000',
      riskPctText: '0.5',
      enabled: true,
      ...over,
    }));
  const accountsOf = (extraList: ExtraAccount[]): AccountsState => ({
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    extras: extraList,
  });

  function freshDoc(companion: boolean): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    return doc;
  }
  function mountIn(
    companion: boolean,
    accounts: AccountsState,
    state: LotajeState = XAU,
  ): Document {
    const doc = freshDoc(companion);
    mount(doc, window, state, accounts);
    return doc;
  }
  const list = (doc: Document) => doc.querySelector<HTMLElement>('ul.lotaje-answer-rows');

  it('companionDensity: 1-2 cards, 3-4 comfortable, 5+ compact', () => {
    expect([1, 2, 3, 4, 5, 8].map(companionDensity)).toEqual([
      'cards',
      'cards',
      'comfortable',
      'comfortable',
      'compact',
      'compact',
    ]);
  });

  it('the companion list is stamped with the density of its enabled-account count (1..8)', () => {
    const expected = new Map([
      [1, 'cards'],
      [2, 'cards'],
      [3, 'comfortable'],
      [4, 'comfortable'],
      [5, 'compact'],
      [8, 'compact'],
    ]);
    for (const [count, density] of expected) {
      const doc = mountIn(true, accountsOf(extras(count - 1)));
      expect(list(doc)?.querySelectorAll('.lotaje-answer-row')).toHaveLength(count);
      expect(list(doc)?.getAttribute('data-density')).toBe(density);
      unmount();
    }
  });

  it('a disabled account does not count; an invalid one does', () => {
    // 2 enabled + 1 disabled: counting the disabled one (3) would be comfortable.
    const disabled = [...extras(1), ...extras(1, { id: 'a9', name: 'Off', enabled: false })];
    const off = mountIn(true, accountsOf(disabled));
    expect(off.querySelectorAll('.lotaje-answer-row')).toHaveLength(2);
    expect(list(off)?.getAttribute('data-density')).toBe('cards');
    unmount();
    // The disabled account would carry a floor warning; it renders nothing, so it adds no line.
    const tinyOff = [
      ...extras(1),
      ...extras(1, {
        id: 'a9',
        name: 'Off',
        balanceText: '400',
        riskPctText: '0.5',
        enabled: false,
      }),
    ];
    const offTiny = mountIn(true, accountsOf(tinyOff));
    expect(offTiny.querySelectorAll('.lotaje-floor-warning')).toHaveLength(0);
    expect(list(offTiny)?.getAttribute('data-density')).toBe('cards');
    unmount();
    const invalid = extras(4, {}).map((e, i) => (i < 2 ? { ...e, balanceText: '' } : e));
    // primary + 4 extras = 5 enabled rows, two of which cannot size: still compact.
    const doc = mountIn(true, accountsOf(invalid));
    expect(list(doc)?.getAttribute('data-density')).toBe('compact');
    expect(doc.querySelectorAll('.lotaje-answer-row')).toHaveLength(5);
  });

  it('the attribute is recomputed when the list is rebuilt with another count', () => {
    const doc = freshDoc(true);
    const container = doc.createElement('div');
    doc.body.append(container);
    const deps = {
      companion: true,
      icon: (d: Document) => d.createElementNS('http://www.w3.org/2000/svg', 'svg'),
      onCopy: () => undefined,
    };
    const build = (count: number) =>
      buildMultiAnswerBody(
        doc,
        container,
        deriveAccounts(XAU, accountsOf(extras(count - 1))),
        deps,
      );
    build(2);
    expect(list(doc)?.getAttribute('data-density')).toBe('cards');
    build(4);
    expect(list(doc)?.getAttribute('data-density')).toBe('comfortable');
    build(6);
    expect(list(doc)?.getAttribute('data-density')).toBe('compact');
  });

  it('the page list never carries it', () => {
    for (const count of [2, 4, 6]) {
      const doc = mountIn(false, accountsOf(extras(count - 1)));
      expect(list(doc)).not.toBeNull();
      expect(list(doc)?.hasAttribute('data-density')).toBe(false);
      unmount();
    }
  });

  // A floor warning takes a line of its own, so it counts as a row (F10).
  describe('a floor warning counts as a row', () => {
    const TINY = { balanceText: '400', riskPctText: '0.5' };
    const warnings = (doc: Document) => doc.querySelectorAll('.lotaje-floor-warning').length;

    it('one account with a floor warning -> cards (count 2)', () => {
      const doc = mountIn(true, accountsOf([]), { ...XAU, ...TINY });
      expect(warnings(doc)).toBe(1);
      expect(doc.querySelectorAll('.lotaje-answer-row')).toHaveLength(1);
      expect(list(doc)?.getAttribute('data-density')).toBe('cards');
    });

    it('two accounts, one with a floor warning -> comfortable (count 3)', () => {
      const doc = mountIn(true, accountsOf(extras(1, TINY)));
      expect(warnings(doc)).toBe(1);
      expect(doc.querySelectorAll('.lotaje-answer-row')).toHaveLength(2);
      expect(list(doc)?.getAttribute('data-density')).toBe('comfortable');
    });

    it('four accounts, one with a floor warning -> compact (count 5)', () => {
      const doc = mountIn(true, accountsOf([...extras(2), ...extras(1, { id: 'w', ...TINY })]));
      expect(warnings(doc)).toBe(1);
      expect(doc.querySelectorAll('.lotaje-answer-row')).toHaveLength(4);
      expect(list(doc)?.getAttribute('data-density')).toBe('compact');
    });

    it('an invalid row counts once: it renders no warning', () => {
      const doc = mountIn(true, accountsOf(extras(1, { balanceText: '' })));
      expect(warnings(doc)).toBe(0);
      expect(list(doc)?.getAttribute('data-density')).toBe('cards');
    });
  });

  it('row DOM and accessible names are identical across densities', () => {
    const shape = (count: number) => {
      const doc = mountIn(true, accountsOf(extras(count - 1)));
      const out = Array.from(doc.querySelectorAll('.lotaje-answer-row')).map((row) => ({
        classes: Array.from(row.querySelectorAll('*')).map((e) => e.className.toString()),
        label: row.querySelector('button')?.getAttribute('aria-label'),
      }));
      unmount();
      return out;
    };
    // Same accounts, only the count differs: the shared first rows must match exactly.
    const two = shape(2);
    const eight = shape(8);
    const four = shape(4);
    expect(two[0]).toEqual(eight[0]);
    expect(two[1]).toEqual(eight[1]);
    expect(four[3]).toEqual(eight[3]);
    expect(two[0].label).toMatch(/^Copiar .+ lotes de /);
  });
});
