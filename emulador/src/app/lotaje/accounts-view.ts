/**
 * RFC-022 Task T3 — DOM builders for the multi-account surfaces of the Lotaje
 * view: the accounts section (mode control, accounts list, «Agregar cuenta»)
 * and the multi-row answer. Framework-free like every sibling under `lotaje/`.
 *
 * NO module-level state. Every function receives its `doc`, its data and its
 * callbacks, and returns the element references the caller needs to sync in
 * place. `./lotaje-view` owns the state, the choke points, the copy lifecycle
 * and the decision of WHEN to rebuild (discrete actions: add, remove, mode
 * switch) versus WHEN to sync (typing, include toggle): this file only knows
 * HOW to build and how to sync.
 *
 * Account 1's size and risk inputs are NOT built here (D.22.1): they are the
 * existing `#lotaje-balance` / `#lotaje-risk` elements, handed in as
 * `primary` and reparented into account 1's row — never recreated, so their
 * listeners, focus and caret stay valid. The caller must return them to their
 * summary cells BEFORE re-rendering a section, because re-rendering clears the
 * section root and would otherwise destroy them.
 */
import {
  ACCOUNT_NAME_MAX,
  MAX_ACCOUNTS,
  MSG_NO_ENABLED_ACCOUNT,
  PRIMARY_ACCOUNT_ID,
  isMultiAccount,
  type AccountRow,
  type AccountsState,
  type MultiAccountDerived,
  type RiskMode,
} from './accounts-model';
import { DASH, formatLots, formatMoney } from './format';

/** Same signature as `lotaje-view`'s `buildIcon`; passed in so this file imports nothing from it. */
export type AccountsIconFactory = (
  doc: Document,
  name: 'copy' | 'check' | 'close',
  className: string,
) => Element;

export interface AccountsCallbacks {
  onAdd(): void;
  onModeSelect(mode: RiskMode): void;
  onModeKeyDown(event: KeyboardEvent): void;
  onToggle(id: string, enabled: boolean): void;
  onName(id: string, value: string): void;
  /** Extra accounts only: account 1's inputs keep their own handlers. */
  onBalance(id: string, value: string): void;
  onRisk(id: string, value: string): void;
  onRemove(id: string): void;
}

/** Account 1's own inputs and their field wrappers, reparented into its row. */
export interface PrimaryFields {
  readonly balanceField: HTMLElement;
  readonly balanceInput: HTMLInputElement;
  readonly riskField: HTMLElement;
  readonly riskInput: HTMLInputElement;
}

export interface AccountRowRefs {
  readonly id: string;
  readonly row: HTMLElement;
  readonly include: HTMLInputElement;
  readonly nameInput: HTMLInputElement;
  readonly balanceInput: HTMLInputElement;
  /** `null` in shared mode. Account 1's is `#lotaje-risk` itself. */
  readonly riskInput: HTMLInputElement | null;
  readonly riskUsd: HTMLElement;
  readonly remove: HTMLButtonElement;
}

export interface AccountsSectionRefs {
  /** `null` while there is a single account (D.22.4). */
  readonly modeOptions: Readonly<Record<RiskMode, HTMLButtonElement>> | null;
  readonly rows: readonly AccountRowRefs[];
  /** `null` in the companion: «Agregar cuenta» is page-only (D.22.8, amended). */
  readonly addButton: HTMLButtonElement | null;
}

export interface AccountsSectionInput {
  readonly accounts: AccountsState;
  readonly derived: MultiAccountDerived;
}

const MODE_LABELS: Readonly<Record<RiskMode, string>> = {
  shared: 'Mismo riesgo',
  'per-account': 'Riesgo por cuenta',
};
const MODES: readonly RiskMode[] = ['shared', 'per-account'];

/** Never lets an emptied name leave an accessible name dangling («Incluir »). */
function labelName(name: string): string {
  return name.trim() === '' ? 'cuenta' : name;
}

