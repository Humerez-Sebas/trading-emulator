import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 D.24.11 — on a phone the mini is a tab that covers the page, so its header carries the
 * page's asset selector. On a computer the asset stays as text (D.22.8).
 * The suite runs isolate:false: both storage keys are scrubbed around every test.
 */
describe('lotaje-view: the asset in the mini on a phone (RFC-024 D.24.11)', () => {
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

  // 100 000 @ 1 % = $1000 over 100 pts: US30 (contract 1) 10.00 lots, XAUUSD (contract 100) 0.10.
  const STATE: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '100',
  };
  const TWO: AccountsState = {
    ...INITIAL_ACCOUNTS,
    riskMode: 'shared',
    primaryName: 'Uno',
    extras: [{ id: 'a1', name: 'Dos', balanceText: '50000', riskPctText: '1', enabled: true }],
  };

  function mountMini(options: { touch: boolean; state?: LotajeState; accounts?: AccountsState }) {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    doc.defaultView!.matchMedia = ((query: string) => ({
      matches: options.touch && query === '(hover: none)',
    })) as unknown as typeof window.matchMedia;
    const saved: string[] = [];
    const win = {
      navigator: {} as Navigator,
      localStorage: { getItem: () => null, setItem: (key: string) => void saved.push(key) },
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    } as unknown as Window;
    mount(doc, win, options.state ?? STATE, options.accounts ?? INITIAL_ACCOUNTS);
    saved.length = 0;
    return { doc, saved };
  }

  function q<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const trigger = (doc: Document) =>
    q<HTMLButtonElement>(doc, '.lotaje-header .lotaje-asset-trigger');
  const menu = (doc: Document) => q(doc, '.lotaje-header .lotaje-asset-menu');
  const option = (doc: Document, symbol: string) => q(doc, `[data-symbol="${symbol}"]`);
  const lots = (doc: Document) =>
    Array.from(doc.querySelectorAll('.lotaje-lots-value')).map((el) => el.textContent);
  const press = (el: HTMLElement) => {
    el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    el.click();
  };

  it('offers the assets of the page, with the current one marked', () => {
    const { doc } = mountMini({ touch: true });

    expect(trigger(doc).textContent).toContain('US30');
    expect(menu(doc).hidden).toBe(true);
    press(trigger(doc));

    expect(menu(doc).hidden).toBe(false);
    expect(trigger(doc).getAttribute('aria-expanded')).toBe('true');
    const options = Array.from(menu(doc).querySelectorAll('[role="option"]'));
    expect(options.map((el) => el.getAttribute('data-symbol'))).toEqual([
      'NAS100',
      'SP500',
      'US30',
      'XAUUSD',
    ]);
    expect(doc.activeElement).toBe(option(doc, 'US30'));
    expect(option(doc, 'US30').getAttribute('aria-selected')).toBe('true');
  });

  it('is named «Activo» for a screen reader, though the word is not on screen', () => {
    const { doc } = mountMini({ touch: true });

    const [labelId] = trigger(doc).getAttribute('aria-labelledby')!.split(' ');
    const label = doc.getElementById(labelId)!;
    expect(label.textContent).toBe('Activo');
    expect(label.hidden).toBe(true);
  });

  it('choosing one recalculates every lot, is stored, and closes the list', () => {
    const { doc, saved } = mountMini({ touch: true, accounts: TWO });
    expect(lots(doc)).toEqual(['10.00', '5.00']);

    press(trigger(doc));
    press(option(doc, 'XAUUSD'));

    expect(getMountedState().symbolText).toBe('XAUUSD');
    expect(getMountedState().distanceText).toBe('100');
    expect(trigger(doc).textContent).toContain('XAUUSD');
    expect(lots(doc)).toEqual(['0.10', '0.05']);
    expect(saved).toContain(LOTAJE_STORAGE_KEY);
    expect(menu(doc).hidden).toBe(true);
    expect(doc.activeElement).toBe(trigger(doc));
  });

  it('with no asset yet, says to pick one here and then answers', () => {
    const { doc } = mountMini({ touch: true, state: { ...STATE, symbolText: '' } });
    expect(trigger(doc).textContent).toContain('Sin activo');
    expect(q(doc, '.lotaje-zone--answer').textContent).toContain('Elige un activo arriba.');

    press(trigger(doc));
    press(option(doc, 'US30'));

    expect(lots(doc)).toEqual(['10.00']);
  });

  it('a press outside, or Escape, closes the list and keeps the asset and the distance', () => {
    const { doc } = mountMini({ touch: true });

    press(trigger(doc));
    q(doc, '.lotaje-zone--question').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menu(doc).hidden).toBe(true);

    press(trigger(doc));
    option(doc, 'US30').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(menu(doc).hidden).toBe(true);
    expect(getMountedState()).toMatchObject({ symbolText: 'US30', distanceText: '100' });
  });

  it('opening it drops an unsaved risk edit', () => {
    const { doc, saved } = mountMini({ touch: true, accounts: TWO });
    q(doc, '[data-account-id="a1"] .lotaje-edit-risk').click();
    q(doc, '.lotaje-quick .lotaje-quick-step:last-of-type').click();
    expect(lots(doc)).toEqual(['10.00', '6.25']);

    press(trigger(doc));

    expect(doc.querySelector('.lotaje-quick')).toBeNull();
    expect(lots(doc)).toEqual(['10.00', '5.00']);
    expect(menu(doc).hidden).toBe(false);
    expect(saved).toEqual([]);
  });

  it('still works after the header is rebuilt for one account with its own risk', () => {
    const { doc } = mountMini({ touch: true, accounts: TWO });
    q(doc, '[data-account-id="a1"] .lotaje-edit-risk').click();
    q(doc, '.lotaje-quick .lotaje-quick-step:last-of-type').click();
    q(doc, '.lotaje-quick .lotaje-quick-button--primary').click();
    expect(doc.querySelector('.lotaje-settings-trigger--value')).toBeNull();

    press(trigger(doc));
    press(option(doc, 'XAUUSD'));

    expect(doc.querySelectorAll('.lotaje-asset-trigger')).toHaveLength(1);
    expect(lots(doc)).toEqual(['0.10', '0.06']);
  });

  it('on a computer the asset is still text, chosen on the page', () => {
    const { doc } = mountMini({ touch: false, state: { ...STATE, symbolText: '' } });

    expect(q(doc, '.lotaje-header-asset').textContent).toContain('Sin activo');
    expect(doc.querySelector('.lotaje-asset-trigger, .lotaje-asset-menu')).toBeNull();
    expect(q(doc, '.lotaje-zone--answer').textContent).toContain('Elige el activo en la página.');
  });
});
