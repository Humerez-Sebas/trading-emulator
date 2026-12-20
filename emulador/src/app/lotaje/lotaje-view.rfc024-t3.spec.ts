import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 Task T3 — the page at 320 px and its polish: the editor bar shows the heading
 * «Editar cuentas» while the editor is open (the status line returns when it closes), and the
 * page's stop-distance label reads «Distancia del stop» while the companion's stepper keeps
 * «Distancia». Structure and text only: jsdom has no layout, so the stacked card, the widths and
 * the contrast are checked in a real browser (the harness). isolate:false: storage is scrubbed.
 */
describe('lotaje-view: page at 320 px (RFC-024 T3)', () => {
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
      vi.restoreAllMocks();
      scrubStorage();
    }
  });

  const US30: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '10000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '178.9',
  };
  const extra = (over: Partial<ExtraAccount> = {}): ExtraAccount => ({
    id: 'a1',
    name: 'Cuenta 2',
    balanceText: '10000',
    riskPctText: '1',
    enabled: true,
    ...over,
  });
  const multi = (): AccountsState => ({
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    extras: [extra(), extra({ id: 'a2', name: 'Cuenta 3', enabled: false })],
  });

  function mountView(state: LotajeState, accounts: AccountsState, companion = false): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    const win = {
      navigator: { clipboard: { writeText: () => Promise.resolve() } } as unknown as Navigator,
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    } as unknown as Window;
    mount(doc, win, state, accounts);
    return doc;
  }
  function q<T extends Element>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const textOf = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';

  describe('editor bar', () => {
    it('shows the status line while the editor is closed and no heading', () => {
      const doc = mountView(US30, multi());
      const status = q<HTMLElement>(doc, '.lotaje-accounts-status');
      const heading = q<HTMLElement>(doc, '.lotaje-accounts-heading');
      expect(status.hidden).toBe(false);
      expect(textOf(status)).toBe('2 de 3 cuentas activas · riesgo por cuenta');
      expect(heading.hidden).toBe(true);
    });

    it('swaps the status line for the heading «Editar cuentas» while the editor is open', () => {
      const doc = mountView(US30, multi());
      q<HTMLButtonElement>(doc, '.lotaje-accounts-toggle').click();
      const heading = q<HTMLElement>(doc, '.lotaje-accounts-heading');
      expect(heading.hidden).toBe(false);
      expect(heading.tagName).toBe('H2');
      expect(textOf(heading)).toBe('Editar cuentas');
      expect(q<HTMLElement>(doc, '.lotaje-accounts-status').hidden).toBe(true);
      expect(textOf(q(doc, '.lotaje-accounts-toggle'))).toBe('Listo');
    });

    it('brings the status line back when «Listo» closes the editor, with the live figures', () => {
      const doc = mountView(US30, multi());
      const toggle = q<HTMLButtonElement>(doc, '.lotaje-accounts-toggle');
      toggle.click();
      // Excluding another account while open must be reflected in the line that returns.
      const checks = Array.from(doc.querySelectorAll<HTMLInputElement>('.lotaje-account-check'));
      checks[1].click();
      toggle.click();
      expect(q<HTMLElement>(doc, '.lotaje-accounts-heading').hidden).toBe(true);
      const status = q<HTMLElement>(doc, '.lotaje-accounts-status');
      expect(status.hidden).toBe(false);
      expect(textOf(status)).toBe('1 de 3 cuentas activas · riesgo por cuenta');
    });

    it('closes with Escape back to the status line and the closed toggle label', () => {
      const doc = mountView(US30, multi());
      q<HTMLButtonElement>(doc, '.lotaje-accounts-toggle').click();
      q<HTMLInputElement>(doc, '.lotaje-account-check').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(q<HTMLElement>(doc, '.lotaje-accounts-heading').hidden).toBe(true);
      expect(q<HTMLElement>(doc, '.lotaje-accounts-status').hidden).toBe(false);
      expect(textOf(q(doc, '.lotaje-accounts-toggle'))).toBe('Editar cuentas');
    });
  });

  describe('stop distance label', () => {
    it('reads «Distancia del stop» on the page', () => {
      const doc = mountView(US30, multi());
      expect(textOf(q(doc, 'label[for="lotaje-distance"]'))).toBe('Distancia del stop');
    });

    it('reads «Distancia del stop» on the page with one account too', () => {
      const doc = mountView(US30, INITIAL_ACCOUNTS);
      expect(textOf(q(doc, 'label[for="lotaje-distance"]'))).toBe('Distancia del stop');
    });

    it('keeps the method radio «Distancia» and the Precios labels unchanged', () => {
      const doc = mountView(US30, multi());
      expect(
        Array.from(doc.querySelectorAll('.lotaje-method-option')).map((o) => textOf(o)),
      ).toEqual(['Distancia', 'Precios']);
      q<HTMLInputElement>(doc, 'input[value="prices"]').click();
      expect(textOf(q(doc, 'label[for="lotaje-entry"]'))).toBe('Entrada');
      expect(textOf(q(doc, 'label[for="lotaje-sl"]'))).toBe('SL');
    });

    it('keeps «Distancia» on the companion stepper', () => {
      const doc = mountView(US30, INITIAL_ACCOUNTS, true);
      expect(textOf(q(doc, 'label[for="lotaje-distance"]'))).toBe('Distancia');
    });
  });
});
