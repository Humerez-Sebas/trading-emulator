import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { getMountedAccounts, getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { MSG_POSITIVE_RISK } from './quick-edit-view';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 D.24.9 — quick edit from the answer: the pencil and the risk icon of the page, the
 * common risk, and the mini's bottom panel. Structure, focus, events and what is stored; the look
 * is checked in a real browser (jsdom has no layout, so the two placement tests feed it rects).
 * The suite runs isolate:false: both storage keys are scrubbed around every test.
 */
describe('lotaje-view: quick edit (RFC-024 D.24.9)', () => {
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
      vi.restoreAllMocks();
      scrub();
    }
  });

  // US30, 100 pts: FTMO (contract 1) 100 000 @ 1 % = 10.00 lots; The5ers 50 000 @ 0.5 % = 2.50.
  const STATE: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '100',
  };
  const extra = (n: number, over: Partial<ExtraAccount> = {}): ExtraAccount => ({
    id: `a${n}`,
    name: `Cuenta ${n + 1}`,
    balanceText: '50000',
    riskPctText: '0.5',
    enabled: true,
    ...over,
  });
  const PER_ACCOUNT: AccountsState = {
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    primaryName: 'FTMO 100k',
    extras: [extra(1, { name: 'The5ers 50k' }), extra(2)],
  };
  const SHARED: AccountsState = { ...PER_ACCOUNT, riskMode: 'shared' };

  interface Mounted {
    readonly doc: Document;
    readonly writeText: ReturnType<typeof vi.fn>;
    /** Storage keys written since the mount, in order. */
    readonly saved: string[];
  }
  function mountView(
    accounts: AccountsState = PER_ACCOUNT,
    options: { companion?: boolean; touch?: boolean; state?: LotajeState } = {},
  ): Mounted {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (options.companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    if (options.touch) {
      doc.defaultView!.matchMedia = ((query: string) => ({
        matches: query === '(hover: none)',
      })) as unknown as typeof window.matchMedia;
    }
    const writeText = vi.fn(() => Promise.resolve());
    const saved: string[] = [];
    const win = {
      navigator: { clipboard: { writeText } } as unknown as Navigator,
      localStorage: { getItem: () => null, setItem: (key: string) => void saved.push(key) },
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    } as unknown as Window;
    mount(doc, win, options.state ?? STATE, accounts);
    saved.length = 0;
    return { doc, writeText, saved };
  }

  function q<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const rowOf = (doc: Document, id: string) =>
    q(doc, `.lotaje-answer-row[data-account-id="${id}"]`);
  const lotsOf = (doc: Document, id: string) => q(rowOf(doc, id), '.lotaje-lots-value').textContent;
  const pencil = (doc: Document, id: string) => q(rowOf(doc, id), '.lotaje-edit-account');
  const riskIcon = (doc: Document, id: string) => q(rowOf(doc, id), '.lotaje-edit-risk');
  const editorOf = (doc: Document) => doc.querySelector<HTMLElement>('.lotaje-quick');
  const field = (doc: Document, name: string) =>
    q<HTMLInputElement>(doc, `.lotaje-quick [name="quick-${name}"]`);
  const notice = (doc: Document) => q(doc, '.lotaje-quick-notice').textContent;
  const summary = (doc: Document) => q(doc, '.lotaje-quick-summary').textContent;
  function button(doc: Document, text: string): HTMLButtonElement {
    const found = Array.from(
      doc.querySelectorAll<HTMLButtonElement>('.lotaje-quick .lotaje-quick-button'),
    ).find((b) => b.textContent === text);
    if (!found) throw new Error(`no «${text}»`);
    return found;
  }
  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function key(target: Element, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  }
  /** What a real click is: the press first (it closes open surfaces), then the click. */
  function press(target: HTMLElement): void {
    target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    target.click();
  }

  describe('page: the icons of each row', () => {
    it('every row has a named pencil and a named risk icon, both closed', () => {
      const { doc } = mountView();
      expect(pencil(doc, 'a1').getAttribute('aria-label')).toBe('Editar The5ers 50k');
      expect(riskIcon(doc, 'a1').getAttribute('aria-label')).toBe('Cambiar riesgo de The5ers 50k');
      for (const id of ['primary', 'a1', 'a2']) {
        for (const icon of [pencil(doc, id), riskIcon(doc, id)]) {
          expect(icon.tagName).toBe('BUTTON');
          expect(icon.getAttribute('aria-expanded')).toBe('false');
        }
      }
    });

    it('a row without a figure keeps both icons: a missing size or risk is what they fix', () => {
      const { doc } = mountView({ ...PER_ACCOUNT, extras: [extra(1, { balanceText: '' })] });
      expect(rowOf(doc, 'a1').querySelector('.lotaje-copy-action')).toBeNull();
      pencil(doc, 'a1').click();
      type(field(doc, 'balance'), '50000');
      button(doc, 'Listo').click();
      expect(lotsOf(doc, 'a1')).toBe('2.50');
    });

    it('a single account shows neither', () => {
      const { doc } = mountView(INITIAL_ACCOUNTS);
      expect(doc.querySelector('[data-quick-edit]')).toBeNull();
    });

    it('pressing an icon, or anything inside an open editor, never copies the row', () => {
      const { doc, writeText } = mountView();
      press(riskIcon(doc, 'a1'));
      press(field(doc, 'risk'));
      press(q(doc, '.lotaje-quick-step'));
      press(pencil(doc, 'a1'));
      press(q(doc, '.lotaje-quick-label'));
      expect(writeText).not.toHaveBeenCalled();
    });
  });

  describe('page: only the risk', () => {
    it('opens a dialog beside the icon, on the value, and lights the row', () => {
      const { doc } = mountView();
      riskIcon(doc, 'a1').click();
      const editor = editorOf(doc)!;
      expect(editor.getAttribute('role')).toBe('dialog');
      expect(editor.getAttribute('aria-label')).toBe('Riesgo · The5ers 50k');
      expect(riskIcon(doc, 'a1').parentElement!.contains(editor)).toBe(true);
      expect(riskIcon(doc, 'a1').getAttribute('aria-expanded')).toBe('true');
      expect(rowOf(doc, 'a1').classList.contains('lotaje-answer-row--editing')).toBe(true);
      expect(doc.activeElement).toBe(field(doc, 'risk'));
      expect(field(doc, 'risk').value).toBe('0.5');
      // Only the risk: there is no name, broker or size to touch by mistake.
      expect(editor.querySelectorAll('input:not([type="radio"]), select')).toHaveLength(1);
    });

    it('typing updates lot, total and summary live, and stores nothing until «Listo»', () => {
      const { doc, saved } = mountView();
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '1');
      expect(lotsOf(doc, 'a1')).toBe('5.00');
      expect(q(doc, '.lotaje-answer-total-value').textContent).toBe('$1750.00');
      expect(summary(doc)).toBe('$500.00 riesgo real');
      expect(getMountedAccounts()).toBe(PER_ACCOUNT);
      expect(saved).toEqual([]);

      button(doc, 'Listo').click();
      expect(editorOf(doc)).toBeNull();
      expect(getMountedAccounts().extras[0]).toEqual({
        ...PER_ACCOUNT.extras[0],
        riskPctText: '1',
      });
      expect(lotsOf(doc, 'a1')).toBe('5.00');
      expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
      expect(doc.activeElement).toBe(riskIcon(doc, 'a1'));
    });

    it('account 1’s risk is stored with the calculator’s own state', () => {
      const { doc, saved } = mountView();
      riskIcon(doc, 'primary').click();
      type(field(doc, 'risk'), '2');
      key(field(doc, 'risk'), 'Enter');
      expect(getMountedState().riskPctText).toBe('2');
      expect(getMountedAccounts()).toBe(PER_ACCOUNT);
      expect(saved).toEqual([LOTAJE_STORAGE_KEY]);
    });

    it('the field being typed into is never rebuilt, moved or blurred', () => {
      const { doc } = mountView();
      riskIcon(doc, 'a1').click();
      const input = field(doc, 'risk');
      const removed = vi.fn();
      const observer = new MutationObserver((records) => {
        for (const record of records)
          for (const node of Array.from(record.removedNodes)) if (node.contains(input)) removed();
      });
      observer.observe(doc, { childList: true, subtree: true });
      for (const value of ['0.', '0.7', '0.75', '']) {
        type(input, value);
        expect(field(doc, 'risk')).toBe(input);
        expect(input.value).toBe(value);
        expect(doc.activeElement).toBe(input);
      }
      for (const record of observer.takeRecords())
        for (const node of Array.from(record.removedNodes)) if (node.contains(input)) removed();
      observer.disconnect();
      expect(removed).not.toHaveBeenCalled();
    });

    it('− and + step the value; % and $ keep their own', () => {
      const { doc } = mountView();
      riskIcon(doc, 'a1').click();
      const [minus, plus] = Array.from(
        doc.querySelectorAll<HTMLButtonElement>('.lotaje-quick-step'),
      );
      expect([minus, plus].map((b) => b.getAttribute('aria-label'))).toEqual([
        'Bajar riesgo',
        'Subir riesgo',
      ]);
      plus.click();
      expect(field(doc, 'risk').value).toBe('0.75');
      minus.click();
      minus.click();
      expect(field(doc, 'risk').value).toBe('0.25');
      minus.click();
      expect(field(doc, 'risk').value).toBe('0.25');

      const usd = Array.from(
        doc.querySelectorAll<HTMLButtonElement>('.lotaje-quick .lotaje-unit-option'),
      ).find((option) => option.textContent === '$')!;
      usd.click();
      expect(field(doc, 'risk').value).toBe('');
      type(field(doc, 'risk'), '300');
      expect(lotsOf(doc, 'a1')).toBe('3.00');
      button(doc, 'Listo').click();
      expect(getMountedAccounts().extras[0]).toMatchObject({
        riskUnit: 'usd',
        riskUsdText: '300',
        riskPctText: '0.25',
      });
    });

    it('a risk that is not positive says so and cannot be saved, by button or by Enter', () => {
      const { doc, saved } = mountView();
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '0');
      expect(summary(doc)).toBe(MSG_POSITIVE_RISK);
      expect(button(doc, 'Listo').disabled).toBe(true);
      key(field(doc, 'risk'), 'Enter');
      expect(editorOf(doc)).not.toBeNull();
      expect(getMountedAccounts()).toBe(PER_ACCOUNT);
      expect(saved).toEqual([]);
    });

    it('a blank value never folds the list into one message while it is being edited', () => {
      const { doc } = mountView({ ...PER_ACCOUNT, extras: [extra(1, { enabled: false })] });
      riskIcon(doc, 'primary').click();
      type(field(doc, 'risk'), '');
      expect(editorOf(doc)).not.toBeNull();
      expect(rowOf(doc, 'primary').querySelector('.lotaje-invalid-state')).not.toBeNull();
      type(field(doc, 'risk'), '1');
      expect(lotsOf(doc, 'primary')).toBe('10.00');
    });
  });

  describe('page: leaving without saving', () => {
    const cases: [string, (doc: Document) => void, boolean][] = [
      ['«Cancelar»', (doc) => button(doc, 'Cancelar').click(), true],
      ['Escape', (doc) => void key(field(doc, 'risk'), 'Escape'), true],
      ['the same icon again', (doc) => press(riskIcon(doc, 'a1')), true],
      ['a press anywhere else', (doc) => press(q(doc, '.lotaje-title')), false],
    ];
    it.each(cases)('%s restores the figure and stores nothing', (_label, leave, returns) => {
      const { doc, saved } = mountView();
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '4');
      expect(lotsOf(doc, 'a1')).toBe('20.00');
      leave(doc);
      expect(editorOf(doc)).toBeNull();
      expect(lotsOf(doc, 'a1')).toBe('2.50');
      expect(riskIcon(doc, 'a1').getAttribute('aria-expanded')).toBe('false');
      expect(rowOf(doc, 'a1').classList.contains('lotaje-answer-row--editing')).toBe(false);
      expect(saved).toEqual([]);
      expect(getMountedAccounts()).toBe(PER_ACCOUNT);
      if (returns) expect(doc.activeElement).toBe(riskIcon(doc, 'a1'));
    });

    it('Escape does not also clear the stop', () => {
      const { doc } = mountView();
      riskIcon(doc, 'a1').click();
      expect(key(field(doc, 'risk'), 'Escape').defaultPrevented).toBe(true);
      expect(getMountedState().distanceText).toBe('100');
    });

    it('«Listo» without a change stores nothing', () => {
      const { doc, saved } = mountView();
      riskIcon(doc, 'a1').click();
      button(doc, 'Listo').click();
      expect(editorOf(doc)).toBeNull();
      expect(saved).toEqual([]);
    });

    it('ONE press on another account’s «Copiar» closes the editor and copies that lot', () => {
      const { doc, writeText } = mountView();
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '4');
      const copy = q(rowOf(doc, 'primary'), '.lotaje-copy-action');
      press(copy);
      expect(copy.isConnected).toBe(true);
      expect(editorOf(doc)).toBeNull();
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith('10.00');
    });

    it('ONE press on another icon moves the editor there and drops the first draft', () => {
      const { doc, saved } = mountView();
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '4');
      press(pencil(doc, 'a2'));
      expect(doc.querySelectorAll('.lotaje-quick')).toHaveLength(1);
      expect(editorOf(doc)!.getAttribute('aria-label')).toBe('Editar Cuenta 3');
      expect(lotsOf(doc, 'a1')).toBe('2.50');
      expect(saved).toEqual([]);
    });

    it('nothing keeps listening after closing or unmounting', () => {
      const { doc } = mountView();
      const added = vi.spyOn(doc, 'addEventListener');
      const removed = vi.spyOn(doc, 'removeEventListener');
      const presses = (spy: { mock: { calls: unknown[][] } }) =>
        spy.mock.calls.filter((call) => call[0] === 'pointerdown').length;
      riskIcon(doc, 'a1').click();
      button(doc, 'Cancelar').click();
      expect([presses(added), presses(removed)]).toEqual([1, 1]);
      riskIcon(doc, 'a1').click();
      unmount();
      expect([presses(added), presses(removed)]).toEqual([2, 2]);
    });
  });

  describe('page: the whole account', () => {
    it('unfolds in its row with name, broker, size and risk, on the name', () => {
      const { doc } = mountView();
      pencil(doc, 'a1').click();
      const editor = editorOf(doc)!;
      expect(editor.parentElement).toBe(rowOf(doc, 'a1'));
      expect(editor.getAttribute('role')).toBe('group');
      expect(editor.getAttribute('aria-label')).toBe('Editar The5ers 50k');
      expect(
        Array.from(editor.querySelectorAll('.lotaje-quick-label'), (el) => el.textContent),
      ).toEqual(['Nombre', 'Broker', 'Tamaño', 'Riesgo']);
      expect(doc.activeElement).toBe(field(doc, 'name'));
      expect(pencil(doc, 'a1').getAttribute('aria-expanded')).toBe('true');
    });

    it('previews every field in the row and saves them together, once', () => {
      const { doc, saved } = mountView();
      pencil(doc, 'a1').click();
      type(field(doc, 'name'), 'Fondeo');
      type(field(doc, 'balance'), '80000');
      type(field(doc, 'risk'), '1');
      const broker = q<HTMLSelectElement>(doc, '.lotaje-quick select');
      broker.value = 'exness';
      broker.dispatchEvent(new Event('change', { bubbles: true }));

      expect(q(rowOf(doc, 'a1'), '.lotaje-answer-name-text').textContent).toBe('Fondeo');
      expect(q(rowOf(doc, 'a1'), '.lotaje-answer-broker').textContent).toContain('Exness');
      expect(summary(doc)).toBe('8.00 lotes · $800.00 de riesgo real');
      expect(saved).toEqual([]);

      key(field(doc, 'name'), 'Enter');
      expect(getMountedAccounts().extras[0]).toMatchObject({
        name: 'Fondeo',
        broker: 'exness',
        balanceText: '80000',
        riskPctText: '1',
      });
      expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
      expect(doc.activeElement).toBe(pencil(doc, 'a1'));
    });

    it('account 1 saves its size and its name in their two places', () => {
      const { doc, saved } = mountView();
      pencil(doc, 'primary').click();
      type(field(doc, 'name'), 'Principal');
      type(field(doc, 'balance'), '50000');
      button(doc, 'Listo').click();
      expect(getMountedState().balanceText).toBe('50000');
      expect(getMountedAccounts().primaryName).toBe('Principal');
      expect([...saved].sort()).toEqual([LOTAJE_STORAGE_KEY, LOTAJE_ACCOUNTS_STORAGE_KEY].sort());
    });

    it('with a common risk it opens on it, and says what changing it does', () => {
      const { doc, saved } = mountView(SHARED);
      pencil(doc, 'a1').click();
      expect(field(doc, 'risk').value).toBe('1');
      expect(notice(doc)).toBe('Al cambiarlo pasas a riesgo por cuenta. Las demás siguen en 1 %.');
      // Only the name changed: the risk is still everyone's.
      type(field(doc, 'name'), 'Fondeo');
      button(doc, 'Listo').click();
      expect(getMountedAccounts()).toMatchObject({
        riskMode: 'shared',
        extras: [{ name: 'Fondeo', riskPctText: '0.5' }, { riskPctText: '0.5' }],
      });
      expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
    });

    it('excluding the account from «Editar cuentas» drops its edit', () => {
      const { doc } = mountView();
      pencil(doc, 'a1').click();
      const include = q<HTMLInputElement>(
        doc,
        '.lotaje-accounts-editor [data-account-id="a1"] input[type="checkbox"]',
      );
      include.click();
      expect(editorOf(doc)).toBeNull();
      expect(getMountedAccounts().extras[0].enabled).toBe(false);
    });
  });

  describe('page: one risk for all', () => {
    it('the icon of the status line edits every account', () => {
      const { doc, saved } = mountView(SHARED);
      const icon = q(doc, '.lotaje-summary-cell--accounts .lotaje-edit-risk');
      expect(icon.getAttribute('aria-label')).toBe('Cambiar el riesgo de todas las cuentas');
      icon.click();
      expect(editorOf(doc)!.getAttribute('aria-label')).toBe('Riesgo · Todas las cuentas');
      expect(doc.querySelector('.lotaje-quick-notice')).toBeNull();
      expect(icon.getAttribute('aria-expanded')).toBe('true');

      type(field(doc, 'risk'), '0.5');
      expect(lotsOf(doc, 'primary')).toBe('5.00');
      expect(lotsOf(doc, 'a1')).toBe('2.50');
      expect(summary(doc)).toBe('$1000.00 en total');
      expect(q(doc, '.lotaje-accounts-status').textContent).toBe('3 cuentas · 0.5 % cada una');
      expect(saved).toEqual([]);

      button(doc, 'Listo').click();
      expect(getMountedState().riskPctText).toBe('0.5');
      expect(saved).toEqual([LOTAJE_STORAGE_KEY]);
      expect(doc.activeElement).toBe(icon);
    });

    it('the icon of a row gives that account its own risk, and no other lot moves', () => {
      const { doc, saved } = mountView(SHARED);
      expect(['primary', 'a1', 'a2'].map((id) => lotsOf(doc, id))).toEqual([
        '10.00',
        '5.00',
        '5.00',
      ]);
      riskIcon(doc, 'a1').click();
      expect(field(doc, 'risk').value).toBe('1');
      expect(notice(doc)).toBe('Al cambiarlo pasas a riesgo por cuenta. Las demás siguen en 1 %.');

      const input = field(doc, 'risk');
      type(input, '0.5');
      expect(doc.activeElement).toBe(input);
      expect(['primary', 'a1', 'a2'].map((id) => lotsOf(doc, id))).toEqual([
        '10.00',
        '2.50',
        '5.00',
      ]);
      expect(q(doc, '.lotaje-accounts-status').textContent).toBe('3 cuentas · riesgo por cuenta');
      expect(getMountedAccounts()).toBe(SHARED);
      expect(saved).toEqual([]);

      button(doc, 'Listo').click();
      expect(getMountedAccounts().riskMode).toBe('per-account');
      expect(getMountedAccounts().extras.map((e) => e.riskPctText)).toEqual(['0.5', '1']);
      expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
      expect(doc.activeElement).toBe(riskIcon(doc, 'a1'));
    });

    it('cancelling it leaves the common risk as it was, with its icon', () => {
      const { doc, saved } = mountView(SHARED);
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '0.5');
      key(field(doc, 'risk'), 'Escape');
      expect(getMountedAccounts()).toBe(SHARED);
      expect(lotsOf(doc, 'a1')).toBe('5.00');
      expect(q(doc, '.lotaje-accounts-status').textContent).toBe('3 cuentas · 1 % cada una');
      expect(doc.querySelector('.lotaje-summary-cell--accounts .lotaje-edit-risk')).not.toBeNull();
      expect(saved).toEqual([]);
    });

    it('without a stop it states what is asked for, not a real risk', () => {
      const { doc } = mountView(SHARED, { state: { ...STATE, distanceText: '' } });
      q(doc, '.lotaje-summary-cell--accounts .lotaje-edit-risk').click();
      expect(summary(doc)).toBe('$2000.00 de riesgo pedido');
    });

    it('«Editar cuentas» takes the place of the status line, and of its icon', () => {
      const { doc } = mountView(SHARED);
      q(doc, '.lotaje-summary-cell--accounts .lotaje-edit-risk').click();
      press(q(doc, '.lotaje-accounts-toggle'));
      expect(editorOf(doc)).toBeNull();
      expect(q(doc, '.lotaje-summary-cell--accounts .lotaje-edit-risk-tool').hidden).toBe(true);
    });
  });

  describe('mini', () => {
    const mini = (accounts = PER_ACCOUNT, state = STATE) =>
      mountView(accounts, { companion: true, state });

    it('each row has the risk icon outside its copy button, and no pencil', () => {
      const { doc } = mini();
      for (const id of ['primary', 'a1', 'a2']) {
        const icon = riskIcon(doc, id);
        expect(icon.parentElement).toBe(rowOf(doc, id));
        expect(icon.closest('.lotaje-copy-action')).toBeNull();
      }
      expect(doc.querySelector('.lotaje-edit-account')).toBeNull();
    });

    it('opens the bottom panel with the risk alone: no name, size, broker or unit', () => {
      const { doc, writeText } = mini();
      press(riskIcon(doc, 'a1'));
      const editor = editorOf(doc)!;
      expect(editor.classList.contains('lotaje-quick--sheet')).toBe(true);
      expect(editor.parentElement).toBe(q(doc, '.lotaje-root'));
      expect(editor.getAttribute('aria-label')).toBe('Riesgo · The5ers 50k');
      expect(editor.querySelectorAll('input, select')).toHaveLength(1);
      expect(editor.querySelector('.lotaje-unit-toggle')).toBeNull();
      expect(q(editor, '.lotaje-field-suffix').textContent).toBe('%');
      expect(rowOf(doc, 'a1').classList.contains('lotaje-answer-row--editing')).toBe(true);
      expect(writeText).not.toHaveBeenCalled();
    });

    it('an account in dollars is edited in dollars', () => {
      const { doc } = mini({
        ...PER_ACCOUNT,
        extras: [extra(1, { riskUnit: 'usd', riskUsdText: '150' })],
      });
      riskIcon(doc, 'a1').click();
      expect(field(doc, 'risk').value).toBe('150');
      expect(q(doc, '.lotaje-quick .lotaje-field-suffix').textContent).toBe('$');
      doc.querySelectorAll<HTMLButtonElement>('.lotaje-quick-step')[1].click();
      expect(field(doc, 'risk').value).toBe('175');
    });

    it('shows the lot live and stores it on «Listo»', () => {
      const { doc, saved } = mini();
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '1');
      expect(lotsOf(doc, 'a1')).toBe('5.00');
      expect(summary(doc)).toBe('5.00 lotes · $500.00 de riesgo real');
      expect(saved).toEqual([]);
      button(doc, 'Listo').click();
      expect(editorOf(doc)).toBeNull();
      expect(getMountedAccounts().extras[0].riskPctText).toBe('1');
      expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
      expect(doc.activeElement).toBe(riskIcon(doc, 'a1'));
    });

    it('Escape and a press outside close it without saving', () => {
      const { doc, saved } = mini();
      for (const leave of [
        () => void key(field(doc, 'risk'), 'Escape'),
        () => press(q(doc, '.lotaje-header-asset')),
      ]) {
        riskIcon(doc, 'a1').click();
        type(field(doc, 'risk'), '4');
        leave();
        expect(editorOf(doc)).toBeNull();
        expect(lotsOf(doc, 'a1')).toBe('2.50');
      }
      expect(saved).toEqual([]);
    });

    it('a blank risk drops the row’s icon with its figure, and Escape brings both back', () => {
      const { doc } = mini();
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '');
      expect(editorOf(doc)).not.toBeNull();
      key(field(doc, 'risk'), 'Escape');
      expect(lotsOf(doc, 'a1')).toBe('2.50');
      expect(doc.activeElement).toBe(riskIcon(doc, 'a1'));
    });

    it('Alt+N copies the row it names: another one closes the panel first', () => {
      const { doc, writeText } = mini();
      const altDigit = (n: number) =>
        field(doc, 'risk').dispatchEvent(
          new KeyboardEvent('keydown', {
            key: `${n}`,
            code: `Digit${n}`,
            altKey: true,
            bubbles: true,
            cancelable: true,
          }),
        );
      riskIcon(doc, 'a1').click();
      type(field(doc, 'risk'), '1');
      altDigit(2);
      expect(writeText).toHaveBeenLastCalledWith('5.00');
      expect(editorOf(doc)).not.toBeNull();
      altDigit(1);
      expect(writeText).toHaveBeenLastCalledWith('10.00');
      expect(editorOf(doc)).toBeNull();
    });

    it('the header button still opens every account’s risk, and closes the bottom panel', () => {
      const { doc } = mini();
      riskIcon(doc, 'a1').click();
      press(q(doc, '.lotaje-settings-trigger'));
      expect(editorOf(doc)).toBeNull();
      expect(q(doc, '#lotaje-risk-settings').hidden).toBe(false);
    });

    it('with a common risk the header button is the value, and opens the same panel', () => {
      const { doc, saved } = mini(SHARED);
      const trigger = q(doc, '.lotaje-settings-trigger');
      expect(trigger.textContent).toBe('1 %');
      expect(trigger.getAttribute('aria-label')).toBe(
        'Cambiar el riesgo de todas las cuentas, 1 %',
      );
      expect(doc.querySelector('#lotaje-risk-settings')).toBeNull();

      press(trigger);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      expect(editorOf(doc)!.getAttribute('aria-label')).toBe('Riesgo · Todas las cuentas');
      type(field(doc, 'risk'), '2');
      expect(trigger.textContent).toBe('2 %');
      expect(summary(doc)).toBe('$4000.00 de riesgo real en total');
      expect(saved).toEqual([]);
      button(doc, 'Listo').click();
      expect(getMountedState().riskPctText).toBe('2');
      expect(doc.activeElement).toBe(trigger);
    });

    it('with a common risk a row’s icon gives it its own, and the header follows once saved', () => {
      const { doc, saved } = mini(SHARED);
      const header = () => q(doc, '.lotaje-settings-trigger');
      riskIcon(doc, 'primary').click();
      expect(notice(doc)).toBe('Solo esta cuenta. Las demás siguen en 1 %.');
      type(field(doc, 'risk'), '2');
      expect(['primary', 'a1', 'a2'].map((id) => lotsOf(doc, id))).toEqual([
        '20.00',
        '5.00',
        '5.00',
      ]);
      // Not saved yet: the common risk is still 1 %, whatever this account is about to risk.
      expect(header().textContent).toBe('1 %');
      expect(saved).toEqual([]);

      button(doc, 'Listo').click();
      expect(getMountedAccounts().riskMode).toBe('per-account');
      expect(doc.activeElement).toBe(riskIcon(doc, 'primary'));
      expect(doc.querySelectorAll('.lotaje-header')).toHaveLength(1);
      expect(q(doc, '.lotaje-header .lotaje-symbol-value').textContent).toBe('US30');
      // The header button now opens every account's own risk, and the panel works.
      expect(header().getAttribute('aria-label')).toBe('Ajustes de riesgo');
      header().click();
      const panel = q(doc, '#lotaje-risk-settings');
      expect(panel.hidden).toBe(false);
      expect(Array.from(panel.querySelectorAll('input'), (input) => input.value)).toEqual([
        '2',
        '1',
        '1',
      ]);
      type(panel.querySelectorAll('input')[1], '0.5');
      q(panel, '.lotaje-risk-done').click();
      expect(lotsOf(doc, 'a1')).toBe('2.50');
    });

    it('a single account is unchanged: no icon in its row, the header opens its settings', () => {
      const { doc } = mini(INITIAL_ACCOUNTS);
      expect(doc.querySelector('[data-quick-edit]')).toBeNull();
      q(doc, '.lotaje-settings-trigger').click();
      expect(q(doc, '#lotaje-risk-settings').hidden).toBe(false);
    });
  });

  describe('placement (measured, so fed with rects)', () => {
    const rect = (top: number, height: number, left = 0, width = 100) =>
      ({ top, bottom: top + height, left, right: left + width, width, height }) as DOMRect;
    const place = (el: Element, box: DOMRect) => {
      el.getBoundingClientRect = () => box;
    };
    const remeasure = (doc: Document) => doc.defaultView!.dispatchEvent(new Event('resize'));

    it('mini: the list moves up by whole rows until the edited one clears the panel', () => {
      const { doc } = mountView(
        { ...PER_ACCOUNT, extras: [1, 2, 3, 4, 5, 6, 7].map((n) => extra(n)) },
        { companion: true },
      );
      riskIcon(doc, 'a7').click();
      const list = q(doc, '.lotaje-answer-rows');
      Array.from(list.children).forEach((row, i) => place(row, rect(86 + i * 29, 29)));
      place(editorOf(doc)!, rect(205, 135));
      remeasure(doc);
      // Row 8 ends at 318: 113 px too low, and four rows (116 px) are the first that clear it.
      expect(list.style.getPropertyValue('--lotaje-lift')).toBe('116px');
      expect(list.classList.contains('lotaje-answer-rows--lifted')).toBe(true);
      key(field(doc, 'risk'), 'Escape');
      expect(q(doc, '.lotaje-answer-rows').classList).not.toContain('lotaje-answer-rows--lifted');
    });

    it('page: a window that would leave the answer card opens upwards', () => {
      const { doc } = mountView();
      riskIcon(doc, 'a2').click();
      const editor = editorOf(doc)!;
      place(q(doc, '.lotaje-result'), rect(300, 300));
      place(editor, rect(480, 130));
      remeasure(doc);
      expect(editor.classList.contains('lotaje-quick--up')).toBe(true);
      place(editor, rect(400, 130));
      remeasure(doc);
      expect(editor.classList.contains('lotaje-quick--up')).toBe(false);
    });

    it('page: the common risk’s window is shifted back inside a narrow calculator', () => {
      const { doc } = mountView(SHARED);
      q(doc, '.lotaje-summary-cell--accounts .lotaje-edit-risk').click();
      place(q(doc, '.lotaje-root'), rect(0, 900, 24, 345));
      place(editorOf(doc)!, rect(200, 150, 200, 304));
      remeasure(doc);
      expect(editorOf(doc)!.style.getPropertyValue('--lotaje-quick-shift')).toBe('147px');
    });
  });

  it('on a touch screen the editor takes the focus, not the field: no keyboard until asked', () => {
    const { doc } = mountView(PER_ACCOUNT, { touch: true });
    riskIcon(doc, 'a1').click();
    expect(doc.activeElement).toBe(editorOf(doc));
    key(editorOf(doc)!, 'Escape');
    expect(editorOf(doc)).toBeNull();
  });
});
