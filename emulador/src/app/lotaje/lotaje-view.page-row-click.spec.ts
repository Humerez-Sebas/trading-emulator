import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 owner fix — on the page a click ANYWHERE on an answer row copies, by delegating to
 * the row's own «Copiar» button (one code path, one accessible control). The companion is
 * unchanged (its whole row already is the button). Structure and events only: jsdom has no
 * layout. isolate:false, so both storage keys are scrubbed around every test.
 */
describe('lotaje-view: page answer row copies on a click anywhere (RFC-024 owner fix)', () => {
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

  const US30: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '10000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '178.9',
  };
  function extra(over: Partial<ExtraAccount> = {}): ExtraAccount {
    return {
      id: 'a1',
      name: 'Cuenta 2',
      balanceText: '10000',
      riskPctText: '1',
      enabled: true,
      ...over,
    };
  }
  function multi(extras = [extra()]): AccountsState {
    return { ...INITIAL_ACCOUNTS, riskMode: 'per-account', extras };
  }

  function mountView(
    accounts: AccountsState,
    writeText: (text: string) => Promise<void>,
    companion = false,
  ): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (companion) doc.documentElement.setAttribute('data-lotaje-companion', '');
    const win = {
      navigator: { clipboard: { writeText } } as unknown as Navigator,
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    } as unknown as Window;
    mount(doc, win, US30, accounts);
    return doc;
  }

  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }
  function q<T extends Element>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const rowOf = (doc: Document, id: string) =>
    q<HTMLElement>(doc, `.lotaje-answer-row[data-account-id=${id}]`);
  const ok = () => vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  const lotsOf = (row: HTMLElement) => q(row, '.lotaje-lots-value').textContent!.trim();

  it.each([
    ['the name', '.lotaje-answer-name-text'],
    ['the risk', '.lotaje-answer-sub-narrow'],
    ['the lots figure', '.lotaje-lots-value'],
    ['the row itself', ''],
  ])('a click on %s copies that row once and only that row', async (_label, selector) => {
    const writeText = ok();
    const doc = mountView(multi(), writeText);
    const first = rowOf(doc, 'primary');
    const second = rowOf(doc, 'a1');
    const target = selector === '' ? second : q<HTMLElement>(second, selector);
    target.click();
    await settle();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(lotsOf(second));
    expect(q(second, '.lotaje-copy-feedback').textContent).toBe('Copiado');
    expect(second.classList.contains('lotaje-answer-row--copied')).toBe(true);
    expect(first.classList.contains('lotaje-answer-row--copied')).toBe(false);
    expect(q(first, '.lotaje-copy-feedback').textContent).toBe('');
  });

  it('a click on the button itself copies exactly once (no double copy from bubbling)', async () => {
    const writeText = ok();
    const doc = mountView(multi(), writeText);
    const row = rowOf(doc, 'primary');
    q<HTMLButtonElement>(row, '.lotaje-copy-action').click();
    await settle();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(lotsOf(row));
  });

  it('a failed copy through a row click takes the same failure path', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockRejectedValue(new Error('no'));
    const doc = mountView(multi(), writeText);
    const row = rowOf(doc, 'primary');
    q<HTMLElement>(row, '.lotaje-answer-name-text').click();
    await settle();
    await settle();
    expect(row.classList.contains('lotaje-answer-row--copied')).toBe(false);
    const text = q(row, '.lotaje-copy-feedback').textContent!.trim();
    expect(text).not.toBe('');
    expect(text).not.toBe('Copiado');
  });

  it('a non-primary click copies nothing', async () => {
    const writeText = ok();
    const doc = mountView(multi(), writeText);
    const name = q<HTMLElement>(rowOf(doc, 'primary'), '.lotaje-answer-name-text');
    name.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 1 }));
    await settle();
    expect(writeText).not.toHaveBeenCalled();
  });

  it('an invalid row (no figure) copies nothing and has no button for the CSS pointer rule to key on', async () => {
    const writeText = ok();
    const doc = mountView(multi([extra({ balanceText: '' })]), writeText);
    const bad = rowOf(doc, 'a1');
    expect(bad.querySelector('.lotaje-copy-action')).toBeNull();
    bad.click();
    q<HTMLElement>(bad, '.lotaje-answer-name-text').click();
    await settle();
    expect(writeText).not.toHaveBeenCalled();
    expect(rowOf(doc, 'primary').querySelector('.lotaje-copy-action')).not.toBeNull();
  });

  it('a click that ends a text selection inside the row copies nothing', async () => {
    const writeText = ok();
    const doc = mountView(multi(), writeText);
    const name = q<HTMLElement>(rowOf(doc, 'primary'), '.lotaje-answer-name-text');
    const range = doc.createRange();
    range.selectNodeContents(name);
    const selection = doc.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    expect(selection.toString()).not.toBe('');
    name.click();
    await settle();
    expect(writeText).not.toHaveBeenCalled();
    selection.removeAllRanges();
    name.click();
    await settle();
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it('the row adds no tab stop or role: its focusable elements are its two edit icons and «Copiar»', () => {
    const doc = mountView(multi(), ok());
    for (const id of ['primary', 'a1']) {
      const row = rowOf(doc, id);
      expect(row.hasAttribute('tabindex')).toBe(false);
      expect(row.hasAttribute('role')).toBe(false);
      const focusable = row.querySelectorAll(
        'button, a[href], input, select, textarea, [tabindex], [role=button]',
      );
      expect(Array.from(focusable)).toEqual([
        q(row, '.lotaje-edit-account'),
        q(row, '.lotaje-edit-risk'),
        q(row, '.lotaje-copy-action'),
      ]);
    }
  });

  it('the companion is unchanged: a button click copies once', async () => {
    const writeText = ok();
    const doc = mountView(multi(), writeText, true);
    const row = rowOf(doc, 'primary');
    q<HTMLButtonElement>(row, '.lotaje-copy-action').click();
    await settle();
    expect(writeText).toHaveBeenCalledTimes(1);
  });
});
