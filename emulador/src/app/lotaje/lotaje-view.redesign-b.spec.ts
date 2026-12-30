import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  addAccount,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { formatLots, formatMoney } from './format';
import { getMountedAccounts, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-022 Task T5 — page redesign B «Respuesta primero» (D.22.4 amendment of
 * 2026-12-04). Structure, attributes, text, classes and focus only: jsdom has no
 * layout engine, so pixel layout is checked in a real browser afterwards.
 *
 * Golden numbers (XAUUSD, contractSize 100, distance 5): 100 000 @ 1 % = 2.00
 * lots / $1000, 50 000 @ 0.5 % = 0.50 lots / $250. The suite runs with
 * isolate:false, so both storage keys are scrubbed around every test.
 */
describe('lotaje-view: page redesign B (RFC-022 T5)', () => {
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

  function q<T extends Element>(doc: ParentNode, selector: string): T {
    const el = doc.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  function all<T extends Element>(doc: ParentNode, selector: string): T[] {
    return Array.from(doc.querySelectorAll<T>(selector));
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

  function type(input: HTMLInputElement, text: string): void {
    input.value = text;
    input.dispatchEvent(new Event('input'));
  }

  const toggle = (doc: Document) => q<HTMLButtonElement>(doc, '.lotaje-accounts-toggle');
  const editor = (doc: Document) => q<HTMLElement>(doc, '#lotaje-accounts-editor');
  const status = (doc: Document) => q<HTMLElement>(doc, '.lotaje-accounts-status');
  const addButton = (doc: Document) => q<HTMLButtonElement>(doc, '.lotaje-add-account');

  function mountPage(accounts: AccountsState, state: LotajeState = XAU): Document {
    const doc = freshDoc();
    mount(doc, targetWindow(), state, accounts);
    return doc;
  }

  describe('rest state', () => {
    it('shows the status line and the toggle, and hides the three summary cells', () => {
      const doc = mountPage(multi());
      expect(status(doc).textContent).toBe('2 cuentas · riesgo por cuenta');
      expect(toggle(doc).textContent).toBe('Editar cuentas');
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--balance').hidden).toBe(true);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk').hidden).toBe(true);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk-usd').hidden).toBe(true);
    });

    it('with an excluded account says «k de N cuentas activas»', () => {
      const doc = mountPage(
        multi({ extras: [extra(), extra({ id: 'a2', name: 'Cuenta 3', enabled: false })] }),
      );
      expect(status(doc).textContent).toBe('2 de 3 cuentas activas · riesgo por cuenta');
    });

    it('shared mode reads «{pct} % cada una»', () => {
      const doc = mountPage(multi({ riskMode: 'shared' }));
      expect(status(doc).textContent).toBe('2 cuentas · 1 % cada una');
    });

    it('shared mode with an unparseable or non-positive risk reads «mismo riesgo»', () => {
      for (const bad of ['', 'abc', '0']) {
        const doc = mountPage(multi({ riskMode: 'shared' }), { ...XAU, riskPctText: bad });
        expect(status(doc).textContent).toBe('2 cuentas · mismo riesgo');
        unmount();
      }
    });

    it('the status follows the shared % while it is typed in the editor', () => {
      const doc = mountPage(multi({ riskMode: 'shared' }));
      toggle(doc).click();
      type(q<HTMLInputElement>(editor(doc), '#lotaje-risk'), '0.5');
      expect(status(doc).textContent).toBe('2 cuentas · 0.5 % cada una');
    });

    it('the summary cells come back in single mode and the status is gone', () => {
      const doc = freshDoc();
      mount(doc, targetWindow(), XAU, multi());
      // Removing the extra (row 2) returns the view of today.
      all<HTMLButtonElement>(doc, '.lotaje-account-remove')[1].click();
      expect(all(doc, '.lotaje-accounts-status')).toHaveLength(0);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--balance').hidden).toBe(false);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk').hidden).toBe(false);
      expect(q<HTMLElement>(doc, '.lotaje-summary-cell--risk-usd').hidden).toBe(false);
    });
  });

  describe('editor', () => {
    it('starts closed with a stable id, aria-expanded and aria-controls', () => {
      const doc = mountPage(multi());
      expect(editor(doc).hidden).toBe(true);
      expect(editor(doc).id).toBe('lotaje-accounts-editor');
      expect(toggle(doc).getAttribute('aria-expanded')).toBe('false');
      expect(toggle(doc).getAttribute('aria-controls')).toBe('lotaje-accounts-editor');
    });

    it('opens and closes on the toggle, switching the label', () => {
      const doc = mountPage(multi());
      toggle(doc).click();
      expect(editor(doc).hidden).toBe(false);
      expect(toggle(doc).textContent).toBe('Listo');
      expect(toggle(doc).getAttribute('aria-expanded')).toBe('true');
      toggle(doc).click();
      expect(editor(doc).hidden).toBe(true);
      expect(toggle(doc).textContent).toBe('Editar cuentas');
      expect(toggle(doc).getAttribute('aria-expanded')).toBe('false');
    });

    it('is closed again at every mount (the open state is not persisted)', () => {
      const doc = mountPage(multi());
      toggle(doc).click();
      unmount();
      const next = mountPage(multi());
      expect(editor(next).hidden).toBe(true);
    });

    it('Escape inside the editor closes it and returns focus to the toggle', () => {
      const doc = mountPage(multi());
      toggle(doc).click();
      const input = q<HTMLInputElement>(editor(doc), 'input[data-field="name"]');
      input.focus();
      const event = key(input, 'Escape');
      expect(event.defaultPrevented).toBe(true);
      expect(editor(doc).hidden).toBe(true);
      expect(doc.activeElement).toBe(toggle(doc));
    });

    it('Escape outside the editor still clears the stop and leaves the editor alone', () => {
      const doc = mountPage(multi());
      toggle(doc).click();
      const distance = q<HTMLInputElement>(doc, '.lotaje-question-fields input');
      distance.focus();
      key(distance, 'Escape');
      expect(editor(doc).hidden).toBe(false);
      expect(distance.value).toBe('');
    });

    it('opens by itself when an account is added from single mode, focusing its size', () => {
      const doc = mountPage(INITIAL_ACCOUNTS);
      addButton(doc).click();
      expect(editor(doc).hidden).toBe(false);
      expect(toggle(doc).textContent).toBe('Listo');
      const rows = all<HTMLElement>(doc, '.lotaje-accounts .lotaje-account');
      const size = q<HTMLInputElement>(rows[rows.length - 1], 'input[data-field="balance"]');
      expect(doc.activeElement).toBe(size);
    });

    it('opens by itself when an account is added from inside the editor', () => {
      const doc = mountPage(multi());
      toggle(doc).click();
      toggle(doc).click(); // closed again
      expect(editor(doc).hidden).toBe(true);
      toggle(doc).click();
      addButton(doc).click();
      expect(editor(doc).hidden).toBe(false);
      expect(all(doc, '.lotaje-accounts .lotaje-account')).toHaveLength(3);
    });

    it('resets to closed when the view returns to single mode', () => {
      const doc = mountPage(multi());
      toggle(doc).click();
      const removes = all<HTMLButtonElement>(doc, '.lotaje-account-remove');
      removes[1].click();
      expect(all(doc, '#lotaje-accounts-editor')).toHaveLength(0);
      addButton(doc).click(); // add again: it opens because of the add, not a stale flag
      expect(editor(doc).hidden).toBe(false);
    });

    it('holds one column-header row, without the % column in shared mode', () => {
      // RFC-024 D.24.5: the head is a real `thead` of `th scope="col"` (no longer decorative).
      const perAccount = mountPage(multi());
      const head = q<HTMLElement>(perAccount, '.lotaje-accounts thead');
      expect(head.getAttribute('aria-hidden')).toBeNull();
      expect(all(perAccount, '.lotaje-accounts thead')).toHaveLength(1);
      expect(Array.from(head.querySelectorAll('th')).map((c) => c.textContent)).toContain('Riesgo');
      expect(head.textContent).not.toContain('%');
      expect(head.textContent).toContain('Riesgo · $');
      unmount();

      const shared = mountPage(multi({ riskMode: 'shared' }));
      const sharedHead = q<HTMLElement>(shared, '.lotaje-accounts thead');
      expect(all(shared, '.lotaje-accounts thead')).toHaveLength(1);
      expect(sharedHead.textContent).not.toContain('Riesgo · %');
      expect(sharedHead.textContent).toContain('Riesgo · $');
    });

    it('shared mode puts #lotaje-risk beside the mode control, outside any account row', () => {
      const doc = mountPage(multi({ riskMode: 'shared' }));
      const risk = q<HTMLInputElement>(doc, '#lotaje-risk');
      expect(editor(doc).contains(risk)).toBe(true);
      expect(risk.closest('.lotaje-account')).toBeNull();
      expect(risk.getAttribute('aria-label')).toBe('Riesgo común');
      const unit = risk.parentElement?.querySelector('.lotaje-unit-toggle');
      expect(unit?.getAttribute('aria-label')).toBe('Unidad del riesgo');
      expect(unit?.querySelector('[data-risk-unit=pct]')?.getAttribute('aria-checked')).toBe(
        'true',
      );
    });

    it("per-account mode keeps #lotaje-risk inside account 1's row", () => {
      const doc = mountPage(multi());
      const risk = q<HTMLInputElement>(doc, '#lotaje-risk');
      expect(risk.closest('.lotaje-account')?.getAttribute('data-account-id')).toBe('primary');
    });

    it('at the cap «Agregar cuenta» is disabled and says why, visibly', () => {
      let accounts: AccountsState = INITIAL_ACCOUNTS;
      while (accounts.extras.length + 1 < MAX_ACCOUNTS) accounts = addAccount(accounts, '1');
      const doc = mountPage(accounts);
      expect(addButton(doc).disabled).toBe(true);
      expect(q<HTMLElement>(editor(doc), '.lotaje-add-limit').textContent).toBe(
        `Máximo ${MAX_ACCOUNTS} cuentas`,
      );
    });

    it('below the cap there is no limit notice', () => {
      const doc = mountPage(multi());
      expect(all(doc, '.lotaje-add-limit')).toHaveLength(0);
    });

    it('extra accounts build their unit suffixes (CSS shows them only below 560 px)', () => {
      const doc = mountPage(multi());
      const row = all<HTMLElement>(doc, '.lotaje-accounts .lotaje-account')[1];
      expect(all<HTMLElement>(row, '.lotaje-field-suffix').map((n) => n.textContent)).toEqual([
        'USD',
      ]);
      const unit = row.querySelector('.lotaje-unit-toggle');
      expect(unit?.getAttribute('aria-label')).toBe('Unidad del riesgo de Cuenta 2');
      expect(unit?.querySelector('[data-risk-unit=pct]')?.getAttribute('aria-checked')).toBe(
        'true',
      );
    });

    it('the toggle is a plain button carrying its own class', () => {
      const doc = mountPage(multi());
      expect(toggle(doc).type).toBe('button');
      expect(toggle(doc).classList.contains('lotaje-accounts-toggle')).toBe(true);
      expect(toggle(doc).disabled).toBe(false);
    });
  });

  describe('answer', () => {
    it('rows carry name, ACTUAL risk, lots and «lotes»', () => {
      const doc = mountPage(multi());
      const rows = all<HTMLElement>(doc, '.lotaje-answer-row');
      expect(rows).toHaveLength(2);
      expect(rows[0].querySelector('.lotaje-answer-name-text')?.textContent).toBe('Cuenta 1');
      expect(rows[0].querySelector('.lotaje-answer-risk')?.textContent).toBe(formatMoney(1000));
      expect(rows[0].querySelector('.lotaje-lots-value')?.textContent).toBe(formatLots(2));
      expect(rows[0].querySelector('.lotaje-lots-label')?.textContent).toBe('lotes');
      expect(rows[1].querySelector('.lotaje-answer-risk')?.textContent).toBe(formatMoney(250));
    });

    it('an honest-state row shows its message and no risk figure', () => {
      const doc = mountPage(multi({ extras: [extra({ balanceText: '' })] }));
      const rows = all<HTMLElement>(doc, '.lotaje-answer-row');
      expect(rows[1].querySelector('.lotaje-invalid-state')).not.toBeNull();
      expect(rows[1].querySelector('.lotaje-answer-risk')).toBeNull();
    });

    it('states the total once, as label + value', () => {
      const doc = mountPage(multi());
      const totals = all<HTMLElement>(doc, '.lotaje-answer-total');
      expect(totals).toHaveLength(1);
      expect(totals[0].querySelector('.lotaje-answer-total-label')?.textContent).toBe(
        'Riesgo total · 2 cuentas activas',
      );
      expect(totals[0].querySelector('.lotaje-answer-total-value')?.textContent).toBe(
        formatMoney(1250),
      );
    });

    it('counts ACTIVE accounts, not valid ones: two active, one blank size → «2 cuentas activas»', () => {
      const doc = mountPage(multi({ extras: [extra({ balanceText: '' })] }));
      // The bar, the editor counter and the footer all agree on N = 2 …
      expect(status(doc).textContent).toBe('2 cuentas · riesgo por cuenta');
      toggle(doc).click();
      const counter = q<HTMLElement>(doc, '.lotaje-accounts-counter').textContent ?? '';
      expect(counter.startsWith('2 de 2 activas')).toBe(true);
      expect(q<HTMLElement>(doc, '.lotaje-answer-total-label').textContent).toBe(
        'Riesgo total · 2 cuentas activas',
      );
      // … while the total sums only the one valid row (the main account, 1 % of $100000).
      expect(q<HTMLElement>(doc, '.lotaje-answer-total-value').textContent).toBe(formatMoney(1000));
      expect(counter).toBe(`2 de 2 activas · Riesgo total ${formatMoney(1000)}`);
    });

    it('uses the singular for one active account', () => {
      const doc = mountPage(multi({ extras: [extra({ enabled: false })] }));
      expect(q<HTMLElement>(doc, '.lotaje-answer-total-label').textContent).toBe(
        'Riesgo total · 1 cuenta activa',
      );
    });

    it('hides the «Tamaño de posición» lede only in multi, and keeps the standing note', () => {
      const doc = mountPage(multi());
      const result = q<HTMLElement>(doc, '.lotaje-result');
      expect(result.classList.contains('lotaje-result--multi')).toBe(true);
      expect(q<HTMLElement>(result, '.lotaje-result-note').textContent).toContain('Verifica');
      unmount();

      const single = mountPage(INITIAL_ACCOUNTS);
      expect(
        q<HTMLElement>(single, '.lotaje-result').classList.contains('lotaje-result--multi'),
      ).toBe(false);
    });
  });

  describe('default name', () => {
    it('is «Cuenta {position}» and skips a taken one', () => {
      const doc = mountPage(INITIAL_ACCOUNTS);
      addButton(doc).click();
      addButton(doc).click();
      expect(getMountedAccounts().extras.map((e) => e.name)).toEqual(['Cuenta 2', 'Cuenta 3']);
    });

    it('increments past a name already in use', () => {
      const next = addAccount(multi({ extras: [extra({ name: 'Cuenta 3' })] }), '1');
      expect(next.extras.map((e) => e.name)).toEqual(['Cuenta 3', 'Cuenta 4']);
    });

    it('counts by position even when an earlier account was renamed', () => {
      const next = addAccount(multi({ extras: [extra({ name: 'FTMO' })] }), '1');
      expect(next.extras[1].name).toBe('Cuenta 3');
    });
  });

  describe('copy targeting inside the editor (D.22.7)', () => {
    it('Enter in the shared % copies the first visible figure', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc();
      mount(doc, targetWindow(writeText), XAU, multi({ riskMode: 'shared' }));
      toggle(doc).click();
      const risk = q<HTMLInputElement>(doc, '#lotaje-risk');
      risk.focus();
      const event = key(risk, 'Enter');
      await settle();
      expect(event.defaultPrevented).toBe(true);
      expect(writeText).toHaveBeenCalledWith(formatLots(2));
    });

    it("Enter in an account's own size copies THAT account's figure", async () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc();
      mount(doc, targetWindow(writeText), XAU, multi({ riskMode: 'shared' }));
      toggle(doc).click();
      const size = q<HTMLInputElement>(
        all<HTMLElement>(doc, '.lotaje-accounts .lotaje-account')[1],
        'input[data-field="balance"]',
      );
      size.focus();
      key(size, 'Enter');
      await settle();
      // Shared 1 % on 50 000 = 1.00 lot.
      expect(writeText).toHaveBeenCalledWith(formatLots(1));
    });

    it('Alt+N stays companion-only: inert on the page', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc();
      mount(doc, targetWindow(writeText), XAU, multi());
      const distance = q<HTMLInputElement>(doc, '.lotaje-zone--question input');
      distance.focus();
      key(distance, '1', { altKey: true, code: 'Digit1' });
      await settle();
      expect(writeText).not.toHaveBeenCalled();
    });
  });

  describe('mount focus is reachable (F4-b)', () => {
    /** A hidden ancestor makes `focus()` a no-op in a real browser (jsdom accepts it). */
    const reachable = (doc: Document) =>
      doc.activeElement !== null && doc.activeElement.closest('[hidden]') === null;

    it('multi + no asset: focuses the asset trigger', () => {
      const doc = mountPage(multi(), { ...XAU, symbolText: '' });
      expect(doc.activeElement).toBe(q(doc, '.lotaje-asset-trigger'));
      expect(reachable(doc)).toBe(true);
    });

    it('multi + asset set + account 1 size blank: focuses the «Editar cuentas» toggle', () => {
      const doc = mountPage(multi(), { ...XAU, balanceText: '' });
      expect(doc.activeElement).toBe(toggle(doc));
      expect(reachable(doc)).toBe(true);
    });

    it('single account cold start still focuses #lotaje-balance', () => {
      const doc = mountPage(INITIAL_ACCOUNTS, { ...XAU, balanceText: '' });
      expect(doc.activeElement).toBe(q(doc, '#lotaje-balance'));
    });
  });

  // T6 (companion redesign C, D.22.8 amendment of 2026-12-05) supersedes the T5-era
  // «companion is unchanged» assertions: the companion keeps no page chrome, and it
  // no longer carries a total or an account editor either (its rows and risk-only
  // settings are pinned in lotaje-view.companion-c.spec.ts).
  describe('companion keeps none of the page chrome', () => {
    it('has no status line, no editor, no toggle, no total and no page multi marker', () => {
      const doc = freshDoc(true);
      mount(doc, targetWindow(), XAU, multi());
      expect(all(doc, '.lotaje-accounts-status')).toHaveLength(0);
      expect(all(doc, '.lotaje-accounts-toggle')).toHaveLength(0);
      expect(all(doc, '#lotaje-accounts-editor')).toHaveLength(0);
      expect(all(doc, '.lotaje-answer-total')).toHaveLength(0);
      expect(doc.body.textContent).not.toContain('Riesgo total');
      // Each row names its ACTUAL risk inside the row button (the whole row is the button).
      expect(all(doc, '.lotaje-answer-risk').map((el) => el.textContent)).toEqual([
        formatMoney(1000),
        formatMoney(250),
      ]);
      expect(q<HTMLElement>(doc, '.lotaje-result').classList.contains('lotaje-result--multi')).toBe(
        false,
      );
      // The account editor is gone from the risk settings: risk lines only.
      expect(
        q<HTMLElement>(doc, '#lotaje-risk-settings').querySelector('.lotaje-accounts'),
      ).toBeNull();
      expect(
        q<HTMLElement>(doc, '#lotaje-risk-settings').querySelector('.lotaje-risk-list'),
      ).not.toBeNull();
    });
  });
});