function syncValue(input: HTMLInputElement, text: string): void {
  if (input.value !== text) input.value = text;
}

/**
 * Structural identity of the section: anything that changes WHICH elements
 * exist (the set of accounts, the risk mode, the single↔multi switch) is in
 * the key; anything that only changes a value (typing, include toggle, name)
 * is not. The caller rebuilds when the key changes and syncs otherwise.
 */
export function accountsStructureKey(a: AccountsState): string {
  return isMultiAccount(a) ? `${a.riskMode}|${a.extras.map((e) => e.id).join(',')}` : 'single';
}

/** True for the numeric inputs this module builds (not the name field). */
export function isAccountNumericInput(target: EventTarget | null): boolean {
  const el = target as Element | null;
  return el !== null && typeof el.hasAttribute === 'function' && el.hasAttribute('data-numeric');
}

function buildInputField(
  doc: Document,
  input: HTMLInputElement,
  suffix: string | null,
  modifier: string,
): HTMLElement {
  const field = doc.createElement('div');
  field.className = `lotaje-field lotaje-field-${modifier}`;
  field.append(input);
  if (suffix !== null) {
    const unit = doc.createElement('span');
    unit.className = 'lotaje-field-suffix';
    unit.textContent = suffix;
    field.append(unit);
  }
  return field;
}

