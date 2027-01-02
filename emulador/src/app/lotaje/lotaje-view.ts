/**
 * RFC-020 Lotaje view. Framework-free: this module and its siblings under
 * `emulador/src/app/lotaje` import nothing from Angular, NgRx, the app's NgRx
 * state tree, its shared UI component library, or the chart engine (RFC §7.1
 * item 6, grep-checked in task reports). May import `@humerez-sebas/sizing-kernel` — the
 * Shared Kernel exists for exactly this.
 *
 * `mount(doc, win, initialState?)` / `unmount()` take their document and window
 * as EXPLICIT arguments and never reference the bare globals
 * `document`/`window`. This is not a style preference: Task D-6 mounts this
 * same view into a Document Picture-in-Picture window, a different realm
 * (`win.navigator !== window.navigator`, measured in the S-1 spike), and a
 * single global reference is what would break that. An OMITTED third
 * argument loads persisted context from the mounted `win` (Task C-2,
 * `./persistence`); an explicit third argument — including an explicit
 * `undefined` — bypasses storage entirely and is arity-detected, never
 * value-detected.
 *
 * Builds the three zones of product design §3 and the method-state switch of
 * §4.1/P4 (distance ⇄ prices; switching CONVERTS, never resets), inside the
 * header + summary + result composition the owner's polish brief made the
 * visual authority. The host stylesheet supplies every surface, the
 * page-vs-companion responsive arrangement, and the focus/hover states. D-5
 * owns the root-scoped focus and keyboard listeners here. C-2 owns the one
 * centralized post-transition persistence side effect (`transitionState`,
 * below). The «Abrir mini calculadora» trigger hands off to
 * `./companion-window`, which MOVES this same mounted view into a companion
 * realm and back — there is exactly one active mount module-wide (see
 * `mount`/`unmount` below), so opening the companion is a relocation, never a
 * second copy. `./companion-window` itself imports nothing from Angular/NgRx/
 * `state/*`/`components/*`/`domain/chart/*` either. D-7 adds companion-only
 * `Alt+M`/`Alt+S` shortcuts as one more branch of the same root keydown
 * handler (`onRootKeyDown`), gated on `isCompanionDocument` — the page host
 * stays exactly as inert to them as before.
 *
 * The one thing this module reads about its own host is
 * `data-lotaje-companion` on the mounted document's root element — the
 * attribute `./companion-window` already stamps on the companion document
 * before calling `mount()`. It is read ONCE per `mount()` into a `companion`
 * boolean threaded explicitly through the builders, and it decides what the
 * window is (RFC-022 D.22.8 amendment of 2026-12-05, proposal C):
 *
 *   - the header: «Abrir mini calculadora» (page) or the asset as TEXT plus the
 *     risk-settings and close pair (companion — the asset is chosen on the page, or here on a phone);
 *   - the question: the page offers Distancia/Precios, the companion only the
 *     distance field (a carried Precios state is converted on mount, through the
 *     same `switchMethod` + `transitionState` path, and persisted once);
 *   - the answer: the page has its lede and note, the companion one copy row per
 *     enabled account — also with a single account;
 *   - the account/risk controls. The page lays them out in its summary row; the
 *     companion shows ONLY risk, in a panel that replaces the question and the
 *     answer while open. The size of each account is carried and used there, but
 *     only the page edits it. Editing a risk writes the same state through the
 *     same choke points, so the values travel back to the page.
 *
 * RFC-022 (multi-account): a second module-level state, `currentAccounts`
 * (`./accounts-model`), sits beside `currentState` with its own choke point
 * (`transitionAccounts`) and its own persisted key (`./accounts-persistence`).
 * Account 1 IS `currentState` (D.22.1): its size/risk inputs are the same
 * `#lotaje-balance` / `#lotaje-risk` elements in every mode, reparented into
 * its account row when there are several accounts. `./accounts-view` builds the
 * accounts section and the multi-row answer; this file decides when to rebuild
 * (discrete actions that change the section's structure) and when to sync in
 * place (everything typed).
 *
 * Still no second mount, no second state, no host-injected configuration.
 */
import { GENERATED_ASSETS, resolveAsset } from '@humerez-sebas/sizing-kernel';
import {
  INITIAL_ACCOUNTS,
  PRIMARY_ACCOUNT_ID,
  addAccount,
  chooseBroker,
  deriveAccounts,
  isMultiAccount,
  extraSizing,
  nameForBroker,
  primarySizing,
  removeExtraAccount,
  removePrimaryAccount,
  setPrimaryEnabled,
  setPrimaryName,
  setPrimaryRiskUnit,
  setPrimaryRiskUsdText,
  setRiskMode,
  updateExtraAccount,
  type AccountRow,
  type AccountsState,
  type MultiAccountDerived,
  type RiskMode,
} from './accounts-model';
import { loadLotajeAccounts, saveLotajeAccounts } from './accounts-persistence';
import {
  fitAccountsSheet,
  renderAccountsSheet,
  syncAccountsSheet,
  syncAccountsSheetOpen,
  syncSheetAccount,
  type AccountsSheetCallbacks,
} from './accounts-sheet-view';
import {
  QUICK_EDIT_SURFACE,
  accountsStructureKey,
  buildBrokerField,
  buildMultiAnswerBody,
  buildRiskUnitControl,
  buildRiskUnitSwitch,
  commonRiskText,
  isAccountNumericInput,
  patchAnswerBody,
  renderAccountsSection,
  companionCountText,
  syncAccountsEditorOpen,
  syncAccountsSection,
  syncBrokerSelect,
  syncRiskUnitControl,
  RISK_UNIT_LABEL,
  type AccountsSectionInput,
  type AccountsSectionRefs,
  type PrimaryFields,
  type RiskUnitControl,
} from './accounts-view';
import { assetDisplay } from './asset-catalog';
import type { CalculatorBrokerId } from './brokers';
import { openCompanionWindow } from './companion-window';
import {
  deriveLots,
  switchMethod,
  INITIAL_STATE,
  type LotajeDerived,
  type LotajeState,
  type Method,
  type RiskUnit,
} from './sizing-view-model';
import { DASH, formatLots, formatMoney } from './format';
import { parseDecimal } from './parse-decimal';
import { loadLotajeContext, saveLotajeContext } from './persistence';
import {
  applyQuickEdit,
  canSaveQuickEdit,
  startQuickEdit,
  stepRisk,
  updateDraft,
  withRiskText,
  type QuickEdit,
  type QuickEditKind,
} from './quick-edit-model';
import {
  buildQuickEditor,
  syncQuickEditor,
  type QuickEditCallbacks,
  type QuickEditInput,
  type QuickEditorRefs,
} from './quick-edit-view';

/**
 * The Angular host (`pages/calculadora/calculadora-page.component.ts`)
 * creates a container element with this id in its own template. If `mount()`
 * doesn't find one in the given document, it creates one on `doc.body` — a
 * deliberate fallback so a bare companion document (Task D-6, which starts
 * with nothing but an empty body) can call `mount(doc, win, initialState?)`
 * without first having to know about this id.
 */
export const LOTAJE_MOUNT_ID = 'lotaje-mount';

// ---- module-level mount state -------------------------------------------
// A SINGLE active mount at a time is a deliberate simplification, not an
// oversight: RFC-020 Q2 (dev-log §6.2/§1.2) established that the page and the
// companion window are never open at once. `mount()` is idempotent (it always
// tears down any previous mount first) specifically so repeated mount/unmount
// cycles across many test fixtures under the suite's isolate:false runner
// (docs/engineering/testing.md) can never leak state between specs.
let currentState: LotajeState = INITIAL_STATE;
let currentAccounts: AccountsState = INITIAL_ACCOUNTS;
let currentDoc: Document | null = null;
let currentWindow: Window | null = null;
let currentRoot: HTMLElement | null = null;
let refs: Refs | null = null;
let mountGeneration = 0;
let copyAttemptGeneration = 0;
let activeFeedbackTimer: { window: Window; id: number } | null = null;
let assetMenuOpen = false;
let assetDismissHandler: ((event: Event) => void) | null = null;
let riskSettingsOpen = false;
/**
 * RFC-022 D.22.4 amendment — the page's account editor. False at every mount
 * (never persisted), reset when the view returns to a single account, set by
 * the toggle and, without being asked, by adding an account. The companion
 * never reads it: its accounts live in the risk-settings disclosure.
 */
let accountsEditorOpen = false;
/** RFC-024 D.24.12, phone only: the account unfolded in the editor's dialog. */
let sheetAccountId: string | null = null;
let riskSettingsDismissHandler: ((event: Event) => void) | null = null;
/**
 * The quick edit in progress (`./quick-edit-model`): a draft beside the state, never part of it.
 * `render` derives everything it shows from the state WITH the draft; only «Listo» / Enter writes.
 * `structureKey` is the accounts' structure it was opened on: a different one (an account added,
 * removed or promoted, the risk mode switched) drops the edit instead of guessing whose it is.
 */
let quickEdit: { readonly edit: QuickEdit; readonly structureKey: string } | null = null;
let quickEditor: QuickEditorRefs | null = null;
let quickEditDismissHandler: ((event: Event) => void) | null = null;
/**
 * `isCompanionDocument(doc)` resolved once by `mount()`. Zone 3 is rebuilt on
 * every `render()` and needs the same answer the builders got, so it is held
 * here rather than re-read from the DOM per render — one read, one decision,
 * no way for the two to disagree mid-mount.
 */
let companionHost = false;

const COPY_FEEDBACK_DURATION_MS = 1200;
const COPY_FAILURE = 'No se pudo copiar — selecciona y copia';
const RESULT_NOTE = 'Valor aproximado. Verifica siempre antes de operar.';
const RESULT_HINT = 'Con los parámetros actuales, puedes operar el siguiente tamaño.';
/** Companion only: it says where the asset is chosen, the page or (on a phone) its own header. */
const COMPANION_NO_ASSET_NOTICE = 'Elige el activo en la página.';
const COMPANION_PICK_ASSET_NOTICE = 'Elige un activo arriba.';
/** The companion's empty-stop state (F6-5): says what to type, not the page's «entrada» message. */
const COMPANION_NO_STOP_NOTICE = 'Escribe la distancia del stop para ver el lote de cada cuenta.';
const COMPANION_NO_ASSET_LABEL = 'Sin activo';

const SVG_NS = 'http://www.w3.org/2000/svg';

type ZoneQuestionFields =
  | { method: 'distance'; input: HTMLInputElement; unit: HTMLElement }
  | { method: 'prices'; entry: HTMLInputElement; sl: HTMLInputElement };

interface Refs {
  header: HTMLElement;
  // Zone 1 — structure never changes; fields are synced in place. The selector
  // (trigger, menu, options) exists on the page and in the mini on a phone; the
  // companion of a computer shows the asset as text (`buildHeaderAsset`).
  assetTrigger: HTMLButtonElement | null;
  assetMenu: HTMLElement | null;
  assetOptions: readonly HTMLButtonElement[];
  symbolValue: HTMLElement;
  symbolMark: HTMLElement;
  symbolBadge: HTMLElement;
  /** RFC-024 O3, companion only (`null` on the page): the header's «N de M activas». */
  headerCount: HTMLElement | null;
  balanceInput: HTMLInputElement;
  riskPctInput: HTMLInputElement;
  riskUsd: HTMLElement;
  /** The three risk cells plus account 1's field wrappers (RFC-022 reparents them). */
  riskFields: RiskFields;
  /** RFC-022 — host element of the accounts section; its CONTENT is rebuilt, never the element. */
  accountsRoot: HTMLElement;
  accounts: AccountsSectionRefs;
  /** `accountsSectionKey` the current section was built for. */
  accountsKey: string;
  /**
   * Companion-only (`null` on the page): the risk button in the header and the panel it
   * controls. With one risk for every account there is no panel: the button shows the value
   * (`commonRiskValue`) and opens the bottom panel of the quick edit instead.
   */
  riskSettingsTrigger: HTMLButtonElement | null;
  riskSettingsPanel: HTMLElement | null;
  commonRiskValue: HTMLElement | null;
  // Zone 2 — rebuilt only when the method actually changes.
  questionZone: HTMLElement;
  questionFieldsContainer: HTMLElement;
  questionFields: ZoneQuestionFields;
  /** `null` in the companion, which has no method toggle. */
  methodOptions: Readonly<Record<Method, HTMLInputElement>> | null;
  // Zone 3 — no input lives here; render invalidates its async copy lifecycle before rebuilding.
  answerZone: HTMLElement;
  answerContainer: HTMLElement;
  /** The `.lotaje-result` card: the page marks it `--multi` while several accounts answer. */
  result: HTMLElement;
}

/** Retrieves the active realm used by clipboard and feedback timers, and by D-6's companion adapter. */
export function getMountedWindow(): Window | null {
  return currentWindow;
}

/**
 * Retrieves the live in-memory state of the current mount. D-6's companion
 * adapter reads this immediately before each leg of the host↔companion move
 * — the ONLY narrow accessor this task adds — because `mount()` calls
 * `unmount()` first, which resets `currentState` to `INITIAL_STATE`; reading
 * it here, before that reset, is what carries a typed-but-unpersisted
 * distance/entry/SL across the move (S-1 spike report §4.2). Never mutated
 * by the caller: `LotajeState` fields are all primitives and every write
 * path here (`transitionState`) already replaces the object rather than
 * mutating it in place.
 */
export function getMountedState(): LotajeState {
  return currentState;
}

/**
 * RFC-022: the accounts counterpart of `getMountedState`. The companion adapter
 * reads it next to the state, before `mount()` resets both, so typed-but-
 * unsaved extra balances travel with the view (T4 wires the call sites).
 */
export function getMountedAccounts(): AccountsState {
  return currentAccounts;
}

// ---- icons -----------------------------------------------------------------
/**
 * Inline SVG built through `doc.createElementNS`, never innerHTML and never an
 * Angular template: this module has no framework and no asset pipeline of its
 * own, and the companion realm receives only the stylesheets the adapter
 * copies — an `<img src>` or an icon-font would be a second thing to keep
 * alive across two documents. Every icon is decorative: its meaning is always
 * carried by adjacent text or by the control's accessible name, so all of them
 * are `aria-hidden`.
 */
interface IconShape {
  readonly tag: 'path' | 'circle' | 'line' | 'rect';
  readonly attrs: Readonly<Record<string, string>>;
}

type IconName =
  | 'calculator'
  | 'popout'
  | 'close'
  | 'chevron'
  | 'check'
  | 'copy'
  | 'minus'
  | 'pencil'
  | 'plus'
  | 'sliders'
  | 'target'
  | 'trash'
  | 'points'
  | 'prices';

