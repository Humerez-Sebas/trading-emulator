import { afterEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { openCompanionWindow } from './companion-window';
import { getMountedAccounts, LOTAJE_MOUNT_ID, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-022 Task T4 — both legs of the move to the companion carry the accounts,
 * including a typed-but-unsaved extra balance (the same guarantee RFC-020 gives
 * the typed distance). The realms are doubles, as in `companion-window.spec.ts`;
 * the REAL view is what moves between them.
 */
describe('companion-window: accounts travel with the view (RFC-022 T4)', () => {
  const opened: { closed: boolean; close: () => void }[] = [];

  function scrubStorage(): void {
    window.localStorage.removeItem(LOTAJE_STORAGE_KEY);
    window.localStorage.removeItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
  }

  afterEach(() => {
    try {
      for (const win of opened.splice(0)) win.close();
    } finally {
      unmount();
      vi.restoreAllMocks();
      scrubStorage();
    }
  });

  function fakeStorage(): Storage {
    const store = new Map<string, string>();
    return {
      getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() {
        return store.size;
      },
    } as unknown as Storage;
  }

  function fakeRealm(role: 'host' | 'companion') {
    const doc = document.implementation.createHTMLDocument(role);
    if (role === 'host') {
      const container = doc.createElement('div');
      container.id = LOTAJE_MOUNT_ID;
      doc.body.appendChild(container);
    }
    const bus = new EventTarget();
    const win = {
      document: doc,
      navigator: { clipboard: { writeText: () => Promise.resolve() } } as unknown as Navigator,
      closed: false,
      focus: vi.fn(),
      close: vi.fn(() => {
        if (win.closed) return;
        win.closed = true;
        bus.dispatchEvent(new Event('pagehide'));
      }),
      setTimeout: vi.fn(window.setTimeout.bind(window)),
      clearTimeout: vi.fn(window.clearTimeout.bind(window)),
      addEventListener: (type: string, l: EventListenerOrEventListenerObject) =>
        bus.addEventListener(type, l),
      removeEventListener: (type: string, l: EventListenerOrEventListenerObject) =>
        bus.removeEventListener(type, l),
      localStorage: fakeStorage(),
      open: vi.fn(),
    };
    if (role === 'companion') opened.push(win);
    return { doc, win };
  }

  const STATE: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'XAUUSD',
    method: 'distance',
    distanceText: '5',
  };
  const ACCOUNTS: AccountsState = {
    ...INITIAL_ACCOUNTS,
    extras: [
      { id: 'a1', name: 'Cuenta 2', balanceText: '50000', riskPctText: '0.5', enabled: true },
    ],
  };

  function extraBalance(doc: Document): HTMLInputElement {
    const el = doc.querySelectorAll<HTMLInputElement>(
      '.lotaje-accounts input[data-field="balance"]',
    );
    return el[el.length - 1];
  }

  function type(input: HTMLInputElement, text: string): void {
    input.value = text;
    input.dispatchEvent(new Event('input'));
  }

  it('carries a typed extra balance into the companion and back to the page', () => {
    const companion = fakeRealm('companion');
    const host = fakeRealm('host');
    host.win.open.mockReturnValue(companion.win);
    mount(host.doc, host.win as unknown as Window, STATE, ACCOUNTS);

    // Typed in the page, then the move. The storage the view writes to is a
    // separate double, so only the in-process hand-off can carry it.
    type(extraBalance(host.doc), '40000');
    expect(getMountedAccounts().extras[0].balanceText).toBe('40000');

    openCompanionWindow(host.doc, host.win as unknown as Window);

    expect(companion.doc.querySelector('.lotaje-root')).not.toBeNull();
    expect(host.doc.querySelector('.lotaje-root')).toBeNull();
    // RFC-022 T6: the size is carried and USED in the companion (the row's figure:
    // 40 000 at the shared 1 % over a 5-point XAUUSD stop = 0.80 lots), but it is no
    // longer an input there.
    expect(companion.doc.querySelector('[data-field="balance"]')).toBeNull();
    expect(
      companion.doc.querySelector('.lotaje-answer-row[data-account-id="a1"] .lotaje-lots-value')
        ?.textContent,
    ).toBe('0.80');
    expect(getMountedAccounts().extras).toHaveLength(1);
    expect(getMountedAccounts().extras[0].balanceText).toBe('40000');

    // A risk typed in the companion, then the move back: it travels with the size.
    companion.doc.querySelector<HTMLButtonElement>('.lotaje-settings-trigger')!.click();
    type(companion.doc.querySelector<HTMLInputElement>('.lotaje-quick input')!, '2');
    companion.doc.querySelector<HTMLButtonElement>('.lotaje-quick-button')!.click();
    companion.win.close();

    expect(host.doc.querySelector('.lotaje-root')).not.toBeNull();
    expect(companion.doc.querySelector('.lotaje-root')).toBeNull();
    expect(extraBalance(host.doc).value).toBe('40000');
    expect(host.doc.querySelector<HTMLInputElement>('#lotaje-risk')?.value).toBe('2');
    expect(getMountedAccounts().extras[0].balanceText).toBe('40000');
  });

  it('keeps single-account mode single across the round trip', () => {
    const companion = fakeRealm('companion');
    const host = fakeRealm('host');
    host.win.open.mockReturnValue(companion.win);
    mount(host.doc, host.win as unknown as Window, STATE, INITIAL_ACCOUNTS);

    openCompanionWindow(host.doc, host.win as unknown as Window);
    expect(companion.doc.querySelector('.lotaje-accounts')).toBeNull();
    companion.win.close();

    expect(host.doc.querySelector('.lotaje-accounts')).toBeNull();
    expect(getMountedAccounts().extras).toHaveLength(0);
  });
});
