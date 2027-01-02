import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { getMountedAccounts, getMountedState, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 D.24.14 — in the mini, the «%» / «$» at the end of a risk field is the button that
 * changes it. The look is checked in a real browser.
 * The suite runs isolate:false: both storage keys are scrubbed around every test.
 */
describe('lotaje-view: risk unit in the mini (RFC-024 D.24.14)', () => {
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

  // US30, 100 pts (contract 1): the lot is the risk in $ / 100.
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
  const PER_ACCOUNT: AccountsState = {
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    primaryName: 'FTMO 100k',
    extras: [extra(1, { name: 'The5ers 50k' }), extra(2, { riskUnit: 'usd', riskUsdText: '150' })],
  };
  const SHARED: AccountsState = { ...PER_ACCOUNT, riskMode: 'shared' };

  function mini(accounts: AccountsState, area?: EventTarget) {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    if (area) {
      Object.defineProperty(doc.defaultView!, 'visualViewport', { value: area });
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
    return { doc, writeText, saved };
  }

  function q<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const unitOf = (root: ParentNode) => q<HTMLButtonElement>(root, 'button.lotaje-unit-switch');
  const inputOf = (root: ParentNode) => q<HTMLInputElement>(root, 'input');
  const line = (doc: Document, id: string) =>
    q(doc, `#lotaje-risk-settings [data-account-id="${id}"]`);
  const sheet = (doc: Document) => q(doc, '.lotaje-quick--sheet');
  const lots = (doc: Document) =>
    Array.from(doc.querySelectorAll('.lotaje-lots-value'), (el) => el.textContent);

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /** What a real click is: the press first (it closes open surfaces), then the click. */
  function press(target: HTMLElement): void {
    target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    target.click();
  }
  function openSettings(doc: Document): void {
    press(q(doc, '.lotaje-settings-trigger'));
  }

  it('per account: one press turns a % account into dollars, ready to type, and it is stored', () => {
    const { doc, saved, writeText } = mini(PER_ACCOUNT);
    openSettings(doc);
    const row = line(doc, 'a1');
    const unit = unitOf(row);
    expect([unit.textContent, unit.getAttribute('aria-label')]).toEqual([
      '%',
      'Riesgo de The5ers 50k en %. Cambiar a $',
    ]);

    press(unit);
    expect(unitOf(line(doc, 'a1'))).toBe(unit);
    expect([unit.textContent, unit.getAttribute('aria-label')]).toEqual([
      '$',
      'Riesgo de The5ers 50k en $. Cambiar a %',
    ]);
    // Never converted: its dollars were never written, so the field waits for them.
    expect(inputOf(row).value).toBe('');
    expect(doc.activeElement).toBe(inputOf(row));

    type(inputOf(row), '100');
    expect(q(row, '.lotaje-risk-usd').textContent).toBe('$100.00');
    expect(getMountedAccounts().extras[0]).toMatchObject({
      riskUnit: 'usd',
      riskUsdText: '100',
      riskPctText: '0.5',
    });
    expect(new Set(saved)).toEqual(new Set([LOTAJE_ACCOUNTS_STORAGE_KEY]));
    q(doc, '.lotaje-risk-done').click();
    expect(lots(doc)).toEqual(['10.00', '1.00', '1.50']);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('there and back shows each unit’s own text and keeps the focus on the button', () => {
    const { doc } = mini(PER_ACCOUNT);
    openSettings(doc);
    const row = line(doc, 'a2');
    const unit = unitOf(row);
    unit.focus();
    press(unit);
    expect([unit.textContent, inputOf(row).value]).toEqual(['%', '0.5']);
    expect(doc.activeElement).toBe(unit);
    press(unit);
    expect([unit.textContent, inputOf(row).value]).toEqual(['$', '150']);
    expect(doc.activeElement).toBe(unit);
  });

  it('account 1’s line changes account 1 alone', () => {
    const { doc } = mini({ ...PER_ACCOUNT, primaryRiskUsdText: '300' });
    openSettings(doc);
    const row = line(doc, 'primary');
    press(unitOf(row));
    expect(inputOf(row).value).toBe('300');
    expect(unitOf(row).getAttribute('aria-label')).toBe('Riesgo de FTMO 100k en $. Cambiar a %');
    expect(getMountedAccounts()).toMatchObject({
      primaryRiskUnit: 'usd',
      extras: PER_ACCOUNT.extras,
    });
    expect(getMountedState().riskPctText).toBe('1');
    q(doc, '.lotaje-risk-done').click();
    expect(lots(doc)).toEqual(['3.00', '2.50', '1.50']);
  });

  it('a single account changes its unit above the list', () => {
    const { doc } = mini({ ...INITIAL_ACCOUNTS, primaryRiskUsdText: '250' });
    openSettings(doc);
    const field = q(doc, '.lotaje-risk-common');
    press(unitOf(field));
    expect([unitOf(field).textContent, inputOf(field).value]).toEqual(['$', '250']);
    q(doc, '.lotaje-risk-done').click();
    expect(lots(doc)).toEqual(['2.50']);
  });

  it('the common risk changes for all, and only with «Listo»', () => {
    const { doc, saved } = mini(SHARED);
    openSettings(doc);
    press(unitOf(sheet(doc)));
    expect(unitOf(sheet(doc)).textContent).toBe('$');
    expect(doc.activeElement).toBe(inputOf(sheet(doc)));
    const done = q<HTMLButtonElement>(doc, '.lotaje-quick-button--primary');
    expect(done.disabled).toBe(true);

    type(inputOf(sheet(doc)), '100');
    expect(lots(doc)).toEqual(['1.00', '1.00', '1.00']);
    expect(saved).toEqual([]);
    done.click();
    expect(saved).toEqual([LOTAJE_ACCOUNTS_STORAGE_KEY]);
    expect(getMountedAccounts()).toMatchObject({
      riskMode: 'shared',
      primaryRiskUnit: 'usd',
      primaryRiskUsdText: '100',
    });
    expect(getMountedState().riskPctText).toBe('1');
  });

  it('leaving the panel without «Listo» leaves the unit as it was', () => {
    const { doc, saved } = mini(SHARED);
    openSettings(doc);
    press(unitOf(sheet(doc)));
    type(inputOf(sheet(doc)), '100');
    press(q(doc, '.lotaje-zone--question'));
    expect(doc.querySelector('.lotaje-quick--sheet')).toBeNull();
    expect(getMountedAccounts()).toEqual(SHARED);
    expect(saved).toEqual([]);
  });

  it('one row’s panel gives that account dollars and the others keep the common risk', () => {
    const { doc } = mini(SHARED);
    press(q(doc, '[data-account-id="a1"] .lotaje-edit-risk'));
    press(unitOf(sheet(doc)));
    type(inputOf(sheet(doc)), '100');
    q(doc, '.lotaje-quick-button--primary').click();
    expect(getMountedAccounts().riskMode).toBe('per-account');
    expect(getMountedAccounts().extras[0]).toMatchObject({ riskUnit: 'usd', riskUsdText: '100' });
    expect(lots(doc)).toEqual(['10.00', '1.00', '5.00']);
  });

  describe('with a phone’s keyboard open', () => {
    function phone(accounts: AccountsState) {
      const area = Object.assign(new EventTarget(), { height: 695, offsetTop: 0, scale: 1 });
      const { doc } = mini(accounts, area);
      const { style } = q(doc, '.lotaje-root').parentElement!;
      const resize = (next: Partial<typeof area>) => {
        Object.assign(area, next);
        area.dispatchEvent(new Event('resize'));
        return [style.height, style.marginTop, style.overflowY];
      };
      return { doc, resize };
    }
    const KEYBOARD = { height: 390 };
    const ITS_OWN = ['', '', ''];

    it('the mini is the area left in sight while the common risk is edited, and no longer', () => {
      const { doc, resize } = phone(SHARED);
      // Typing the stop leaves it alone.
      expect(resize(KEYBOARD)).toEqual(ITS_OWN);
      openSettings(doc);
      expect(resize(KEYBOARD)).toEqual(['390px', '0px', '']);
      // iOS may also slide the page under the keyboard.
      expect(resize({ offsetTop: 100 })).toEqual(['390px', '100px', '']);
      expect(resize({ height: 695, offsetTop: 0 })).toEqual(ITS_OWN);
      // A pinch zoom shows less, but covers nothing.
      expect(resize({ height: 347.5, scale: 2 })).toEqual(ITS_OWN);

      expect(resize({ height: 390, scale: 1 })).toEqual(['390px', '0px', '']);
      press(q(doc, '.lotaje-zone--question'));
      expect(resize({})).toEqual(ITS_OWN);
    });

    it('the list of accounts scrolls in it and shows the one being typed into, once', () => {
      const { doc, resize } = phone(PER_ACCOUNT);
      openSettings(doc);
      const row = line(doc, 'a1');
      const shown = vi.fn();
      row.scrollIntoView = shown;
      press(unitOf(row));
      expect(resize(KEYBOARD)).toEqual(['390px', '0px', 'auto']);
      expect(shown).toHaveBeenCalledTimes(1);
      resize({ offsetTop: 10 });
      expect(shown).toHaveBeenCalledTimes(1);

      const { style } = q(doc, '.lotaje-root').parentElement!;
      q(doc, '.lotaje-risk-done').click();
      expect([style.height, style.marginTop, style.overflowY]).toEqual(ITS_OWN);
    });

    it('closing the mini leaves nothing behind', () => {
      const { doc, resize } = phone(PER_ACCOUNT);
      const host = q(doc, '.lotaje-root').parentElement!;
      openSettings(doc);
      resize(KEYBOARD);
      unmount();
      expect([host.style.height, host.style.marginTop, host.style.overflowY]).toEqual(ITS_OWN);
    });
  });
});