const ICONS: Readonly<Record<IconName, readonly IconShape[]>> = {
  calculator: [
    { tag: 'rect', attrs: { x: '3', y: '3', width: '18', height: '18', rx: '2.5' } },
    { tag: 'line', attrs: { x1: '3', y1: '9', x2: '21', y2: '9' } },
    { tag: 'line', attrs: { x1: '9', y1: '9', x2: '9', y2: '21' } },
    { tag: 'line', attrs: { x1: '15', y1: '9', x2: '15', y2: '21' } },
    { tag: 'line', attrs: { x1: '3', y1: '15', x2: '21', y2: '15' } },
  ],
  popout: [
    { tag: 'path', attrs: { d: 'M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4' } },
    { tag: 'path', attrs: { d: 'M14 4h6v6' } },
    { tag: 'line', attrs: { x1: '20', y1: '4', x2: '11', y2: '13' } },
  ],
  close: [
    { tag: 'line', attrs: { x1: '6', y1: '6', x2: '18', y2: '18' } },
    { tag: 'line', attrs: { x1: '18', y1: '6', x2: '6', y2: '18' } },
  ],
  chevron: [{ tag: 'path', attrs: { d: 'M6 9.5 12 15.5 18 9.5' } }],
  check: [{ tag: 'path', attrs: { d: 'M4.5 12.5 9.5 17.5 19.5 7' } }],
  minus: [{ tag: 'path', attrs: { d: 'M5 12h14' } }],
  plus: [
    { tag: 'path', attrs: { d: 'M5 12h14' } },
    { tag: 'path', attrs: { d: 'M12 5v14' } },
  ],
  // «pencil», «sliders-horizontal» and «trash-2» are Lucide's (ISC), copied as paths like every icon here.
  pencil: [
    {
      tag: 'path',
      attrs: {
        d: 'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z',
      },
    },
    { tag: 'path', attrs: { d: 'm15 5 4 4' } },
  ],
  sliders: [
    {
      tag: 'path',
      attrs: {
        d: 'M10 5H3M12 19H3M14 3v4M16 17v4M21 12h-9M21 19h-5M21 5h-7M8 10v4M8 12H3',
      },
    },
  ],
  copy: [
    { tag: 'rect', attrs: { x: '9', y: '9', width: '11', height: '11', rx: '2' } },
    {
      tag: 'path',
      attrs: {
        d: 'M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5',
      },
    },
  ],
  trash: [
    { tag: 'path', attrs: { d: 'M3 6h18' } },
    { tag: 'path', attrs: { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6' } },
    { tag: 'path', attrs: { d: 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' } },
    { tag: 'path', attrs: { d: 'M10 11v6' } },
    { tag: 'path', attrs: { d: 'M14 11v6' } },
  ],
  target: [
    { tag: 'circle', attrs: { cx: '12', cy: '12', r: '8.5' } },
    { tag: 'circle', attrs: { cx: '12', cy: '12', r: '4' } },
    { tag: 'path', attrs: { d: 'M12 11.9h.01' } },
  ],
  points: [{ tag: 'path', attrs: { d: 'M3 12h3.5L9 5l4 14 2.5-7H21' } }],
  prices: [
    { tag: 'line', attrs: { x1: '12', y1: '3', x2: '12', y2: '21' } },
    {
      tag: 'path',
      attrs: {
        d: 'M16.5 7.2C16.5 5.4 14.5 4 12 4S7.5 5.4 7.5 7.2s2 2.7 4.5 3.4 4.5 1.6 4.5 3.4-2 3.2-4.5 3.2-4.5-1.4-4.5-3.2',
      },
    },
  ],
};

function buildIcon(doc: Document, name: IconName, className: string): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const shape of ICONS[name]) {
    const node = doc.createElementNS(SVG_NS, shape.tag);
    for (const [attr, value] of Object.entries(shape.attrs)) node.setAttribute(attr, value);
    svg.appendChild(node);
  }
  return svg;
}

/** The square identity mark beside a ticker: two glyphs of text, tinted per instrument. */
function buildAssetMark(doc: Document, symbol: string): HTMLElement {
  const mark = doc.createElement('span');
  mark.className = 'lotaje-asset-mark';
  mark.setAttribute('aria-hidden', 'true');
  syncAssetMark(mark, symbol);
  return mark;
}

function syncAssetMark(mark: HTMLElement, symbol: string): void {
  const display = assetDisplay(symbol);
  mark.textContent = symbol === '' ? '—' : display.mark;
  mark.dataset['tone'] = symbol === '' ? 'muted' : display.tone;
}

function buildLabel(doc: Document, text: string, htmlFor?: string): HTMLElement {
  const label = doc.createElement(htmlFor === undefined ? 'span' : 'label');
  label.className = 'lotaje-label';
  label.textContent = text;
  if (htmlFor !== undefined) (label as HTMLLabelElement).htmlFor = htmlFor;
  return label;
}

// ---- value sync (never clobber a field mid-edit) -------------------------
/**
 * Mirrors Angular's own property-binding no-op (the v1 page's F1 fix relied
 * on it): only writes `.value` when it actually differs from the desired
 * text. The field the user is CURRENTLY typing into always already holds
 * exactly this text (the event handler copied `input.value` into state
 * moments earlier), so this never disturbs focus or caret position.
 */
function syncValue(input: HTMLInputElement, text: string): void {
  if (input.value !== text) input.value = text;
}

// ---- event handlers (stable module-level identities over live mount state) ----
/**
 * The single choke point for every `LotajeState` change (Task C-2): assign,
 * render, then persist only if an actual CONTEXT field (balance/risk/symbol/
 * method) changed. Typing distance/entry/SL, stepping, Escape, and every
 * D-3/D-4/D-5 UI action never produce a context diff here, so they never
 * write. A write failure never rolls back this already-rendered state —
 * `saveLotajeContext` is best-effort (`./persistence`).
 */
function transitionState(next: LotajeState): void {
  const previous = currentState;
  currentState = next;
  render();
  if (hasContextChange(previous, currentState) && currentWindow) {
    saveLotajeContext(currentWindow, currentState);
  }
}

/** The persisted CONTEXT fields (balance/risk/symbol/method) — see `transitionState`. */
function hasContextChange(previous: LotajeState, next: LotajeState): boolean {
  return (
    previous.balanceText !== next.balanceText ||
    previous.riskPctText !== next.riskPctText ||
    previous.symbolText !== next.symbolText ||
    previous.method !== next.method
  );
}

function setState(patch: Partial<LotajeState>): void {
  transitionState({ ...currentState, ...patch });
}

/**
 * RFC-022 — the single choke point for every `AccountsState` change, the twin
 * of `transitionState`: assign, render, then persist only when the reference
 * actually changed (every model operation returns the SAME reference for a
 * no-op). Best-effort like the context save; a failure never rolls back.
 */
function transitionAccounts(next: AccountsState): void {
  const previous = currentAccounts;
  currentAccounts = next;
  render();
  if (next !== previous && currentWindow) {
    saveLotajeAccounts(currentWindow, next);
  }
}

/**
 * The one operation that changes both sides at once — removing account 1
 * promotes an extra into `LotajeState` (D.22.1). One assignment pair, ONE
 * render, then each changed side persists.
 */
function transitionBoth(nextState: LotajeState, nextAccounts: AccountsState): void {
  const previousState = currentState;
  const previousAccounts = currentAccounts;
  currentState = nextState;
  currentAccounts = nextAccounts;
  render();
  if (!currentWindow) return;
  if (hasContextChange(previousState, currentState)) saveLotajeContext(currentWindow, currentState);
  if (nextAccounts !== previousAccounts) saveLotajeAccounts(currentWindow, nextAccounts);
}

function onBalanceInput(e: Event): void {
  setState({ balanceText: (e.target as HTMLInputElement).value });
}
/**
 * Account 1's risk input writes ONLY the text of its selected unit (RFC-023
 * D.23.2): the % text lives in `LotajeState`, the $ text beside the broker in
 * `AccountsState`. The other text is never touched, so switching unit loses nothing.
 */
function onRiskPctInput(e: Event): void {
  const value = (e.target as HTMLInputElement).value;
  if (primarySizing(currentAccounts).riskUnit === 'usd') {
    transitionAccounts(setPrimaryRiskUsdText(currentAccounts, value));
  } else {
    setState({ riskPctText: value });
  }
}
function onPrimaryBroker(broker: CalculatorBrokerId | null): void {
  transitionAccounts(chooseBroker(currentAccounts, PRIMARY_ACCOUNT_ID, broker));
}
function onPrimaryRiskUnit(unit: RiskUnit): void {
  transitionAccounts(setPrimaryRiskUnit(currentAccounts, unit));
}

// ---- asset selector (F21-3: a curated listbox, never free text) ------------
/**
 * F21-3: the free-text «Otro símbolo» field is gone. It could name an
 * instrument the registry has no specification for, and the tool then sized it
 * from a name-shape guess — an unfinished behaviour with no way to finish it
 * honestly (the calculation specs come from MT5, not from a text box). The
 * picker now offers exactly the instruments the application owns specs for.
 * The heuristic badge below survives on purpose: a context persisted by an
 * older build can still carry a symbol outside the catalogue, and when it does
 * the provenance must still be declared rather than silently dropped.
 */
function setAssetMenuOpen(open: boolean): void {
  assetMenuOpen = open;
  if (refs?.assetTrigger && refs.assetMenu) {
    refs.assetTrigger.setAttribute('aria-expanded', String(open));
    refs.assetMenu.hidden = !open;
  }
  syncAssetDismissListener();
}

/**
 * Dismissal on an outside press, shared by the asset menu and the companion's
 * risk settings. A capture-phase `pointerdown` on the mounted
 * DOCUMENT — not a `focusout` on the wrapper — because a press on
 * non-focusable page area produces no focus event at all, and because this is
 * deterministic: `.click()` never synthesises `pointerdown`, so the unit suite
 * exercises the keyboard/selection paths without this listener firing
 * incidentally. Registered only while its surface is open, removed the moment
 * it closes, and again on `unmount()` before the realm reference is dropped.
 *
 * `isInside` is a question, not elements: they are rebuilt by every fresh
 * `mount()`, and resolving them at EVENT time keeps this handler's shape
 * identical to every other handler in this file (stable module-level identity
 * over live mount state).
 */
function addOutsidePressHandler(
  isInside: (target: Element) => boolean,
  onOutsidePress: () => void,
): (event: Event) => void {
  const handler = (event: Event): void => {
    const target = event.target as Element | null;
    if (target && typeof target.closest === 'function' && isInside(target)) return;
    onOutsidePress();
  };
  currentDoc?.addEventListener('pointerdown', handler, true);
  return handler;
}

function syncAssetDismissListener(): void {
  if (assetMenuOpen && currentDoc && !assetDismissHandler) {
    assetDismissHandler = addOutsidePressHandler(
      (target) => refs?.assetMenu?.parentElement?.contains(target) === true,
      () => setAssetMenuOpen(false),
    );
    return;
  }
  if (!assetMenuOpen) removeAssetDismissListener();
}

function removeAssetDismissListener(): void {
  if (!assetDismissHandler) return;
  currentDoc?.removeEventListener('pointerdown', assetDismissHandler, true);
  assetDismissHandler = null;
}

function focusAssetOption(index: number): void {
  const options = refs?.assetOptions;
  if (!options || options.length === 0) return;
  const wrapped = ((index % options.length) + options.length) % options.length;
  options[wrapped].focus();
}

function activeAssetOptionIndex(): number {
  const options = refs?.assetOptions ?? [];
  const selected = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');
  return selected === -1 ? 0 : selected;
}

function openAssetMenu(index = activeAssetOptionIndex()): void {
  setAssetMenuOpen(true);
  focusAssetOption(index);
}

function closeAssetMenu(returnFocus: boolean): void {
  if (!assetMenuOpen) return;
  setAssetMenuOpen(false);
  if (returnFocus) refs?.assetTrigger?.focus();
}

function onAssetTriggerClick(): void {
  if (assetMenuOpen) closeAssetMenu(false);
  else openAssetMenu();
}

function onAssetOptionClick(symbol: string): void {
  if (!Object.prototype.hasOwnProperty.call(GENERATED_ASSETS, symbol)) return;
  setState({ symbolText: symbol });
  closeAssetMenu(true);
}

/**
 * One keydown listener on the wrapper that holds both the trigger and the
 * menu, so trigger-opens-menu and menu-navigation share a single handler and a
 * single removal. `Escape` stops propagating: the root handler (D-5) reads a
 * bare `Escape` as "clear the stop field", which must not also happen when the
 * key's only job was dismissing this menu.
 */
function onAssetSelectKeyDown(event: KeyboardEvent): void {
  if (!refs?.assetTrigger || event.altKey || event.ctrlKey || event.metaKey) return;
  const onTrigger = event.target === refs.assetTrigger;

  if (event.key === 'Escape') {
    if (!assetMenuOpen) return;
    event.preventDefault();
    event.stopPropagation();
    closeAssetMenu(true);
    return;
  }

  if (event.key === 'Tab') {
    closeAssetMenu(false);
    return;
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!assetMenuOpen) {
      openAssetMenu();
      return;
    }
    if (onTrigger) {
      focusAssetOption(event.key === 'ArrowDown' ? 0 : refs.assetOptions.length - 1);
      return;
    }
    const current = refs.assetOptions.indexOf(event.target as HTMLButtonElement);
    if (current === -1) return;
    focusAssetOption(current + (event.key === 'ArrowDown' ? 1 : -1));
    return;
  }

  if ((event.key === 'Home' || event.key === 'End') && assetMenuOpen && !onTrigger) {
    event.preventDefault();
    focusAssetOption(event.key === 'Home' ? 0 : refs.assetOptions.length - 1);
  }
}

// ---- companion risk settings (risk only, in place of the question and answer) ----
/**
 * The companion's composition is the asset, the stop and one copy row per
 * account; at 320x340 there is no room for anything else, and everything that
 * changes rarely (sizes, which accounts count, the risk mode) is the page's.
 * The one thing worth changing mid-session is the risk, so the ⚙ button opens a
 * panel — INSIDE the window, in place of the question and the answer while it is
 * open, so it can neither overflow the window nor grow the document.
 *
 * Account 1's % is the very same `#lotaje-risk` element and listener the page
 * uses (reparented by `./accounts-view`), so editing here is an ordinary state
 * transition: it re-derives every row and persists through the same choke
 * points. Opening and closing the panel changes no state and never writes.
 */
function setRiskSettingsOpen(open: boolean): void {
  riskSettingsOpen = open;
  if (refs?.riskSettingsTrigger && refs.riskSettingsPanel) {
    refs.riskSettingsTrigger.setAttribute('aria-expanded', String(open));
    refs.riskSettingsPanel.hidden = !open;
    refs.questionZone.hidden = open;
    refs.answerZone.hidden = open;
  }
  syncRiskSettingsDismissListener();
  fitMiniToVisibleArea();
}

function syncRiskSettingsDismissListener(): void {
  if (riskSettingsOpen && currentDoc && !riskSettingsDismissHandler) {
    riskSettingsDismissHandler = addOutsidePressHandler(
      // The trigger is part of the surface it controls: pressing it is a toggle,
      // never an outside press followed by a second, re-opening click.
      (target) =>
        [refs?.riskSettingsPanel, refs?.riskSettingsTrigger].some((el) => el?.contains(target)),
      () => setRiskSettingsOpen(false),
    );
    return;
  }
  if (!riskSettingsOpen) removeRiskSettingsDismissListener();
}

function removeRiskSettingsDismissListener(): void {
  if (!riskSettingsDismissHandler) return;
  currentDoc?.removeEventListener('pointerdown', riskSettingsDismissHandler, true);
  riskSettingsDismissHandler = null;
}

/**
 * Closes the disclosure and returns focus to the trigger that opened it — the
 * same contract `closeAssetMenu` already honours, and what keeps `Escape` and
 * the outside-press path from stranding focus on a node that just became
 * unreachable (`hidden` removes its contents from the tab order).
 */
function closeRiskSettings(returnFocus: boolean): void {
  if (!riskSettingsOpen) return;
  setRiskSettingsOpen(false);
  if (returnFocus) refs?.riskSettingsTrigger?.focus();
}

function onRiskSettingsTriggerClick(): void {
  // One risk for every account: a single value, changed in the bottom panel.
  if (!refs?.riskSettingsPanel) {
    toggleQuickEdit('common', PRIMARY_ACCOUNT_ID);
    return;
  }
  if (riskSettingsOpen) {
    closeRiskSettings(false);
    return;
  }
  setRiskSettingsOpen(true);
  // The first risk input in the panel: the shared/single one, or the first
  // enabled account's own.
  refs?.riskSettingsPanel?.querySelector<HTMLInputElement>('input')?.focus();
}

function onDistanceInput(e: Event): void {
  setState({ distanceText: (e.target as HTMLInputElement).value });
}
function onEntryInput(e: Event): void {
  setState({ entryText: (e.target as HTMLInputElement).value });
}
function onSlInput(e: Event): void {
  setState({ slText: (e.target as HTMLInputElement).value });
}

/**
 * The segmented control picks a method rather than flipping one; choosing the
 * already-active mode is a no-op, so P4's "switching CONVERTS, never resets"
 * still runs exactly once per real change.
 */
function onMethodOptionClick(method: Method): void {
  if (currentState.method === method) return;
  transitionState(switchMethod(currentState));
}

// ---- accounts (RFC-022) -----------------------------------------------------
/**
 * Handlers read live module state at event time, like every other handler in
 * this file. Account 1 (`PRIMARY_ACCOUNT_ID`) routes to `LotajeState`'s own
 * fields or to the primary-only model operations; its size/risk INPUTS are the
 * original elements with their original `input` listeners, so only name,
 * include and remove arrive here for it.
 */
function onAddAccountClick(): void {
  const next = addAccount(currentAccounts, currentState.riskPctText);
  if (next === currentAccounts) return;
  // Adding is the one thing that opens the editor unasked (D.22.4 amendment):
  // the new row's size is missing and must be reachable.
  accountsEditorOpen = true;
  sheetAccountId = next.extras[next.extras.length - 1].id;
  transitionAccounts(next);
  if (refs?.accounts.sheet) {
    // On a phone the broker comes first (it names the account), and the keyboard stays down.
    const line = refs.accounts.sheet.lines.at(-1);
    line?.trigger.focus();
    line?.item.scrollIntoView?.({ block: 'nearest' });
    return;
  }
  // The size is the one thing a new account is missing.
  refs?.accounts.rows[refs.accounts.rows.length - 1]?.balanceInput.focus();
}

function onRiskModeSelect(mode: RiskMode): void {
  if (currentAccounts.riskMode === mode) return;
  if (companionHost) {
    switchCompanionRiskMode(mode);
    return;
  }
  transitionAccounts(setRiskMode(currentAccounts, mode));
  // The structure was rebuilt: the control the user just used is a new element.
  refs?.accounts.modeOptions?.[mode].focus();
}

/**
 * RFC-024 D.24.13. The mini edits each mode in a surface of its own (the bottom panel for the common
 * risk, the settings for every account's), so switching closes one and opens the other, with the
 * focus on the option just pressed. The same model operation as the page: each mode keeps its
 * values, so switching back restores every lot. An unsaved common risk is dropped, as on any exit
 * that is not «Listo».
 */
function switchCompanionRiskMode(mode: RiskMode): void {
  dropQuickEditor();
  // Before the transition: it replaces the trigger and the panel this one still points at.
  setRiskSettingsOpen(false);
  transitionAccounts(setRiskMode(currentAccounts, mode));
  if (mode === 'shared') toggleQuickEdit('common', PRIMARY_ACCOUNT_ID);
  else setRiskSettingsOpen(true);
  (quickEditor?.modeButtons ?? refs?.accounts.risk?.modeButtons)?.[mode].focus();
}

function onAccountToggle(id: string, enabled: boolean): void {
  transitionAccounts(
    id === PRIMARY_ACCOUNT_ID
      ? setPrimaryEnabled(currentAccounts, enabled)
      : updateExtraAccount(currentAccounts, id, { enabled }),
  );
}

/**
 * RFC-024: the master checkbox. Every account goes through the same model operation as its
 * own checkbox, folded into ONE transition (one render, one save), so the persisted shape is
 * exactly what toggling each account by hand would leave.
 */
function onAccountsToggleAll(enabled: boolean): void {
  let next = setPrimaryEnabled(currentAccounts, enabled);
  for (const extra of currentAccounts.extras) {
    next = updateExtraAccount(next, extra.id, { enabled });
  }
  if (next !== currentAccounts) transitionAccounts(next);
}

function onAccountName(id: string, name: string): void {
  transitionAccounts(
    id === PRIMARY_ACCOUNT_ID
      ? setPrimaryName(currentAccounts, name)
      : updateExtraAccount(currentAccounts, id, { name }),
  );
}

function onAccountRemove(id: string): void {
  sheetAccountId = null; // the ids shift when account 1 goes: the next one takes its place
  if (id === PRIMARY_ACCOUNT_ID) {
    const removed = removePrimaryAccount(currentState, currentAccounts);
    if (removed.state === currentState && removed.accounts === currentAccounts) return;
    transitionBoth(removed.state, removed.accounts);
  } else {
    const next = removeExtraAccount(currentAccounts, id);
    if (next === currentAccounts) return;
    transitionAccounts(next);
  }
  // The row that held focus is gone: the add control is the stable landing spot.
  // (Removing accounts is the page's job; the companion has no remove control.)
  refs?.accounts.addButton?.focus();
}

function setAccountsEditorOpen(open: boolean): void {
  // The common risk's window hangs from the status line the editor's heading replaces.
  if (quickEdit?.edit.kind === 'common') closeQuickEdit({ save: false, returnFocus: false });
  if (accountsEditorOpen !== open) sheetAccountId = null;
  accountsEditorOpen = open;
  if (!refs || !currentDoc) return;
  // The screen may have changed shape since the section was built (a phone unfolded, a split view).
  if (open && accountsSectionKey(currentDoc, currentAccounts) !== refs.accountsKey) render();
  if (refs.accounts.sheet) {
    syncSheetAccount(refs.accounts, sheetAccountId);
    syncAccountsSheetOpen(refs.accounts, open);
    // Explicit: the dialog may have been rebuilt since it opened, and the browser forgets then.
    if (!open) refs.accounts.bar?.toggle.focus({ preventScroll: true });
  } else {
    syncAccountsEditorOpen(refs.accounts, open);
  }
}

/** One function for the whole module, so `mount` and `unmount` add and remove the same one. */
function onVisibleAreaChange(): void {
  if (refs) fitAccountsSheet(refs.accounts);
  if (quickEditor) placeQuickEditor();
  else fitMiniToVisibleArea();
}

/**
 * The mini on a phone, while a risk is being edited: the keyboard covers the page instead of
 * shrinking it, and sometimes the browser also slides the page up under it. The mini is then
 * exactly the area left in sight, so the bottom panel stands on the keyboard and the list of
 * accounts scrolls above it. Everywhere else it keeps its own height.
 */
function fitMiniToVisibleArea(editing = quickEditor !== null || riskSettingsOpen): void {
  const host = currentRoot?.parentElement;
  const visible = currentDoc?.defaultView?.visualViewport;
  if (!companionHost || !currentDoc || !host || !visible) return;
  // A pinch zoom also shrinks the area in sight, but covers nothing: `scale` undoes it.
  const height = Math.round(visible.height * visible.scale);
  const covered = editing && height < currentDoc.documentElement.clientHeight - 1;
  const { style } = host;
  const before = style.height;
  // Where it stands without the push: never cleared to measure, or the list would lose its scroll.
  const top = host.getBoundingClientRect().top - (parseFloat(style.marginTop) || 0);
  style.marginTop = covered ? `${Math.max(0, Math.round(visible.offsetTop - top))}px` : '';
  style.height = covered ? `${height}px` : '';
  style.overflowY = covered && !quickEditor ? 'auto' : '';
  // Only when the room changed: sliding must not undo the trader's own scrolling.
  if (!covered || style.height === before) return;
  currentDoc.activeElement?.closest('.lotaje-risk-row')?.scrollIntoView?.({ block: 'nearest' });
}

function openSheetAccount(id: string | null): void {
  sheetAccountId = id;
  if (!refs) return;
  syncSheetAccount(refs.accounts, id);
  const opened = refs.accounts.sheet?.lines.find((line) => line.id === id);
  opened?.item.scrollIntoView?.({ block: 'nearest' });
}

const ACCOUNTS_CALLBACKS: AccountsSheetCallbacks = {
  onAdd: onAddAccountClick,
  onEditorToggle: () => setAccountsEditorOpen(!accountsEditorOpen),
  onEditorClose: () => {
    if (accountsEditorOpen) setAccountsEditorOpen(false);
  },
  onAccountOpen: openSheetAccount,
  onModeSelect: onRiskModeSelect,
  onToggle: onAccountToggle,
  onToggleAll: onAccountsToggleAll,
  onName: onAccountName,
  onBalance: (id, balanceText) =>
    transitionAccounts(updateExtraAccount(currentAccounts, id, { balanceText })),
  // RFC-023: an extra's risk input holds the text of its own selected unit.
  onRisk: (id, value) => {
    const extra = currentAccounts.extras.find((e) => e.id === id);
    if (!extra) return;
    transitionAccounts(
      updateExtraAccount(
        currentAccounts,
        id,
        extraSizing(extra).riskUnit === 'usd' ? { riskUsdText: value } : { riskPctText: value },
      ),
    );
  },
  onBroker: (id, broker) => transitionAccounts(chooseBroker(currentAccounts, id, broker)),
  onRiskUnit: (id, riskUnit) =>
    transitionAccounts(updateExtraAccount(currentAccounts, id, { riskUnit })),
  onRemove: onAccountRemove,
  onSettingsDone: () => closeRiskSettings(true),
  onCommonRisk: () => toggleQuickEdit('common', PRIMARY_ACCOUNT_ID),
};

// ---- quick edit (one account, from the answer itself) -------------------------
/**
 * Three shapes, one lifecycle: a window beside the risk icon and a form that unfolds in the row
 * (page), a panel at the bottom of the window (mini). While one is open the calculator shows the
 * draft live and stores nothing; «Listo» / Enter saves it, and «Cancelar», Escape or a press
 * anywhere else drops it.
 */
function toggleQuickEdit(kind: QuickEditKind, accountId: string): void {
  const open = quickEdit?.edit;
  if (open?.kind === kind && open.accountId === accountId) {
    closeQuickEdit({ save: false, returnFocus: true });
    return;
  }
  const edit = startQuickEdit(currentState, currentAccounts, kind, accountId);
  if (!edit || !refs || !currentDoc) return;
  closeRiskSettings(false);
  dropQuickEditor();
  quickEdit = { edit, structureKey: accountsStructureKey(currentAccounts) };
  render();

  const anchor = quickEditAnchor(edit);
  const input = quickEditInput();
  if (!anchor || !input) {
    closeQuickEdit({ save: false, returnFocus: false });
    return;
  }
  quickEditor = buildQuickEditor(currentDoc, input, QUICK_EDIT_CALLBACKS, buildIcon);
  anchor.append(quickEditor.root);
  quickEditDismissHandler = addOutsidePressHandler(
    // The triggers count as inside: pressing one is a toggle or a switch, handled by its click.
    (target) => target.closest(QUICK_EDIT_SURFACE) !== null,
    () => closeQuickEdit({ save: false, returnFocus: false }),
  );
  currentDoc.defaultView?.addEventListener('resize', placeQuickEditor);
  placeQuickEditor();
  focusQuickEditor(quickEditor);
}

/** Where the editor goes: the risk icon's box, the account's row, or the mini's own root. */
function quickEditAnchor(edit: QuickEdit): HTMLElement | null {
  if (companionHost) return currentRoot;
  if (edit.kind === 'common') return refs?.accounts.bar?.riskTool?.root ?? null;
  const row = answerRowOf(edit.accountId);
  return edit.kind === 'account'
    ? row
    : (row?.querySelector<HTMLElement>('.lotaje-edit-risk-tool') ?? null);
}

function quickEditTrigger(edit: QuickEdit): HTMLButtonElement | null {
  if (edit.kind === 'common') {
    return companionHost
      ? (refs?.riskSettingsTrigger ?? null)
      : (refs?.accounts.bar?.riskTool?.trigger ?? null);
  }
  return (
    answerRowOf(edit.accountId)?.querySelector<HTMLButtonElement>(
      `[data-quick-edit=${edit.kind}]`,
    ) ?? null
  );
}

function answerRowOf(accountId: string): HTMLElement | null {
  return (
    Array.from(
      refs?.answerContainer.querySelectorAll<HTMLElement>('.lotaje-answer-row') ?? [],
    ).find((row) => row.getAttribute('data-account-id') === accountId) ?? null
  );
}

/** The state and accounts everything on screen is derived from: the draft applied, when there is one. */
function shownState(): { state: LotajeState; accounts: AccountsState } {
  return quickEdit
    ? applyQuickEdit(currentState, currentAccounts, quickEdit.edit)
    : { state: currentState, accounts: currentAccounts };
}

/**
 * The risk every account shares, as it is on screen: the draft's while it is what is being edited,
 * the saved one while a draft gives a single account its own.
 */
function shownCommonRisk(): string {
  const shown = shownState();
  const { state, accounts } =
    shown.accounts.riskMode === 'shared'
      ? shown
      : { state: currentState, accounts: currentAccounts };
  return commonRiskText(deriveAccounts(state, accounts), state.riskPctText) ?? DASH;
}

function quickEditInput(): QuickEditInput | null {
  if (!quickEdit) return null;
  const { edit } = quickEdit;
  const { state, accounts } = shownState();
  const multi = deriveAccounts(state, accounts);
  const row: AccountRow | undefined = multi.rows.find((r) => r.id === edit.accountId);
  if (!row) return null;
  return {
    edit,
    companion: companionHost,
    row,
    enabledRows: multi.rows.filter((r) => r.enabled),
    commonRisk: currentAccounts.riskMode === 'shared' ? shownCommonRisk() : null,
    assetSymbol: canonicalSymbolOf(state),
  };
}

function setQuickEdit(edit: QuickEdit): void {
  if (!quickEdit || edit === quickEdit.edit) return;
  quickEdit = { ...quickEdit, edit };
  render();
}

/** Every handler reads the live draft, like the rest of this file's handlers read live state. */
function onQuickEdit(change: (edit: QuickEdit) => QuickEdit): void {
  if (quickEdit) setQuickEdit(change(quickEdit.edit));
}

const QUICK_EDIT_CALLBACKS: QuickEditCallbacks = {
  onName: (name) => onQuickEdit((edit) => updateDraft(edit, { name })),
  onBroker: (broker) =>
    onQuickEdit((edit) =>
      updateDraft(edit, {
        broker,
        name: nameForBroker(currentAccounts, edit.accountId, edit.draft.name, broker),
      }),
    ),
  onBalance: (balanceText) => onQuickEdit((edit) => updateDraft(edit, { balanceText })),
  onRisk: (text) => onQuickEdit((edit) => withRiskText(edit, text)),
  onRiskUnit: (riskUnit) => onQuickEdit((edit) => updateDraft(edit, { riskUnit })),
  onRiskStep: (direction) => onQuickEdit((edit) => stepRisk(edit, direction)),
  onModeSelect: onRiskModeSelect,
  onSave: () => closeQuickEdit({ save: true, returnFocus: true }),
  onCancel: () => closeQuickEdit({ save: false, returnFocus: true }),
};

function closeQuickEdit(how: { readonly save: boolean; readonly returnFocus: boolean }): void {
  if (!quickEdit) return;
  const { edit } = quickEdit;
  if (how.save && !canSaveQuickEdit(edit)) return;
  const next = how.save ? shownState() : { state: currentState, accounts: currentAccounts };
  dropQuickEditor();
  // One render, and one save per side that really changed (none for an untouched draft).
  transitionBoth(next.state, next.accounts);
  if (how.returnFocus) quickEditTrigger(edit)?.focus();
}

/** Takes the editor off the screen and forgets the draft. The caller renders. */
function dropQuickEditor(): void {
  quickEditor?.root.remove();
  quickEditor = null;
  quickEdit = null;
  if (quickEditDismissHandler) {
    currentDoc?.removeEventListener('pointerdown', quickEditDismissHandler, true);
    quickEditDismissHandler = null;
  }
  currentDoc?.defaultView?.removeEventListener('resize', placeQuickEditor);
  fitMiniToVisibleArea();
}

/** The edit's account must still be the one it was opened on, and still be listed. */
function quickEditIsStale(): boolean {
  if (!quickEdit) return false;
  if (quickEdit.structureKey !== accountsStructureKey(currentAccounts)) return true;
  const { kind, accountId } = quickEdit.edit;
  if (kind === 'common') return false;
  return accountId === PRIMARY_ACCOUNT_ID
    ? !currentAccounts.primaryEnabled
    : !currentAccounts.extras.some((e) => e.id === accountId && e.enabled);
}

/**
 * With a mouse, straight into the value: the first field, selected. On a touch screen that would
 * throw the keyboard over the answer before the trader has seen − and +, so focus only enters the
 * editor and the keyboard waits for a tap on the number.
 */
function focusQuickEditor(editor: QuickEditorRefs): void {
  const touch = currentDoc !== null && isTouchScreen(currentDoc);
  const field = editor.nameInput ?? editor.riskInput;
  if (touch || !field) editor.root.focus({ preventScroll: true });
  else field.focus();
  if (!companionHost) editor.root.scrollIntoView?.({ block: 'nearest' });
}

/**
 * What only layout knows, re-measured on every render and resize while an editor is open:
 *  - page window: whether it fits under its icon inside the answer card (else it opens upwards),
 *    how far left the common risk's one has to move to stay inside the calculator, and where the
 *    caret points;
 *  - mini panel: how many whole rows the list has to move up for the edited one to stay visible.
 */
function placeQuickEditor(): void {
  const editor = quickEditor?.root;
  if (!editor || !quickEdit || !refs) return;
  const { edit } = quickEdit;
  if (companionHost) {
    fitMiniToVisibleArea();
    liftEditedRow(editor, edit);
    return;
  }
  if (edit.kind === 'account') return;
  editor.classList.remove('lotaje-quick--up');
  editor.style.removeProperty('--lotaje-quick-shift');
  if (edit.kind === 'risk') {
    const overflows =
      editor.getBoundingClientRect().bottom > refs.result.getBoundingClientRect().bottom;
    editor.classList.toggle('lotaje-quick--up', overflows);
  } else if (currentRoot) {
    const edge = currentRoot.getBoundingClientRect().right - 12;
    const past = Math.ceil(editor.getBoundingClientRect().right - edge);
    if (past > 0) editor.style.setProperty('--lotaje-quick-shift', `${past}px`);
  }
  const trigger = quickEditTrigger(edit)?.getBoundingClientRect();
  if (!trigger) return;
  const caret = trigger.left + trigger.width / 2 - editor.getBoundingClientRect().left;
  editor.style.setProperty('--lotaje-quick-caret', `${Math.round(caret)}px`);
}

function liftEditedRow(sheet: HTMLElement, edit: QuickEdit): void {
  const list = refs?.answerContainer.querySelector<HTMLElement>('.lotaje-answer-rows');
  if (!list) return;
  list.style.removeProperty('--lotaje-lift');
  list.classList.remove('lotaje-answer-rows--lifted');
  const row = edit.kind === 'common' ? null : answerRowOf(edit.accountId);
  if (!row) return;
  const covered = row.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
  if (covered <= 0) return;
  const rows = Array.from(list.children);
  const top = rows[0].getBoundingClientRect().top;
  const lift = rows.map((r) => r.getBoundingClientRect().top - top).find((y) => y >= covered);
  // No whole number of rows is enough (a tiny window): bring the edited row to the top.
  const by = lift ?? row.getBoundingClientRect().top - top;
  list.style.setProperty('--lotaje-lift', `${Math.round(by)}px`);
  list.classList.add('lotaje-answer-rows--lifted');
}

/**
 * Builds the accounts section for `accounts` (the ones on screen: a draft may already have
 * changed their risk mode) into `root` and arranges account 1's reparentable pieces to match.
 * Called at mount and whenever the structure key changes — never on an ordinary keystroke.
 *
 * Order matters: account 1's field wrappers are first returned to their
 * summary cells, because the section's root is cleared inside
 * `renderAccountsSection` and anything still parented there would be destroyed
 * (taking its listeners with it). Then the cells that no longer own a control
 * are hidden, the USD cell is relabelled, and the section re-adopts the
 * wrappers into account 1's row.
 */
function buildAccountsStructure(
  doc: Document,
  fields: RiskFields,
  root: HTMLElement,
  accounts: AccountsState,
  multi: MultiAccountDerived,
): AccountsSectionRefs {
  fields.balanceCell.append(fields.balanceField);
  fields.riskCell.append(fields.riskField);
  // RFC-023: back to its cell, BEFORE the muted symbol text it sits above.
  fields.brokerCell.insertBefore(fields.brokerField, fields.brokerSymbol);

  const several = isMultiAccount(accounts);
  const perAccount = several && accounts.riskMode === 'per-account';
  // On the page the summary shows only the asset and the accounts bar (status +
  // toggle): size, risk and total all move into the editor / the answer.
  const pageMulti = several && !companionHost;
  fields.balanceCell.hidden = several;
  fields.brokerCell.hidden = several;
  fields.riskCell.hidden = perAccount || pageMulti;
  fields.riskUsdCell.hidden = pageMulti;
  fields.riskUsdLabel.textContent = several ? 'Riesgo total' : 'Riesgo en USD';
  const summary = fields.balanceCell.parentElement;
  summary?.classList.toggle('lotaje-summary--multi', several);
  // The previous bar belongs to the previous structure; a new one is built below.
  summary?.querySelector(':scope > .lotaje-summary-cell--accounts')?.remove();

  const input: AccountsSectionInput = {
    accounts,
    derived: multi,
    riskPctText: currentState.riskPctText,
    assetSymbol: canonicalSymbolOf(currentState),
  };
  const primary: PrimaryFields = {
    balanceField: fields.balanceField,
    balanceInput: fields.balanceInput,
    riskField: fields.riskField,
    riskInput: fields.riskPctInput,
    brokerField: fields.brokerField,
    brokerSelect: fields.brokerSelect,
    riskUnit: fields.riskUnit,
    unitSwitch: fields.unitSwitch,
  };
  const section = usesAccountsSheet(doc, accounts)
    ? renderAccountsSheet(doc, root, input, ACCOUNTS_CALLBACKS, buildIcon, primary, {
        open: accountsEditorOpen,
        accountId: sheetAccountId,
      })
    : renderAccountsSection(
        doc,
        root,
        input,
        ACCOUNTS_CALLBACKS,
        buildIcon,
        primary,
        companionHost ? { kind: 'companion' } : { kind: 'page', editorOpen: accountsEditorOpen },
      );
  if (section.bar) summary?.append(section.bar.root);
  return section;
}

/**
 * Wired to the «Abrir mini calculadora» trigger. `currentDoc`/`currentWindow`
 * are read at CLICK time (the stable-identity pattern this module already uses
 * for every other handler), never captured at build time — the trigger is
 * rebuilt on every fresh `mount()`, but reading module state here rather
 * than closing over the `doc`/`win` mount() was called with keeps this
 * handler's shape identical to the rest of the file. The trigger stays a real
 * button: Document Picture-in-Picture only opens from a trusted gesture, so
 * there is no route, effect or synthetic click that could replace it.
 */
function onCompanionTriggerClick(): void {
  if (!currentDoc || !currentWindow) return;
  openCompanionWindow(currentDoc, currentWindow);
}

/**
 * Companion-only. Closes the realm this view is currently mounted in, which
 * fires its `pagehide` and drives `./companion-window`'s single teardown path
 * — the same one the window-manager's own close button drives. It is a real
 * window action, not a painted-on control; there is deliberately no minimise
 * button beside it, because no browser API backs one.
 */
function onCompanionCloseClick(): void {
  currentWindow?.close();
}

function stepDistance(direction: -1 | 1, multiplier: 1 | 10): void {
  const parsed = parseDecimal(currentState.distanceText);
  const baseline = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  const candidate = Math.max(0, baseline + direction * multiplier);
  const rounded = Math.round(candidate * 1e8) / 1e8;
  const displayed = Number.isFinite(rounded) ? rounded : candidate;
  setState({ distanceText: String(displayed) });
}

function onRootFocusIn(event: FocusEvent): void {
  if (currentRoot !== event.currentTarget || !refs) return;
  const target = event.target;
  const numericTarget =
    target === refs.balanceInput ||
    target === refs.riskPctInput ||
    isAccountNumericInput(target) ||
    (refs.questionFields.method === 'distance'
      ? target === refs.questionFields.input
      : target === refs.questionFields.entry || target === refs.questionFields.sl);
  if (numericTarget) (target as HTMLInputElement).select();
}

/** The zero-based answer row an `Alt+1`…`Alt+8` keydown addresses, else `null`. */
function answerShortcutIndex(event: KeyboardEvent): number | null {
  if (event.shiftKey) return null;
  const match = /^Digit([1-8])$/.exec(event.code) ?? /^([1-8])$/.exec(event.key);
  return match ? Number(match[1]) - 1 : null;
}

/**
 * The copy action of answer ROW `index` (the Nth VISIBLE row, never the Nth
 * figure: a row in an honest state has no action and must not shift the rest —
 * RFC-022 §8, «copiada de la fila equivocada»). Only the companion reaches this,
 * and its answer is always rows — also with a single account, whose one row is
 * addressed by `Alt+1` alone.
 */
function answerRowCopyAction(index: number): HTMLButtonElement | null {
  if (!refs) return null;
  const row = refs.answerContainer.querySelectorAll<HTMLElement>('.lotaje-answer-row')[index];
  return row?.querySelector<HTMLButtonElement>('.lotaje-copy-action') ?? null;
}

/**
 * What `Enter` copies. In an account's own input (size, %), THAT account's
 * answer row, or nothing when it has none / shows no figure. In a shared field
 * (stop, entry, SL, the summary's risk) the first visible figure, as before.
 */
function enterCopyAction(root: HTMLElement, target: EventTarget | null): HTMLButtonElement | null {
  // An account's own line: its row in the page's editor, or its line in the
  // companion's risk settings (single/shared lines hold no input, so only the
  // per-account ones can be an Enter target).
  const accountRow = isMultiAccount(currentAccounts)
    ? (target as Element).closest?.('.lotaje-account, .lotaje-risk-row')
    : null;
  if (!accountRow) return root.querySelector<HTMLButtonElement>('.lotaje-copy-action');
  const id = accountRow.getAttribute('data-account-id');
  for (const row of Array.from(root.querySelectorAll<HTMLElement>('.lotaje-answer-row'))) {
    if (row.getAttribute('data-account-id') === id) {
      return row.querySelector<HTMLButtonElement>('.lotaje-copy-action');
    }
  }
  return null;
}

/**
 * A keyboard copy while the risk settings are open: the answer zone is `hidden`
 * then, so a copy would be silent (no visible «Copiado», and a live region in a
 * hidden subtree is not announced). Close the panel first, exactly as «Listo»
 * does (focus back on ⚙, no state change, no write), then copy the SAME figure.
 * `riskSettingsOpen` is never true on the page, so this is a plain click there.
 */
function copyFromKeyboard(action: HTMLButtonElement): void {
  if (riskSettingsOpen) closeRiskSettings(true);
  // The mini's bottom panel may cover any row but the one it edits, so it closes first too. That
  // row, or every row when the risk is common, copies the figure on screen: the draft's.
  if (companionHost && quickEdit && quickEdit.edit.kind !== 'common') {
    if (!answerRowOf(quickEdit.edit.accountId)?.contains(action)) {
      closeQuickEdit({ save: false, returnFocus: true });
    }
  }
  action.click();
}

/** Escape drops an open quick edit, Enter in one of its fields saves it. `true` = handled. */
function onQuickEditKeyDown(event: KeyboardEvent): boolean {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeQuickEdit({ save: false, returnFocus: true });
    return true;
  }
  const target = event.target as Element;
  if (event.key === 'Enter' && target.matches('.lotaje-quick input')) {
    event.preventDefault();
    closeQuickEdit({ save: true, returnFocus: true });
    return true;
  }
  return false;
}

