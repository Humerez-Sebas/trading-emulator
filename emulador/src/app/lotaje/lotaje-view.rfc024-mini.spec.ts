import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { companionDensity } from './accounts-view';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 Task T4 — the mini calculadora (D.24.6, O1, O2, O3, O8). Structure, text,
 * classes and attributes only: jsdom has no layout, so heights, truncation and the
 * look of the copied bar are checked in a real browser (the stylesheet carries them).
 * The suite runs isolate:false, so both storage keys are scrubbed around every test.
 */
describe('lotaje-view: mini calculadora (RFC-024 T4)', () => {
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
      vi.useRealTimers();
      vi.restoreAllMocks();
      scrub();
    }
  });

  // US30, 10 000 @ 1 %, 178.9 pts: the same inputs the layout harness uses.
  const US30: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '10000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '178.9',
  };

  const extra = (n: number, over: Partial<ExtraAccount> = {}): ExtraAccount => ({
    id: `a${n}`,
    name: `Cuenta ${n + 1}`,
    balanceText: '50000',
    riskPctText: '0.5',
    enabled: true,
    ...over,
  });
  const accountsOf = (
    extras: ExtraAccount[],
    over: Partial<AccountsState> = {},
  ): AccountsState => ({
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    extras,
    ...over,
  });
  /** `n` accounts in total (account 1 plus n - 1 extras), the listed ones excluded. */
  const nAccounts = (n: number, excluded: readonly number[] = []): AccountsState =>
    accountsOf(
      Array.from({ length: n - 1 }, (_, i) => extra(i + 1, { enabled: !excluded.includes(i + 1) })),
    );

  function mountMini(accounts: AccountsState, state: LotajeState = US30): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    const win = {
      navigator: { clipboard: { writeText: () => Promise.resolve() } } as unknown as Navigator,
      setTimeout: vi.fn(window.setTimeout.bind(window)),
      clearTimeout: vi.fn(window.clearTimeout.bind(window)),
    } as unknown as Window;
    mount(doc, win, state, accounts);
    return doc;
  }

  const all = <T extends Element>(root: ParentNode, selector: string): T[] =>
    Array.from(root.querySelectorAll<T>(selector));
  const text = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';
  const rowsOf = (doc: Document) => all<HTMLElement>(doc, '.lotaje-answer-row');
  const count = (doc: Document) => doc.querySelector<HTMLElement>('.lotaje-header-count');
  const subOf = (row: Element) => text(row.querySelector('.lotaje-answer-sub'));

  describe('header counter (O3)', () => {
    it('reads «N de M activas» when at least one account is excluded', () => {
      const doc = mountMini(nAccounts(5, [3]));
      const el = count(doc)!;
      expect(el.hidden).toBe(false);
      expect(text(el)).toBe('4 de 5 activas');
      // It sits in the 30 px header, after the asset text and before the two buttons.
      const header = doc.querySelector('.lotaje-header')!;
      expect(header.contains(el)).toBe(true);
      expect(rowsOf(doc)).toHaveLength(4);
    });

    it('counts every excluded account, not just one', () => {
      const doc = mountMini(nAccounts(8, [2, 5]));
      expect(text(count(doc))).toBe('6 de 8 activas');
    });

    it('stays hidden (and empty) while every account is active', () => {
      const doc = mountMini(nAccounts(4));
      const el = count(doc);
      expect(el === null || (el.hidden && text(el) === '')).toBe(true);
    });

    it('never appears with one account', () => {
      const doc = mountMini(INITIAL_ACCOUNTS);
      const el = count(doc);
      expect(el === null || (el.hidden && text(el) === '')).toBe(true);
    });

    it('is the companion header’s only; the page has none', () => {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      frames.push(frame);
      mount(frame.contentDocument!, window, US30, nAccounts(5, [3]));
      expect(frame.contentDocument!.querySelector('.lotaje-header-count')).toBeNull();
    });

    it('keeps the two header buttons and their accessible names', () => {
      const doc = mountMini(nAccounts(5, [3]));
      const names = all<HTMLButtonElement>(doc, '.lotaje-header button').map((b) =>
        b.getAttribute('aria-label'),
      );
      expect(names).toEqual(['Ajustes de riesgo', 'Cerrar la calculadora flotante']);
    });
  });

  describe('row subline (O8)', () => {
    it('is «Broker · SÍMBOLO · $riesgo real» with a broker', () => {
      const doc = mountMini(
        accountsOf([extra(1, { name: 'FTMO 100k', broker: 'ftmo' })], {
          primaryName: 'Exness personal',
          primaryBroker: 'exness',
        }),
      );
      const [first, second] = rowsOf(doc);
      // 10 000 @ 1 % → $100.00 requested; the answer shows the ACTUAL risk after rounding.
      expect(subOf(first)).toMatch(/^Exness · US30m · \$\d+\.\d{2}$/);
      expect(subOf(second)).toMatch(/^FTMO · US30\.cash · \$\d+\.\d{2}$/);
      expect(text(first.querySelector('.lotaje-answer-risk'))).toMatch(/^\$\d+\.\d{2}$/);
    });

    it('is «$riesgo» alone without a broker, flagged so CSS keeps it in the compact tier', () => {
      const doc = mountMini(nAccounts(2));
      const row = rowsOf(doc)[0];
      expect(subOf(row)).toMatch(/^\$\d+\.\d{2}$/);
      expect(row.querySelector('.lotaje-answer-brokerpart')).toBeNull();
      expect(row.querySelector('.lotaje-answer-symbol')).toBeNull();
      expect(row.querySelector('.lotaje-answer-riskpart--solo')).not.toBeNull();
    });

    it('wraps broker and risk as their own parts so the compact tier can drop them, keeping the symbol', () => {
      const doc = mountMini(
        accountsOf(
          Array.from({ length: 5 }, (_, i) => extra(i + 1, { broker: 'fundednext' })),
          { primaryBroker: 'exness' },
        ),
      );
      const list = doc.querySelector<HTMLElement>('ul.lotaje-answer-rows')!;
      expect(list.getAttribute('data-density')).toBe('compact');
      for (const row of rowsOf(doc)) {
        const sub = row.querySelector('.lotaje-answer-sub')!;
        expect(sub.querySelector('.lotaje-answer-brokerpart .lotaje-answer-broker')).not.toBeNull();
        expect(text(sub.querySelector('.lotaje-answer-symbol'))).not.toBe('');
        expect(sub.querySelector('.lotaje-answer-riskpart .lotaje-answer-risk')).not.toBeNull();
        // The symbol is not inside either droppable part.
        expect(sub.querySelector('.lotaje-answer-brokerpart .lotaje-answer-symbol')).toBeNull();
        expect(sub.querySelector('.lotaje-answer-riskpart .lotaje-answer-symbol')).toBeNull();
        expect(sub.querySelector('.lotaje-answer-riskpart--solo')).toBeNull();
      }
      expect(text(rowsOf(doc)[0].querySelector('.lotaje-answer-symbol'))).toBe('US30m');
    });

    it('is inside the row’s copy button, under the name, in every tier', () => {
      for (const n of [2, 4, 8]) {
        const doc = mountMini(nAccounts(n));
        for (const row of rowsOf(doc)) {
          const button = row.querySelector('button.lotaje-copy-action')!;
          expect(button.querySelector('.lotaje-answer-text > .lotaje-answer-name')).not.toBeNull();
          expect(button.querySelector('.lotaje-answer-text > .lotaje-answer-sub')).not.toBeNull();
          expect(all(row, 'button')).toEqual([button, row.querySelector('.lotaje-edit-risk')]);
        }
        unmount();
      }
    });

    it('never shows a contract size, in any tier or in the settings panel', () => {
      for (const n of [1, 2, 4, 8]) {
        const accounts =
          n === 1
            ? { ...INITIAL_ACCOUNTS, primaryBroker: 'exness' as const }
            : { ...nAccounts(n), primaryBroker: 'exness' as const };
        const doc = mountMini(accounts);
        const body = doc.body.textContent ?? '';
        expect(body).not.toMatch(/[×x]\s?\d/i);
        expect(body).not.toMatch(/contrato/i);
        unmount();
      }
    });
  });

  describe('copied state', () => {
    it('marks the row’s button, keeps its accessible name and adds no node to the button', async () => {
      const doc = mountMini(nAccounts(4));
      const row = rowsOf(doc)[1];
      const button = row.querySelector<HTMLButtonElement>('button.lotaje-copy-action')!;
      const label = button.getAttribute('aria-label');
      const before = button.innerHTML;

      button.click();
      await Promise.resolve();
      await Promise.resolve();

      expect(button.classList.contains('lotaje-copy-action--copied')).toBe(true);
      expect(button.getAttribute('aria-label')).toBe(label);
      expect(label).toMatch(/^Copiar \d+\.\d{2} lotes de Cuenta 2$/);
      // The tint, the bar and «Copiado» are CSS plus the row's own live region.
      expect(button.innerHTML).toBe(before);
      const feedback = row.querySelector('.lotaje-copy-feedback')!;
      expect(text(feedback)).toBe('Copiado');
      expect(feedback.getAttribute('role')).toBe('status');
      expect(button.contains(feedback)).toBe(false);
      expect(all(doc, '.lotaje-copy-action--copied')).toHaveLength(1);
    });
  });

  describe('no shortcut hints (O2)', () => {
    it('renders no «Alt+» text anywhere in the mini, with and without the settings panel', () => {
      for (const n of [1, 2, 4, 8]) {
        const doc = mountMini(n === 1 ? INITIAL_ACCOUNTS : nAccounts(n));
        expect(doc.body.textContent).not.toMatch(/Alt\s*\+/i);
        expect(doc.body.innerHTML).not.toMatch(/Alt\s*\+/i);
        doc.querySelector<HTMLButtonElement>('.lotaje-settings-trigger')!.click();
        expect(doc.body.textContent).not.toMatch(/Alt\s*\+/i);
        unmount();
      }
    });
  });

  describe('densities (O1)', () => {
    it('keeps RFC-022’s thresholds: 1-2 cards, 3-4 comfortable, 5-8 compact', () => {
      expect([1, 2, 3, 4, 5, 8].map(companionDensity)).toEqual([
        'cards',
        'cards',
        'comfortable',
        'comfortable',
        'compact',
        'compact',
      ]);
      const stamped = [2, 3, 4, 5, 8].map((n) => mountList(n).getAttribute('data-density'));
      expect(stamped).toEqual(['cards', 'comfortable', 'comfortable', 'compact', 'compact']);
    });

    function mountList(n: number): HTMLElement {
      const doc = mountMini(nAccounts(n));
      const list = doc.querySelector<HTMLElement>('ul.lotaje-answer-rows')!;
      unmount();
      return list;
    }

    it('an excluded account does not count toward the density (only the listed rows do)', () => {
      const doc = mountMini(nAccounts(5, [4]));
      expect(doc.querySelector('ul.lotaje-answer-rows')!.getAttribute('data-density')).toBe(
        'comfortable',
      );
    });
  });
});
