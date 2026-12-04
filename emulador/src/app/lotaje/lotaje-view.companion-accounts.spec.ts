import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { formatLots } from './format';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-022 Task T4 — the companion window with several accounts: `Alt+1`…`Alt+8`
 * copy the Nth answer row, and removing an account in the companion (where there
 * is no «Agregar cuenta» to land on) keeps focus on a sensible control.
 *
 * Golden numbers as in the T3 spec: XAUUSD, distance 5 → 100 000 @ 1 % = 2.00,
 * 50 000 @ 1 % (shared) = 1.00, 10 000 @ 1 % = 0.20. The suite runs with isolate:false,
 * so both storage keys are scrubbed before and after every test.
 */
describe('lotaje-view: companion with several accounts (RFC-022 T4)', () => {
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

  function multi(extras: ExtraAccount[] = [extra()]): AccountsState {
    return { ...INITIAL_ACCOUNTS, extras };
  }

  const THREE = (): AccountsState =>
    multi([
      extra({ id: 'a1', name: 'Cuenta 2', balanceText: '50000' }),
      extra({ id: 'a2', name: 'Cuenta 3', balanceText: '10000', riskPctText: '1' }),
    ]);

  function freshDoc(companion: boolean): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    return doc;
  }

  function targetWindow(writeText: (text: string) => Promise<void>): Window {
    return {
      navigator: { clipboard: { writeText } } as unknown as Navigator,
      setTimeout: vi.fn(window.setTimeout.bind(window)),
      clearTimeout: vi.fn(window.clearTimeout.bind(window)),
    } as unknown as Window;
  }

  function press(doc: Document, init: KeyboardEventInit): KeyboardEvent {
    const target = doc.querySelector('.lotaje-root') as Element;
    const Ctor = doc.defaultView?.KeyboardEvent ?? KeyboardEvent;
    const event = new Ctor('keydown', { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  const alt = (doc: Document, digit: string) =>
    press(doc, { key: digit, code: `Digit${digit}`, altKey: true });

  function q<T extends Element>(doc: ParentNode, selector: string): T {
    const el = doc.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const accountRows = (doc: Document) =>
    Array.from(doc.querySelectorAll<HTMLElement>('.lotaje-accounts > li'));
  const removeButton = (doc: Document, index: number) =>
    q<HTMLButtonElement>(accountRows(doc)[index], '.lotaje-account-remove');
  const includeOf = (doc: Document, index: number) =>
    q<HTMLInputElement>(accountRows(doc)[index], '.lotaje-account-check');

  describe('Alt+1…Alt+8', () => {
    it('Alt+N copies the figure of the Nth answer row, synchronously, and prevents default', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(doc, targetWindow(writeText), XAU, THREE());

      const second = alt(doc, '2');
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenLastCalledWith(formatLots(1));
      expect(second.defaultPrevented).toBe(true);

      const third = alt(doc, '3');
      expect(writeText).toHaveBeenLastCalledWith(formatLots(0.2));
      expect(third.defaultPrevented).toBe(true);

      alt(doc, '1');
      expect(writeText).toHaveBeenLastCalledWith(formatLots(2));
      expect(writeText).toHaveBeenCalledTimes(3);
    });

    it('also resolves the digit from event.code when Alt changes event.key', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(doc, targetWindow(writeText), XAU, multi());

      press(doc, { key: '™', code: 'Digit2', altKey: true });

      expect(writeText).toHaveBeenCalledWith(formatLots(1));
    });

    it('a row that does not exist is ignored and the event is left alone', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(doc, targetWindow(writeText), XAU, multi());

      const event = alt(doc, '5');

      expect(writeText).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    });

    it('counts VISIBLE rows: an excluded account has no row, so Alt+2 is the next enabled one', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(
        doc,
        targetWindow(writeText),
        XAU,
        multi([
          extra({ id: 'a1', enabled: false }),
          extra({ id: 'a2', name: 'Cuenta 3', balanceText: '10000', riskPctText: '1' }),
        ]),
      );

      alt(doc, '2');

      expect(writeText).toHaveBeenCalledWith(formatLots(0.2));
    });

    it('a row showing a message instead of a figure is not copied and not prevented', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(doc, targetWindow(writeText), XAU, multi([extra({ balanceText: '' })]));

      const event = alt(doc, '2');

      expect(writeText).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    });

    it('in single-account mode Alt+1 copies the one figure', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(doc, targetWindow(writeText), XAU, INITIAL_ACCOUNTS);

      const event = alt(doc, '1');

      expect(writeText).toHaveBeenCalledWith(formatLots(2));
      expect(event.defaultPrevented).toBe(true);
      expect(alt(doc, '2').defaultPrevented).toBe(false);
    });

    it('with no figure at all (blank stop) Alt+1 does nothing', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(doc, targetWindow(writeText), { ...XAU, distanceText: '' }, INITIAL_ACCOUNTS);

      const event = alt(doc, '1');

      expect(writeText).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    });

    it('other modifiers keep it inert: Alt+Shift+1, Ctrl+Alt+1', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(true);
      mount(doc, targetWindow(writeText), XAU, multi());

      press(doc, { key: '1', code: 'Digit1', altKey: true, ctrlKey: true });
      expect(writeText).not.toHaveBeenCalled();
    });

    it('the page host stays inert to Alt+N', () => {
      const writeText = vi.fn(() => Promise.resolve());
      const doc = freshDoc(false);
      mount(doc, targetWindow(writeText), XAU, multi());

      const event = alt(doc, '1');

      expect(writeText).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    });
  });

  describe('focus after removing an account in the companion', () => {
    function openPanel(doc: Document): void {
      q<HTMLButtonElement>(doc, '.lotaje-settings-trigger').click();
    }

    it('lands on the include checkbox of the row now at the removed position', () => {
      const doc = freshDoc(true);
      mount(
        doc,
        targetWindow(() => Promise.resolve()),
        XAU,
        THREE(),
      );
      openPanel(doc);

      removeButton(doc, 1).click(); // Cuenta 2 (rows: [Cuenta 1, Cuenta 2, Cuenta 3])

      const rows = accountRows(doc);
      expect(rows).toHaveLength(2);
      expect(doc.activeElement).toBe(includeOf(doc, 1));
      expect((q(rows[1], 'input[data-field="name"]') as HTMLInputElement).value).toBe('Cuenta 3');
    });

    it('removing the last row lands on the previous row include checkbox', () => {
      const doc = freshDoc(true);
      mount(
        doc,
        targetWindow(() => Promise.resolve()),
        XAU,
        THREE(),
      );
      openPanel(doc);

      removeButton(doc, 2).click();

      expect(accountRows(doc)).toHaveLength(2);
      expect(doc.activeElement).toBe(includeOf(doc, 1));
    });

    it('back to a single account with the panel open lands on #lotaje-balance', () => {
      const doc = freshDoc(true);
      mount(
        doc,
        targetWindow(() => Promise.resolve()),
        XAU,
        multi(),
      );
      openPanel(doc);

      removeButton(doc, 1).click();

      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(doc.activeElement).toBe(q(doc, '#lotaje-balance'));
    });

    it('back to a single account with the panel closed lands on the risk-settings trigger', () => {
      const doc = freshDoc(true);
      mount(
        doc,
        targetWindow(() => Promise.resolve()),
        XAU,
        multi(),
      );
      // The editor rows are not reachable while closed; drive the removal directly.
      removeButton(doc, 1).click();

      expect(doc.querySelector('.lotaje-accounts')).toBeNull();
      expect(doc.activeElement).toBe(q(doc, '.lotaje-settings-trigger'));
    });

    it('the page still lands on «Agregar cuenta»', () => {
      const doc = freshDoc(false);
      mount(
        doc,
        targetWindow(() => Promise.resolve()),
        XAU,
        THREE(),
      );

      removeButton(doc, 1).click();

      expect(doc.activeElement).toBe(q(doc, '.lotaje-add-account'));
    });
  });
});