function onRootKeyDown(event: KeyboardEvent): void {
  const root = currentRoot;
  if (!root || root !== event.currentTarget || !refs || !currentDoc) return;
  if (event.isComposing || event.defaultPrevented || event.ctrlKey || event.metaKey) {
    return;
  }

  if (event.altKey) {
    // D-7: companion-only shortcuts (product design §§317-319, 322, 501,
    // 546). The page host stays exactly as inert as it was before this task
    // — every combo below is gated on `isCompanionDocument`, never reached
    // otherwise. Deliberately no visual affordance (§546: "atajos por encima
    // de descubribilidad"). `Alt+M` and `Alt+S` went away with the method
    // toggle and the asset selector they reached (RFC-022 D.22.8 amendment of
    // 2026-12-05): they are now just «any other Alt combo», left to the
    // browser, as `Alt+A` already was.
    if (!isCompanionDocument(currentDoc)) return;

    // RFC-022 D.22.7: `Alt+1`…`Alt+8` copy the figure of answer ROW N. The
    // digit comes from `event.code` first because Alt changes `event.key` on
    // some layouts (macOS). Nothing is prevented unless that row exists and
    // shows a figure — a missing row leaves the combo to the browser.
    const digit = answerShortcutIndex(event);
    if (digit !== null) {
      const action = answerRowCopyAction(digit);
      if (!action || action.disabled) return;
      // `.click()` runs the row's own handler synchronously inside this trusted
      // keydown stack, which is what the clipboard write requires.
      event.preventDefault();
      copyFromKeyboard(action);
      return;
    }

    // Any other Alt combo (browser/OS shortcuts) is left completely alone.
    return;
  }

  if (quickEdit && onQuickEditKeyDown(event)) return;

  if (event.key === 'Escape') {
    // The open disclosure claims Escape first: dismissing an open surface is
    // what the key means while one is showing, and clearing the stop field
    // underneath it at the same time would be two actions for one press. The
    // asset menu handles its own Escape one level down (`onAssetSelectKeyDown`
    // stops propagation) for exactly the same reason.
    if (riskSettingsOpen) {
      event.preventDefault();
      closeRiskSettings(true);
      return;
    }
    // Page only (the companion has no editor): the same «dismiss the open
    // surface first» rule for the account editor, landing on its toggle.
    const editorEl = refs.accounts.editor;
    if (accountsEditorOpen && editorEl && editorEl.contains(event.target as Node | null)) {
      event.preventDefault();
      setAccountsEditorOpen(false);
      refs.accounts.bar?.toggle.focus();
      return;
    }
    if (currentState.method === 'distance') {
      if (currentState.distanceText !== '') setState({ distanceText: '' });
    } else if (currentState.slText !== '') {
      setState({ slText: '' });
    }
    return;
  }

  if (event.key === 'Enter') {
    if (event.shiftKey || currentDoc.activeElement !== event.target) return;
    const editableTarget =
      event.target === refs.balanceInput ||
      event.target === refs.riskPctInput ||
      isAccountNumericInput(event.target) ||
      (refs.questionFields.method === 'distance'
        ? event.target === refs.questionFields.input
        : event.target === refs.questionFields.entry || event.target === refs.questionFields.sl);
    if (!editableTarget) return;
    if (refs.accounts.sheet?.root.contains(event.target as Node)) {
      // Nothing to copy where no lot is on screen: it only puts the keyboard away.
      event.preventDefault();
      (event.target as HTMLElement).blur();
      return;
    }

    const copyAction = enterCopyAction(root, event.target);
    if (!copyAction || copyAction.disabled) return;
    event.preventDefault();
    copyFromKeyboard(copyAction);
    return;
  }

  if (
    (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') ||
    currentState.method !== 'distance' ||
    refs.questionFields.method !== 'distance' ||
    event.target !== refs.questionFields.input ||
    currentDoc.activeElement !== event.target
  ) {
    return;
  }

  event.preventDefault();
  stepDistance(event.key === 'ArrowUp' ? 1 : -1, event.shiftKey ? 10 : 1);
}

// ---- copy feedback lifecycle -----------------------------------------------
function clearFeedbackTimer(): void {
  if (!activeFeedbackTimer) return;
  activeFeedbackTimer.window.clearTimeout(activeFeedbackTimer.id);
  activeFeedbackTimer = null;
}

function clearCurrentCopyFeedback(): void {
  clearFeedbackTimer();
  // RFC-022: with several answer rows there can be several of each — clear them all.
  currentRoot
    ?.querySelectorAll('.lotaje-copy-action--copied')
    .forEach((button) => button.classList.remove('lotaje-copy-action--copied'));
  currentRoot
    ?.querySelectorAll('.lotaje-answer-row--copied')
    .forEach((row) => row.classList.remove('lotaje-answer-row--copied'));
  currentRoot?.querySelectorAll<HTMLElement>('.lotaje-copy-feedback').forEach((feedback) => {
    feedback.textContent = '';
  });
}

function invalidateCopyAttempt(): void {
  copyAttemptGeneration += 1;
  clearCurrentCopyFeedback();
}

function isCurrentCopyAttempt(
  capturedMountGeneration: number,
  capturedAttemptGeneration: number,
  mountedWindow: Window,
  button: HTMLButtonElement,
  feedback: HTMLElement,
): boolean {
  return (
    mountGeneration === capturedMountGeneration &&
    copyAttemptGeneration === capturedAttemptGeneration &&
    currentWindow === mountedWindow &&
    currentRoot !== null &&
    currentRoot.contains(button) &&
    currentRoot.contains(feedback)
  );
}

/** RFC-024 D.24.4: the page's answer row tints while its figure is copied (the companion's rows do not). */
function markPageRowCopied(button: HTMLButtonElement, copied: boolean): void {
  button
    .closest('.lotaje-answer-rows--page > .lotaje-answer-row')
    ?.classList.toggle('lotaje-answer-row--copied', copied);
}

function showCopyFailure(
  capturedMountGeneration: number,
  capturedAttemptGeneration: number,
  mountedWindow: Window,
  button: HTMLButtonElement,
  feedback: HTMLElement,
): void {
  if (
    !isCurrentCopyAttempt(
      capturedMountGeneration,
      capturedAttemptGeneration,
      mountedWindow,
      button,
      feedback,
    )
  ) {
    return;
  }
  clearFeedbackTimer();
  button.classList.remove('lotaje-copy-action--copied');
  markPageRowCopied(button, false);
  feedback.textContent = COPY_FAILURE;
}

function showCopySuccess(
  capturedMountGeneration: number,
  capturedAttemptGeneration: number,
  mountedWindow: Window,
  button: HTMLButtonElement,
  feedback: HTMLElement,
): void {
  if (
    !isCurrentCopyAttempt(
      capturedMountGeneration,
      capturedAttemptGeneration,
      mountedWindow,
      button,
      feedback,
    )
  ) {
    return;
  }

  clearFeedbackTimer();
  button.classList.add('lotaje-copy-action--copied');
  markPageRowCopied(button, true);
  feedback.textContent = 'Copiado';

  const timerId = mountedWindow.setTimeout(() => {
    if (
      !isCurrentCopyAttempt(
        capturedMountGeneration,
        capturedAttemptGeneration,
        mountedWindow,
        button,
        feedback,
      )
    ) {
      return;
    }
    activeFeedbackTimer = null;
    button.classList.remove('lotaje-copy-action--copied');
    markPageRowCopied(button, false);
    feedback.textContent = '';
  }, COPY_FEEDBACK_DURATION_MS);
  activeFeedbackTimer = { window: mountedWindow, id: timerId };
}

function onCopyActionClick(
  button: HTMLButtonElement,
  feedback: HTMLElement,
  payload: string,
): void {
  const mountedWindow = currentWindow;
  if (!mountedWindow || !currentRoot?.contains(button)) return;

  const capturedMountGeneration = mountGeneration;
  const capturedAttemptGeneration = ++copyAttemptGeneration;
  clearCurrentCopyFeedback();

  let write: Promise<void>;
  try {
    // This target-realm call must stay synchronous in the trusted click stack.
    write = mountedWindow.navigator.clipboard.writeText(payload);
  } catch {
    showCopyFailure(
      capturedMountGeneration,
      capturedAttemptGeneration,
      mountedWindow,
      button,
      feedback,
    );
    return;
  }

  void write.then(
    () =>
      showCopySuccess(
        capturedMountGeneration,
        capturedAttemptGeneration,
        mountedWindow,
        button,
        feedback,
      ),
    () =>
      showCopyFailure(
        capturedMountGeneration,
        capturedAttemptGeneration,
        mountedWindow,
        button,
        feedback,
      ),
  );
}

// ---- header ----------------------------------------------------------------
/**
 * `data-lotaje-companion` is stamped by `./companion-window` on the companion
 * document only, so this is the one honest way for a single mounted view to
 * know which surface is currently showing it.
 */
function isCompanionDocument(doc: Document): boolean {
  return doc.documentElement.hasAttribute('data-lotaje-companion');
}

function isTouchScreen(doc: Document): boolean {
  return doc.defaultView?.matchMedia?.('(hover: none)').matches === true;
}

/** A phone, upright or on its side; a tablet has room for the page's own editor. */
function isPhone(doc: Document): boolean {
  const query = '(hover: none) and (max-width: 599px), (hover: none) and (max-height: 599px)';
  return doc.defaultView?.matchMedia?.(query).matches === true;
}

/** RFC-024 D.24.12: on a phone, several accounts are edited in a dialog of their own. */
function usesAccountsSheet(doc: Document, accounts: AccountsState): boolean {
  return !companionHost && isMultiAccount(accounts) && isPhone(doc);
}

/** What the section was built for: the accounts' structure and which of the two editors it is. */
function accountsSectionKey(doc: Document, accounts: AccountsState): string {
  return accountsStructureKey(accounts) + (usesAccountsSheet(doc, accounts) ? '|sheet' : '');
}

type AssetPieces = Pick<
  Refs,
  'assetTrigger' | 'assetMenu' | 'assetOptions' | 'symbolValue' | 'symbolMark' | 'symbolBadge'
>;

/**
 * The companion's asset. On a computer it is text: the same mark, ticker and provenance badge the
 * page's selector trigger shows, minus the control (the page is beside it). On a phone the mini is
 * a tab of its own that covers the page, so it carries the page's selector (D.24.11). Synced by
 * `render` either way.
 */
function buildHeaderAsset(
  doc: Document,
  state: LotajeState,
  derived: LotajeDerived,
): { root: HTMLElement } & AssetPieces & Pick<Refs, 'headerCount'> {
  const canonicalSymbol = canonicalSymbolOf(state);
  const root = doc.createElement('div');
  root.className = 'lotaje-header-asset';
  let pieces: AssetPieces;
  if (isTouchScreen(doc)) {
    const { root: select, ...parts } = buildAssetSelect(doc, state, derived);
    // The selector's name starts with this label; the page shows it, the mini has no room.
    const label = doc.createElement('span');
    label.id = 'lotaje-asset-label';
    label.textContent = 'Activo';
    label.hidden = true;
    root.append(label, select);
    pieces = parts;
  } else {
    const symbolMark = buildAssetMark(doc, canonicalSymbol);
    const symbolValue = doc.createElement('span');
    symbolValue.className = 'lotaje-symbol-value';
    const symbolBadge = doc.createElement('span');
    symbolBadge.className = 'lotaje-symbol-badge';
    symbolBadge.textContent = 'heurística';
    symbolBadge.hidden = !derived.isHeuristic;
    root.append(symbolMark, symbolValue, symbolBadge);
    pieces = {
      assetTrigger: null,
      assetMenu: null,
      assetOptions: [],
      symbolValue,
      symbolMark,
      symbolBadge,
    };
  }
  syncCompanionSymbol(pieces.symbolValue, canonicalSymbol);
  // RFC-024 O3: the mini lists only the active accounts, so it says how many there are when
  // some are excluded. Text and visibility are synced by `render` (`syncCompanionCount`).
  const headerCount = doc.createElement('span');
  headerCount.className = 'lotaje-header-count';
  headerCount.hidden = true;
  root.append(headerCount);
  return { root, ...pieces, headerCount };
}

/** «Sin activo», muted, until one is chosen. */
function syncCompanionSymbol(symbolValue: HTMLElement, canonicalSymbol: string): void {
  symbolValue.textContent = canonicalSymbol === '' ? COMPANION_NO_ASSET_LABEL : canonicalSymbol;
  symbolValue.classList.toggle('lotaje-symbol-value--empty', canonicalSymbol === '');
}

function canonicalSymbolOf(state: LotajeState): string {
  const trimmed = state.symbolText.trim();
  return trimmed === '' ? '' : resolveAsset(trimmed).symbol;
}

function buildHeader(
  doc: Document,
  companion: boolean,
  commonRisk: boolean,
  assetText: HTMLElement | null,
): {
  root: HTMLElement;
  riskSettingsTrigger: HTMLButtonElement | null;
  riskSettingsPanel: HTMLElement | null;
  commonRiskValue: HTMLElement | null;
} {
  const header = doc.createElement('header');
  header.className = 'lotaje-header';

  const identity = doc.createElement('div');
  identity.className = 'lotaje-header-identity';
  const mark = doc.createElement('span');
  mark.className = 'lotaje-header-mark';
  mark.append(buildIcon(doc, 'calculator', 'lotaje-icon'));
  const title = doc.createElement('h1');
  title.className = 'lotaje-title';
  title.id = 'lotaje-title';
  title.textContent = companion ? 'Calculadora flotante' : 'Calculadora de lotes';
  identity.append(mark, title);

  const actions = doc.createElement('div');
  actions.className = 'lotaje-header-actions';
  if (!companion) {
    const trigger = doc.createElement('button');
    trigger.type = 'button';
    trigger.className = 'lotaje-companion-trigger';
    trigger.append(buildIcon(doc, 'popout', 'lotaje-icon'));
    const label = doc.createElement('span');
    label.textContent = 'Abrir mini calculadora';
    trigger.append(label);
    trigger.addEventListener('click', onCompanionTriggerClick);
    actions.append(trigger);
    header.append(identity, actions);
    return {
      root: header,
      riskSettingsTrigger: null,
      riskSettingsPanel: null,
      commonRiskValue: null,
    };
  }

  // Two controls, in this order: the risk settings, then the close action. Still
  // no minimise button — nothing in the platform implements one, and an inert
  // control that looks live is worse than no control.
  const settingsTrigger = doc.createElement('button');
  settingsTrigger.type = 'button';
  settingsTrigger.className = 'lotaje-settings-trigger';
  settingsTrigger.setAttribute('aria-expanded', 'false');
  settingsTrigger.append(buildIcon(doc, 'sliders', 'lotaje-icon'));
  settingsTrigger.addEventListener('click', onRiskSettingsTriggerClick);

  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'lotaje-companion-close';
  close.setAttribute('aria-label', 'Cerrar la calculadora flotante');
  close.title = 'Cerrar';
  close.append(buildIcon(doc, 'close', 'lotaje-icon'));
  close.addEventListener('click', onCompanionCloseClick);
  actions.append(settingsTrigger, close);

  // The title stays for assistive technology (CSS hides it visually): the asset
  // text takes its place on screen.
  if (assetText) header.append(identity, assetText, actions);
  else header.append(identity, actions);

  if (commonRisk) {
    // The button IS the value («1 %»): name, tooltip and text are synced by `render`.
    settingsTrigger.classList.add('lotaje-settings-trigger--value');
    settingsTrigger.setAttribute('data-quick-edit', 'common');
    settingsTrigger.setAttribute('aria-haspopup', 'dialog');
    const value = doc.createElement('span');
    settingsTrigger.append(value);
    return {
      root: header,
      riskSettingsTrigger: settingsTrigger,
      riskSettingsPanel: null,
      commonRiskValue: value,
    };
  }

  settingsTrigger.setAttribute('aria-label', 'Ajustes de riesgo');
  settingsTrigger.setAttribute('aria-controls', 'lotaje-risk-settings');
  settingsTrigger.title = 'Ajustes de riesgo';

  // The panel it controls is a sibling of the zones, not a child of the header: it
  // replaces the question and the answer in the window's own flow.
  const settingsPanel = doc.createElement('section');
  settingsPanel.id = 'lotaje-risk-settings';
  settingsPanel.className = 'lotaje-risk-panel';
  settingsPanel.setAttribute('role', 'group');
  settingsPanel.setAttribute('aria-label', 'Ajustes de riesgo');
  settingsPanel.hidden = true;

  return {
    root: header,
    riskSettingsTrigger: settingsTrigger,
    riskSettingsPanel: settingsPanel,
    commonRiskValue: null,
  };
}

const sharesCommonRisk = (accounts: AccountsState): boolean =>
  isMultiAccount(accounts) && accounts.riskMode === 'shared';

/**
 * The mini's header button is the common risk («1 %») or the settings of every account's own. Giving
 * one account its own risk moves from the first to the second with the window open, so the header is
 * built again, keeping its asset text. By the SAVED mode: a draft can still be cancelled.
 */
function syncCompanionHeader(doc: Document): void {
  if (!companionHost || !refs) return;
  const common = sharesCommonRisk(currentAccounts);
  if (common === (refs.commonRiskValue !== null)) return;
  const asset = refs.header.querySelector<HTMLElement>('.lotaje-header-asset');
  const { root, ...controls } = buildHeader(doc, true, common, asset);
  refs.header.replaceWith(root);
  refs.riskSettingsPanel?.remove();
  controls.riskSettingsPanel?.append(refs.accountsRoot);
  if (controls.riskSettingsPanel) currentRoot?.append(controls.riskSettingsPanel);
  Object.assign(refs, controls, { header: root });
}

// ---- Zone 1 · Contexto ----------------------------------------------------
function buildAssetSelect(
  doc: Document,
  state: LotajeState,
  derived: LotajeDerived,
): { root: HTMLElement } & AssetPieces {
  const root = doc.createElement('div');
  root.className = 'lotaje-asset-select';

  const trimmedSymbol = state.symbolText.trim();
  const canonicalSymbol = trimmedSymbol === '' ? '' : resolveAsset(trimmedSymbol).symbol;

  const trigger = doc.createElement('button');
  trigger.type = 'button';
  trigger.id = 'lotaje-asset-trigger';
  trigger.className = 'lotaje-asset-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'lotaje-asset-menu');
  trigger.setAttribute('aria-labelledby', 'lotaje-asset-label lotaje-asset-trigger');
  trigger.addEventListener('click', onAssetTriggerClick);

  const symbolMark = buildAssetMark(doc, canonicalSymbol);
  const symbolValue = doc.createElement('span');
  symbolValue.className = 'lotaje-symbol-value';
  symbolValue.textContent = canonicalSymbol === '' ? 'Símbolo' : canonicalSymbol;
  const symbolBadge = doc.createElement('span');
  symbolBadge.className = 'lotaje-symbol-badge';
  symbolBadge.textContent = 'heurística';
  symbolBadge.hidden = !derived.isHeuristic;
  trigger.append(symbolMark, symbolValue, symbolBadge, buildIcon(doc, 'chevron', 'lotaje-caret'));

  const menu = doc.createElement('div');
  menu.id = 'lotaje-asset-menu';
  menu.className = 'lotaje-asset-menu';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', 'Selecciona un activo');
  menu.hidden = true;
  const menuTitle = doc.createElement('p');
  menuTitle.className = 'lotaje-asset-menu-title';
  menuTitle.setAttribute('aria-hidden', 'true');
  menuTitle.textContent = 'Selecciona un activo';
  menu.append(menuTitle);

  const assetOptions: HTMLButtonElement[] = [];
  for (const symbol of Object.keys(GENERATED_ASSETS)) {
    const option = doc.createElement('button');
    option.type = 'button';
    option.className = 'lotaje-asset-option';
    option.setAttribute('role', 'option');
    option.setAttribute('data-symbol', symbol);
    option.setAttribute('aria-selected', String(symbol === canonicalSymbol));
    const optionSymbol = doc.createElement('span');
    optionSymbol.className = 'lotaje-asset-option-symbol';
    optionSymbol.textContent = symbol;
    const optionName = doc.createElement('span');
    optionName.className = 'lotaje-asset-option-name';
    optionName.textContent = assetDisplay(symbol).name;
    option.append(
      buildAssetMark(doc, symbol),
      optionSymbol,
      optionName,
      buildIcon(doc, 'check', 'lotaje-asset-option-check'),
    );
    option.addEventListener('click', () => onAssetOptionClick(symbol));
    menu.append(option);
    assetOptions.push(option);
  }

  root.addEventListener('keydown', onAssetSelectKeyDown);
  root.append(trigger, menu);

  return {
    root,
    assetTrigger: trigger,
    assetMenu: menu,
    assetOptions,
    symbolValue,
    symbolMark,
    symbolBadge,
  };
}

function buildSummaryCell(
  doc: Document,
  modifier: string,
  label: HTMLElement,
  control: Node,
): HTMLElement {
  const cell = doc.createElement('div');
  cell.className = `lotaje-summary-cell lotaje-summary-cell--${modifier}`;
  cell.append(label, control);
  return cell;
}

/**
 * The account/risk trio, built ONCE per mount and placed by the caller: the
 * page appends these three cells to its summary row, the companion hands them
 * to `buildHeader`'s collapsed disclosure. Same elements, same handlers, same
 * `LotajeState` — the two hosts differ in where the cells are attached, never
 * in what they are or what they do.
 */
interface RiskFields {
  readonly balanceCell: HTMLElement;
  readonly riskCell: HTMLElement;
  readonly riskUsdCell: HTMLElement;
  readonly balanceInput: HTMLInputElement;
  readonly riskPctInput: HTMLInputElement;
  readonly riskUsd: HTMLElement;
  /**
   * RFC-022: the `.lotaje-field` wrappers that hold account 1's inputs (the
   * pieces reparented into its account row) and the derived cell's label
   * (relabelled «Riesgo total» with several accounts).
   */
  readonly balanceField: HTMLElement;
  readonly riskField: HTMLElement;
  readonly riskUsdLabel: HTMLElement;
  /**
   * RFC-023 D.23.6: account 1's broker (the page's own summary cell, the select
   * reparented into its row, and the muted broker-symbol text under it) and the
   * %/$ control that replaces the risk field's «%» suffix. The companion carries
   * the same cells but never attaches the broker cell, and its unit is one button
   * (`riskUnit` is `null`, `unitSwitch` set; D.24.14), synced with its settings line.
   */
  readonly brokerCell: HTMLElement;
  readonly brokerField: HTMLElement;
  readonly brokerSelect: HTMLSelectElement;
  readonly brokerSymbol: HTMLElement;
  readonly riskUnit: RiskUnitControl | null;
  readonly unitSwitch: HTMLButtonElement | null;
}

function buildRiskFields(doc: Document, state: LotajeState, derived: LotajeDerived): RiskFields {
  const balanceField = doc.createElement('div');
  balanceField.className = 'lotaje-field lotaje-field-balance';
  const balanceInput = doc.createElement('input');
  balanceInput.id = 'lotaje-balance';
  balanceInput.type = 'text';
  balanceInput.inputMode = 'decimal';
  balanceInput.name = 'balance';
  balanceInput.className = 'ui-input';
  balanceInput.value = state.balanceText;
  balanceInput.addEventListener('input', onBalanceInput);
  const balanceSuffix = doc.createElement('span');
  balanceSuffix.className = 'lotaje-field-suffix';
  balanceSuffix.textContent = 'USD';
  balanceField.append(balanceInput, balanceSuffix);

  const riskField = doc.createElement('div');
  riskField.className = 'lotaje-field lotaje-field-risk';
  const riskPctInput = doc.createElement('input');
  riskPctInput.id = 'lotaje-risk';
  riskPctInput.type = 'text';
  riskPctInput.inputMode = 'decimal';
  riskPctInput.name = 'riskPct';
  riskPctInput.className = 'ui-input';
  riskPctInput.value = state.riskPctText;
  riskPctInput.addEventListener('input', onRiskPctInput);
  riskField.append(riskPctInput);
  // RFC-023 D.23.2: the unit is a control in the field; in the companion, one button.
  let riskUnit: RiskUnitControl | null = null;
  let unitSwitch: HTMLButtonElement | null = null;
  if (companionHost) {
    unitSwitch = buildRiskUnitSwitch(doc, riskPctInput, onPrimaryRiskUnit);
    riskField.append(unitSwitch);
  } else {
    riskUnit = buildRiskUnitControl(doc, 'pct', RISK_UNIT_LABEL, onPrimaryRiskUnit);
    riskField.append(riskUnit.root);
  }

  // RFC-023 D.23.1: the broker, one select built once. Its cell is the page's
  // (single mode); with several accounts the select moves into account 1's row.
  const broker = buildBrokerField(doc, 'lotaje-broker', 'broker', onPrimaryBroker);
  const brokerSymbol = doc.createElement('span');
  brokerSymbol.id = 'lotaje-broker-symbol';
  brokerSymbol.className = 'lotaje-broker-symbol';
  brokerSymbol.hidden = true;
  broker.select.setAttribute('aria-describedby', brokerSymbol.id);
  const brokerCell = buildSummaryCell(
    doc,
    'broker',
    buildLabel(doc, 'Broker', 'lotaje-broker'),
    broker.root,
  );
  brokerCell.append(brokerSymbol);

  // Derived, not editable: no field chrome, accent colour, and its own cell so
  // it stays the honest anchor beside the risk it was computed from (§3.1).
  const riskUsd = doc.createElement('span');
  riskUsd.className = 'lotaje-risk-usd';
  riskUsd.textContent = formatMoney(derived.requestedRiskUsd);
  const riskUsdLabel = buildLabel(doc, 'Riesgo en USD');

  return {
    balanceCell: buildSummaryCell(
      doc,
      'balance',
      buildLabel(doc, 'Tamaño de cuenta', 'lotaje-balance'),
      balanceField,
    ),
    riskCell: buildSummaryCell(
      doc,
      'risk',
      buildLabel(doc, 'Riesgo por operación', 'lotaje-risk'),
      riskField,
    ),
    riskUsdCell: buildSummaryCell(doc, 'risk-usd', riskUsdLabel, riskUsd),
    balanceInput,
    riskPctInput,
    riskUsd,
    balanceField,
    riskField,
    riskUsdLabel,
    brokerCell,
    brokerField: broker.root,
    brokerSelect: broker.select,
    brokerSymbol,
    riskUnit,
    unitSwitch,
  };
}

/**
 * `riskFields` is appended here on the PAGE and is `null` in the companion,
 * where `buildHeader` has already taken the same cells into its disclosure.
 * An element belongs to exactly one parent, so this is a placement decision,
 * not a duplication one.
 */
function buildZoneContext(
  doc: Document,
  state: LotajeState,
  derived: LotajeDerived,
  riskFields: RiskFields | null,
): { root: HTMLElement } & AssetPieces {
  const root = doc.createElement('section');
  root.className = 'lotaje-zone lotaje-zone--context';
  root.setAttribute('aria-label', 'Contexto');

  const summary = doc.createElement('div');
  summary.className = 'lotaje-summary';

  // DOM order is the visual order (activo → cuenta → riesgo → riesgo derivado),
  // which is also the tab order product design §7.2 specifies. The `order`
  // divergence the first pass needed is gone: the reference composition puts
  // the instrument first on the page too.
  const assetLabel = buildLabel(doc, 'Activo');
  assetLabel.id = 'lotaje-asset-label';
  const asset = buildAssetSelect(doc, state, derived);
  summary.append(buildSummaryCell(doc, 'asset', assetLabel, asset.root));

  if (riskFields) {
    summary.append(
      riskFields.brokerCell,
      riskFields.balanceCell,
      riskFields.riskCell,
      riskFields.riskUsdCell,
    );
  }

  root.append(summary);

  return {
    root,
    assetTrigger: asset.assetTrigger,
    assetMenu: asset.assetMenu,
    assetOptions: asset.assetOptions,
    symbolValue: asset.symbolValue,
    symbolMark: asset.symbolMark,
    symbolBadge: asset.symbolBadge,
  };
}

// ---- Zone 2 · La pregunta --------------------------------------------------
function buildFieldGroup(
  doc: Document,
  modifier: string,
  label: HTMLElement,
  control: Node,
): HTMLElement {
  const group = doc.createElement('div');
  group.className = `lotaje-field-group lotaje-field-group--${modifier}`;
  group.append(label, control);
  return group;
}

function buildZoneQuestionFields(
  doc: Document,
  container: HTMLElement,
  state: LotajeState,
  derived: LotajeDerived,
): ZoneQuestionFields {
  container.innerHTML = '';
  if (state.method === 'distance') {
    // Points mode renders ONE field. There is no reserved Entrada/SL row
    // waiting empty beside it — the grid tracks come from the children that
    // actually exist.
    const distanceControl = doc.createElement('div');
    distanceControl.className = 'lotaje-distance-control';
    const decrement = doc.createElement('button');
    decrement.type = 'button';
    decrement.className = 'lotaje-stop-step';
    decrement.setAttribute('aria-label', 'Disminuir distancia del stop');
    decrement.textContent = '-';
    decrement.addEventListener('click', () => stepDistance(-1, 1));
    const field = doc.createElement('div');
    field.className = 'lotaje-field lotaje-field-stop';
    const input = doc.createElement('input');
    input.id = 'lotaje-distance';
    input.type = 'text';
    input.inputMode = 'decimal';
    input.name = 'distance';
    input.className = 'ui-input';
    input.value = state.distanceText;
    input.addEventListener('input', onDistanceInput);
    const unit = doc.createElement('span');
    unit.className = 'lotaje-field-suffix lotaje-stop-unit';
    unit.textContent = derived.unitLabel;
    field.append(input, unit);
    const increment = doc.createElement('button');
    increment.type = 'button';
    increment.className = 'lotaje-stop-step';
    increment.setAttribute('aria-label', 'Aumentar distancia del stop');
    increment.textContent = '+';
    increment.addEventListener('click', () => stepDistance(1, 1));
    distanceControl.append(decrement, field, increment);
    container.append(
      buildFieldGroup(
        doc,
        'distance',
        // The page asks the full question; the companion's stepper has no room and keeps «Distancia».
        buildLabel(doc, companionHost ? 'Distancia' : 'Distancia del stop', 'lotaje-distance'),
        distanceControl,
      ),
    );
    return { method: 'distance', input, unit };
  }

  const entryField = doc.createElement('div');
  entryField.className = 'lotaje-field lotaje-field-entry';
  const entry = doc.createElement('input');
  entry.id = 'lotaje-entry';
  entry.type = 'text';
  entry.inputMode = 'decimal';
  entry.name = 'entry';
  entry.className = 'ui-input';
  entry.value = state.entryText;
  entry.addEventListener('input', onEntryInput);
  const entrySuffix = doc.createElement('span');
  entrySuffix.className = 'lotaje-field-suffix';
  entrySuffix.textContent = '$';
  entryField.append(entry, entrySuffix);

  const slField = doc.createElement('div');
  slField.className = 'lotaje-field lotaje-field-sl';
  const sl = doc.createElement('input');
  sl.id = 'lotaje-sl';
  sl.type = 'text';
  sl.inputMode = 'decimal';
  sl.name = 'sl';
  sl.className = 'ui-input';
  sl.value = state.slText;
  sl.addEventListener('input', onSlInput);
  const slSuffix = doc.createElement('span');
  slSuffix.className = 'lotaje-field-suffix';
  slSuffix.textContent = '$';
  slField.append(sl, slSuffix);

  container.append(
    buildFieldGroup(doc, 'entry', buildLabel(doc, 'Entrada', 'lotaje-entry'), entryField),
    buildFieldGroup(doc, 'sl', buildLabel(doc, 'SL', 'lotaje-sl'), slField),
  );
  return { method: 'prices', entry, sl };
}

const METHOD_LABELS: Readonly<Record<Method, string>> = {
  distance: 'Distancia',
  prices: 'Precios',
};

const METHOD_ICONS: Readonly<Record<Method, IconName>> = {
  distance: 'points',
  prices: 'prices',
};

function buildZoneQuestion(
  doc: Document,
  state: LotajeState,
  derived: LotajeDerived,
): { root: HTMLElement } & Pick<
  Refs,
  'questionFieldsContainer' | 'questionFields' | 'methodOptions'
> {
  const root = doc.createElement('section');
  root.className = 'lotaje-zone lotaje-zone--question';
  root.setAttribute('aria-label', 'La pregunta');

  if (companionHost) {
    // The companion asks one thing: the stop distance. No method toggle — Precios
    // is the page's, and a state that arrives in Precios was converted on mount.
    const fieldsOnly = doc.createElement('div');
    fieldsOnly.className = 'lotaje-question-fields';
    const fields = buildZoneQuestionFields(doc, fieldsOnly, state, derived);
    root.append(fieldsOnly);
    return {
      root,
      questionFieldsContainer: fieldsOnly,
      questionFields: fields,
      methodOptions: null,
    };
  }

  // F21-1: the old single toggle button was a fixed-width control in a row
  // that could not shrink, and it overflowed the companion at its 240 CSS px
  // floor. This is a two-option group whose tracks are `minmax(0, 1fr)` and
  // which restacks with the rest of the calculation area.
  const method = doc.createElement('div');
  method.className = 'lotaje-method';
  const methodLabel = buildLabel(doc, 'Modo');
  methodLabel.id = 'lotaje-method-label';
  const methodToggle = doc.createElement('div');
  methodToggle.className = 'lotaje-method-toggle';
  methodToggle.setAttribute('role', 'radiogroup');
  methodToggle.setAttribute('aria-labelledby', 'lotaje-method-label');

  // RFC-024 O6: native radios. One `name` makes the pair a single tab stop with the
  // arrow keys built in, so no roving tabindex or key handler is needed. The input is
  // stretched invisibly over its label (the label is the painted segment).
  const methodOptions = {} as Record<Method, HTMLInputElement>;
  for (const candidate of ['distance', 'prices'] as const) {
    const option = doc.createElement('label');
    option.className = 'lotaje-method-option';
    option.setAttribute('data-method', candidate);
    const input = doc.createElement('input');
    input.type = 'radio';
    input.name = 'lotaje-method';
    input.value = candidate;
    input.className = 'lotaje-method-input';
    input.addEventListener('change', () => {
      if (input.checked) onMethodOptionClick(candidate);
    });
    option.append(input, buildIcon(doc, METHOD_ICONS[candidate], 'lotaje-icon'));
    const label = doc.createElement('span');
    label.textContent = METHOD_LABELS[candidate];
    option.append(label);
    methodToggle.append(option);
    methodOptions[candidate] = input;
  }
  syncMethodOptions(methodOptions, state.method);
  method.append(methodLabel, methodToggle);

  const questionFieldsContainer = doc.createElement('div');
  questionFieldsContainer.className = 'lotaje-question-fields';
  const questionFields = buildZoneQuestionFields(doc, questionFieldsContainer, state, derived);

  root.append(method, questionFieldsContainer);

  return { root, questionFieldsContainer, questionFields, methodOptions };
}

/**
 * Selection is carried by the radio's native `checked` state for assistive technology
 * and by a filled segment visually (`--selected` on its label), never by colour alone.
 */
function syncMethodOptions(
  options: Readonly<Record<Method, HTMLInputElement>>,
  method: Method,
): void {
  for (const candidate of ['distance', 'prices'] as const) {
    const selected = candidate === method;
    const input = options[candidate];
    input.checked = selected;
    input.parentElement?.classList.toggle('lotaje-method-option--selected', selected);
  }
}

// ---- Zone 3 · La respuesta --------------------------------------------------
/**
 * No input lives in Zone 3, so unlike Zones 1-2 it is safe to fully rebuild
 * on every render — there is no focus/caret to preserve.
 *
 * The figure itself is the control (brief §2.4) — there is no separate
 * icon-only action to reach or to disable: click or `Enter` from any editable
 * field copies the bare two-decimal payload through the mounted realm's
 * clipboard (§7.5). This single-figure body is the PAGE's, with one account;
 * the companion answers with rows, one account included (`./accounts-view`).
 */
function buildZoneAnswerBody(doc: Document, container: HTMLElement, derived: LotajeDerived): void {
  container.innerHTML = '';

  const shell = doc.createElement('div');
  shell.className = 'lotaje-copy-shell';
  const feedback = doc.createElement('span');
  feedback.className = 'lotaje-copy-feedback';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  feedback.setAttribute('aria-atomic', 'true');

  if (derived.invalidReason !== null || !Number.isFinite(derived.lots)) {
    // Honest states REPLACE the lot figure — never sit beside it (product
    // design §5.3, brief §6). The `!Number.isFinite(derived.lots)` disjunct
    // (Wave 4 audit L-4) catches an extreme-but-parseable balance (e.g.
    // `1e400`, which overflows to Infinity) that passes every "positive"
    // check yet produces a non-finite lot figure — without it, the hero
    // rendered `formatLots(Infinity) = '—'` on an ENABLED copy button.
    //
    // D-3 disabled-not-hidden: with the glyph removed there is no separate
    // affordance left to disable, and the honest message now occupies the
    // figure's own slot. The no-jump guarantee it protected is unchanged and
    // still comes from `.lotaje-copy-shell`'s `min-height`, not from keeping a
    // dead control on screen.
    const message = doc.createElement('p');
    message.id = 'lotaje-copy-unavailable-reason';
    message.className = 'lotaje-invalid-state';
    message.setAttribute('role', 'alert');
    message.textContent = derived.invalidReason;

    shell.append(message, feedback);
    container.append(shell);
    return;
  }

  const hero = doc.createElement('div');
  hero.className = 'lotaje-hero';
  const copyAction = doc.createElement('button');
  copyAction.type = 'button';
  copyAction.className = 'lotaje-copy-action';
  const payload = formatLots(derived.lots);
  // The accessible name carries the FIGURE as well as the action: with a bare
  // «Copiar lotaje» the number itself never reached the accessibility tree.
  copyAction.setAttribute('aria-label', `Copiar ${payload} lotes`);
  copyAction.title = 'Copiar lotaje';
  const copyContent = doc.createElement('span');
  copyContent.className = 'lotaje-copy-content';
  const lotsValue = doc.createElement('span');
  lotsValue.className = 'lotaje-lots-value';
  lotsValue.textContent = payload;
  const lotsLabel = doc.createElement('span');
  lotsLabel.className = 'lotaje-lots-label';
  lotsLabel.textContent = 'lotes';
  copyContent.append(lotsValue, lotsLabel);
  copyAction.append(copyContent);
  copyAction.addEventListener('click', () => onCopyActionClick(copyAction, feedback, payload));
  hero.append(copyAction);
  shell.append(hero, feedback);
  container.append(shell);

  // The min-lot/rounding warning ACCOMPANIES the figure — never instead of it.
  if (derived.minLotWarning !== null) {
    const warning = doc.createElement('p');
    warning.className = 'lotaje-floor-warning';
    warning.setAttribute('role', 'alert');
    warning.textContent = derived.minLotWarning;
    container.append(warning);
  }
}

/**
 * The companion builds an EMPTY result body here and `render` fills it with the
 * rows. The page's target mark, «Tamaño de posición» title, explanatory hint and
 * standing note are not merely hidden there — they are never created. At
 * 320x340 each of them is a line of chrome competing with the figures the
 * window exists to show, and a permanent note that cannot be dismissed is the
 * kind of text a trader stops reading after the first session (the standing
 * «Valor aproximado…» note was never part of the companion and is not now).
 * Honest states (`invalidReason`, `minLotWarning`) are unaffected: they still
 * REPLACE or ACCOMPANY the figure, per row.
 */
function buildZoneAnswer(
  doc: Document,
  derived: LotajeDerived,
  companion: boolean,
): { root: HTMLElement; body: HTMLElement } {
  const root = doc.createElement('section');
  root.className = 'lotaje-zone lotaje-zone--answer';
  root.setAttribute('aria-label', 'La respuesta');

  const result = doc.createElement('div');
  result.className = 'lotaje-result';

  const body = doc.createElement('div');
  body.className = 'lotaje-result-body';

  if (companion) {
    result.append(body);
    root.append(result);
    return { root, body };
  }
  buildZoneAnswerBody(doc, body, derived);

  const mark = doc.createElement('span');
  mark.className = 'lotaje-result-mark';
  mark.append(buildIcon(doc, 'target', 'lotaje-icon'));

  const lede = doc.createElement('div');
  lede.className = 'lotaje-result-lede';
  const title = doc.createElement('h2');
  title.className = 'lotaje-result-title';
  title.textContent = 'Tamaño de posición';
  const hint = doc.createElement('p');
  hint.className = 'lotaje-result-hint';
  hint.textContent = RESULT_HINT;
  lede.append(title, hint);

  const note = doc.createElement('p');
  note.className = 'lotaje-result-note';
  note.textContent = RESULT_NOTE;

  result.append(mark, lede, body, note);
  root.append(result);
  return { root, body };
}

// ---- render ----------------------------------------------------------------
function render(): void {
  if (!refs || !currentDoc) return;
  invalidateCopyAttempt();
  if (quickEditIsStale()) dropQuickEditor();
  // An open quick edit is shown everywhere at once (the answer, the total, the status line and
  // the accounts table), and stored nowhere until it is saved.
  const { state, accounts } = shownState();
  // Row 0 IS account 1: its `derived` is exactly
  // `deriveLots(state, primarySizing(accounts))`, the call every
  // single-account path below uses (RFC-022 D.22.3, RFC-023 D.23.3).
  const multi = deriveAccounts(state, accounts);
  const derived = multi.rows[0].derived;
  const several = isMultiAccount(accounts);

  // Zone 1 — sync in place, never recreated.
  syncValue(refs.balanceInput, state.balanceText);
  syncPrimaryAccountControls(refs.riskFields, state, accounts, derived);
  const canonicalSymbol = canonicalSymbolOf(currentState);
  if (companionHost) syncCompanionSymbol(refs.symbolValue, canonicalSymbol);
  else refs.symbolValue.textContent = canonicalSymbol === '' ? 'Símbolo' : canonicalSymbol;
  syncAssetMark(refs.symbolMark, canonicalSymbol);
  for (const option of refs.assetOptions) {
    option.setAttribute(
      'aria-selected',
      String(option.getAttribute('data-symbol') === canonicalSymbol),
    );
  }
  // With several accounts the derived cell is the TOTAL requested risk across the
  // valid enabled accounts; a dash when none yields a figure.
  refs.riskUsd.textContent = several
    ? multi.validEnabledCount > 0
      ? formatMoney(multi.totalRequestedRiskUsd)
      : DASH
    : formatMoney(derived.requestedRiskUsd);
  refs.symbolBadge.hidden = !derived.isHeuristic;
  if (refs.headerCount) {
    const countText = companionCountText(multi);
    refs.headerCount.textContent = countText ?? '';
    refs.headerCount.hidden = countText === null;
  }
  syncCompanionHeader(currentDoc);
  if (refs.commonRiskValue && refs.riskSettingsTrigger) {
    const value = shownCommonRisk();
    const label = `Cambiar el riesgo de todas las cuentas, ${value}`;
    refs.commonRiskValue.textContent = value;
    refs.riskSettingsTrigger.setAttribute('aria-label', label);
    refs.riskSettingsTrigger.title = label;
  }

  // Accounts section — rebuilt ONLY when its structure changes (an account was
  // added/removed or the risk mode switched: discrete actions, never a
  // keystroke); otherwise values are synced in place so the field being typed
  // into keeps its focus and caret.
  if (!several) accountsEditorOpen = false;
  const accountsKey = accountsSectionKey(currentDoc, accounts);
  if (accountsKey !== refs.accountsKey) {
    const scrolled = refs.accounts.sheet?.root.scrollTop ?? 0;
    refs.accounts = buildAccountsStructure(
      currentDoc,
      refs.riskFields,
      refs.accountsRoot,
      accounts,
      multi,
    );
    refs.accountsKey = accountsKey;
    if (refs.accounts.sheet) refs.accounts.sheet.root.scrollTop = scrolled;
  } else {
    const syncSection = refs.accounts.sheet ? syncAccountsSheet : syncAccountsSection;
    syncSection(refs.accounts, {
      accounts,
      derived: multi,
      riskPctText: state.riskPctText,
      assetSymbol: canonicalSymbol,
    });
  }
  const open = quickEdit?.edit ?? null;
  const commonTrigger = refs.commonRiskValue
    ? refs.riskSettingsTrigger
    : refs.accounts.bar?.riskTool?.trigger;
  commonTrigger?.setAttribute('aria-expanded', String(open?.kind === 'common'));
  if (!companionHost) refs.result.classList.toggle('lotaje-result--multi', several);

  // Zone 2 — rebuilt ONLY on an actual method change (a discrete click, never
  // an implicit side effect of typing a keystroke); otherwise synced in place
  // so the field currently being typed into never loses focus/caret.
  if (currentState.method !== refs.questionFields.method) {
    refs.questionFields = buildZoneQuestionFields(
      currentDoc,
      refs.questionFieldsContainer,
      currentState,
      derived,
    );
  } else if (refs.questionFields.method === 'distance') {
    syncValue(refs.questionFields.input, currentState.distanceText);
    refs.questionFields.unit.textContent = derived.unitLabel;
  } else {
    syncValue(refs.questionFields.entry, currentState.entryText);
    syncValue(refs.questionFields.sl, currentState.slText);
  }
  if (refs.methodOptions) syncMethodOptions(refs.methodOptions, currentState.method);

  // Zone 3 — pending copy work is invalidated above, then the subtree is rebuilt.
  // The companion answers with rows even for ONE account (single mode is one row
  // named after account 1), and says where to pick the asset while there is none.
  if (several || companionHost) {
    const next = currentDoc.createElement('div');
    buildMultiAnswerBody(currentDoc, next, multi, {
      companion: companionHost,
      icon: buildIcon,
      onCopy: onCopyActionClick,
      notice: companionNotice(canonicalSymbol),
      quickEdit: several ? { open, onOpen: toggleQuickEdit } : null,
    });
    patchAnswerBody(refs.answerContainer, next, quickEditor?.root ?? null);
  } else {
    buildZoneAnswerBody(currentDoc, refs.answerContainer, derived);
  }

  const input = quickEditInput();
  if (quickEditor && input) {
    syncQuickEditor(quickEditor, input);
    placeQuickEditor();
  }
}

/**
 * Account 1's RFC-023 controls and the risk input's text, in place: the input
 * shows the text of the selected unit, the unit control and the broker select
 * mirror the model, and the muted symbol text names the sheet in use (`null`
 * without a broker or an asset → hidden).
 */
function syncPrimaryAccountControls(
  fields: RiskFields,
  state: LotajeState,
  accounts: AccountsState,
  derived: LotajeDerived,
): void {
  const sizing = primarySizing(accounts);
  syncValue(
    fields.riskPctInput,
    sizing.riskUnit === 'usd' ? sizing.riskUsdText : state.riskPctText,
  );
  if (fields.riskUnit) syncRiskUnitControl(fields.riskUnit, sizing.riskUnit);
  syncBrokerSelect(fields.brokerSelect, sizing.broker);
  fields.brokerSymbol.textContent = derived.brokerSymbol ?? '';
  fields.brokerSymbol.hidden = derived.brokerSymbol === null;
}

/** The companion's one-line answer when there is nothing to size yet; the missing asset wins. */
function companionNotice(canonicalSymbol: string): string | null {
  if (!companionHost) return null;
  if (canonicalSymbol === '') {
    return refs?.assetTrigger ? COMPANION_PICK_ASSET_NOTICE : COMPANION_NO_ASSET_NOTICE;
  }
  return currentState.distanceText.trim() === '' ? COMPANION_NO_STOP_NOTICE : null;
}

// ---- mount / unmount --------------------------------------------------------
/**
 * The 4th `mount` argument is an in-process hand-off (`getMountedAccounts()`
 * read by the companion adapter), not stored data, so the guard is shallow: a
 * non-null object whose `extras` is an array. Anything else is the cold start.
 */
function isAccountsState(value: unknown): value is AccountsState {
  return (
    value !== null &&
    typeof value === 'object' &&
    Array.isArray((value as Partial<Record<keyof AccountsState, unknown>>).extras)
  );
}

/**
 * Builds the Lotaje view into `doc`. An explicit third argument (including an
 * explicit `undefined`) is guarded per field and used as-is, never consulting
 * storage. An OMITTED third argument loads the persisted context via
 * `loadLotajeContext(win)` (Task C-2), merges it over `INITIAL_STATE`, and
 * runs it through the same per-field guard below — so a missing key,
 * malformed JSON/root, or a read failure all degrade to the identical P2
 * cold-start defaults. Neither path ever writes: the first save happens only
 * after a later actual context transition (see `transitionState`, above).
 * Precedence is decided by call ARITY (`rest.length`), not by the value
 * passed — an explicitly passed `undefined` still counts as "supplied" and
 * bypasses storage.
 * Idempotent: always tears down any previous mount first (see the module doc
 * above). Looks for an existing `#lotaje-mount` container in `doc`; creates one
 * on `doc.body` if none exists.
 */
export function mount(doc: Document, win: Window, ...rest: [LotajeState?, AccountsState?]): void {
  unmount();

  let container = doc.getElementById(LOTAJE_MOUNT_ID);
  if (!container) {
    container = doc.createElement('div');
    container.id = LOTAJE_MOUNT_ID;
    doc.body.appendChild(container);
  }
  container.innerHTML = '';

  currentDoc = doc;
  currentWindow = win;
  const initialState: LotajeState | undefined =
    rest.length === 0 ? { ...INITIAL_STATE, ...loadLotajeContext(win) } : rest[0];
  const supplied =
    initialState !== null && typeof initialState === 'object'
      ? (initialState as Partial<Record<keyof LotajeState, unknown>>)
      : {};
  currentState = {
    balanceText:
      typeof supplied.balanceText === 'string' ? supplied.balanceText : INITIAL_STATE.balanceText,
    riskPctText:
      typeof supplied.riskPctText === 'string' ? supplied.riskPctText : INITIAL_STATE.riskPctText,
    symbolText:
      typeof supplied.symbolText === 'string' ? supplied.symbolText : INITIAL_STATE.symbolText,
    method:
      supplied.method === 'distance' || supplied.method === 'prices'
        ? supplied.method
        : INITIAL_STATE.method,
    distanceText:
      typeof supplied.distanceText === 'string'
        ? supplied.distanceText
        : INITIAL_STATE.distanceText,
    entryText:
      typeof supplied.entryText === 'string' ? supplied.entryText : INITIAL_STATE.entryText,
    slText: typeof supplied.slText === 'string' ? supplied.slText : INITIAL_STATE.slText,
  };
  // RFC-022: accounts follow the same arity rule as the state. Omitted → load
  // from the mounted `win`; any explicit state argument → no storage at all and
  // the accounts are the 4th argument (a carried hand-off) or the cold start.
  currentAccounts =
    rest.length === 0
      ? loadLotajeAccounts(win)
      : isAccountsState(rest[1])
        ? rest[1]
        : INITIAL_ACCOUNTS;
  assetMenuOpen = false;
  riskSettingsOpen = false;
  accountsEditorOpen = false;
  sheetAccountId = null;
  companionHost = isCompanionDocument(doc);

  // The companion has no Precios: a state that arrives in it (carried from the page
  // or restored from storage) converts to Distancia through the SAME path the
  // method toggle uses — `switchMethod` converts, never resets — and persists once
  // through the one choke point. No DOM exists yet, so `render` is a no-op here.
  if (companionHost && currentState.method === 'prices') {
    transitionState(switchMethod(currentState));
  }

  // «Restored» = the context already holds what the question needs. In % that is a
  // size and a risk; in $ the risk amount is enough (the size is optional, D.23.2).
  const sizing = primarySizing(currentAccounts);
  const balance = parseDecimal(currentState.balanceText);
  const riskPct = parseDecimal(currentState.riskPctText);
  const riskUsd = parseDecimal(sizing.riskUsdText);
  const riskReady =
    sizing.riskUnit === 'usd'
      ? Number.isFinite(riskUsd) && riskUsd > 0
      : Number.isFinite(balance) && balance > 0 && Number.isFinite(riskPct) && riskPct > 0;
  const restored = riskReady && currentState.symbolText.trim() !== '';

  const root = doc.createElement('div');
  root.className = 'lotaje-root';

  const derived = deriveLots(currentState, sizing);
  // Built before the header and the context zone because BOTH of them are
  // possible parents for these three cells, and exactly one of them takes
  // ownership (see `RiskFields`).
  const riskFields = buildRiskFields(doc, currentState, derived);
  // The companion has no Contexto zone: its asset is in the header, and the
  // risk cells (built above, never attached) are carried but not shown.
  const headerAsset = companionHost ? buildHeaderAsset(doc, currentState, derived) : null;
  const header = buildHeader(
    doc,
    companionHost,
    sharesCommonRisk(currentAccounts),
    headerAsset?.root ?? null,
  );
  const zone1 = companionHost ? null : buildZoneContext(doc, currentState, derived, riskFields);
  const zone2 = buildZoneQuestion(doc, currentState, derived);
  const zone3 = buildZoneAnswer(doc, derived, companionHost);

  // The accounts section lives AFTER the summary row on the page and inside the
  // risk-settings panel in the companion. Its content is built once the host exists.
  const accountsRoot = doc.createElement('div');
  accountsRoot.className = 'lotaje-accounts-section';
  if (header.riskSettingsPanel) header.riskSettingsPanel.append(accountsRoot);
  else zone1?.root.append(accountsRoot);
  const accounts = buildAccountsStructure(
    doc,
    riskFields,
    accountsRoot,
    currentAccounts,
    deriveAccounts(currentState, currentAccounts),
  );

  root.append(header.root, ...(zone1 ? [zone1.root] : []), zone2.root, zone3.root);
  if (header.riskSettingsPanel) root.append(header.riskSettingsPanel);
  container.append(root);
  currentRoot = root;

  // Exactly one of the two sources exists: the page's selector, or the companion's
  // header text. `symbolValue`/`symbolMark`/`symbolBadge` are the same three pieces.
  const assetPieces = zone1 ?? headerAsset;
  if (!assetPieces) throw new Error('lotaje-view: no asset display was built');
  refs = {
    header: header.root,
    assetTrigger: assetPieces.assetTrigger,
    assetMenu: assetPieces.assetMenu,
    assetOptions: assetPieces.assetOptions,
    symbolValue: assetPieces.symbolValue,
    symbolMark: assetPieces.symbolMark,
    symbolBadge: assetPieces.symbolBadge,
    headerCount: headerAsset?.headerCount ?? null,
    balanceInput: riskFields.balanceInput,
    riskPctInput: riskFields.riskPctInput,
    riskUsd: riskFields.riskUsd,
    riskFields,
    accountsRoot,
    accounts,
    accountsKey: accountsSectionKey(doc, currentAccounts),
    riskSettingsTrigger: header.riskSettingsTrigger,
    riskSettingsPanel: header.riskSettingsPanel,
    commonRiskValue: header.commonRiskValue,
    questionZone: zone2.root,
    questionFieldsContainer: zone2.questionFieldsContainer,
    questionFields: zone2.questionFields,
    methodOptions: zone2.methodOptions,
    answerZone: zone3.root,
    answerContainer: zone3.body,
    result: zone3.body.parentElement as HTMLElement,
  };

  // The risk input and the broker/unit controls start from the stored accounts.
  syncPrimaryAccountControls(riskFields, currentState, currentAccounts, derived);

  root.addEventListener('focusin', onRootFocusIn);
  const visible = doc.defaultView?.visualViewport;
  visible?.addEventListener('resize', onVisibleAreaChange);
  visible?.addEventListener('scroll', onVisibleAreaChange);
  root.addEventListener('keydown', onRootKeyDown);

  // Zone 3 above was built for a single account on the page; carried or restored
  // extras need the multi-row answer and the total, and the companion's answer is
  // rows from the start — so run the one render path.
  if (companionHost || isMultiAccount(currentAccounts)) render();

  const questionInput: HTMLInputElement =
    refs.questionFields.method === 'distance' ? refs.questionFields.input : refs.questionFields.sl;

  // The companion exists to answer one question: it always opens on the stop.
  // (Its asset comes from the page and its sizes are not editable, so nothing
  // else there is ever the first thing to do.)
  if (companionHost) {
    questionInput.focus();
    if (doc.activeElement === questionInput) questionInput.select();
    return;
  }

  // On the page, an unrestored context starts on the account field — it is
  // the first thing to fill in.
  // Page with several accounts: account 1's size lives in the editor, which is
  // `hidden` at mount, so `focus()` there is a no-op. Land on the asset trigger
  // when the asset is what is missing, else on the toggle that reveals the field.
  const pageMultiUnrestored = !restored && refs.accounts.bar !== null;
  const initialInput: HTMLInputElement | null = !restored
    ? pageMultiUnrestored
      ? null
      : refs.balanceInput
    : questionInput;
  const initialFocus: HTMLElement | null =
    initialInput ??
    (pageMultiUnrestored && currentState.symbolText.trim() !== ''
      ? (refs.accounts.bar?.toggle ?? refs.assetTrigger)
      : refs.assetTrigger);
  initialFocus?.focus();
  if (initialInput && doc.activeElement === initialInput) initialInput.select();
}

/**
 * Tears down the mounted view: invalidates pending clipboard settlements,
 * clears the realm-owned feedback timer, explicitly removes D-5's stable root
 * focus/key listeners, removes the root subtree and its descendant listeners,
 * drops every realm/DOM reference, and resets sizing state. No document/window
 * listener is owned here; D-6 separately owns the companion adapter lifecycle.
 * Safe to call when nothing is mounted.
 */
export function unmount(): void {
  mountGeneration += 1;
  copyAttemptGeneration += 1;
  clearCurrentCopyFeedback();
  // Before `currentDoc` is dropped below — it is the realm the listeners are on.
  removeAssetDismissListener();
  removeRiskSettingsDismissListener();
  dropQuickEditor();
  fitMiniToVisibleArea(false);
  const visible = currentDoc?.defaultView?.visualViewport;
  visible?.removeEventListener('resize', onVisibleAreaChange);
  visible?.removeEventListener('scroll', onVisibleAreaChange);
  currentRoot?.removeEventListener('focusin', onRootFocusIn);
  currentRoot?.removeEventListener('keydown', onRootKeyDown);
  if (currentRoot?.parentNode) {
    currentRoot.parentNode.removeChild(currentRoot);
  }
  currentRoot = null;
  refs = null;
  currentDoc = null;
  currentWindow = null;
  currentState = INITIAL_STATE;
  currentAccounts = INITIAL_ACCOUNTS;
  assetMenuOpen = false;
  riskSettingsOpen = false;
  accountsEditorOpen = false;
  sheetAccountId = null;
  companionHost = false;
}