function buildNumericInput(
  doc: Document,
  id: string,
  field: 'balance' | 'risk',
  value: string,
  onInput: (value: string) => void,
): HTMLInputElement {
  const input = doc.createElement('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.name = `account-${field}-${id}`;
  input.className = 'ui-input';
  input.value = value;
  input.setAttribute('data-field', field);
  input.setAttribute('data-numeric', 'true');
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

function buildModeControl(
  doc: Document,
  mode: RiskMode,
  cb: AccountsCallbacks,
): { root: HTMLElement; options: Record<RiskMode, HTMLButtonElement> } {
  const group = doc.createElement('div');
  group.className = 'lotaje-mode-toggle';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Modo de riesgo');
  group.addEventListener('keydown', (event) => cb.onModeKeyDown(event as KeyboardEvent));

  const options = {} as Record<RiskMode, HTMLButtonElement>;
  for (const candidate of MODES) {
    const option = doc.createElement('button');
    option.type = 'button';
    option.className = 'lotaje-mode-option';
    option.setAttribute('role', 'radio');
    option.setAttribute('data-risk-mode', candidate);
    option.textContent = MODE_LABELS[candidate];
    option.addEventListener('click', () => cb.onModeSelect(candidate));
    group.append(option);
    options[candidate] = option;
  }
  syncModeOptions(options, mode);
  return { root: group, options };
}

/** Selection is carried by `aria-checked` and a filled surface, never colour alone. */
function syncModeOptions(options: Readonly<Record<RiskMode, HTMLButtonElement>>, mode: RiskMode) {
  for (const candidate of MODES) {
    const selected = candidate === mode;
    const option = options[candidate];
    option.setAttribute('aria-checked', String(selected));
    option.tabIndex = selected ? 0 : -1;
    option.classList.toggle('lotaje-mode-option--selected', selected);
  }
}

function buildAccountRow(
  doc: Document,
  row: AccountRow,
  perAccountRisk: boolean,
  cb: AccountsCallbacks,
  icon: AccountsIconFactory,
  primary: PrimaryFields,
): AccountRowRefs {
  const isPrimary = row.id === PRIMARY_ACCOUNT_ID;
  const item = doc.createElement('li');
  item.className = 'lotaje-account';
  item.classList.toggle('lotaje-account--risk', perAccountRisk);
  item.setAttribute('data-account-id', row.id);

  const include = doc.createElement('input');
  include.type = 'checkbox';
  include.className = 'lotaje-account-check';
  include.checked = row.enabled;
  include.addEventListener('change', () => cb.onToggle(row.id, include.checked));

  const nameInput = doc.createElement('input');
  nameInput.type = 'text';
  nameInput.name = `account-name-${row.id}`;
  nameInput.className = 'ui-input';
  nameInput.maxLength = ACCOUNT_NAME_MAX;
  nameInput.value = row.name;
  nameInput.autocomplete = 'off';
  nameInput.setAttribute('aria-label', 'Nombre de la cuenta');
  nameInput.setAttribute('data-field', 'name');
  nameInput.addEventListener('input', () => cb.onName(row.id, nameInput.value));
  const nameField = buildInputField(doc, nameInput, null, 'account-name');

  const balanceInput = isPrimary
    ? primary.balanceInput
    : buildNumericInput(doc, row.id, 'balance', row.balanceText, (v) => cb.onBalance(row.id, v));
  const balanceField = isPrimary
    ? primary.balanceField
    : buildInputField(doc, balanceInput, 'USD', 'balance');
  // The `data-field` hook is how specs and the Enter/select-on-focus rules find
  // account inputs; account 1's elements get it too (attribute only — they keep
  // their ids, names, classes and listeners).
  balanceInput.setAttribute('data-field', 'balance');

  let riskInput: HTMLInputElement | null = null;
  let riskField: HTMLElement | null = null;
  if (perAccountRisk) {
    riskInput = isPrimary
      ? primary.riskInput
      : buildNumericInput(doc, row.id, 'risk', row.effectiveRiskPctText, (v) =>
          cb.onRisk(row.id, v),
        );
    riskField = isPrimary ? primary.riskField : buildInputField(doc, riskInput, '%', 'risk');
    riskInput.setAttribute('data-field', 'risk');
  }

  const riskUsd = doc.createElement('span');
  riskUsd.className = 'lotaje-account-risk-usd';

  const remove = doc.createElement('button');
  remove.type = 'button';
  remove.className = 'lotaje-account-remove';
  remove.append(icon(doc, 'close', 'lotaje-icon'));
  remove.addEventListener('click', () => cb.onRemove(row.id));

  item.append(include, nameField, balanceField);
  if (riskField) item.append(riskField);
  item.append(riskUsd, remove);

  const refs: AccountRowRefs = {
    id: row.id,
    row: item,
    include,
    nameInput,
    balanceInput,
    riskInput,
    riskUsd,
    remove,
  };
  syncAccountRow(refs, row, isPrimary);
  return refs;
}

/**
 * Everything on a row that is a function of its data, applied in place. Account
 * 1's size/risk VALUES are not touched here: they are synced by the view's own
 * `syncValue(refs.balanceInput…)` lines, the same ones that serve single mode.
 */
function syncAccountRow(refs: AccountRowRefs, row: AccountRow, isPrimary: boolean): void {
  const name = labelName(row.name);
  refs.row.setAttribute('data-enabled', String(row.enabled));
  refs.row.classList.toggle('lotaje-account--off', !row.enabled);
  refs.include.checked = row.enabled;
  refs.include.setAttribute('aria-label', `Incluir ${name}`);
  syncValue(refs.nameInput, row.name);
  refs.balanceInput.setAttribute('aria-label', `Tamaño de ${name}`);
  if (!isPrimary) syncValue(refs.balanceInput, row.balanceText);
  if (refs.riskInput) {
    refs.riskInput.setAttribute('aria-label', `Riesgo de ${name}`);
    if (!isPrimary) syncValue(refs.riskInput, row.effectiveRiskPctText);
  }
  refs.riskUsd.textContent = formatMoney(row.derived.requestedRiskUsd);
  refs.remove.setAttribute('aria-label', `Quitar ${name}`);
  refs.remove.title = `Quitar ${name}`;
}

/**
 * Clears `root` and builds the section for the current accounts. In single
 * mode that is just «Agregar cuenta» (D.22.4); account 1's inputs are then left
 * untouched wherever the caller put them.
 */
export function renderAccountsSection(
  doc: Document,
  root: HTMLElement,
  input: AccountsSectionInput,
  cb: AccountsCallbacks,
  icon: AccountsIconFactory,
  primary: PrimaryFields,
  allowAdd: boolean,
): AccountsSectionRefs {
  root.innerHTML = '';
  const { accounts, derived } = input;
  const multi = isMultiAccount(accounts);
  const perAccountRisk = multi && accounts.riskMode === 'per-account';

  // Account 1's inputs carry an account-specific name only when they sit in a
  // list of several; alone they keep the plain `<label for>` they were built with.
  // The same holds for the `data-field` hook: absent whenever the element is not
  // inside an account row, so single mode is today's DOM attribute for attribute.
  if (!multi) {
    primary.balanceInput.removeAttribute('aria-label');
    primary.balanceInput.removeAttribute('data-field');
  }
  if (!perAccountRisk) {
    primary.riskInput.removeAttribute('aria-label');
    primary.riskInput.removeAttribute('data-field');
  }

  let modeOptions: Record<RiskMode, HTMLButtonElement> | null = null;
  const rows: AccountRowRefs[] = [];
  if (multi) {
    const mode = buildModeControl(doc, accounts.riskMode, cb);
    modeOptions = mode.options;
    root.append(mode.root);

    const list = doc.createElement('ul');
    list.className = 'lotaje-accounts';
    for (const row of derived.rows) {
      const refs = buildAccountRow(doc, row, perAccountRisk, cb, icon, primary);
      rows.push(refs);
      list.append(refs.row);
    }
    root.append(list);
  }

  // Creating accounts is a rare context change; the companion is for copying.
  let addButton: HTMLButtonElement | null = null;
  if (allowAdd) {
    addButton = doc.createElement('button');
    addButton.type = 'button';
    addButton.className = 'lotaje-add-account';
    addButton.textContent = 'Agregar cuenta';
    if (1 + accounts.extras.length >= MAX_ACCOUNTS) {
      addButton.disabled = true;
      addButton.title = `Máximo ${MAX_ACCOUNTS} cuentas`;
    }
    addButton.addEventListener('click', () => cb.onAdd());
    root.append(addButton);
  }

  return { modeOptions, rows, addButton };
}

/** In-place sync for edits that never change the section's structure. */
export function syncAccountsSection(refs: AccountsSectionRefs, input: AccountsSectionInput): void {
  const { accounts, derived } = input;
  if (refs.modeOptions) syncModeOptions(refs.modeOptions, accounts.riskMode);
  refs.rows.forEach((rowRefs, index) => {
    const row = derived.rows[index];
    if (row) syncAccountRow(rowRefs, row, rowRefs.id === PRIMARY_ACCOUNT_ID);
  });
}

// ---- Zone 3 · multi-row answer ---------------------------------------------

export interface MultiAnswerDeps {
  readonly companion: boolean;
  readonly icon: AccountsIconFactory;
  /** `lotaje-view`'s copy lifecycle: one handler, every row's button and feedback. */
  readonly onCopy: (button: HTMLButtonElement, feedback: HTMLElement, payload: string) => void;
}

function showsFigure(row: AccountRow): boolean {
  return row.derived.invalidReason === null && Number.isFinite(row.derived.lots);
}

function buildMessage(doc: Document, text: string, id?: string): HTMLElement {
  const message = doc.createElement('p');
  if (id) message.id = id;
  message.className = 'lotaje-invalid-state';
  message.setAttribute('role', 'alert');
  message.textContent = text;
  return message;
}

function buildFeedback(doc: Document): HTMLElement {
  const feedback = doc.createElement('span');
  feedback.className = 'lotaje-copy-feedback';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  feedback.setAttribute('aria-atomic', 'true');
  return feedback;
}

function buildAnswerRow(doc: Document, row: AccountRow, deps: MultiAnswerDeps): HTMLElement {
  const item = doc.createElement('li');
  item.className = 'lotaje-answer-row';
  item.setAttribute('data-account-id', row.id);

  const name = doc.createElement('span');
  name.className = 'lotaje-answer-name';
  name.textContent = row.name;
  item.append(name);

  const d = row.derived;
  if (!showsFigure(row)) {
    // An honest state REPLACES the figure, per account (product design §5.3).
    item.append(buildMessage(doc, d.invalidReason ?? DASH));
    return item;
  }

  const payload = formatLots(d.lots);
  const figure = doc.createElement('div');
  figure.className = 'lotaje-answer-figure';
  const feedback = buildFeedback(doc);
  const copyAction = doc.createElement('button');
  copyAction.type = 'button';
  copyAction.className = 'lotaje-copy-action';
  // The account name is part of the accessible name: a correct figure copied
  // from the wrong row is the one error this surface cannot afford (RFC-022 §8).
  copyAction.setAttribute('aria-label', `Copiar ${payload} lotes de ${labelName(row.name)}`);
  copyAction.title = 'Copiar lotaje';
  const content = doc.createElement('span');
  content.className = 'lotaje-copy-content';
  const value = doc.createElement('span');
  value.className = 'lotaje-lots-value';
  value.textContent = payload;
  const label = doc.createElement('span');
  label.className = 'lotaje-lots-label';
  label.textContent = 'lotes';
  content.append(value, label);
  copyAction.append(content);
  if (deps.companion) {
    // The compact row hides the «Copiado» word, so colour alone would be the
    // only success cue: the check glyph replaces the copy glyph (CSS, keyed on
    // `--copied`). Both are decorative; the live region still announces.
    copyAction.append(
      deps.icon(doc, 'copy', 'lotaje-copy-glyph lotaje-copy-glyph--copy'),
      deps.icon(doc, 'check', 'lotaje-copy-glyph lotaje-copy-glyph--check'),
    );
  }
  copyAction.addEventListener('click', () => deps.onCopy(copyAction, feedback, payload));
  figure.append(copyAction, feedback);
  item.append(figure);

  // The min-lot/rounding warning ACCOMPANIES the figure, never replaces it.
  if (d.minLotWarning !== null) {
    const warning = doc.createElement('p');
    warning.className = 'lotaje-floor-warning';
    warning.setAttribute('role', 'alert');
    warning.textContent = d.minLotWarning;
    item.append(warning);
  }
  return item;
}

/**
 * Rebuilds the whole answer (no input lives here, so there is no caret to
 * keep). One row per ENABLED account; every row has its own copy button and
 * its own `lotaje-copy-feedback`, and the footer states the total real risk.
 */
export function buildMultiAnswerBody(
  doc: Document,
  container: HTMLElement,
  multi: MultiAccountDerived,
  deps: MultiAnswerDeps,
): void {
  container.innerHTML = '';
  const enabled = multi.rows.filter((r) => r.enabled);

  if (enabled.length === 0) {
    container.append(buildMessage(doc, MSG_NO_ENABLED_ACCOUNT, 'lotaje-copy-unavailable-reason'));
    return;
  }

  // Every enabled account failing for the SAME reason (e.g. the stop is blank)
  // is one problem, not N: say it once.
  const first = enabled[0].derived.invalidReason;
  if (first !== null && enabled.every((r) => r.derived.invalidReason === first)) {
    container.append(buildMessage(doc, first, 'lotaje-copy-unavailable-reason'));
    return;
  }

  const list = doc.createElement('ul');
  list.className = 'lotaje-answer-rows';
  for (const row of enabled) list.append(buildAnswerRow(doc, row, deps));
  container.append(list);

  if (multi.validEnabledCount > 0) {
    const n = multi.validEnabledCount;
    const total = doc.createElement('p');
    total.className = 'lotaje-answer-total';
    total.textContent = `Riesgo total: ${formatMoney(multi.totalActualRiskUsd)} en ${n} ${
      n === 1 ? 'cuenta' : 'cuentas'
    }`;
    container.append(total);
  }
}
