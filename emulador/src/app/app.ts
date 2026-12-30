import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { isActive, Router, RouterLink, RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { NAV_SECTIONS } from './nav-sections';
import { selectTheme } from './state/selectors';
import { authFeature } from './state/auth/auth.reducer';
import { AuthActions } from './state/auth/auth.actions';

type NavPanel = 'sections' | 'account';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private store = inject(Store);
  private destroyRef = inject(DestroyRef);
  private router = inject(Router);
  private sectionsButton = viewChild<ElementRef<HTMLButtonElement>>('sectionsButton');
  private accountButton = viewChild<ElementRef<HTMLButtonElement>>('accountButton');

  user = this.store.selectSignal(authFeature.selectUser);
  status = this.store.selectSignal(authFeature.selectStatus);

  readonly sections = NAV_SECTIONS;
  /** One panel at a time. `sections` only shows as a panel in the compact bar (see app.css). */
  openPanel = signal<NavPanel | null>(null);

  private sectionStates = NAV_SECTIONS.map((section) => ({
    section,
    active: isActive(
      section.path,
      this.router,
      section.exact ? { paths: 'exact', queryParams: 'exact' } : {},
    ),
  }));
  /** `null` on pages outside the bar (login, journal) and until the first navigation ends. */
  currentSection = computed(() =>
    this.router.lastSuccessfulNavigation()
      ? (this.sectionStates.find((state) => state.active())?.section ?? null)
      : null,
  );
  currentLabel = computed(() => this.currentSection()?.label ?? 'Menú');

  constructor() {
    // applies the theme as an attribute on <html> to activate the CSS tokens
    this.store
      .select(selectTheme)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((theme) => {
        document.documentElement.setAttribute('data-theme', theme);
      });
  }

  /** On phones the whole document scrolls (app.css): a page must not open where the last was left. */
  scrollToTop(): void {
    document.documentElement.scrollTop = 0;
  }

  togglePanel(panel: NavPanel): void {
    this.openPanel.update((open) => (open === panel ? null : panel));
  }

  logout(): void {
    this.openPanel.set(null);
    this.store.dispatch(AuthActions.logout());
  }

  /** Closing hides whatever had focus inside the panel, so focus goes back to its button. */
  @HostListener('document:keydown.escape')
  closePanel(): void {
    const panel = this.openPanel();
    if (!panel) return;
    this.openPanel.set(null);
    const button = panel === 'sections' ? this.sectionsButton() : this.accountButton();
    button?.nativeElement.focus();
  }

  // `pointerdown`, not `mousedown`: iOS Safari sends no mouse events for a tap on plain content.
  @HostListener('document:pointerdown', ['$event'])
  closePanelOutside(event: Event): void {
    if (!this.openPanel()) return;
    const target = event.target;
    if (target instanceof Element && target.closest('.sections, .sections-btn, .user-menu')) return;
    this.openPanel.set(null);
  }
}
