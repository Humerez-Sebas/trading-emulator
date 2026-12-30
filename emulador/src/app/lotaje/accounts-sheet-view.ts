/**
 * RFC-024 D.24.12 — «Editar cuentas» on a phone: a full-screen dialog with the accounts and
 * nothing else (no stop distance, no lots to copy). Each account is one line; pressing it unfolds
 * its broker, name, size and risk, one account at a time, so eight fit a screen without scrolling.
 *
 * The same controls, callbacks and model as the page's table (`./accounts-view`), arranged
 * differently: builders and in-place sync only. `./lotaje-view` decides when the dialog is used,
 * whether it is open and which account is unfolded. It is a native modal `<dialog>`, so the
 * browser keeps focus inside it and draws it over the whole app, whatever contains it.
 */
import { MAX_ACCOUNTS, type AccountRow } from './accounts-model';
import {
  ACCOUNTS_EDITOR_ID,
  EDITOR_HEADING,
  TOGGLE_LABEL_OPEN,
  accountRiskText,
  buildAccountControls,
  buildAccountsBar,
  buildAccountsFoot,
  buildCounter,
  buildModeControl,
  buildSharedRiskSlot,
  finishAccountRow,
  labelName,
  resetPrimaryFields,
  syncAccountsSection,
  type AccountRowRefs,
  type AccountsCallbacks,
  type AccountsIconFactory,
  type AccountsSectionInput,
  type AccountsSectionRefs,
  type PrimaryFields,
} from './accounts-view';
import { NO_BROKER_LABEL, calculatorBrokerLabel } from './brokers';
import { DASH } from './format';
import { parseDecimal } from './parse-decimal';

const TITLE_ID = 'lotaje-sheet-title';
const COMMON_RISK_LABEL = 'Riesgo de todas';

/** One account's line and the fields it unfolds. */
interface SheetLineRefs {
  readonly id: string;
  readonly item: HTMLElement;
  readonly trigger: HTMLButtonElement;
  readonly name: HTMLElement;
  readonly detail: HTMLElement;
  readonly risk: HTMLElement;
  readonly panel: HTMLElement;
  /** Shared mode: the common risk, stated where the account's own field would be. */
  readonly common: HTMLElement | null;
  readonly remove: HTMLButtonElement;
}

export interface AccountsSheetRefs {
  readonly root: HTMLDialogElement;
  readonly lines: readonly SheetLineRefs[];
}

export interface AccountsSheetCallbacks extends AccountsCallbacks {
  /** The browser asks to close it (Escape, the back gesture) or already has. */
  onEditorClose(): void;
  /** The account to unfold; `null` folds the open one. */
  onAccountOpen(id: string | null): void;
}

