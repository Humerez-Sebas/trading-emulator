import { afterEach, describe, expect, it, vi } from 'vitest';
import { openCompanionWindow } from './companion-window';
import { LOTAJE_MOUNT_ID, mount, unmount } from './lotaje-view';

/**
 * RFC-024 D.24.10 — on a phone the companion is a full browser tab over `about:blank`, which
 * declares no viewport: Safari lays it out 980 px wide and shrinks it. The realms are doubles, as
 * in `companion-window.spec.ts`.
 */
describe('companion-window: the companion declares its viewport (D.24.10)', () => {
  const opened: { close: () => void }[] = [];

  afterEach(() => {
    try {
      for (const win of opened.splice(0)) win.close();
    } finally {
      unmount();
      vi.restoreAllMocks();
    }
  });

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
      navigator: {} as Navigator,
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
      localStorage: { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() },
      open: vi.fn(),
    };
    if (role === 'companion') opened.push(win);
    return { doc, win };
  }

  function viewports(doc: Document): (string | null)[] {
    return Array.from(doc.head.querySelectorAll('meta[name="viewport"]')).map((m) =>
      m.getAttribute('content'),
    );
  }

  it('gives the bare companion document the width of the device, and leaves the host alone', () => {
    const companion = fakeRealm('companion');
    const host = fakeRealm('host');
    host.win.open.mockReturnValue(companion.win);
    mount(host.doc, host.win as unknown as Window);

    openCompanionWindow(host.doc, host.win as unknown as Window);

    expect(viewports(companion.doc)).toEqual(['width=device-width, initial-scale=1']);
    expect(viewports(host.doc)).toEqual([]);
  });

  it('does not forbid zooming: a trader who needs it can still pinch', () => {
    const companion = fakeRealm('companion');
    const host = fakeRealm('host');
    host.win.open.mockReturnValue(companion.win);
    mount(host.doc, host.win as unknown as Window);

    openCompanionWindow(host.doc, host.win as unknown as Window);

    expect(viewports(companion.doc).join()).not.toMatch(/user-scalable|maximum-scale/);
  });
});
