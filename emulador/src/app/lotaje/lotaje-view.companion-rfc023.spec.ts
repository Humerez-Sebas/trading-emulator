import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { CALCULATOR_BROKERS, type CalculatorBrokerId } from './brokers';
import { getMountedAccounts, getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-023 Task T4 — the companion's risk settings show and edit each account's
 * unit (D.23.6): a line in $ shows the $ text with a static «$» and writes only
 * that text; a line in % is exactly today's. Unit and broker are page-only, so the
 * companion holds no unit control and no broker select. Suite runs isolate:false:
 * both storage keys are scrubbed around every test.
 */
describe('lotaje-view: companion risk settings per unit (RFC-023 T4)', () => {
  const frames: HTMLIFrameElement[] = [];

  function scrubStorage(): void {
    window.localStorage.removeItem(LOTAJE_STORAGE_KEY);
    window.localStorage.removeItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
  }

  beforeEach(scrubStorage);

  afterEach(() => {
    try {
      unmount();
    } finally {
      for (const frame of frames.splice(0)) frame.remove();
      vi.useRealTimers();
      vi.restoreAllMocks();
      scrubStorage();
    }
  });

  const EXNESS: CalculatorBrokerId = (() => {
    const found = CALCULATOR_BROKERS.find((b) => b.label === 'Exness');
    if (!found) throw new Error('no broker Exness');
    return found.id;
  })();

  const XAU: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'XAUUSD',
    method: 'distance',
    distanceText: '5',
  };
  const US30: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '10000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '178.9',
  };

  function extra(over: Partial<ExtraAccount> = {}): ExtraAccount {
    return {
      id: 'a1',
      name: 'Cuenta 2',
      balanceText: '50000',
      riskPctText: '0.5',
      enabled: true,
      ...over,
    };
  }
  const perAccount = (
    extras: ExtraAccount[],
    over: Partial<AccountsState> = {},
  ): AccountsState => ({
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    extras,
    ...over,
  });

  function freshDoc(companion: boolean): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    return doc;
  }
  function targetWindow(writeText: (text: string) => Promise<void> = () => Promise.resolve()) {
    return {
      navigator: { clipboard: { writeText } } as unknown as Navigator,
      setTimeout: vi.fn(window.setTimeout.bind(window)),
      clearTimeout: vi.fn(window.clearTimeout.bind(window)),
    } as unknown as Window;
  }
  function companion(state: LotajeState, accounts: AccountsState, win = targetWindow()): Document {
    const doc = freshDoc(true);
    mount(doc, win, state, accounts);
    return doc;
  }

  function q<T extends Element>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const settings = (doc: Document) => q<HTMLElement>(doc, '#lotaje-risk-settings');
  const line = (doc: Document, id: string) =>
    q<HTMLElement>(settings(doc), `.lotaje-risk-row[data-account-id="${id}"]`);
  const suffixOf = (el: ParentNode) => q<HTMLElement>(el, '.lotaje-field-suffix').textContent;
  const inputOf = (el: ParentNode) => q<HTMLInputElement>(el, 'input');
  function type(input: HTMLInputElement, text: string): void {
    input.value = text;
    input.dispatchEvent(new Event('input'));
  }

  describe('single account in $', () => {
    const USD: AccountsState = {
      ...INITIAL_ACCOUNTS,
      primaryRiskUnit: 'usd',
      primaryRiskUsdText: '250',
    };

    it('shows the $ text with «$» and edits only that text; the page then shows the same', () => {
      const doc = companion(XAU, USD);
      const field = q<HTMLElement>(settings(doc), '.lotaje-risk-common');
      expect(inputOf(field).value).toBe('250');
      expect(suffixOf(field)).toBe('$');

      type(inputOf(field), '300');
      expect(getMountedAccounts().primaryRiskUsdText).toBe('300');
      expect(getMountedState().riskPctText).toBe('1');
      expect(inputOf(settings(doc)).value).toBe('300');

      const accounts = getMountedAccounts();
      const state = getMountedState();
      unmount();
      const page = freshDoc(false);
      mount(page, targetWindow(), state, accounts);
      expect(q<HTMLInputElement>(page, '#lotaje-risk').value).toBe('300');
    });
  });

  describe('shared mode in $', () => {
    it('the common risk follows account 1’s unit and «Listo» saves the $ text', () => {
      const accounts: AccountsState = {
        ...INITIAL_ACCOUNTS,
        riskMode: 'shared',
        extras: [extra()],
        primaryRiskUnit: 'usd',
        primaryRiskUsdText: '400',
      };
      const doc = companion(XAU, accounts);
      q<HTMLButtonElement>(doc, '.lotaje-settings-trigger').click();
      const field = q<HTMLElement>(doc, '.lotaje-quick');
      expect(inputOf(field).value).toBe('400');
      expect(suffixOf(field)).toBe('$');
      type(inputOf(field), '500');
      q<HTMLButtonElement>(field, '.lotaje-quick-button').click();
      expect(getMountedAccounts().primaryRiskUsdText).toBe('500');
      expect(getMountedState().riskPctText).toBe('1');
    });
  });

  describe('per-account, one extra in $ and one in %', () => {
    const accounts = perAccount([
      extra({ id: 'a1', riskUnit: 'usd', riskUsdText: '120', riskPctText: '0.5' }),
      extra({ id: 'a2', name: 'Cuenta 3', riskPctText: '2' }),
    ]);

    it('each line shows its own unit and text, and edits only that text', () => {
      const doc = companion(XAU, accounts);
      expect(inputOf(line(doc, 'a1')).value).toBe('120');
      expect(suffixOf(line(doc, 'a1'))).toBe('$');
      expect(inputOf(line(doc, 'a2')).value).toBe('2');
      expect(suffixOf(line(doc, 'a2'))).toBe('%');
    });

    it('typing in the $ line writes riskUsdText only; the % line writes riskPctText only', () => {
      const doc = companion(XAU, accounts);
      type(inputOf(line(doc, 'a1')), '150');
      let a1 = getMountedAccounts().extras[0];
      expect([a1.riskUsdText, a1.riskPctText, a1.riskUnit]).toEqual(['150', '0.5', 'usd']);
      expect(inputOf(line(doc, 'a1')).value).toBe('150');

      type(inputOf(line(doc, 'a2')), '3');
      const a2 = getMountedAccounts().extras[1];
      expect([a2.riskPctText, a2.riskUsdText]).toEqual(['3', undefined]);
      a1 = getMountedAccounts().extras[0];
      expect(a1.riskUsdText).toBe('150');
    });

    it('account 1’s line follows primaryRiskUnit', () => {
      const doc = companion(XAU, { ...accounts, primaryRiskUnit: 'usd', primaryRiskUsdText: '90' });
      const first = line(doc, 'primary');
      expect(inputOf(first).value).toBe('90');
      expect(suffixOf(first)).toBe('$');
      type(inputOf(first), '95');
      expect(getMountedAccounts().primaryRiskUsdText).toBe('95');
      expect(getMountedState().riskPctText).toBe('1');
    });
  });

  describe('page-only controls', () => {
    it.each([
      ['single in $', INITIAL_ACCOUNTS],
      [
        'shared in $',
        { ...INITIAL_ACCOUNTS, riskMode: 'shared', extras: [extra()], primaryRiskUnit: 'usd' },
      ],
      [
        'per-account with a broker and a $ extra',
        perAccount([extra({ riskUnit: 'usd', riskUsdText: '10', broker: EXNESS })], {
          primaryBroker: EXNESS,
        }),
      ],
    ] as [string, AccountsState][])('no unit control and no broker select (%s)', (_n, accounts) => {
      const doc = companion(XAU, accounts);
      expect(doc.querySelector('.lotaje-unit-toggle')).toBeNull();
      expect(doc.querySelector('.lotaje-unit-option')).toBeNull();
      expect(doc.querySelector('[role=radiogroup]')).toBeNull();
      expect(doc.querySelector('select')).toBeNull();
      expect(doc.querySelector('#lotaje-broker')).toBeNull();
    });
  });

  describe('defaults', () => {
    it('per-account in %: every line is today’s «%» with the % text', () => {
      const doc = companion(XAU, perAccount([extra()]));
      expect(suffixOf(line(doc, 'a1'))).toBe('%');
      expect(inputOf(line(doc, 'a1')).value).toBe('0.5');
      expect(suffixOf(line(doc, 'primary'))).toBe('%');
      expect(inputOf(line(doc, 'primary')).value).toBe('1');
      type(inputOf(line(doc, 'a1')), '0.7');
      expect(getMountedAccounts().extras[0].riskPctText).toBe('0.7');
      expect(getMountedAccounts().extras[0].riskUsdText).toBeUndefined();
    });
  });

  describe('answer rows', () => {
    it('the copy row of an Exness US30 account at 178.9 pts, 1 % of 10 000 copies 0.56', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = companion(
        US30,
        { ...INITIAL_ACCOUNTS, primaryBroker: EXNESS },
        targetWindow(writeText),
      );
      expect(q<HTMLElement>(doc, '.lotaje-lots-value').textContent?.trim()).toBe('0.56');
      doc.querySelector('.lotaje-root')!.dispatchEvent(
        new (doc.defaultView?.KeyboardEvent ?? KeyboardEvent)('keydown', {
          key: '1',
          code: 'Digit1',
          altKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
      expect(writeText).toHaveBeenLastCalledWith('0.56');
    });
  });
});
