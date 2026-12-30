import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { formatLots } from './format';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-022 audit-fix F1 — a copy shortcut must address the ROW the trader sees,
 * never "the Nth figure" or "the first figure". `Alt+N` and `Enter` inside an
 * account's own input copy that account's own figure, or nothing.
 *
 * Golden numbers (XAUUSD, distance 5): 100 000 @ 1 % = 2.00, 50 000 @ 1 % = 1.00,
 * 200 000 @ 1 % = 4.00. The suite runs with isolate:false, so both storage keys
 * are scrubbed before and after every test.
 */
describe('lotaje-view: copy targeting (RFC-022 audit F1)', () => {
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
      riskPctText: '1',
      enabled: true,
      ...over,
    };
  }

  /** [primary 2.00, Cuenta 2 1.00, Cuenta 3 4.00] unless overridden. */
  function three(
    a1: Partial<ExtraAccount> = {},
    a2: Partial<ExtraAccount> = {},
    over: Partial<AccountsState> = {},
  ): AccountsState {
    return {
      ...INITIAL_ACCOUNTS,
      extras: [extra(a1), extra({ id: 'a2', name: 'Cuenta 3', balanceText: '200000', ...a2 })],
      ...over,
    };
  }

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

  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  function key(target: Element, init: KeyboardEventInit): KeyboardEvent {
    const Ctor = target.ownerDocument.defaultView?.KeyboardEvent ?? KeyboardEvent;
    const event = new Ctor('keydown', { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  const alt = (doc: Document, digit: string) =>
    key(doc.querySelector('.lotaje-root') as Element, {
      key: digit,
      code: `Digit${digit}`,
      altKey: true,
    });

  function enter(input: HTMLElement): KeyboardEvent {
    input.focus();
    return key(input, { key: 'Enter' });
  }

  function q<T extends Element>(doc: ParentNode, selector: string): T {
    const el = doc.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const accountRows = (doc: Document) =>
    Array.from(doc.querySelectorAll<HTMLElement>('.lotaje-accounts .lotaje-account'));
  const answerRows = (doc: Document) =>
    Array.from(doc.querySelectorAll<HTMLElement>('.lotaje-answer-row'));
  const sizeInput = (doc: Document, index: number) =>
    q<HTMLInputElement>(accountRows(doc)[index], '[data-field="balance"]');
  /** `null` for a row in an honest state: it has no feedback element at all. */
  const feedbackTexts = (doc: Document) =>
    answerRows(doc).map(
      (row) => row.querySelector<HTMLElement>('.lotaje-copy-feedback')?.textContent ?? null,
    );

  function mounted(
    accounts: AccountsState,
    state: LotajeState = XAU,
    companion = true,
  ): { doc: Document; writeText: ReturnType<typeof vi.fn<(t: string) => Promise<void>>> } {
    const writeText = vi.fn<(t: string) => Promise<void>>().mockResolvedValue(undefined);
    const doc = freshDoc(companion);
    mount(doc, targetWindow(writeText), state, accounts);
    return { doc, writeText };
  }

  describe('Alt+N addresses row N, not the Nth figure (H-1)', () => {
    it('a middle row in an honest state is skipped, not collapsed over', async () => {
      const { doc, writeText } = mounted(three({ balanceText: '' }));
      expect(answerRows(doc)).toHaveLength(3);

      const second = alt(doc, '2');
      expect(writeText).not.toHaveBeenCalled();
      expect(second.defaultPrevented).toBe(false);

      const third = alt(doc, '3');
      expect(third.defaultPrevented).toBe(true);
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenLastCalledWith(formatLots(4));
      await settle();
      expect(feedbackTexts(doc)).toEqual(['', null, 'Copiado']);
    });

    it('account 1 invalid: Alt+1 does nothing and Alt+2 is row 2 own figure', async () => {
      const { doc, writeText } = mounted(three(), { ...XAU, balanceText: '' });

      const first = alt(doc, '1');
      expect(writeText).not.toHaveBeenCalled();
      expect(first.defaultPrevented).toBe(false);

      expect(alt(doc, '2').defaultPrevented).toBe(true);
      expect(writeText).toHaveBeenLastCalledWith(formatLots(1));
      await settle();
      expect(feedbackTexts(doc)).toEqual([null, 'Copiado', '']);
    });

    it('per-account mode with a blank % on row 2: Alt+2 does nothing, Alt+3 is row 3', async () => {
      const { doc, writeText } = mounted(
        three({ riskPctText: '' }, { riskPctText: '1' }, { riskMode: 'per-account' }),
      );

      const second = alt(doc, '2');
      expect(writeText).not.toHaveBeenCalled();
      expect(second.defaultPrevented).toBe(false);

      alt(doc, '3');
      expect(writeText).toHaveBeenLastCalledWith(formatLots(4));
      await settle();
      expect(feedbackTexts(doc)).toEqual(['', null, 'Copiado']);
    });

    it('one collapsed message instead of rows: no row resolves, Alt+N does nothing', () => {
      const { doc, writeText } = mounted(three(), { ...XAU, distanceText: '' });
      expect(answerRows(doc)).toHaveLength(0);

      for (const digit of ['1', '2', '3']) {
        expect(alt(doc, digit).defaultPrevented).toBe(false);
      }
      expect(writeText).not.toHaveBeenCalled();
    });
  });

  // RFC-022 T6: the account's own SIZE input exists on the page only (the companion
  // edits risk alone, and its per-account % case is pinned in
  // lotaje-view.companion-c.spec.ts), so these cases run on the page host.
  describe('Enter in an account own input copies THAT account figure (O2)', () => {
    it("Enter in Cuenta 3's size copies Cuenta 3's figure, not the first", async () => {
      const { doc, writeText } = mounted(three(), XAU, false);

      const event = enter(sizeInput(doc, 2));

      expect(event.defaultPrevented).toBe(true);
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenLastCalledWith(formatLots(4));
      await settle();
      expect(feedbackTexts(doc)).toEqual(['', '', 'Copiado']);
    });

    it("Enter in account 1's size copies account 1's own figure", () => {
      const { doc, writeText } = mounted(three(), XAU, false);

      enter(sizeInput(doc, 0));

      expect(writeText).toHaveBeenLastCalledWith(formatLots(2));
    });

    it("per-account: Enter in Cuenta 3's % copies Cuenta 3's figure", () => {
      const { doc, writeText } = mounted(
        three({ riskPctText: '0.5' }, { riskPctText: '1' }, { riskMode: 'per-account' }),
        XAU,
        false,
      );

      enter(q<HTMLInputElement>(accountRows(doc)[2], '[data-field="risk"]'));

      expect(writeText).toHaveBeenLastCalledWith(formatLots(4));
    });

    it('Enter in a row whose figure is invalid copies nothing and is not prevented', () => {
      const { doc, writeText } = mounted(three({ balanceText: '' }), XAU, false);

      const event = enter(sizeInput(doc, 1));

      expect(event.defaultPrevented).toBe(false);
      expect(writeText).not.toHaveBeenCalled();
    });

    it("Enter in account 1's size while account 1 is excluded copies nothing", () => {
      const { doc, writeText } = mounted(three({}, {}, { primaryEnabled: false }), XAU, false);

      const event = enter(sizeInput(doc, 0));

      expect(event.defaultPrevented).toBe(false);
      expect(writeText).not.toHaveBeenCalled();
    });

    it('Enter in the shared distance field still copies the first visible figure', () => {
      const { doc, writeText } = mounted(three());

      const event = enter(q<HTMLInputElement>(doc, '#lotaje-distance'));

      expect(event.defaultPrevented).toBe(true);
      expect(writeText).toHaveBeenLastCalledWith(formatLots(2));
    });

    it('Enter in the shared-mode summary risk copies the first visible figure', () => {
      const { doc, writeText } = mounted(three({}, {}, { primaryEnabled: false }), XAU, false);

      enter(q<HTMLInputElement>(doc, '#lotaje-risk'));

      expect(writeText).toHaveBeenLastCalledWith(formatLots(1));
    });

    it('single-account Enter in the size field is unchanged', () => {
      const { doc, writeText } = mounted(INITIAL_ACCOUNTS, XAU, false);

      enter(q<HTMLInputElement>(doc, '#lotaje-balance'));

      expect(writeText).toHaveBeenLastCalledWith(formatLots(2));
    });
  });

  describe('non-colour success cue in compact companion rows (L-1)', () => {
    it('each row carries an aria-hidden check glyph next to the copy glyph', () => {
      const { doc } = mounted(three());

      for (const row of answerRows(doc)) {
        const action = q<HTMLElement>(row, '.lotaje-copy-action');
        const glyphs = Array.from(action.querySelectorAll('.lotaje-copy-glyph'));
        expect(glyphs).toHaveLength(2);
        expect(glyphs.every((g) => g.getAttribute('aria-hidden') === 'true')).toBe(true);
        expect(glyphs.filter((g) => g.classList.contains('lotaje-copy-glyph--check'))).toHaveLength(
          1,
        );
      }
    });

    it('copying flags only that row action as copied', async () => {
      const { doc } = mounted(three());

      alt(doc, '2');
      await settle();

      const copied = answerRows(doc).map((row) =>
        q<HTMLElement>(row, '.lotaje-copy-action').classList.contains('lotaje-copy-action--copied'),
      );
      expect(copied).toEqual([false, true, false]);
    });

    it('the page host carries the check glyph in each row cue, with the visible «Copiar» word', () => {
      const { doc } = mounted(three(), XAU, false);

      // RFC-024 D.24.4: «Copiar» becomes «Copiado» + check through CSS while copied, so the
      // page rows carry both decorative glyphs; the live region stays the announcement.
      const rows = doc.querySelectorAll('.lotaje-answer-row');
      expect(rows).toHaveLength(3);
      rows.forEach((row) => {
        expect(row.querySelectorAll('.lotaje-copy-glyph--check[aria-hidden="true"]')).toHaveLength(
          1,
        );
        expect(row.querySelector('.lotaje-copy-cue-label')?.textContent).toBe('Copiar');
      });
    });
  });
});
