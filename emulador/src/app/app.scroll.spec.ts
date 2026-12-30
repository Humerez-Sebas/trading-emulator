import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideMockStore } from '@ngrx/store/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app';

@Component({ template: '' })
class FirstPage {}
@Component({ template: '' })
class SecondPage {}

/**
 * On a phone the document is the one thing that scrolls (`app.css`), and it outlives the page.
 * That there is a single scroll, and where it ends, is layout: checked in Safari on an iPhone 16
 * simulator, not here.
 */
describe('App: the document’s scroll', () => {
  const page = document.documentElement;
  afterEach(() => {
    page.scrollTop = 0;
  });

  it('starts at the top of every page, and holds still inside one', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'primera', component: FirstPage },
          { path: 'segunda', component: SecondPage },
        ]),
        provideMockStore({
          initialState: {
            auth: { status: 'anonymous', user: null, pending: false, error: null },
            settings: { theme: 'dark' },
          },
        }),
      ],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/primera');

    page.scrollTop = 514;
    await router.navigateByUrl('/primera?filtro=1');
    expect(page.scrollTop).toBe(514);

    await router.navigateByUrl('/segunda');
    await fixture.whenStable();
    expect(page.scrollTop).toBe(0);
  });
});
