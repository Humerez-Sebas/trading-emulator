import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  MSG_NO_ENABLED_ACCOUNT,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { formatLots, formatMoney } from './format';
import { getMountedAccounts, getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-022 Task T3 — multi-account integration in the framework-free view.
 *
 * Golden numbers (verified against the real kernel): method `distance`,
 * XAUUSD (contractSize 100), distance 5 → 100 000 @ 1 % = 2.00 lots,
 * 50 000 @ 1 % = 1.00, 50 000 @ 0.5 % = 0.50, 10 000 @ 1 % = 0.20.
 *
 * Every figure/format expectation is built with `formatLots`/`formatMoney`
 * rather than hand-typed strings. The suite runs with isolate:false, so both
 * storage keys are scrubbed before and after every test.
 */
describe('lotaje-view: multi-account (RFC-022 T3)', () => {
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
      balanceText: '50000',
      riskPctText: '0.5',
      enabled: true,
      ...over,
    };
  }

  function multi(over: Partial<AccountsState> = {}): AccountsState {
    return { ...INITIAL_ACCOUNTS, extras: [extra()], ...over };
  }

  /** A focusable document: the iframe's own document, so `activeElement` is real. */
  function freshDoc(companion = false): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    return doc;
  }

  function targetWindow(
    writeText: (text: string) => Promise<void> = () => Promise.resolve(),
    storage?: Storage,
  ): Window {
    return {
      ...(storage ? { localStorage: storage } : {}),
      navigator: { clipboard: { writeText } } as unknown as Navigator,
      setTimeout: vi.fn(window.setTimeout.bind(window)),
      clearTimeout: vi.fn(window.clearTimeout.bind(window)),
    } as unknown as Window;
  }

  function fakeStorage(initial?: Record<string, string>): Storage {
    const store = new Map<string, string>(initial ? Object.entries(initial) : []);
    return {
      getItem: vi.fn((key: string) => (store.has(key) ? (store.get(key) as string) : null)),
      setItem: vi.fn((key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: vi.fn((key: string) => {
        store.delete(key);
      }),
      clear: vi.fn(() => store.clear()),
      key: vi.fn((index: number) => Array.from(store.keys())[index] ?? null),
      get length() {
        return store.size;
      },
    } as unknown as Storage;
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

  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  function q<T extends Element>(doc: ParentNode, selector: string): T {
    const el = doc.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  function all<T extends Element>(doc: ParentNode, selector: string): T[] {
    return Array.from(doc.querySelectorAll<T>(selector));
  }

  const accountRows = (doc: Document) => all<HTMLElement>(doc, '.lotaje-accounts .lotaje-account');
  const answerRows = (doc: Document) => all<HTMLElement>(doc, '.lotaje-answer-row');
  const figures = (doc: Document) =>
    all<HTMLElement>(doc, '.lotaje-answer-row .lotaje-lots-value').map((n) => n.textContent);
  /** Page total (T5): «label value», e.g. `Riesgo total · 2 cuentas activas $1500.00`. */
  const totalLine = (doc: Document) => {
    const total = doc.querySelector('.lotaje-answer-total');
    const label = total?.querySelector('.lotaje-answer-total-label')?.textContent;
    const value = total?.querySelector('.lotaje-answer-total-value')?.textContent;
    return `${label} ${value}`;
  };
  const addButton = (doc: Document) => q<HTMLButtonElement>(doc, '.lotaje-add-account');
  // RFC-024 O6: the mode options are native radios inside their label.
  const modeOption = (doc: Document, mode: 'shared' | 'per-account') =>
    q<HTMLInputElement>(doc, `.lotaje-mode-option[data-risk-mode="${mode}"] .lotaje-mode-input`);
  const rowInput = (row: HTMLElement, name: string) =>
    q<HTMLInputElement>(row, `input[data-field="${name}"]`);

  describe('single-account mode (today plus one control)', () => {
    it('adds exactly one control, «Agregar cuenta», and no accounts list or mode control', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);

      const adds = all<HTMLButtonElement>(doc, '.lotaje-add-account');
      expect(adds).toHaveLength(1);
      expect(adds[0].textContent).toBe('Agregar cuenta');
      expect(adds[0].disabled).toBe(false);
      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(doc.querySelector('.lotaje-mode-toggle')).toBeNull();
      expect(doc.querySelector('.lotaje-answer-row')).toBeNull();
      expect(doc.querySelector('.lotaje-answer-total')).toBeNull();
    });

    it('keeps account 1 fields in their summary cells and the original labels', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);

      const balance = q<HTMLInputElement>(doc, '#lotaje-balance');
      const risk = q<HTMLInputElement>(doc, '#lotaje-risk');
      expect(balance.closest('.lotaje-summary-cell--balance')).not.toBeNull();
      expect(risk.closest('.lotaje-summary-cell--risk')).not.toBeNull();
      expect(q(doc, '.lotaje-summary-cell--risk-usd .lotaje-label').textContent).toBe(
        'Riesgo en USD',
      );
      expect(balance.hasAttribute('aria-label')).toBe(false);
      expect(risk.hasAttribute('aria-label')).toBe(false);
      // The page puts the add button after the summary row in zone 1.
      const zone = q(doc, '.lotaje-zone--context');
      expect(zone.children[0].className).toBe('lotaje-summary');
      expect(zone.children[1].contains(addButton(doc))).toBe(true);
      expect(zone.children).toHaveLength(2);
    });

    it('answers with the unchanged single hero figure', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);

      expect(q(doc, '.lotaje-copy-action .lotaje-lots-value').textContent).toBe(formatLots(2));
      expect(q(doc, '.lotaje-copy-action').getAttribute('aria-label')).toBe(
        `Copiar ${formatLots(2)} lotes`,
      );
      expect(q(doc, '.lotaje-risk-usd').textContent).toBe(formatMoney(1000));
    });

    it('never builds the add button in the companion (D.22.8: page-only)', () => {
      const doc = freshDoc(true);
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);

      expect(doc.querySelector('.lotaje-add-account')).toBeNull();
      expect(all(doc, '.lotaje-header-actions button').map((b) => b.className)).toEqual([
        'lotaje-settings-trigger',
        'lotaje-companion-close',
      ]);
      expect(q(doc, '.lotaje-copy-action .lotaje-lots-value').textContent).toBe(formatLots(2));
    });
  });

  describe('adding the first extra account', () => {
    it('click «Agregar cuenta» → multi DOM with a size input focused and the shared % inherited', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);

      addButton(doc).click();

      expect(accountRows(doc)).toHaveLength(2);
      const mode = q(doc, '.lotaje-mode-toggle');
      expect(mode.getAttribute('role')).toBe('radiogroup');
      expect(mode.getAttribute('aria-label')).toBe('Modo de riesgo');
      expect(modeOption(doc, 'shared').parentElement?.textContent).toBe('Mismo para todas');
      expect(modeOption(doc, 'per-account').parentElement?.textContent).toBe('Por cuenta');
      expect(modeOption(doc, 'shared').checked).toBe(true);
      expect(getMountedAccounts().extras).toEqual([
        { id: 'a1', name: 'Cuenta 2', balanceText: '', riskPctText: '1', enabled: true },
      ]);
      const newRow = accountRows(doc)[1];
      expect(doc.activeElement).toBe(rowInput(newRow, 'balance'));
    });

    it('relabels the USD cell «Riesgo total» and hides the reparented balance cell', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());

      expect(q(doc, '.lotaje-summary-cell--risk-usd .lotaje-label').textContent).toBe(
        'Riesgo total',
      );
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--balance').hidden).toBe(true);
      // T5: on the page the risk and total cells are hidden too (status line instead).
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk').hidden).toBe(true);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk-usd').hidden).toBe(true);
      // Total REQUESTED risk: 1 % of 100 000 + 1 % of 50 000.
      expect(q(doc, '.lotaje-risk-usd').textContent).toBe(formatMoney(1500));
    });
  });

  describe('reparenting account 1 fields (never recreated)', () => {
    it('#lotaje-balance is the same element, now inside account 1 row, with a per-account name', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);
      const balance = q<HTMLInputElement>(doc, '#lotaje-balance');

      addButton(doc).click();

      expect(q(doc, '#lotaje-balance')).toBe(balance);
      expect(accountRows(doc)[0].contains(balance)).toBe(true);
      expect(balance.getAttribute('aria-label')).toBe('Tamaño de Cuenta 1');
      expect(balance.value).toBe('100000');
    });

    it('returns #lotaje-balance and #lotaje-risk to their summary cells when the last extra is removed', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ riskMode: 'per-account' }));
      const balance = q<HTMLInputElement>(doc, '#lotaje-balance');
      const risk = q<HTMLInputElement>(doc, '#lotaje-risk');
      expect(accountRows(doc)[0].contains(risk)).toBe(true);

      q<HTMLButtonElement>(accountRows(doc)[1], '.lotaje-account-remove').click();

      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(q(doc, '#lotaje-balance')).toBe(balance);
      expect(q(doc, '#lotaje-risk')).toBe(risk);
      expect(balance.closest('.lotaje-summary-cell--balance')).not.toBeNull();
      expect(risk.closest('.lotaje-summary-cell--risk')).not.toBeNull();
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--balance').hidden).toBe(false);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk').hidden).toBe(false);
      expect(balance.hasAttribute('aria-label')).toBe(false);
      expect(risk.hasAttribute('aria-label')).toBe(false);
      expect(q(doc, '.lotaje-summary-cell--risk-usd .lotaje-label').textContent).toBe(
        'Riesgo en USD',
      );
    });

    it('typing in the reparented #lotaje-balance still drives state and account 1 figure', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());

      type(q<HTMLInputElement>(doc, '#lotaje-balance'), '10000');

      expect(getMountedState().balanceText).toBe('10000');
      expect(figures(doc)[0]).toBe(formatLots(0.2));
    });
  });

  describe('golden figures per row', () => {
    it('shared mode: every account uses the one % — 100k → 2.00, 50k → 1.00, total $1500', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());

      expect(figures(doc)).toEqual([formatLots(2), formatLots(1)]);
      expect(totalLine(doc)).toBe(`Riesgo total · 2 cuentas activas ${formatMoney(1500)}`);
      // No per-account % inputs in shared mode; the shared one sits in the editor (T5).
      expect(all(doc, 'input[data-field="risk"]')).toHaveLength(0);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk').hidden).toBe(true);
      expect(q(doc, '#lotaje-accounts-editor #lotaje-risk')).toBeTruthy();
    });

    it('per-account mode: the extra at 0.5 % → 0.50, total $1250, risk inputs appear', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ riskMode: 'per-account' }));

      expect(figures(doc)).toEqual([formatLots(2), formatLots(0.5)]);
      expect(totalLine(doc)).toBe(`Riesgo total · 2 cuentas activas ${formatMoney(1250)}`);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk').hidden).toBe(true);
      const [first, second] = accountRows(doc);
      expect(first.contains(q(doc, '#lotaje-risk'))).toBe(true);
      expect(rowInput(second, 'risk').value).toBe('0.5');
      expect(rowInput(second, 'risk').getAttribute('aria-label')).toBe('Riesgo de Cuenta 2');
    });

    it('per-row requested risk USD matches each account', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ riskMode: 'per-account' }));

      const usd = all(doc, '.lotaje-account-risk-usd').map((n) => n.textContent);
      expect(usd).toEqual([formatMoney(1000), formatMoney(250)]);
    });

    it('a 10 000 account at 1 % sizes to 0.20', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ extras: [extra({ balanceText: '10000' })] }));

      expect(figures(doc)).toEqual([formatLots(2), formatLots(0.2)]);
    });
  });

  describe('risk mode switch', () => {
    it('switching modes never loses the per-account %, and switching back restores it', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ riskMode: 'per-account' }));
      expect(figures(doc)[1]).toBe(formatLots(0.5));

      modeOption(doc, 'shared').click();
      expect(figures(doc)).toEqual([formatLots(2), formatLots(1)]);
      expect(getMountedAccounts().riskMode).toBe('shared');
      expect(getMountedAccounts().extras[0].riskPctText).toBe('0.5');
      expect(all(doc, 'input[data-field="risk"]')).toHaveLength(0);

      modeOption(doc, 'per-account').click();
      expect(figures(doc)).toEqual([formatLots(2), formatLots(0.5)]);
      expect(rowInput(accountRows(doc)[1], 'risk').value).toBe('0.5');
    });

    it('is a native radio group: one name, change switches, focus stays on the chosen radio (O6)', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());

      const shared = modeOption(doc, 'shared');
      const perAccount = modeOption(doc, 'per-account');
      expect(shared.type).toBe('radio');
      expect(shared.name).toBe(perAccount.name);
      expect(shared.checked).toBe(true);
      expect(perAccount.checked).toBe(false);

      perAccount.click();
      expect(getMountedAccounts().riskMode).toBe('per-account');
      expect(modeOption(doc, 'per-account').checked).toBe(true);
      expect(modeOption(doc, 'shared').checked).toBe(false);
      expect(doc.activeElement).toBe(modeOption(doc, 'per-account'));

      modeOption(doc, 'shared').click();
      expect(getMountedAccounts().riskMode).toBe('shared');
      expect(doc.activeElement).toBe(modeOption(doc, 'shared'));
    });

    it('choosing the already-active mode changes nothing', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      const before = getMountedAccounts();

      modeOption(doc, 'shared').click();

      expect(getMountedAccounts()).toBe(before);
    });
  });

  describe('include toggle', () => {
    it('drives the answer rows and the total, without rebuilding the row or losing focus', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      const rowsBefore = accountRows(doc);
      const check = q<HTMLInputElement>(rowsBefore[1], 'input[type="checkbox"]');
      expect(check.getAttribute('aria-label')).toBe('Incluir Cuenta 2');
      check.focus();

      check.click();

      expect(getMountedAccounts().extras[0].enabled).toBe(false);
      expect(figures(doc)).toEqual([formatLots(2)]);
      expect(answerRows(doc)).toHaveLength(1);
      expect(totalLine(doc)).toBe(`Riesgo total · 1 cuenta activa ${formatMoney(1000)}`);
      expect(accountRows(doc)[1]).toBe(rowsBefore[1]);
      expect(doc.activeElement).toBe(check);
      expect(check.checked).toBe(false);
    });

    it('excludes a disabled account from the total risk cell too', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ extras: [extra({ enabled: false })] }));

      expect(q(doc, '.lotaje-risk-usd').textContent).toBe(formatMoney(1000));
    });

    it('no enabled account → the honest message replaces figures and total', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());

      q<HTMLInputElement>(accountRows(doc)[0], 'input[type="checkbox"]').click();
      q<HTMLInputElement>(accountRows(doc)[1], 'input[type="checkbox"]').click();

      expect(doc.querySelector('.lotaje-copy-action')).toBeNull();
      expect(doc.querySelector('.lotaje-answer-total')).toBeNull();
      expect(q(doc, '.lotaje-result-body').textContent).toContain(MSG_NO_ENABLED_ACCOUNT);
    });
  });

  describe('removing accounts', () => {
    it('removing the last extra returns to the single DOM and re-enables account 1', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ primaryEnabled: false }));

      q<HTMLButtonElement>(accountRows(doc)[1], '.lotaje-account-remove').click();

      expect(getMountedAccounts().extras).toEqual([]);
      expect(getMountedAccounts().primaryEnabled).toBe(true);
      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(doc.querySelector('.lotaje-mode-toggle')).toBeNull();
      expect(q(doc, '.lotaje-copy-action .lotaje-lots-value').textContent).toBe(formatLots(2));
      expect(doc.querySelector('.lotaje-answer-row')).toBeNull();
      expect(doc.activeElement).toBe(addButton(doc));
    });

    it('removing account 1 promotes the first extra into #lotaje-balance (shared keeps the %)', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      const balance = q<HTMLInputElement>(doc, '#lotaje-balance');

      q<HTMLButtonElement>(accountRows(doc)[0], '.lotaje-account-remove').click();

      expect(getMountedState().balanceText).toBe('50000');
      expect(getMountedState().riskPctText).toBe('1');
      expect(getMountedAccounts().primaryName).toBe('Cuenta 2');
      expect(getMountedAccounts().extras).toEqual([]);
      expect(q(doc, '#lotaje-balance')).toBe(balance);
      expect(balance.value).toBe('50000');
      expect(q(doc, '.lotaje-copy-action .lotaje-lots-value').textContent).toBe(formatLots(1));
      expect(doc.activeElement).toBe(addButton(doc));
    });

    it('removing account 1 in per-account mode moves the promoted % into #lotaje-risk', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ riskMode: 'per-account' }));

      q<HTMLButtonElement>(accountRows(doc)[0], '.lotaje-account-remove').click();

      expect(getMountedState().riskPctText).toBe('0.5');
      expect(q<HTMLInputElement>(doc, '#lotaje-risk').value).toBe('0.5');
      expect(q(doc, '.lotaje-copy-action .lotaje-lots-value').textContent).toBe(formatLots(0.5));
    });

    it('remove buttons carry the account name', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());

      expect(
        all<HTMLButtonElement>(doc, '.lotaje-account-remove').map((b) =>
          b.getAttribute('aria-label'),
        ),
      ).toEqual(['Quitar Cuenta 1', 'Quitar Cuenta 2']);
    });
  });

  describe('typing never rebuilds structure', () => {
    it('keeps the row, the input and its focus while typing a balance, name and %', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ riskMode: 'per-account' }));
      const row = accountRows(doc)[1];
      const balance = rowInput(row, 'balance');
      balance.focus();

      type(balance, '10000');
      expect(getMountedAccounts().extras[0].balanceText).toBe('10000');
      expect(accountRows(doc)[1]).toBe(row);
      expect(rowInput(accountRows(doc)[1], 'balance')).toBe(balance);
      expect(doc.activeElement).toBe(balance);
      expect(figures(doc)).toEqual([formatLots(2), formatLots(0.1)]);

      const name = rowInput(row, 'name');
      type(name, 'Fondeo B');
      expect(getMountedAccounts().extras[0].name).toBe('Fondeo B');
      expect(q(doc, '.lotaje-answer-row .lotaje-answer-name-text').textContent).toBe('Cuenta 1');
      expect(all(doc, '.lotaje-answer-name-text').map((n) => n.textContent)).toEqual([
        'Cuenta 1',
        'Fondeo B',
      ]);
      expect(q<HTMLInputElement>(row, 'input[type="checkbox"]').getAttribute('aria-label')).toBe(
        'Incluir Fondeo B',
      );

      type(rowInput(row, 'risk'), '1');
      expect(figures(doc)).toEqual([formatLots(2), formatLots(0.2)]);
      expect(accountRows(doc)[1]).toBe(row);
    });

    it('account 1 name edits are kept and bounded by maxlength', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      const name = rowInput(accountRows(doc)[0], 'name');

      expect(name.maxLength).toBe(24);
      expect(name.getAttribute('aria-label')).toBe('Nombre de la cuenta');
      type(name, 'Principal');
      expect(getMountedAccounts().primaryName).toBe('Principal');
    });
  });

  describe('answer rows and per-row copy', () => {
    it('each figure copies its own payload and names its account', async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
      const doc = freshDoc();
      mount(doc, targetWindow(writeText), XAU, multi());

      const buttons = all<HTMLButtonElement>(doc, '.lotaje-answer-row .lotaje-copy-action');
      expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
        `Copiar ${formatLots(2)} lotes de Cuenta 1`,
        `Copiar ${formatLots(1)} lotes de Cuenta 2`,
      ]);

      buttons[1].click();
      await settle();
      expect(writeText).toHaveBeenLastCalledWith(formatLots(1));
      buttons[0].click();
      await settle();
      expect(writeText).toHaveBeenLastCalledWith(formatLots(2));
    });

    it('only the last copied row shows «Copiado»: every other row feedback is cleared', async () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      const buttons = all<HTMLButtonElement>(doc, '.lotaje-answer-row .lotaje-copy-action');
      const feedbacks = () =>
        all<HTMLElement>(doc, '.lotaje-answer-row .lotaje-copy-feedback').map((f) => f.textContent);

      // The LATER row first: a clear that only looked at the first match would
      // leave its «Copiado» behind when the earlier row is copied next.
      buttons[1].click();
      await settle();
      expect(feedbacks()).toEqual(['', 'Copiado']);
      expect(buttons[1].classList.contains('lotaje-copy-action--copied')).toBe(true);

      buttons[0].click();
      await settle();
      expect(feedbacks()).toEqual(['Copiado', '']);
      expect(all(doc, '.lotaje-copy-action--copied')).toHaveLength(1);
    });

    it('typing (a render) clears every row feedback', async () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      const last = all<HTMLButtonElement>(doc, '.lotaje-answer-row .lotaje-copy-action')[1];
      last.click();
      await settle();
      expect(all(doc, '.lotaje-copy-feedback').some((f) => f.textContent === 'Copiado')).toBe(true);

      type(rowInput(accountRows(doc)[1], 'balance'), '40000');

      expect(all(doc, '.lotaje-copy-feedback').map((f) => f.textContent)).toEqual(['', '']);
      expect(all(doc, '.lotaje-copy-action--copied')).toHaveLength(0);
    });

    it('Enter in account inputs copies that account figure', async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
      const doc = freshDoc();
      mount(doc, targetWindow(writeText), XAU, multi({ riskMode: 'per-account' }));
      const row = accountRows(doc)[1];

      for (const field of ['balance', 'risk']) {
        const input = rowInput(row, field);
        input.focus();
        expect(key(input, 'Enter').defaultPrevented).toBe(true);
      }
      await settle();
      expect(writeText).toHaveBeenCalledTimes(2);
      // O2: Enter in an account's own input copies THAT account's figure
      // (Cuenta 2: 50 000 @ 0.5 % = 0.50), not the first row's.
      expect(writeText.mock.calls.map(([payload]) => payload)).toEqual([
        formatLots(0.5),
        formatLots(0.5),
      ]);

      // The name field is text, not numeric: Enter is left alone.
      const name = rowInput(row, 'name');
      name.focus();
      expect(key(name, 'Enter').defaultPrevented).toBe(false);
      expect(writeText).toHaveBeenCalledTimes(2);
    });

    it('Enter copies the first visible figure even when account 1 is excluded', async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
      const doc = freshDoc();
      mount(doc, targetWindow(writeText), XAU, multi({ primaryEnabled: false }));
      const input = rowInput(accountRows(doc)[1], 'balance');
      input.focus();

      expect(key(input, 'Enter').defaultPrevented).toBe(true);
      await settle();
      expect(writeText).toHaveBeenCalledWith(formatLots(1));
    });

    it('numeric account inputs select their text on focus; the name field does not', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      const row = accountRows(doc)[1];

      const balance = rowInput(row, 'balance');
      balance.focus();
      expect(balance.selectionStart).toBe(0);
      expect(balance.selectionEnd).toBe(balance.value.length);

      const name = rowInput(row, 'name');
      name.setSelectionRange(2, 2);
      name.focus();
      expect(name.selectionStart).toBe(2);
      expect(name.selectionEnd).toBe(2);
    });
  });

  describe('honest per-row states', () => {
    it('an invalid account shows its own message while the valid one keeps its figure', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ extras: [extra({ balanceText: '' })] }));

      expect(figures(doc)).toEqual([formatLots(2)]);
      const rows = answerRows(doc);
      expect(rows).toHaveLength(2);
      expect(rows[1].querySelector('.lotaje-copy-action')).toBeNull();
      expect(rows[1].querySelector('.lotaje-invalid-state')?.textContent).toBeTruthy();
      expect(totalLine(doc)).toBe(`Riesgo total · 2 cuentas activas ${formatMoney(1000)}`);
    });

    it('when every enabled account has the same reason, the message appears once', () => {
      const doc = freshDoc();
      mount(
        doc,
        targetWindow(),
        { ...XAU, distanceText: '' },
        multi({ extras: [extra({ balanceText: '50000' })] }),
      );

      expect(doc.querySelector('.lotaje-answer-row')).toBeNull();
      expect(all(doc, '.lotaje-invalid-state')).toHaveLength(1);
      expect(doc.querySelector('.lotaje-copy-action')).toBeNull();
      expect(doc.querySelector('.lotaje-answer-total')).toBeNull();
    });

    it('a disabled account is skipped by the shared-reason collapse', () => {
      const doc = freshDoc();
      mount(
        doc,
        targetWindow(),
        { ...XAU, distanceText: '' },
        multi({ extras: [extra({ enabled: false })] }),
      );

      expect(all(doc, '.lotaje-invalid-state')).toHaveLength(1);
    });
  });

  describe('cap', () => {
    it('disables «Agregar cuenta» with the title «Máximo 8 cuentas» at MAX_ACCOUNTS', () => {
      const extras = Array.from({ length: MAX_ACCOUNTS - 2 }, (_, i) =>
        extra({ id: `a${i + 1}`, name: `Cuenta ${i + 2}` }),
      );
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ extras }));
      const add = addButton(doc);
      expect(add.disabled).toBe(false);

      add.click();

      expect(accountRows(doc)).toHaveLength(MAX_ACCOUNTS);
      expect(addButton(doc).disabled).toBe(true);
      expect(addButton(doc).title).toBe('Máximo 8 cuentas');
      addButton(doc).click();
      expect(accountRows(doc)).toHaveLength(MAX_ACCOUNTS);
      expect(getMountedAccounts().extras).toHaveLength(MAX_ACCOUNTS - 1);
    });

    it('removing from the cap re-enables the button', () => {
      const extras = Array.from({ length: MAX_ACCOUNTS - 1 }, (_, i) =>
        extra({ id: `a${i + 1}`, name: `Cuenta ${i + 2}` }),
      );
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi({ extras }));
      expect(addButton(doc).disabled).toBe(true);

      q<HTMLButtonElement>(accountRows(doc)[3], '.lotaje-account-remove').click();

      expect(addButton(doc).disabled).toBe(false);
      expect(addButton(doc).hasAttribute('title')).toBe(false);
    });
  });

  describe('persistence and mount arity', () => {
    it('writes the accounts key on account changes, and never the context key for them', () => {
      const storage = fakeStorage();
      const doc = freshDoc();
      mount(doc, targetWindow(undefined, storage), XAU, INITIAL_ACCOUNTS);
      expect(storage.setItem).not.toHaveBeenCalled();

      addButton(doc).click();
      expect(storage.setItem).toHaveBeenCalledTimes(1);
      const [keyName, payload] = (storage.setItem as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(keyName).toBe(LOTAJE_ACCOUNTS_STORAGE_KEY);
      expect(JSON.parse(payload as string).extras).toHaveLength(1);

      type(rowInput(accountRows(doc)[1], 'balance'), '50000');
      const lastCall = (storage.setItem as ReturnType<typeof vi.fn>).mock.calls.at(-1)!;
      expect(lastCall[0]).toBe(LOTAJE_ACCOUNTS_STORAGE_KEY);
      expect(JSON.parse(lastCall[1] as string).extras[0].balanceText).toBe('50000');
      expect(
        (storage.setItem as ReturnType<typeof vi.fn>).mock.calls.some(
          ([k]) => k === LOTAJE_STORAGE_KEY,
        ),
      ).toBe(false);
    });

    it('does not write when nothing changed (typing in account 1 only saves the context)', () => {
      const storage = fakeStorage();
      const doc = freshDoc();
      mount(doc, targetWindow(undefined, storage), XAU, multi());

      type(q<HTMLInputElement>(doc, '#lotaje-balance'), '90000');

      const keys = (storage.setItem as ReturnType<typeof vi.fn>).mock.calls.map(([k]) => k);
      expect(keys).toEqual([LOTAJE_STORAGE_KEY]);
    });

    it('removing account 1 persists BOTH the context and the accounts', () => {
      const storage = fakeStorage();
      const doc = freshDoc();
      mount(doc, targetWindow(undefined, storage), XAU, multi());

      q<HTMLButtonElement>(accountRows(doc)[0], '.lotaje-account-remove').click();

      const keys = (storage.setItem as ReturnType<typeof vi.fn>).mock.calls.map(([k]) => k);
      expect(keys.sort()).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY, LOTAJE_STORAGE_KEY].sort());
    });

    it('an arity-2 mount restores both stored context and stored accounts', () => {
      const storage = fakeStorage({
        [LOTAJE_STORAGE_KEY]: JSON.stringify({
          v: 1,
          balanceText: '100000',
          riskPctText: '1',
          symbolText: 'XAUUSD',
          method: 'distance',
        }),
        [LOTAJE_ACCOUNTS_STORAGE_KEY]: JSON.stringify({
          v: 1,
          riskMode: 'per-account',
          primaryName: 'Principal',
          primaryEnabled: true,
          extras: [extra()],
        }),
      });
      const doc = freshDoc();
      mount(doc, targetWindow(undefined, storage));

      expect(accountRows(doc)).toHaveLength(2);
      expect(getMountedAccounts().riskMode).toBe('per-account');
      expect(getMountedAccounts().primaryName).toBe('Principal');
      expect(rowInput(accountRows(doc)[0], 'name').value).toBe('Principal');
      expect(rowInput(accountRows(doc)[1], 'balance').value).toBe('50000');
      expect(getMountedState().balanceText).toBe('100000');
    });

    it('an arity-3 mount ignores stored accounts and never reads storage', () => {
      const storage = fakeStorage({
        [LOTAJE_ACCOUNTS_STORAGE_KEY]: JSON.stringify({
          v: 1,
          riskMode: 'shared',
          primaryName: 'Principal',
          primaryEnabled: true,
          extras: [extra()],
        }),
      });
      const doc = freshDoc();
      mount(doc, targetWindow(undefined, storage), XAU);

      expect(getMountedAccounts()).toBe(INITIAL_ACCOUNTS);
      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(storage.getItem).not.toHaveBeenCalled();
    });

    it('an explicit undefined state still counts as arity 3 (no storage)', () => {
      const storage = fakeStorage();
      const doc = freshDoc();
      mount(doc, targetWindow(undefined, storage), undefined);

      expect(storage.getItem).not.toHaveBeenCalled();
      expect(getMountedAccounts()).toBe(INITIAL_ACCOUNTS);
    });

    it('a non-object 4th argument falls back to INITIAL_ACCOUNTS', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, null as unknown as AccountsState);

      expect(getMountedAccounts()).toBe(INITIAL_ACCOUNTS);
    });

    it('a corrupt stored accounts payload degrades to the single-account view', () => {
      const storage = fakeStorage({ [LOTAJE_ACCOUNTS_STORAGE_KEY]: '{not json' });
      const doc = freshDoc();
      mount(doc, targetWindow(undefined, storage));

      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(all(doc, '.lotaje-add-account')).toHaveLength(1);
    });
  });

  describe('getMountedAccounts', () => {
    it('returns INITIAL_ACCOUNTS when nothing is mounted and resets on unmount', () => {
      expect(getMountedAccounts()).toBe(INITIAL_ACCOUNTS);
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      expect(getMountedAccounts().extras).toHaveLength(1);

      unmount();

      expect(getMountedAccounts()).toBe(INITIAL_ACCOUNTS);
    });

    it('remount with the carried accounts reproduces the same multi view (companion hand-off)', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, INITIAL_ACCOUNTS);
      addButton(doc).click();
      type(rowInput(accountRows(doc)[1], 'balance'), '50000');
      const carriedState = getMountedState();
      const carriedAccounts = getMountedAccounts();

      const other = freshDoc();
      mount(other, targetWindow(), carriedState, carriedAccounts);

      expect(figures(other)).toEqual([formatLots(2), formatLots(1)]);
      expect(rowInput(accountRows(other)[1], 'balance').value).toBe('50000');
    });
  });

  describe('companion host', () => {
    // RFC-022 T6 (D.22.8 amendment of 2026-12-05): the companion's panel holds risk
    // only — no account editor, no add control; the sizes are the page's.
    it('mounts the risk-only settings inside the risk-settings panel (no account editor)', () => {
      const doc = freshDoc(true);
      mount(doc, targetWindow(), XAU, multi());

      const panel = q(doc, '#lotaje-risk-settings');
      expect(panel.contains(q(doc, '.lotaje-risk-list'))).toBe(true);
      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(doc.querySelector('.lotaje-add-account')).toBeNull();
      expect(figures(doc)).toEqual([formatLots(2), formatLots(1)]);
    });

    it('typing the shared risk in the panel keeps it open and re-derives every figure', () => {
      const doc = freshDoc(true);
      mount(doc, targetWindow(), XAU, multi());
      q<HTMLButtonElement>(doc, '.lotaje-settings-trigger').click();
      const panel = q<HTMLElement>(doc, '#lotaje-risk-settings');
      expect(panel.hidden).toBe(false);

      type(q<HTMLInputElement>(panel, '#lotaje-risk'), '0.5');

      expect(panel.hidden).toBe(false);
      expect(figures(doc)).toEqual([formatLots(1), formatLots(0.5)]);
    });
  });
});
