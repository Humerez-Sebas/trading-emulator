import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { AuthActions } from './state/auth/auth.actions';

@Component({ template: '' })
class BlankPage {}

const EMAIL = 'trader@example.com';

/**
 * Navigation bar. Which parts are visible at each width is CSS (`app.css`) and jsdom has no
 * layout engine, so these specs pin the behaviour both layouts share: destinations, current
 * section, and how the two panels open and close.
 */
describe('App navigation bar', () => {
  let fixture: ComponentFixture<App>;
  let router: Router;
  let store: MockStore;

  const host = () => fixture.nativeElement as HTMLElement;
  const query = <T extends HTMLElement>(selector: string) => host().querySelector<T>(selector);
  const sectionsButton = () => query<HTMLButtonElement>('.sections-btn')!;
  const accountButton = () => query<HTMLButtonElement>('.user-btn')!;
  const sectionLinks = () => Array.from(host().querySelectorAll<HTMLAnchorElement>('.sections a'));
  const sectionLink = (label: string) =>
    sectionLinks().find((link) => link.textContent?.trim() === label)!;
  const sectionsOpen = () => query('.sections')!.classList.contains('open');

  async function goTo(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await fixture.whenStable();
  }

  async function click(element: HTMLElement): Promise<void> {
    element.click();
    await fixture.whenStable();
  }

  async function press(key: string): Promise<void> {
    document.dispatchEvent(new KeyboardEvent('keydown', { key }));
    await fixture.whenStable();
  }

  async function pointerDownOn(target: EventTarget): Promise<void> {
    target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: '**', component: BlankPage }]),
        provideMockStore({
          initialState: {
            auth: {
              status: 'authenticated',
              user: { id: 'u1', email: EMAIL },
              pending: false,
              error: null,
            },
            settings: { theme: 'dark' },
          },
        }),
      ],
    });
    fixture = TestBed.createComponent(App);
    router = TestBed.inject(Router);
    store = TestBed.inject(MockStore);
    // Focus only moves inside an attached document.
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  });

  afterEach(() => {
    store.resetSelectors();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('links every destination, each with its name', () => {
    expect(sectionLinks().map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([
      ['Emulador', '/'],
      ['Mercados', '/mercados'],
      ['Sesiones', '/sesiones'],
      ['Nueva sesión', '/sesiones/crear'],
      ['Calculadora', '/calculadora'],
    ]);
  });

  it.each([
    ['/', 'Emulador'],
    ['/mercados', 'Mercados'],
    ['/sesiones', 'Sesiones'],
    ['/sesiones/crear', 'Nueva sesión'],
    ['/calculadora', 'Calculadora'],
  ])('at %s marks only «%s» as the current section', async (url, label) => {
    await goTo(url);

    expect(sectionsButton().textContent?.trim()).toBe(label);
    const current = sectionLinks().filter((a) => a.getAttribute('aria-current') === 'page');
    expect(current.map((a) => a.textContent?.trim())).toEqual([label]);
    expect(current[0].classList.contains('active')).toBe(true);
    expect(host().querySelectorAll('.sections a.active').length).toBe(1);
  });

  it('marks no section before the first navigation nor on a page outside the bar', async () => {
    expect(host().querySelector('.sections a.active')).toBeNull();
    expect(sectionsButton().textContent?.trim()).toBe('Menú');

    await goTo('/journal/abc');

    expect(host().querySelector('.sections a.active')).toBeNull();
    expect(sectionsButton().textContent?.trim()).toBe('Menú');
  });

  it('opens and closes the sections from their button, and says so to assistive tech', async () => {
    expect(sectionsButton().getAttribute('aria-expanded')).toBe('false');
    expect(sectionsButton().getAttribute('aria-controls')).toBe(query('.sections')!.id);

    await click(sectionsButton());
    expect(sectionsOpen()).toBe(true);
    expect(sectionsButton().getAttribute('aria-expanded')).toBe('true');

    await click(sectionsButton());
    expect(sectionsOpen()).toBe(false);
    expect(sectionsButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('goes to the chosen section, closes the panel and keeps focus on the bar', async () => {
    await goTo('/calculadora');
    await click(sectionsButton());

    await click(sectionLink('Mercados'));

    expect(router.url).toBe('/mercados');
    expect(sectionsOpen()).toBe(false);
    expect(sectionsButton().textContent?.trim()).toBe('Mercados');
    expect(document.activeElement).toBe(sectionsButton());
  });

  it('leaves focus alone when a link is used with the panel closed (wide layout)', async () => {
    const link = sectionLink('Mercados');
    link.focus();

    await click(link);

    expect(document.activeElement).toBe(link);
  });

  it('shows the email in the account menu and logs out from it', async () => {
    const dispatch = vi.spyOn(store, 'dispatch');
    expect(accountButton().getAttribute('aria-label')).toContain(EMAIL);

    await click(accountButton());
    expect(accountButton().getAttribute('aria-expanded')).toBe('true');
    expect(query('.menu-email')?.textContent?.trim()).toBe(EMAIL);

    await click(query<HTMLButtonElement>('.menu [role="menuitem"]')!);
    expect(dispatch).toHaveBeenCalledWith(AuthActions.logout());
    expect(query('.menu')).toBeNull();
  });

  it('never shows both panels at once', async () => {
    await click(sectionsButton());
    await click(accountButton());
    expect(sectionsOpen()).toBe(false);
    expect(query('.menu')).not.toBeNull();

    await click(sectionsButton());
    expect(sectionsOpen()).toBe(true);
    expect(query('.menu')).toBeNull();
  });

  it('closes on Escape and returns focus to the button that opened the panel', async () => {
    await click(sectionsButton());
    await press('Escape');
    expect(sectionsOpen()).toBe(false);
    expect(document.activeElement).toBe(sectionsButton());

    await click(accountButton());
    await press('Escape');
    expect(query('.menu')).toBeNull();
    expect(document.activeElement).toBe(accountButton());
  });

  it('does not take focus on Escape when nothing is open', async () => {
    const before = document.activeElement;
    await press('Escape');
    expect(document.activeElement).toBe(before);
  });

  it('closes on a press outside, but not on a press inside the panel', async () => {
    await click(sectionsButton());
    await pointerDownOn(sectionLink('Sesiones'));
    expect(sectionsOpen()).toBe(true);
    await pointerDownOn(query('.content')!);
    expect(sectionsOpen()).toBe(false);

    await click(accountButton());
    await pointerDownOn(query('.menu-email')!);
    expect(query('.menu')).not.toBeNull();
    await pointerDownOn(query('.content')!);
    expect(query('.menu')).toBeNull();
  });

  it('offers the login link instead of the account menu when signed out', async () => {
    store.setState({
      auth: { status: 'anonymous', user: null, pending: false, error: null },
      settings: { theme: 'dark' },
    });
    await fixture.whenStable();

    expect(query('.user-btn')).toBeNull();
    expect(query<HTMLAnchorElement>('.login-link')?.getAttribute('href')).toBe('/login');
  });
});
