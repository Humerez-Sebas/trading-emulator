import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  deriveAccounts,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY, loadLotajeAccounts } from './accounts-persistence';
import {
  CALCULATOR_BROKERS,
  NO_BROKER_LABEL,
  calculatorBrokerLabel,
  type CalculatorBrokerId,
} from './brokers';
import { formatLots, formatMoney } from './format';
import { getMountedAccounts, getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, deriveLots, msgNoBrokerData, type LotajeState } from './sizing-view-model';

/**
 * RFC-023 Task T3 — broker per account and the %/$ risk unit on the page.
 *
 * The figures asserted here are the owner's cases (RFC §7.2); every expectation
 * that is a figure goes through `formatLots` / `formatMoney`, and the broker ids
 * come from `CALCULATOR_BROKERS` (no broker literal outside `brokers.ts`).
 * The suite runs with isolate:false, so both storage keys are scrubbed around
 * every test and the view is always unmounted.
 */
describe('lotaje-view: broker and risk unit on the page (RFC-023 T3)', () => {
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

  const brokerId = (label: string): CalculatorBrokerId => {
    const found = CALCULATOR_BROKERS.find((b) => b.label === label);
    if (!found) throw new Error(`no broker ${label}`);
    return found.id;
  };
  const EXNESS = brokerId('Exness');
  const FUNDEDNEXT = brokerId('FundedNext');

  /** US30, 1 % of 10 000, 178.9 pts: the owner's first case. */
  const US30: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '10000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '178.9',
  };
  const XAU: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'XAUUSD',
    method: 'distance',
    distanceText: '5',
  };

  function extra(over: Partial<ExtraAccount> = {}): ExtraAccount {
    return {
      id: 'a1',
      name: 'Cuenta 2',
      balanceText: '10000',
      riskPctText: '1',
      enabled: true,
      ...over,
    };
  }
  function multi(over: Partial<AccountsState> = {}): AccountsState {
    return { ...INITIAL_ACCOUNTS, riskMode: 'per-account', extras: [extra()], ...over };
  }

  function freshDoc(companion = false): Document {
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

  function mountPage(
    state: LotajeState,
    accounts: AccountsState = INITIAL_ACCOUNTS,
    win: Window = targetWindow(),
  ): Document {
    const doc = freshDoc(false);
    mount(doc, win, state, accounts);
    return doc;
  }

  function q<T extends Element>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const all = <T extends Element>(root: ParentNode, selector: string): T[] =>
    Array.from(root.querySelectorAll<T>(selector));
  const textOf = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';

  const brokerSelect = (doc: Document) => q<HTMLSelectElement>(doc, '#lotaje-broker');
  const riskInput = (doc: Document) => q<HTMLInputElement>(doc, '#lotaje-risk');
  const unitOption = (field: ParentNode, unit: 'pct' | 'usd') =>
    q<HTMLButtonElement>(field, `.lotaje-unit-option[data-risk-unit=${unit}]`);
  const primaryUnit = (doc: Document, unit: 'pct' | 'usd') =>
    unitOption(riskInput(doc).parentElement as HTMLElement, unit);
  const answerRows = (doc: Document) => all<HTMLElement>(doc, '.lotaje-answer-row');
  const rowOf = (doc: Document, id: string) =>
    q<HTMLElement>(doc, `.lotaje-answer-row[data-account-id=${id}]`);
  const lotsOf = (el: ParentNode) => textOf(q(el, '.lotaje-lots-value'));

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function type(input: HTMLInputElement, text: string): void {
    input.value = text;
    input.dispatchEvent(new Event('input'));
  }
  function key(target: Element, k: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const Ctor = target.ownerDocument.defaultView?.KeyboardEvent ?? KeyboardEvent;
    const event = new Ctor('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  // ----------------------------------------------------------- single mode
  describe('single account', () => {
    it('shows the broker cell right after the asset and the unit control in the risk field', () => {
      const doc = mountPage(XAU);
      const cells = all<HTMLElement>(doc, '.lotaje-summary > .lotaje-summary-cell');
      expect(cells.map((c) => c.className.split('--').pop())).toEqual([
        'asset',
        'broker',
        'balance',
        'risk',
        'risk-usd',
      ]);
      const cell = cells[1];
      expect(textOf(q(cell, 'label'))).toBe('Broker');
      expect(q<HTMLLabelElement>(cell, 'label').htmlFor).toBe('lotaje-broker');
      expect(cell.contains(brokerSelect(doc))).toBe(true);

      const unit = q<HTMLElement>(doc, '.lotaje-field-risk .lotaje-unit-toggle');
      expect(unit.getAttribute('role')).toBe('radiogroup');
      expect(unit.getAttribute('aria-label')).toBe('Unidad del riesgo');
      expect(all(unit, '[role=radio]').map(textOf)).toEqual(['%', '$']);
      // The unit control REPLACES the static suffix.
      expect(all(q(doc, '.lotaje-field-risk'), '.lotaje-field-suffix')).toHaveLength(0);
    });

    it('offers «Sin broker» first, then the brokers in CALCULATOR_BROKERS order', () => {
      const doc = mountPage(XAU);
      const options = all<HTMLOptionElement>(brokerSelect(doc), 'option');
      expect(options.map(textOf)).toEqual([
        NO_BROKER_LABEL,
        ...CALCULATOR_BROKERS.map((b) => b.label),
      ]);
      expect(options.map((o) => o.value)).toEqual(['', ...CALCULATOR_BROKERS.map((b) => b.id)]);
      expect(brokerSelect(doc).value).toBe('');
      expect(q<HTMLElement>(doc, '.lotaje-broker-symbol').hidden).toBe(true);
    });

    it('with the defaults the lot, the warning and the copy payload are today’s', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = mountPage(XAU, INITIAL_ACCOUNTS, targetWindow(writeText));
      const today = deriveLots(XAU);
      expect(lotsOf(doc)).toBe(formatLots(today.lots));
      expect(all(doc, '.lotaje-floor-warning')).toHaveLength(0);
      q<HTMLButtonElement>(doc, '.lotaje-copy-action').click();
      expect(writeText).toHaveBeenCalledWith(formatLots(today.lots));
    });

    it('Exness + US30 at 178.9 pts, 1 % of 10 000, shows 0.56 and the broker symbol US30m', () => {
      const doc = mountPage(US30);
      choose(brokerSelect(doc), EXNESS);
      expect(lotsOf(doc)).toBe('0.56');
      const symbol = q<HTMLElement>(doc, '.lotaje-broker-symbol');
      expect(symbol.hidden).toBe(false);
      expect(textOf(symbol)).toBe('US30m');
      expect(brokerSelect(doc).getAttribute('aria-describedby')).toBe(symbol.id);
      expect(getMountedAccounts().primaryBroker).toBe(EXNESS);
    });

    it('FundedNext sizes the same question with its own contract (0.06)', () => {
      const doc = mountPage(US30);
      choose(brokerSelect(doc), FUNDEDNEXT);
      expect(lotsOf(doc)).toBe('0.06');
    });

    it('choosing «Sin broker» again removes the key and restores today’s figure', () => {
      const doc = mountPage(US30);
      const without = lotsOf(doc);
      choose(brokerSelect(doc), EXNESS);
      choose(brokerSelect(doc), '');
      expect(lotsOf(doc)).toBe(without);
      expect('primaryBroker' in getMountedAccounts()).toBe(false);
      expect(q<HTMLElement>(doc, '.lotaje-broker-symbol').hidden).toBe(true);
    });

    it('a broker without a sheet for the asset fails closed: the reason, no figure, no copy', () => {
      const doc = mountPage({ ...US30, symbolText: 'EURUSD', distanceText: '10' });
      choose(brokerSelect(doc), EXNESS);
      expect(textOf(q(doc, '.lotaje-invalid-state'))).toBe(
        msgNoBrokerData(calculatorBrokerLabel(EXNESS), 'EURUSD'),
      );
      expect(all(doc, '.lotaje-copy-action')).toHaveLength(0);
    });

    it('a broker with no asset chosen adds no message', () => {
      const doc = mountPage({ ...US30, symbolText: '' });
      const before = textOf(q(doc, '.lotaje-result-body'));
      choose(brokerSelect(doc), EXNESS);
      expect(textOf(q(doc, '.lotaje-result-body'))).toBe(before);
    });

    it('below the broker minimum the row shows the minimum and the real-risk warning', () => {
      const doc = mountPage({ ...US30, balanceText: '500', distanceText: '178.9' });
      choose(brokerSelect(doc), EXNESS);
      expect(lotsOf(doc)).toBe('0.05');
      expect(textOf(q(doc, '.lotaje-floor-warning'))).toBe(
        'El mínimo de 0.05 lotes arriesga $8.95, por encima de los $5.00 solicitados.',
      );
    });
  });

  // ------------------------------------------------------------- risk unit
  describe('risk unit', () => {
    it('switching % → $ → % keeps both texts, in the input and in the state', () => {
      const doc = mountPage(US30);
      expect(riskInput(doc).value).toBe('1');

      primaryUnit(doc, 'usd').click();
      expect(riskInput(doc).value).toBe('');
      expect(getMountedAccounts().primaryRiskUnit).toBe('usd');
      type(riskInput(doc), '1000');
      expect(getMountedAccounts().primaryRiskUsdText).toBe('1000');
      expect(getMountedState().riskPctText).toBe('1');

      primaryUnit(doc, 'pct').click();
      expect(riskInput(doc).value).toBe('1');
      expect('primaryRiskUnit' in getMountedAccounts()).toBe(false);
      expect(getMountedAccounts().primaryRiskUsdText).toBe('1000');

      primaryUnit(doc, 'usd').click();
      expect(riskInput(doc).value).toBe('1000');
    });

    it('exposes the selection as aria-checked with a roving tabindex, not by colour alone', () => {
      const doc = mountPage(US30);
      const pct = primaryUnit(doc, 'pct');
      const usd = primaryUnit(doc, 'usd');
      expect([pct.getAttribute('aria-checked'), usd.getAttribute('aria-checked')]).toEqual([
        'true',
        'false',
      ]);
      expect([pct.tabIndex, usd.tabIndex]).toEqual([0, -1]);
      expect(pct.classList.contains('lotaje-unit-option--selected')).toBe(true);
      usd.click();
      expect([pct.getAttribute('aria-checked'), usd.getAttribute('aria-checked')]).toEqual([
        'false',
        'true',
      ]);
      expect([pct.tabIndex, usd.tabIndex]).toEqual([-1, 0]);
    });

    it('arrow keys select the other unit and move focus with it', () => {
      const doc = mountPage(US30);
      const pct = primaryUnit(doc, 'pct');
      pct.focus();
      const event = key(pct, 'ArrowRight');
      expect(event.defaultPrevented).toBe(true);
      expect(getMountedAccounts().primaryRiskUnit).toBe('usd');
      expect(doc.activeElement).toBe(primaryUnit(doc, 'usd'));
      key(primaryUnit(doc, 'usd'), 'ArrowLeft');
      expect(doc.activeElement).toBe(primaryUnit(doc, 'pct'));
      expect('primaryRiskUnit' in getMountedAccounts()).toBe(false);
    });

    it('Exness US30, $1000 at 50 pts, sizes 20.00 lots with no balance needed', () => {
      const doc = mountPage({ ...US30, balanceText: '', distanceText: '50' });
      choose(brokerSelect(doc), EXNESS);
      primaryUnit(doc, 'usd').click();
      type(riskInput(doc), '1000');
      expect(lotsOf(doc)).toBe('20.00');
      expect(textOf(q(doc, '.lotaje-risk-usd'))).toBe(formatMoney(1000));
    });

    it('an invalid $ amount shows the honest message', () => {
      const doc = mountPage(US30);
      primaryUnit(doc, 'usd').click();
      type(riskInput(doc), '-5');
      expect(all(doc, '.lotaje-copy-action')).toHaveLength(0);
      expect(textOf(q(doc, '.lotaje-invalid-state'))).not.toBe('');
    });
  });

  // --------------------------------------------------------- several accounts
  describe('several accounts', () => {
    it('every editor row has its own broker select and, per account, a unit control', () => {
      const doc = mountPage(US30, multi());
      const rows = all<HTMLElement>(doc, '.lotaje-accounts .lotaje-account');
      expect(rows).toHaveLength(2);
      expect(all(rows[0], 'select')).toHaveLength(1);
      expect(rows[0].querySelector('select')?.getAttribute('aria-label')).toBe(
        'Broker de Cuenta 1',
      );
      expect(rows[1].querySelector('select')?.getAttribute('aria-label')).toBe(
        'Broker de Cuenta 2',
      );
      expect(rows[0].querySelector('.lotaje-unit-toggle')?.getAttribute('aria-label')).toBe(
        'Unidad del riesgo de Cuenta 1',
      );
      expect(rows[1].querySelector('.lotaje-unit-toggle')?.getAttribute('aria-label')).toBe(
        'Unidad del riesgo de Cuenta 2',
      );
    });

    it('the column head adds «Broker» once, after «Cuenta», and the risk caption drops «%»', () => {
      const doc = mountPage(US30, multi());
      // RFC-024: the captions are the table's `th` (the first, «Incluir», holds the master
      // checkbox; the last, «Quitar», is visually hidden).
      const captionsOf = (d: Document) =>
        all(d, '.lotaje-accounts th')
          .filter((th) => !th.matches('.lotaje-th--include, .lotaje-th--remove'))
          .map(textOf);
      expect(captionsOf(doc)).toEqual(['Cuenta', 'Broker', 'Tamaño · USD', 'Riesgo', 'Riesgo · $']);
      unmount();
      const shared = mountPage(US30, multi({ riskMode: 'shared' }));
      expect(captionsOf(shared)).toEqual(['Cuenta', 'Broker', 'Tamaño · USD', 'Riesgo · $']);
    });

    it('account 1’s select is the SAME element in the cell and in its row, never recreated', () => {
      const doc = mountPage(US30);
      const select = brokerSelect(doc);
      expect(select.closest('.lotaje-summary-cell--broker')).not.toBeNull();
      q<HTMLButtonElement>(doc, '.lotaje-add-account').click();
      expect(brokerSelect(doc)).toBe(select);
      expect(select.closest('.lotaje-account')?.getAttribute('data-account-id')).toBe('primary');
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--broker').hidden).toBe(true);
      expect(select.getAttribute('aria-label')).toBe('Broker de Cuenta 1');

      all<HTMLButtonElement>(doc, '.lotaje-account-remove')[1].click();
      expect(brokerSelect(doc)).toBe(select);
      expect(select.closest('.lotaje-summary-cell--broker')).not.toBeNull();
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--broker').hidden).toBe(false);
      expect(select.hasAttribute('aria-label')).toBe(false);
    });

    it('brokers differ per account: Exness 0.56 and FundedNext 0.06 for the same risk', () => {
      const doc = mountPage(US30, multi());
      choose(brokerSelect(doc), EXNESS);
      choose(q<HTMLSelectElement>(doc, '[data-account-id=a1] select'), FUNDEDNEXT);
      expect(lotsOf(rowOf(doc, 'primary'))).toBe('0.56');
      expect(lotsOf(rowOf(doc, 'a1'))).toBe('0.06');
      expect(getMountedAccounts().extras[0].broker).toBe(FUNDEDNEXT);
      const rows = deriveAccounts(getMountedState(), getMountedAccounts()).rows;
      expect(rows.map((r) => formatLots(r.derived.lots))).toEqual(['0.56', '0.06']);
    });

    it('the answer row names the sheet in use («Exness · US30m»); a row without a broker is unchanged', () => {
      const doc = mountPage(US30, multi({ primaryBroker: EXNESS }));
      const primary = q<HTMLElement>(rowOf(doc, 'primary'), '.lotaje-answer-broker');
      expect(textOf(primary)).toBe('Exness · US30m');
      expect(
        rowOf(doc, 'primary').querySelector('.lotaje-answer-name')?.firstChild?.textContent,
      ).toBe('Cuenta 1');
      expect(all(rowOf(doc, 'a1'), '.lotaje-answer-broker')).toHaveLength(0);
      expect(answerRows(doc)).toHaveLength(2);
    });

    it('an account whose broker has no sheet fails closed in its row while the others calculate', () => {
      const doc = mountPage(
        { ...US30, symbolText: 'EURUSD', distanceText: '10' },
        multi({ primaryBroker: EXNESS }),
      );
      const bad = rowOf(doc, 'primary');
      expect(textOf(q(bad, '.lotaje-invalid-state'))).toBe(
        msgNoBrokerData(calculatorBrokerLabel(EXNESS), 'EURUSD'),
      );
      expect(all(bad, '.lotaje-copy-action')).toHaveLength(0);
      expect(all(bad, '.lotaje-answer-broker')).toHaveLength(0);
      expect(all(rowOf(doc, 'a1'), '.lotaje-copy-action')).toHaveLength(1);
    });

    it('per account, an extra’s unit switch edits only its own $ text and keeps its % text', () => {
      const doc = mountPage(XAU, multi({ extras: [extra({ riskPctText: '0.5' })] }));
      const field = q<HTMLElement>(doc, '[data-account-id=a1] .lotaje-field-risk');
      const input = q<HTMLInputElement>(field, 'input');
      expect(input.value).toBe('0.5');
      unitOption(field, 'usd').click();
      expect(getMountedAccounts().extras[0].riskUnit).toBe('usd');
      expect(input.value).toBe('');
      type(input, '300');
      expect(getMountedAccounts().extras[0].riskUsdText).toBe('300');
      expect(getMountedAccounts().extras[0].riskPctText).toBe('0.5');
      // $300 at 5 pts of XAUUSD (contract 100) = 0.60 lots.
      expect(lotsOf(rowOf(doc, 'a1'))).toBe('0.60');
      unitOption(field, 'pct').click();
      expect(input.value).toBe('0.5');
      unitOption(field, 'usd').click();
      expect(input.value).toBe('300');
    });

    it('shared mode: the common unit applies to every account and the status line says «$X cada una»', () => {
      const doc = mountPage(
        XAU,
        multi({ riskMode: 'shared', primaryRiskUnit: 'usd', primaryRiskUsdText: '500' }),
      );
      expect(textOf(q(doc, '.lotaje-accounts-status'))).toBe(
        `2 cuentas · ${formatMoney(500)} cada una`,
      );
      expect(riskInput(doc).value).toBe('500');
      expect(
        q<HTMLElement>(doc, '.lotaje-shared-risk .lotaje-unit-toggle').getAttribute('aria-label'),
      ).toBe('Unidad del riesgo');
      // $500 at 5 pts of XAUUSD = 1.00 lot on EACH account.
      expect(lotsOf(rowOf(doc, 'primary'))).toBe('1.00');
      expect(lotsOf(rowOf(doc, 'a1'))).toBe('1.00');

      type(riskInput(doc), '0');
      expect(textOf(q(doc, '.lotaje-accounts-status'))).toBe('2 cuentas · mismo riesgo');

      primaryUnit(doc, 'pct').click();
      expect(textOf(q(doc, '.lotaje-accounts-status'))).toBe('2 cuentas · 1 % cada una');
    });

    it('adding an account inherits account 1’s unit and $ text, never its broker', () => {
      const doc = mountPage(XAU, { ...INITIAL_ACCOUNTS, primaryBroker: EXNESS });
      primaryUnit(doc, 'usd').click();
      type(riskInput(doc), '250');
      q<HTMLButtonElement>(doc, '.lotaje-add-account').click();
      const added = getMountedAccounts().extras[0];
      expect(added.riskUnit).toBe('usd');
      expect(added.riskUsdText).toBe('250');
      expect('broker' in added).toBe(false);
    });
  });

  // ------------------------------------------------------------ persistence
  describe('persistence', () => {
    it('the broker and the unit survive a remount through the accounts key', () => {
      const first = freshDoc(false);
      mount(first, window);
      choose(brokerSelect(first), EXNESS);
      primaryUnit(first, 'usd').click();
      type(riskInput(first), '75');
      expect(loadLotajeAccounts(window).primaryBroker).toBe(EXNESS);
      unmount();

      const second = freshDoc(false);
      mount(second, window);
      expect(brokerSelect(second).value).toBe(EXNESS);
      expect(primaryUnit(second, 'usd').getAttribute('aria-checked')).toBe('true');
      expect(riskInput(second).value).toBe('75');
    });

    it('with the defaults nothing new is written under the accounts key', () => {
      const doc = freshDoc(false);
      mount(doc, window);
      type(riskInput(doc), '2');
      expect(window.localStorage.getItem(LOTAJE_ACCOUNTS_STORAGE_KEY)).toBeNull();
    });
  });

  // ---------------------------------------------------------------- companion
  describe('companion', () => {
    it('with the defaults the companion carries neither the broker select nor the unit control', () => {
      const doc = freshDoc(true);
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);
      expect(all(doc, '.lotaje-broker-select')).toHaveLength(0);
      expect(all(doc, '.lotaje-unit-toggle')).toHaveLength(0);
      expect(all(doc, '.lotaje-field-risk .lotaje-field-suffix').map(textOf)).toEqual(['%']);
    });
  });
});