function element(doc: Document, tag: string, className: string, text = ''): HTMLElement {
  const el = doc.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** «$100 000»: read at a glance, never typed back. */
function sizeText(balanceText: string): string {
  const size = parseDecimal(balanceText);
  if (!Number.isFinite(size) || size <= 0) return 'sin tamaño';
  const [whole, cents] = (Number.isInteger(size) ? String(size) : size.toFixed(2)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  return `$${grouped}${cents ? `.${cents}` : ''}`;
}

/** A visible caption over its field, which carries its own accessible name. */
function captioned(
  doc: Document,
  text: string,
  control: HTMLElement,
  aside: HTMLElement | null = null,
): HTMLElement {
  const group = element(doc, 'div', 'lotaje-sheet-group');
  const caption = element(doc, 'div', 'lotaje-sheet-caption');
  const label = element(doc, 'span', '', text);
  label.setAttribute('aria-hidden', 'true');
  caption.append(label, ...(aside ? [aside] : []));
  group.append(caption, control);
  return group;
}

function buildLine(
  doc: Document,
  row: AccountRow,
  perAccountRisk: boolean,
  cb: AccountsSheetCallbacks,
  icon: AccountsIconFactory,
  primary: PrimaryFields,
): { readonly line: SheetLineRefs; readonly refs: AccountRowRefs } {
  const item = element(doc, 'li', 'lotaje-sheet-account');
  item.setAttribute('data-account-id', row.id);
  const controls = buildAccountControls(
    doc,
    row,
    perAccountRisk,
    cb,
    icon(doc, 'trash', 'lotaje-icon'),
    primary,
  );
  controls.remove.classList.add('lotaje-sheet-remove');

  const check = element(doc, 'label', 'lotaje-sheet-check');
  check.append(controls.include);

  const trigger = doc.createElement('button');
  trigger.type = 'button';
  trigger.className = 'lotaje-sheet-open';
  const panelId = `lotaje-sheet-${row.id}`;
  trigger.setAttribute('aria-controls', panelId);
  const name = element(doc, 'span', 'lotaje-sheet-name');
  const detail = element(doc, 'span', 'lotaje-sheet-detail');
  const risk = element(doc, 'span', 'lotaje-sheet-risk');
  const who = element(doc, 'span', 'lotaje-sheet-who');
  who.append(name, detail);
  trigger.append(who, risk, icon(doc, 'chevron', 'lotaje-icon'));
  trigger.addEventListener('click', () =>
    cb.onAccountOpen(trigger.getAttribute('aria-expanded') === 'true' ? null : row.id),
  );

  const head = element(doc, 'div', 'lotaje-sheet-line');
  head.append(check, trigger, controls.remove);

  const common = controls.riskField ? null : element(doc, 'div', 'lotaje-sheet-common');
  const panel = element(doc, 'div', 'lotaje-sheet-panel');
  panel.id = panelId;
  panel.append(
    captioned(doc, 'Broker', controls.broker.root),
    captioned(doc, 'Nombre', controls.nameField),
    captioned(doc, 'Tamaño', controls.balanceField),
    captioned(doc, 'Riesgo', controls.riskField ?? common!, controls.riskUsd),
  );
  item.append(head, panel);

  const line = {
    id: row.id,
    item,
    trigger,
    name,
    detail,
    risk,
    panel,
    common,
    remove: controls.remove,
  };
  syncLine(line, row);
  return { line, refs: finishAccountRow(row, item, controls, '') };
}

function syncLine(line: SheetLineRefs, row: AccountRow): void {
  const risk = accountRiskText(row) ?? DASH;
  line.name.textContent = labelName(row.name);
  const broker = row.broker === null ? NO_BROKER_LABEL : calculatorBrokerLabel(row.broker);
  line.detail.textContent = `${broker} · ${sizeText(row.balanceText)}`;
  line.risk.textContent = risk;
  if (line.common) line.common.textContent = `${risk} · común`;
}

/** Clears `root` and builds the dialog for several accounts. The bar goes back to the caller. */
export function renderAccountsSheet(
  doc: Document,
  root: HTMLElement,
  input: AccountsSectionInput,
  cb: AccountsSheetCallbacks,
  icon: AccountsIconFactory,
  primary: PrimaryFields,
  state: { readonly open: boolean; readonly accountId: string | null },
): AccountsSectionRefs {
  const { accounts, derived } = input;
  const perAccountRisk = accounts.riskMode === 'per-account';
  root.replaceChildren();
  resetPrimaryFields(primary, true, perAccountRisk, false);

  const dialog = doc.createElement('dialog');
  dialog.id = ACCOUNTS_EDITOR_ID;
  dialog.className = 'lotaje-sheet';
  dialog.setAttribute('aria-labelledby', TITLE_ID);
  // Focusable by script only, so opening it does not throw the keyboard over the list.
  dialog.tabIndex = -1;
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cb.onEditorClose();
  });
  dialog.addEventListener('close', () => cb.onEditorClose());

  const title = element(doc, 'h2', 'lotaje-sheet-title', EDITOR_HEADING);
  title.id = TITLE_ID;
  const counter = buildCounter(doc, derived);
  const done = doc.createElement('button');
  done.type = 'button';
  done.className = 'lotaje-sheet-done';
  done.textContent = TOGGLE_LABEL_OPEN;
  done.addEventListener('click', () => cb.onEditorClose());
  const headings = element(doc, 'div', 'lotaje-sheet-headings');
  headings.append(title, counter);
  const head = element(doc, 'header', 'lotaje-sheet-head');
  head.append(headings, done);

  const mode = buildModeControl(doc, accounts.riskMode, cb);
  dialog.append(head, mode.root);
  if (!perAccountRisk) dialog.append(buildSharedRiskSlot(doc, primary, COMMON_RISK_LABEL));

  const list = element(doc, 'ul', 'lotaje-sheet-list');
  list.setAttribute('aria-label', 'Cuentas');
  // Seven or eight accounts share the screen in shorter lines.
  list.classList.toggle('lotaje-sheet-list--dense', derived.rows.length > 6);
  const built = derived.rows.map((row) => buildLine(doc, row, perAccountRisk, cb, icon, primary));
  list.append(...built.map(({ line }) => line.item));
  dialog.append(list);

  // With the list full there is nothing left to offer, and its room is what lets eight fit.
  const foot = derived.rows.length < MAX_ACCOUNTS ? buildAccountsFoot(doc, accounts, cb) : null;
  if (foot) dialog.append(foot.root);
  root.append(dialog);

  const bar = buildAccountsBar(doc, false, !perAccountRisk, cb, icon);
  bar.toggle.setAttribute('aria-haspopup', 'dialog');
  const refs: AccountsSectionRefs = {
    modeOptions: mode.options,
    rows: built.map((b) => b.refs),
    addButton: foot?.addButton ?? null,
    bar,
    editor: dialog,
    master: null,
    counter,
    risk: null,
    sheet: { root: dialog, lines: built.map(({ line }) => line) },
  };
  syncAccountsSheet(refs, input);
  syncSheetAccount(refs, state.accountId);
  syncAccountsSheetOpen(refs, state.open);
  return refs;
}

