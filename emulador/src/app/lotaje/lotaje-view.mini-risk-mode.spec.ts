import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { getMountedAccounts, getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 D.24.13 — the risk mode («Mismo para todas» / «Por cuenta») from the mini, in the heading
 * of the surface its header button opens in each mode. The look is checked in a real browser.
 * The suite runs isolate:false: both storage keys are scrubbed around every test.
 */
describe('lotaje-view: risk mode in the mini (RFC-024 D.24.13)', () => {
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

  // US30, 100 pts (contract 1). Common 1 %: 10.00 · 5.00 · 1.00. Own: 10.00 · 2.50 · 1.50.
  const STATE: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '100',
  };
  const extra = (n: number, over: Partial<ExtraAccount>): ExtraAccount => ({
    id: `a${n}`,
    name: `Cuenta ${n + 1}`,
    balanceText: '50000',
    riskPctText: '0.5',
    enabled: true,
    ...over,
  });
  const SHARED: AccountsState = {
    ...INITIAL_ACCOUNTS,
    riskMode: 'shared',
    primaryName: 'FTMO 100k',
    extras: [
      extra(1, {}),
      extra(2, { balanceText: '10000', riskUnit: 'usd', riskUsdText: '150', riskPctText: '3' }),
    ],
  };
  const PER_ACCOUNT: AccountsState = { ...SHARED, riskMode: 'per-account' };
  const COMMON_LOTS = ['10.00', '5.00', '1.00'];
  const OWN_LOTS = ['10.00', '2.50', '1.50'];

  function mountView(accounts: AccountsState, options: { page?: boolean; touch?: boolean } = {}) {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (!options.page) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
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
    mount(doc, win, STATE, accounts);
    saved.length = 0;
    return { doc, writeText, saved };
  }

  function q<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const header = (doc: Document) => q<HTMLButtonElement>(doc, '.lotaje-settings-trigger');
  const sheet = (doc: Document) => doc.querySelector<HTMLElement>('.lotaje-quick--sheet');
  const panel = (doc: Document) => doc.querySelector<HTMLElement>('#lotaje-risk-settings');
  const modes = (root: ParentNode) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-risk-mode]'));
  const mode = (root: ParentNode, name: 'shared' | 'per-account') =>
    q<HTMLButtonElement>(root, `button[data-risk-mode="${name}"]`);
  const lots = (doc: Document) =>
    Array.from(doc.querySelectorAll('.lotaje-lots-value'), (el) => el.textContent);
  const zonesHidden = (doc: Document) =>
    ['question', 'answer'].map((zone) => q(doc, `.lotaje-zone--${zone}`).hidden);

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /** What a real click is: the press first (it closes open surfaces), then the click. */
  function press(target: HTMLElement): void {
    target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    target.click();
  }
  const escape = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );

  it.each([
    ['one risk for all', SHARED, 'Mismo para todas'],
    ['one per account', PER_ACCOUNT, 'Por cuenta'],
  ] as const)('the header button opens both options, the current one pressed (%s)', (_, a, on) => {
    const { doc } = mountView(a);
    press(header(doc));
    const surface = a.riskMode === 'shared' ? sheet(doc)! : panel(doc)!;
    const group = q(surface, '[role="group"][aria-label="Modo de riesgo"]');
    expect(modes(group).map((b) => b.textContent)).toEqual(['Mismo para todas', 'Por cuenta']);
    expect(modes(doc)).toHaveLength(2);
    expect(
      modes(group)
        .filter((b) => b.getAttribute('aria-pressed') === 'true')
        .map((b) => b.textContent),
    ).toEqual([on]);
    expect(q(group, '.lotaje-mode-option--selected').textContent).toBe(on);
    // Opening still lands on the value, not on the mode.
    expect(doc.activeElement?.tagName).toBe('INPUT');
  });

  it('«Por cuenta» swaps the bottom panel for every account’s own risk, and is stored once', () => {
    const { doc, saved, writeText } = mountView(SHARED);
    expect(lots(doc)).toEqual(COMMON_LOTS);
    press(header(doc));
    press(mode(sheet(doc)!, 'per-account'));

    expect(getMountedAccounts().riskMode).toBe('per-account');
    expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
    expect(sheet(doc)).toBeNull();
    expect(panel(doc)!.hidden).toBe(false);
    expect(zonesHidden(doc)).toEqual([true, true]);
    expect(header(doc).getAttribute('aria-expanded')).toBe('true');
    expect(Array.from(panel(doc)!.querySelectorAll('input'), (i) => i.value)).toEqual([
      '1',
      '0.5',
      '150',
    ]);
    expect(doc.activeElement).toBe(mode(panel(doc)!, 'per-account'));

    q(panel(doc)!, '.lotaje-risk-done').click();
    expect(zonesHidden(doc)).toEqual([false, false]);
    expect(lots(doc)).toEqual(OWN_LOTS);
    expect(doc.activeElement).toBe(header(doc));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('«Mismo para todas» brings the answer back with the common risk ready to change', () => {
    const { doc, saved } = mountView(PER_ACCOUNT);
    expect(lots(doc)).toEqual(OWN_LOTS);
    press(header(doc));
    press(mode(panel(doc)!, 'shared'));

    expect(getMountedAccounts().riskMode).toBe('shared');
    expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
    expect(panel(doc)).toBeNull();
    expect(zonesHidden(doc)).toEqual([false, false]);
    expect(lots(doc)).toEqual(COMMON_LOTS);
    expect(doc.querySelectorAll('.lotaje-header')).toHaveLength(1);
    expect(header(doc).textContent).toBe('1 %');
    expect(header(doc).getAttribute('aria-expanded')).toBe('true');
    expect(sheet(doc)!.getAttribute('aria-label')).toBe('Riesgo · Todas las cuentas');
    expect(doc.activeElement).toBe(mode(sheet(doc)!, 'shared'));

    type(q<HTMLInputElement>(sheet(doc)!, 'input'), '2');
    q(sheet(doc)!, '.lotaje-quick-button--primary').click();
    expect(getMountedState().riskPctText).toBe('2');
    expect(lots(doc)).toEqual(['20.00', '10.00', '2.00']);
  });

  it('going there and back loses nothing: every account keeps the risk it had', () => {
    const { doc } = mountView(PER_ACCOUNT);
    press(header(doc));
    press(mode(doc, 'shared'));
    press(mode(doc, 'per-account'));
    expect(getMountedAccounts()).toEqual(PER_ACCOUNT);
    expect(getMountedState()).toEqual(STATE);
    press(mode(doc, 'shared'));
    press(mode(doc, 'per-account'));
    q(doc, '.lotaje-risk-done').click();
    expect(lots(doc)).toEqual(OWN_LOTS);
  });

  it('a common risk typed but not saved is dropped by the switch', () => {
    const { doc } = mountView(SHARED);
    press(header(doc));
    type(q<HTMLInputElement>(sheet(doc)!, 'input'), '5');
    press(mode(sheet(doc)!, 'per-account'));
    expect(getMountedState().riskPctText).toBe('1');
    expect(q<HTMLInputElement>(panel(doc)!, '#lotaje-risk').value).toBe('1');
  });

  it('pressing the current option changes, closes and stores nothing', () => {
    const shared = mountView(SHARED);
    press(header(shared.doc));
    type(q<HTMLInputElement>(sheet(shared.doc)!, 'input'), '2');
    press(mode(shared.doc, 'shared'));
    expect(q<HTMLInputElement>(sheet(shared.doc)!, 'input').value).toBe('2');
    expect(shared.saved).toEqual([]);
    unmount();

    const own = mountView(PER_ACCOUNT);
    press(header(own.doc));
    press(mode(own.doc, 'per-account'));
    expect(panel(own.doc)!.hidden).toBe(false);
    expect(own.saved).toEqual([]);
  });

  it('after switching, Escape and a press outside close the new surface only', () => {
    const { doc } = mountView(SHARED);
    press(header(doc));
    press(mode(doc, 'per-account'));
    escape(mode(doc, 'per-account'));
    expect(panel(doc)!.hidden).toBe(true);
    expect(doc.activeElement).toBe(header(doc));

    press(header(doc));
    press(mode(doc, 'shared'));
    escape(mode(doc, 'shared'));
    expect(sheet(doc)).toBeNull();
    expect(doc.activeElement).toBe(header(doc));
    expect(getMountedAccounts().riskMode).toBe('shared');
    // Escape dismissed the panel; it did not also clear the stop.
    expect(getMountedState().distanceText).toBe('100');

    press(header(doc));
    press(q(doc, '.lotaje-zone--question'));
    expect(sheet(doc)).toBeNull();
  });

  it('on a touch screen no field takes the focus on the way: the keyboard stays down', () => {
    const { doc } = mountView(SHARED, { touch: true });
    const focused: string[] = [];
    doc.addEventListener('focusin', (event) => focused.push((event.target as Element).tagName));
    press(header(doc));
    press(mode(doc, 'per-account'));
    press(mode(doc, 'shared'));
    expect(focused).not.toContain('INPUT');
    expect(doc.activeElement).toBe(mode(doc, 'shared'));
  });

  it('is not offered where it means nothing: one account, or the risk of a single row', () => {
    const single = mountView(INITIAL_ACCOUNTS);
    press(header(single.doc));
    expect(modes(single.doc)).toHaveLength(0);
    unmount();

    for (const accounts of [SHARED, PER_ACCOUNT]) {
      const { doc } = mountView(accounts);
      press(q(doc, '[data-account-id="a1"] .lotaje-edit-risk'));
      expect(modes(sheet(doc)!)).toHaveLength(0);
      unmount();
    }
  });

  it('the page keeps its own control, in «Editar cuentas», and its window has none', () => {
    const { doc } = mountView(SHARED, { page: true });
    press(q(doc, '[data-quick-edit="common"]'));
    expect(modes(doc)).toHaveLength(0);
    expect(doc.querySelectorAll('input[name="lotaje-risk-mode"]')).toHaveLength(2);
  });
});
