import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { getMountedAccounts, getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 D.24.12 — «Editar cuentas» on a phone: a dialog of its own with the accounts alone.
 * jsdom has no layout, no media queries and no `showModal`, so the tests supply the last two;
 * what fits on a screen was checked in Safari on an iPhone 16 simulator.
 * The suite runs isolate:false: both storage keys are scrubbed around every test.
 */
describe('lotaje-view: «Editar cuentas» on a phone (RFC-024 D.24.12)', () => {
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

  // US30, 100 pts: 100 000 @ 1 % = 10.00 lots; 50 000 @ 0.5 % = 2.50.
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
  const THREE: AccountsState = {
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    primaryName: 'FTMO 100k',
    primaryBroker: 'ftmo',
    extras: [extra(1), extra(2, { name: 'Real', riskUnit: 'usd', riskUsdText: '150' })],
  };

  type Device = 'phone' | 'tablet' | 'computer';
  interface VisibleArea extends EventTarget {
    height: number;
    offsetTop: number;
    scale: number;
  }

  function mountPage(
    accounts: AccountsState = THREE,
    options: { device?: Device; companion?: boolean; area?: VisibleArea } = {},
  ) {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    const realm = doc.defaultView! as Window & typeof globalThis;
    if (options.companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    const device = { current: options.device ?? 'phone' };
    realm.matchMedia = ((query: string) => ({
      matches:
        device.current !== 'computer' &&
        query.includes('(hover: none)') &&
        (device.current === 'phone' || !query.includes('max-')),
    })) as unknown as typeof window.matchMedia;
    realm.HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    realm.HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
    if (options.area) {
      Object.defineProperty(realm, 'visualViewport', { value: options.area });
      Object.defineProperty(doc.documentElement, 'clientHeight', { value: 695 });
    }
    const writeText = vi.fn(() => Promise.resolve());
    const saved: string[] = [];
    const win = {
      navigator: { clipboard: { writeText } } as unknown as Navigator,
      localStorage: { getItem: () => null, setItem: (key: string) => void saved.push(key) },
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    } as unknown as Window;
    mount(doc, win, STATE, accounts);
    saved.length = 0;
    return { doc, writeText, saved, device };
  }

  function q<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const toggle = (doc: Document) => q(doc, '.lotaje-accounts-toggle');
  const sheet = (doc: Document) => q<HTMLDialogElement>(doc, 'dialog.lotaje-sheet');
  const account = (doc: Document, id: string) =>
    q(sheet(doc), `.lotaje-sheet-account[data-account-id="${id}"]`);
  const line = (doc: Document, id: string) =>
    q<HTMLButtonElement>(account(doc, id), '.lotaje-sheet-open');
  const field = (doc: Document, id: string, name: string) =>
    q<HTMLInputElement>(account(doc, id), `[data-field="${name}"]`);
  const unfolded = (doc: Document) =>
    Array.from(sheet(doc).querySelectorAll<HTMLElement>('.lotaje-sheet-account'))
      .filter((el) => !q(el, '.lotaje-sheet-panel').hidden)
      .map((el) => el.getAttribute('data-account-id'));
  const lots = (doc: Document) =>
    Array.from(doc.querySelectorAll('.lotaje-lots-value')).map((el) => el.textContent);
  const done = (doc: Document) => q(doc, '.lotaje-sheet-done');
  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function key(target: Element, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  }
  /** Mounted with «Editar» already pressed. */
  function openSheet(...args: Parameters<typeof mountPage>) {
    const page = mountPage(...args);
    toggle(page.doc).click();
    return page;
  }

  describe('the window', () => {
    it('opens with the accounts alone: no stop distance and no lots to copy', () => {
      const { doc, saved } = mountPage();
      expect(sheet(doc).open).toBe(false);
      expect(toggle(doc).getAttribute('aria-haspopup')).toBe('dialog');

      toggle(doc).click();

      expect(sheet(doc).open).toBe(true);
      expect(doc.getElementById(sheet(doc).getAttribute('aria-labelledby')!)?.textContent).toBe(
        'Editar cuentas',
      );
      expect(sheet(doc).querySelector('.lotaje-field-stop, .lotaje-lots-value')).toBeNull();
      expect(lots(doc)).toHaveLength(3); // still on the page behind
      expect(toggle(doc).getAttribute('aria-expanded')).toBe('true');
      expect(saved).toEqual([]);
    });

    it('starts with every account folded, and focus on the window: no keyboard', () => {
      const { doc } = openSheet();
      expect(unfolded(doc)).toEqual([]);
      expect(doc.activeElement).toBe(sheet(doc));
    });

    it.each<[string, (doc: Document) => void]>([
      ['«Listo»', (doc) => done(doc).click()],
      ['the browser’s own way out', (doc) => void sheet(doc).dispatchEvent(new Event('cancel'))],
      ['Escape inside a field', (doc) => void key(field(doc, 'a1', 'name'), 'Escape')],
    ])('%s closes it, back on «Editar», and leaves the stop distance', (_, close) => {
      const { doc } = openSheet();
      close(doc);
      expect(sheet(doc).open).toBe(false);
      expect(toggle(doc).getAttribute('aria-expanded')).toBe('false');
      expect(doc.activeElement).toBe(toggle(doc));
      expect(getMountedState().distanceText).toBe('100');
    });

    it('opens folded again after closing with an account unfolded', () => {
      const { doc } = openSheet();
      line(doc, 'a1').click();
      done(doc).click();
      toggle(doc).click();
      expect(unfolded(doc)).toEqual([]);
    });

    it.each<Device>(['tablet', 'computer'])('a %s keeps the editor in the page', (device) => {
      const { doc } = openSheet(THREE, { device });
      expect(doc.querySelector('dialog')).toBeNull();
      expect(doc.querySelector('.lotaje-accounts-editor')).not.toBeNull();
    });

    it('the mini has none', () => {
      const { doc } = mountPage(THREE, { companion: true });
      expect(doc.querySelector('dialog')).toBeNull();
    });

    it('a screen that became a phone’s since the page was drawn opens the window', () => {
      const { doc, device } = mountPage(THREE, { device: 'computer' });
      device.current = 'phone';
      toggle(doc).click();
      expect(sheet(doc).open).toBe(true);
    });
  });

  describe('each account', () => {
    it('says its name, broker, size and risk in one line', () => {
      const { doc } = openSheet();
      const texts = (id: string) =>
        ['name', 'detail', 'risk'].map((part) =>
          q(line(doc, id), `.lotaje-sheet-${part}`).textContent!.replace(/\u00a0/g, ' '),
        );
      expect(texts('primary')).toEqual(['FTMO 100k', 'FTMO · $100 000', '1 %']);
      expect(texts('a1')).toEqual(['Cuenta 2', 'Sin broker · $50 000', '0.5 %']);
      expect(texts('a2')).toEqual(['Real', 'Sin broker · $50 000', '$150.00']);
    });

    it('unfolds its four fields, one account at a time', () => {
      const { doc } = openSheet();
      line(doc, 'primary').click();
      expect(unfolded(doc)).toEqual(['primary']);
      expect(line(doc, 'primary').getAttribute('aria-expanded')).toBe('true');
      const controls = q(account(doc, 'primary'), '.lotaje-sheet-panel');
      expect(controls.querySelectorAll('select, .lotaje-field')).toHaveLength(4);

      line(doc, 'a1').click();
      expect(unfolded(doc)).toEqual(['a1']);
      line(doc, 'a1').click();
      expect(unfolded(doc)).toEqual([]);
    });

    it('typing its size keeps the cursor there and updates the line and the lots', () => {
      const { doc, saved } = openSheet();
      line(doc, 'a1').click();
      const size = field(doc, 'a1', 'balance');
      size.focus();
      type(size, '200000');

      expect(doc.activeElement).toBe(size);
      expect(q(line(doc, 'a1'), '.lotaje-sheet-detail').textContent).toContain('$200\u00a0000');
      expect(lots(doc)[1]).toBe('10.00');
      expect(saved).toContain(LOTAJE_ACCOUNTS_STORAGE_KEY);
    });

    it('choosing its broker names it; a name typed by hand stays', () => {
      const { doc } = openSheet();
      line(doc, 'a1').click();
      choose(q<HTMLSelectElement>(account(doc, 'a1'), 'select'), 'exness');
      expect(field(doc, 'a1', 'name').value).toBe('Exness Demo');
      expect(q(line(doc, 'a1'), '.lotaje-sheet-name').textContent).toBe('Exness Demo');

      line(doc, 'a2').click();
      choose(q<HTMLSelectElement>(account(doc, 'a2'), 'select'), 'exness');
      expect(field(doc, 'a2', 'name').value).toBe('Real');
    });

    it('Enter only puts the keyboard away: there is no lot on screen to copy', () => {
      const { doc, writeText } = openSheet();
      line(doc, 'a1').click();
      const size = field(doc, 'a1', 'balance');
      size.focus();
      key(size, 'Enter');
      expect(doc.activeElement).not.toBe(size);
      expect(writeText).not.toHaveBeenCalled();
      expect(sheet(doc).open).toBe(true);
    });

    it('unticking it takes it out of the calculation', () => {
      const { doc } = openSheet();
      q<HTMLInputElement>(account(doc, 'a1'), 'input[type="checkbox"]').click();
      expect(getMountedAccounts().extras[0].enabled).toBe(false);
      expect(q(doc, '.lotaje-sheet .lotaje-accounts-counter').textContent).toBe(
        '2 de 3 activas · Riesgo total $1150.00',
      );
    });
  });

  describe('the risk', () => {
    it('one for all: a single field on top, and each account states it', () => {
      const { doc } = openSheet();
      line(doc, 'a1').click();
      q<HTMLInputElement>(sheet(doc), '.lotaje-mode-option input').click();

      expect(getMountedAccounts().riskMode).toBe('shared');
      expect(sheet(doc).open).toBe(true);
      expect(unfolded(doc)).toEqual(['a1']);
      expect(sheet(doc).querySelectorAll('#lotaje-risk')).toHaveLength(1);
      expect(q(sheet(doc), '#lotaje-risk').getAttribute('aria-label')).toBe('Riesgo de todas');
      type(q<HTMLInputElement>(sheet(doc), '#lotaje-risk'), '2');
      expect(q(account(doc, 'a1'), '.lotaje-sheet-common').textContent).toBe('2 % · común');
      expect(lots(doc)).toEqual(['20.00', '10.00', '10.00']);
    });
  });

  describe('adding and removing', () => {
    it('adding the second account opens the window on it, without the keyboard', () => {
      const { doc } = mountPage(INITIAL_ACCOUNTS);
      expect(doc.querySelector('dialog')).toBeNull();
      q(doc, '.lotaje-add-account').click();

      const [added] = getMountedAccounts().extras;
      expect(sheet(doc).open).toBe(true);
      expect(unfolded(doc)).toEqual([added.id]);
      expect(doc.activeElement).toBe(line(doc, added.id));
    });

    it('with eight there is no «Agregar cuenta»', () => {
      const all = Array.from({ length: MAX_ACCOUNTS - 1 }, (_, i) => extra(i + 1));
      const { doc } = openSheet({ ...THREE, extras: all });
      expect(sheet(doc).querySelectorAll('.lotaje-sheet-account')).toHaveLength(MAX_ACCOUNTS);
      expect(sheet(doc).querySelector('.lotaje-add-account')).toBeNull();
    });

    it('only the unfolded account can be removed, and the window stays open', () => {
      const { doc } = openSheet();
      line(doc, 'primary').click();
      const bins = Array.from(sheet(doc).querySelectorAll<HTMLElement>('.lotaje-sheet-remove'));
      expect(bins.map((bin) => bin.hidden)).toEqual([false, true, true]);

      bins[0].click();
      expect(getMountedAccounts().primaryName).toBe('Cuenta 2');
      expect(sheet(doc).open).toBe(true);
      expect(unfolded(doc)).toEqual([]);
    });

    it('back to one account there is no window: the page has its fields', () => {
      const { doc } = openSheet({ ...THREE, extras: [extra(1)] });
      line(doc, 'a1').click();
      q(account(doc, 'a1'), '.lotaje-sheet-remove').click();
      expect(doc.querySelector('dialog')).toBeNull();
      expect(q(doc, '#lotaje-balance').closest('dialog')).toBeNull();
    });
  });

  describe('the keyboard', () => {
    function visibleArea(): VisibleArea {
      return Object.assign(new EventTarget(), { height: 695, offsetTop: 0, scale: 1 });
    }

    it('the window takes the area left in sight, with the account being edited inside', () => {
      const area = visibleArea();
      const { doc } = openSheet(THREE, { area });
      line(doc, 'a2').click();
      const shown = vi.fn();
      account(doc, 'a2').scrollIntoView = shown;
      field(doc, 'a2', 'balance').focus();
      Object.assign(area, { height: 391 });
      area.dispatchEvent(new Event('resize'));
      expect(sheet(doc).style.height).toBe('391px');
      expect(shown).toHaveBeenCalledTimes(1);

      // iOS slides the page under it: the window follows, without scrolling its list again.
      Object.assign(area, { offsetTop: 129 });
      area.dispatchEvent(new Event('scroll'));
      expect(sheet(doc).style.top).toBe('129px');
      expect(shown).toHaveBeenCalledTimes(1);

      Object.assign(area, { height: 695, offsetTop: 0 });
      area.dispatchEvent(new Event('resize'));
      expect(sheet(doc).style.height).toBe('');
      expect(sheet(doc).style.top).toBe('');
    });

    it('a pinch zoom is not a keyboard', () => {
      const area = visibleArea();
      const { doc } = openSheet(THREE, { area });
      Object.assign(area, { height: 347.5, scale: 2, offsetTop: 100 });
      area.dispatchEvent(new Event('resize'));
      expect(sheet(doc).style.height).toBe('');
    });

    it('stops listening when the calculator goes away', () => {
      const area = visibleArea();
      const removed = vi.spyOn(area, 'removeEventListener');
      mountPage(THREE, { area });
      unmount();
      expect(removed.mock.calls.map(([name]) => name).sort()).toEqual(['resize', 'scroll']);
    });
  });

  it('the pencil’s form names the account too, and forgets it when cancelled', () => {
    const { doc } = mountPage(THREE, { device: 'computer' });
    q(doc, '.lotaje-answer-row[data-account-id="a1"] .lotaje-edit-account').click();
    choose(q<HTMLSelectElement>(doc, '.lotaje-quick [name="quick-broker"]'), 'exness');
    expect(q<HTMLInputElement>(doc, '.lotaje-quick [name="quick-name"]').value).toBe('Exness Demo');
    key(q(doc, '.lotaje-quick [name="quick-name"]'), 'Escape');
    expect(getMountedAccounts().extras[0].name).toBe('Cuenta 2');
  });
});