/** In-place sync for edits that never change the structure. */
export function syncAccountsSheet(refs: AccountsSectionRefs, input: AccountsSectionInput): void {
  // No symbol: half a phone's width fits «FundedNext», not «FundedNext · US30.cash».
  syncAccountsSection(refs, { ...input, assetSymbol: '' });
  refs.sheet?.lines.forEach((line, index) => {
    const row = input.derived.rows[index];
    if (row) syncLine(line, row);
  });
}

/** Unfolds one account and folds the rest. */
export function syncSheetAccount(refs: AccountsSectionRefs, accountId: string | null): void {
  for (const line of refs.sheet?.lines ?? []) {
    const open = line.id === accountId;
    line.item.classList.toggle('lotaje-sheet-account--open', open);
    line.trigger.setAttribute('aria-expanded', String(open));
    line.panel.hidden = !open;
    // Only beside the open account: away from where a finger lands to open one.
    line.remove.hidden = !open;
  }
}

/** Opens or closes the dialog. The page behind it keeps its status line and «Editar». */
export function syncAccountsSheetOpen(refs: AccountsSectionRefs, open: boolean): void {
  const dialog = refs.sheet?.root;
  if (!dialog) return;
  if (open && !dialog.open) {
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    fitAccountsSheet(refs);
  } else if (!open && dialog.open) {
    dialog.close();
  }
  refs.bar?.toggle.setAttribute('aria-expanded', String(open));
}

/**
 * The keyboard covers the page instead of shrinking it, and sometimes the browser also slides
 * the page up under it. While it is open the dialog is exactly the area left in sight, so its
 * heading and «Listo» stay on screen, and the account being typed into is brought inside.
 */
export function fitAccountsSheet(refs: AccountsSectionRefs): void {
  const dialog = refs.sheet?.root;
  const doc = dialog?.ownerDocument;
  const visible = doc?.defaultView?.visualViewport;
  if (!dialog || !doc || !visible) return;
  // A pinch zoom also shrinks the area in sight, but covers nothing: `scale` undoes it.
  const height = Math.round(visible.height * visible.scale);
  // Not `innerHeight`: iOS shrinks it too once it slides the page.
  const covered = height < doc.documentElement.clientHeight - 1;
  const before = dialog.style.height;
  dialog.style.top = covered ? `${Math.round(visible.offsetTop)}px` : '';
  dialog.style.height = covered ? `${height}px` : '';
  // Only when the room changed: sliding must not undo the trader's own scrolling.
  if (!covered || !dialog.open || dialog.style.height === before) return;
  const field = doc.activeElement;
  if (!field || field === dialog || !dialog.contains(field)) return;
  (field.closest('.lotaje-sheet-account') ?? field).scrollIntoView?.({ block: 'nearest' });
}
