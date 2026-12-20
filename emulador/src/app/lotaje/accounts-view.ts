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
  DEFAULT_PRIMARY_NAME,
  MAX_ACCOUNTS,
  MSG_NO_ENABLED_ACCOUNT,
  PRIMARY_ACCOUNT_ID,
  isMultiAccount,
  type AccountRow,
  type AccountsState,
  type MultiAccountDerived,
  type RiskMode,
} from './accounts-model';
import {
  CALCULATOR_BROKERS,
  NO_BROKER_LABEL,
  calculatorBrokerLabel,
  calculatorBrokerOptionLabel,
  isCalculatorBrokerId,
  type CalculatorBrokerId,
} from './brokers';
import { DASH, formatLots, formatMoney } from './format';
import { parseDecimal } from './parse-decimal';
import type { RiskUnit } from './sizing-view-model';

/** Same signature as `lotaje-view`'s `buildIcon`; passed in so this file imports nothing from it. */
export type AccountsIconFactory = (
  doc: Document,
  name: 'copy' | 'check' | 'close',
  className: string,
) => Element;

export interface AccountsCallbacks {
  onAdd(): void;
  onModeSelect(mode: RiskMode): void;
  /** RFC-024: the master checkbox includes (`true`) or excludes (`false`) every account. */
  onToggleAll(enabled: boolean): void;
  /** Page only: opens/closes the account editor (D.22.4 amendment). */
  onEditorToggle(): void;
  onToggle(id: string, enabled: boolean): void;
  onName(id: string, value: string): void;
  /** Extra accounts only: account 1's inputs keep their own handlers. */
  onBalance(id: string, value: string): void;
  onRisk(id: string, value: string): void;
  /** RFC-023, extra accounts only: account 1's broker select and unit control keep their own handlers. */
  onBroker(id: string, broker: CalculatorBrokerId | null): void;
  onRiskUnit(id: string, unit: RiskUnit): void;
  onRemove(id: string): void;
  /** Companion only: the risk settings' «Listo» button. */
  onSettingsDone(): void;
}

/** RFC-023 D.23.6 — the compact %/$ radiogroup that lives inside a risk field. */
export interface RiskUnitControl {
  readonly root: HTMLElement;
  readonly options: Readonly<Record<RiskUnit, HTMLButtonElement>>;
}

/** RFC-023 D.23.1 — a labelled native `<select>` of brokers. */
export interface BrokerFieldRefs {
  readonly root: HTMLElement;
  readonly select: HTMLSelectElement;
}

/** Account 1's own inputs and their field wrappers, reparented into its row. */
export interface PrimaryFields {
  readonly balanceField: HTMLElement;
  readonly balanceInput: HTMLInputElement;
  readonly riskField: HTMLElement;
  readonly riskInput: HTMLInputElement;
  /** RFC-023: account 1's broker select, reparented like the fields above. */
  readonly brokerField: HTMLElement;
  readonly brokerSelect: HTMLSelectElement;
  /** RFC-023: the unit control inside `riskField`; `null` in the companion (T4: static suffix there). */
  readonly riskUnit: RiskUnitControl | null;
}

export interface AccountRowRefs {
  readonly id: string;
  readonly row: HTMLElement;
  readonly include: HTMLInputElement;
  readonly nameInput: HTMLInputElement;
  readonly balanceInput: HTMLInputElement;
  readonly brokerSelect: HTMLSelectElement;
  /** `null` in shared mode. Account 1's is `#lotaje-risk` itself. */
  readonly riskInput: HTMLInputElement | null;
  /** `null` in shared mode (the common field carries it) and in the companion. */
  readonly riskUnit: RiskUnitControl | null;
  readonly riskUsd: HTMLElement;
  readonly remove: HTMLButtonElement;
}

/** The page's rest-state context line: «3 cuentas · riesgo por cuenta» + the editor toggle. */
export interface AccountsBarRefs {
  /** A summary cell; the CALLER attaches it to the summary row (it lives beside the asset). */
  readonly root: HTMLElement;
  readonly status: HTMLElement;
  /** RFC-024 T3: «Editar cuentas», shown in the status line's place while the editor is open. */
  readonly heading: HTMLElement;
  readonly toggle: HTMLButtonElement;
}

/** One line of the companion's risk settings: name · % input (per-account only) · requested $. */
export interface RiskRowRefs {
  readonly id: string;
  readonly row: HTMLElement;
  readonly name: HTMLElement;
  /** `null` in shared / single mode, where the line is read-only. */
  readonly riskInput: HTMLInputElement | null;
  /**
   * RFC-023 D.23.6: the static «%» / «$» suffix of an EXTRA account's field, synced in
   * place from its unit. `null` for account 1 (its suffix belongs to the view's
   * primary field, synced by `syncPrimaryAccountControls`) and where there is no input.
   */
  readonly riskSuffix: HTMLElement | null;
  readonly riskUsd: HTMLElement;
}

/** The companion's risk settings (D.22.8 amendment of 2026-12-05); `null` on the page. */
export interface CompanionRiskRefs {
  readonly rows: readonly RiskRowRefs[];
  readonly done: HTMLButtonElement;
}

export interface AccountsSectionRefs {
  /** `null` while there is a single account (D.22.4). */
  readonly modeOptions: Readonly<Record<RiskMode, HTMLInputElement>> | null;
  readonly rows: readonly AccountRowRefs[];
  /** `null` in the companion: «Agregar cuenta» is page-only (D.22.8, amended). */
  readonly addButton: HTMLButtonElement | null;
  /** Page with several accounts only (D.22.4 amendment); `null` otherwise. */
  readonly bar: AccountsBarRefs | null;
  readonly editor: HTMLElement | null;
  /** RFC-024 D.24.5, page with several accounts: the «Incluir todas las cuentas» checkbox. */
  readonly master: HTMLInputElement | null;
  /** RFC-024 D.24.5: the editor's live counter («4 de 5 activas · Riesgo total $2245.50»). */
  readonly counter: HTMLElement | null;
  /** Companion only: the risk-only settings that replaced the account editor there. */
  readonly risk: CompanionRiskRefs | null;
}

export interface AccountsSectionInput {
  readonly accounts: AccountsState;
  readonly derived: MultiAccountDerived;
  /** Account 1's / the shared risk text, for the status line («1 % cada una»). */
  readonly riskPctText: string;
  /**
   * RFC-024: the canonical symbol of the current asset (`''` = none). The editor's broker
   * options read «Broker · SÍMBOLO» from it; absent = no symbols.
   */
  readonly assetSymbol?: string;
}

/**
 * Which host the section is built for. The companion builds ONLY the risk
 * settings (D.22.8 amendment of 2026-12-05: sizes, include, remove, add and the
 * risk mode are the page's business); the page uses the «Respuesta primero»
 * composition (D.22.4 amendment).
 */
export type AccountsLayout =
  | { readonly kind: 'companion' }
  | { readonly kind: 'page'; readonly editorOpen: boolean };

export const ACCOUNTS_EDITOR_ID = 'lotaje-accounts-editor';
const TOGGLE_LABEL_CLOSED = 'Editar cuentas';
const TOGGLE_LABEL_OPEN = 'Listo';

const MODE_LABELS: Readonly<Record<RiskMode, string>> = {
  shared: 'Mismo para todas',
  'per-account': 'Por cuenta',
};
const MODES: readonly RiskMode[] = ['shared', 'per-account'];

/** RFC-024 D.24.5. */
const EXCLUDED_LABEL = 'Excluida';
const MASTER_LABEL = 'Incluir todas las cuentas';

const RISK_UNITS: readonly RiskUnit[] = ['pct', 'usd'];
const RISK_UNIT_LABELS: Readonly<Record<RiskUnit, string>> = { pct: '%', usd: '$' };
const RISK_UNIT_NAMES: Readonly<Record<RiskUnit, string>> = { pct: 'Porcentaje', usd: 'Dólares' };
/** Accessible name of the unit control for account 1 alone, or for the common field. */
export const RISK_UNIT_LABEL = 'Unidad del riesgo';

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

/**
 * «3 cuentas · riesgo por cuenta» / «2 de 3 cuentas activas · 1 % cada una».
 * Shared mode names the % only when it parses positive, else «mismo riesgo».
 */
export function accountsStatusText(
  accounts: AccountsState,
  derived: MultiAccountDerived,
  riskPctText: string,
): string {
  const total = derived.rows.length;
  const active = derived.enabledCount;
  const count = active === total ? `${total} cuentas` : `${active} de ${total} cuentas activas`;
  let mode = 'riesgo por cuenta';
  if (accounts.riskMode === 'shared') {
    // RFC-023 D.23.6: the common field's unit is account 1's.
    const common = derived.rows[0];
    if (common.effectiveRiskUnit === 'usd') {
      const usd = parseDecimal(common.effectiveRiskUsdText);
      mode = Number.isFinite(usd) && usd > 0 ? `${formatMoney(usd)} cada una` : 'mismo riesgo';
    } else {
      const pct = parseDecimal(riskPctText);
      mode = Number.isFinite(pct) && pct > 0 ? `${riskPctText.trim()} % cada una` : 'mismo riesgo';
    }
  }
  return `${count} · ${mode}`;
}

function buildAccountsBar(
  doc: Document,
  text: string,
  open: boolean,
  cb: AccountsCallbacks,
): AccountsBarRefs {
  const root = doc.createElement('div');
  root.className = 'lotaje-summary-cell lotaje-summary-cell--accounts';
  const status = doc.createElement('span');
  status.className = 'lotaje-accounts-status';
  status.textContent = text;
  const toggle = doc.createElement('button');
  toggle.type = 'button';
  toggle.className = 'lotaje-accounts-toggle';
  toggle.setAttribute('aria-controls', ACCOUNTS_EDITOR_ID);
  toggle.addEventListener('click', () => cb.onEditorToggle());
  const heading = doc.createElement('h2');
  heading.className = 'lotaje-accounts-heading';
  heading.textContent = TOGGLE_LABEL_CLOSED;
  root.append(status, heading, toggle);
  const bar = { root, status, heading, toggle };
  syncAccountsEditorOpen({ bar, editor: null }, open);
  return bar;
}

/** Applies the open state to the toggle and, when present, the editor region. */
export function syncAccountsEditorOpen(
  refs: Pick<AccountsSectionRefs, 'bar' | 'editor'>,
  open: boolean,
): void {
  if (refs.editor) refs.editor.hidden = !open;
  if (refs.bar) {
    // The editor's own counter carries the counts while it is open, so the bar names the mode.
    refs.bar.status.hidden = open;
    refs.bar.heading.hidden = !open;
    refs.bar.toggle.textContent = open ? TOGGLE_LABEL_OPEN : TOGGLE_LABEL_CLOSED;
    // RFC-024: «Listo» is the editor's primary action.
    refs.bar.toggle.classList.toggle('lotaje-accounts-toggle--primary', open);
    refs.bar.toggle.setAttribute('aria-expanded', String(open));
  }
}

/** `trailing`: a plain unit text (static suffix), a ready control (the %/$ unit), or nothing. */
function buildInputField(
  doc: Document,
  input: HTMLInputElement,
  trailing: string | Node | null,
  modifier: string,
): HTMLElement {
  const field = doc.createElement('div');
  field.className = `lotaje-field lotaje-field-${modifier}`;
  field.append(input);
  if (typeof trailing === 'string') {
    const unit = doc.createElement('span');
    unit.className = 'lotaje-field-suffix';
    unit.textContent = trailing;
    field.append(unit);
  } else if (trailing !== null) {
    field.append(trailing);
  }
  return field;
}

/** Keeps `.value` in step without disturbing a field being typed into. */
function syncSelect(select: HTMLSelectElement, value: string): void {
  if (select.value !== value) select.value = value;
}

/**
 * RFC-023 D.23.1/D.23.7 — a native `<select>`: «Sin broker» first, then the
 * list in `CALCULATOR_BROKERS` order. Its accessible name is set by the caller
 * (a `<label for>` for account 1 alone, `aria-label` «Broker de {name}» in a row).
 */
export function buildBrokerField(
  doc: Document,
  id: string | null,
  name: string,
  onChange: (broker: CalculatorBrokerId | null) => void,
): BrokerFieldRefs {
  const root = doc.createElement('div');
  root.className = 'lotaje-broker-field';
  const select = doc.createElement('select');
  if (id !== null) select.id = id;
  select.name = name;
  select.className = 'lotaje-broker-select';
  const none = doc.createElement('option');
  none.value = '';
  none.textContent = NO_BROKER_LABEL;
  select.append(none);
  for (const broker of CALCULATOR_BROKERS) {
    const option = doc.createElement('option');
    option.value = broker.id;
    option.textContent = broker.label;
    select.append(option);
  }
  select.addEventListener('change', () =>
    onChange(isCalculatorBrokerId(select.value) ? select.value : null),
  );
  root.append(select);
  return { root, select };
}

/** Applies a broker to its select (`null` = «Sin broker»). */
export function syncBrokerSelect(select: HTMLSelectElement, broker: CalculatorBrokerId | null) {
  syncSelect(select, broker ?? '');
}

/**
 * RFC-024 D.24.5 — the options of an editor row read «Broker · SÍMBOLO» for the current
 * asset; `withSymbols = false` restores the plain broker names (single account, companion).
 * Only the text changes: values, order and the selection are untouched.
 */
export function syncBrokerOptionLabels(
  select: HTMLSelectElement,
  assetSymbol: string,
  withSymbols: boolean,
): void {
  for (const option of Array.from(select.options)) {
    if (!isCalculatorBrokerId(option.value)) continue;
    const text = withSymbols
      ? calculatorBrokerOptionLabel(option.value, assetSymbol)
      : calculatorBrokerLabel(option.value);
    if (option.textContent !== text) option.textContent = text;
  }
}

/**
 * RFC-023 D.23.2/D.23.7 — the `%` | `$` unit of a risk field, with the same
 * mechanics as the mode control (`role=radiogroup`/`radio`, `aria-checked`,
 * roving tabindex, arrows select). The state is never colour alone: `aria-checked`
 * plus a filled surface and heavier label. `onSelect` runs the model operation;
 * the group is synced in place, so focus survives the change.
 */
export function buildRiskUnitControl(
  doc: Document,
  unit: RiskUnit,
  label: string,
  onSelect: (unit: RiskUnit) => void,
): RiskUnitControl {
  const group = doc.createElement('div');
  group.className = 'lotaje-unit-toggle';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const options = {} as Record<RiskUnit, HTMLButtonElement>;
  for (const candidate of RISK_UNITS) {
    const option = doc.createElement('button');
    option.type = 'button';
    option.className = 'lotaje-unit-option';
    option.setAttribute('role', 'radio');
    option.setAttribute('data-risk-unit', candidate);
    option.setAttribute('aria-label', RISK_UNIT_NAMES[candidate]);
    option.textContent = RISK_UNIT_LABELS[candidate];
    option.addEventListener('click', () => onSelect(candidate));
    group.append(option);
    options[candidate] = option;
  }
  group.addEventListener('keydown', (event) => {
    const key = (event as KeyboardEvent).key;
    const e = event as KeyboardEvent;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'ArrowUp' && key !== 'ArrowDown') {
      return;
    }
    e.preventDefault();
    const next: RiskUnit = options.pct.getAttribute('aria-checked') === 'true' ? 'usd' : 'pct';
    onSelect(next);
    options[next].focus();
  });
  const control: RiskUnitControl = { root: group, options };
  syncRiskUnitControl(control, unit);
  return control;
}

export function syncRiskUnitControl(control: RiskUnitControl, unit: RiskUnit): void {
  for (const candidate of RISK_UNITS) {
    const selected = candidate === unit;
    const option = control.options[candidate];
    option.setAttribute('aria-checked', String(selected));
    option.tabIndex = selected ? 0 : -1;
    option.classList.toggle('lotaje-unit-option--selected', selected);
  }
}

/** The text a risk field shows: the selected unit's own, never converted (P4). */
function riskText(row: AccountRow): string {
  return row.effectiveRiskUnit === 'usd' ? row.effectiveRiskUsdText : row.effectiveRiskPctText;
}

/** The static suffix a companion line shows for the unit of the text it edits. */
function riskUnitSuffix(row: AccountRow): string {
  return row.effectiveRiskUnit === 'usd' ? '$' : '%';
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

/**
 * RFC-024 O6 — «Riesgo: Mismo para todas | Por cuenta» as native radios. One `name` makes the
 * pair a single tab stop with the arrow keys built in, so no roving tabindex or key handler is
 * needed; each input is stretched invisibly over its label (the label is the painted segment).
 */
function buildModeControl(
  doc: Document,
  mode: RiskMode,
  cb: AccountsCallbacks,
): { root: HTMLElement; group: HTMLElement; options: Record<RiskMode, HTMLInputElement> } {
  const root = doc.createElement('div');
  root.className = 'lotaje-mode';
  const caption = doc.createElement('span');
  caption.className = 'lotaje-mode-label';
  caption.setAttribute('aria-hidden', 'true');
  caption.textContent = 'Riesgo';
  const group = doc.createElement('div');
  group.className = 'lotaje-mode-toggle';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Modo de riesgo');

  const options = {} as Record<RiskMode, HTMLInputElement>;
  for (const candidate of MODES) {
    const option = doc.createElement('label');
    option.className = 'lotaje-mode-option';
    option.setAttribute('data-risk-mode', candidate);
    const input = doc.createElement('input');
    input.type = 'radio';
    input.name = 'lotaje-risk-mode';
    input.value = candidate;
    input.className = 'lotaje-mode-input';
    input.addEventListener('change', () => {
      if (input.checked) cb.onModeSelect(candidate);
    });
    const text = doc.createElement('span');
    text.textContent = MODE_LABELS[candidate];
    option.append(input, text);
    group.append(option);
    options[candidate] = input;
  }
  syncModeOptions(options, mode);
  root.append(caption, group);
  return { root, group, options };
}

/** Selection is the radio's native `checked` plus a filled segment, never colour alone. */
function syncModeOptions(options: Readonly<Record<RiskMode, HTMLInputElement>>, mode: RiskMode) {
  for (const candidate of MODES) {
    const selected = candidate === mode;
    const input = options[candidate];
    if (input.checked !== selected) input.checked = selected;
    input.parentElement?.classList.toggle('lotaje-mode-option--selected', selected);
  }
}

/** A table cell with an explicit `cell` role (O5) and, stacked, a visible caption for its field. */
function buildCell(doc: Document, kind: string, caption: string | null): HTMLTableCellElement {
  const cell = doc.createElement('td');
  cell.className = `lotaje-cell lotaje-cell--${kind}`;
  cell.setAttribute('role', 'cell');
  if (caption !== null) cell.append(buildCellCaption(doc, caption));
  return cell;
}

/**
 * The label a stacked card shows over its field (CSS hides it in the wide table, where the
 * column head carries it). Decorative for assistive technology: the field has its own name.
 */
function buildCellCaption(doc: Document, text: string): HTMLElement {
  const caption = doc.createElement('span');
  caption.className = 'lotaje-cell-caption';
  caption.setAttribute('aria-hidden', 'true');
  caption.textContent = text;
  return caption;
}

/** A 16 px checkbox inside a >= 24 x 24 target; the word beside it shows only when stacked. */
function buildCheckTarget(
  doc: Document,
  input: HTMLInputElement,
  caption: string,
): HTMLLabelElement {
  const target = doc.createElement('label');
  target.className = 'lotaje-check-target';
  target.append(input, buildCellCaption(doc, caption));
  return target;
}

function buildAccountRow(
  doc: Document,
  row: AccountRow,
  perAccountRisk: boolean,
  cb: AccountsCallbacks,
  icon: AccountsIconFactory,
  primary: PrimaryFields,
  assetSymbol: string,
): AccountRowRefs {
  const isPrimary = row.id === PRIMARY_ACCOUNT_ID;
  const item = doc.createElement('tr');
  item.className = 'lotaje-account';
  item.classList.toggle('lotaje-account--risk', perAccountRisk);
  item.setAttribute('role', 'row');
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

  // RFC-023: the broker select sits between the name and the size; account 1's
  // is the reparented one, an extra's is built here.
  const broker: BrokerFieldRefs = isPrimary
    ? { root: primary.brokerField, select: primary.brokerSelect }
    : buildBrokerField(doc, null, `account-broker-${row.id}`, (b) => cb.onBroker(row.id, b));

  let riskInput: HTMLInputElement | null = null;
  let riskField: HTMLElement | null = null;
  let riskUnit: RiskUnitControl | null = null;
  if (perAccountRisk) {
    riskInput = isPrimary
      ? primary.riskInput
      : buildNumericInput(doc, row.id, 'risk', riskText(row), (v) => cb.onRisk(row.id, v));
    if (isPrimary) {
      riskField = primary.riskField;
      riskUnit = primary.riskUnit;
    } else {
      riskUnit = buildRiskUnitControl(doc, row.effectiveRiskUnit, RISK_UNIT_LABEL, (u) =>
        cb.onRiskUnit(row.id, u),
      );
      riskField = buildInputField(doc, riskInput, riskUnit.root, 'risk');
    }
    riskInput.setAttribute('data-field', 'risk');
  }

  const riskUsd = doc.createElement('span');
  riskUsd.className = 'lotaje-account-risk-usd';

  const remove = doc.createElement('button');
  remove.type = 'button';
  remove.className = 'lotaje-account-remove';
  remove.append(icon(doc, 'close', 'lotaje-icon'));
  remove.addEventListener('click', () => cb.onRemove(row.id));

  // RFC-024 D.24.5: one `<td role=cell>` per column, in DOM = visual = tab order.
  const includeCell = buildCell(doc, 'include', null);
  includeCell.append(buildCheckTarget(doc, include, 'Incluir'));
  const nameCell = buildCell(doc, 'name', 'Cuenta');
  nameCell.append(nameField);
  const brokerCell = buildCell(doc, 'broker', 'Broker');
  brokerCell.append(broker.root);
  const balanceCell = buildCell(doc, 'balance', 'Tamaño · USD');
  balanceCell.append(balanceField);
  item.append(includeCell, nameCell, brokerCell, balanceCell);
  if (riskField) {
    const riskCell = buildCell(doc, 'risk', 'Riesgo');
    riskCell.append(riskField);
    item.append(riskCell);
  }
  const usdCell = buildCell(doc, 'usd', 'Riesgo · $');
  usdCell.append(riskUsd);
  const removeCell = buildCell(doc, 'remove', null);
  removeCell.append(remove);
  item.append(usdCell, removeCell);

  const refs: AccountRowRefs = {
    id: row.id,
    row: item,
    include,
    nameInput,
    balanceInput,
    brokerSelect: broker.select,
    riskInput,
    riskUnit,
    riskUsd,
    remove,
  };
  syncAccountRow(refs, row, isPrimary, assetSymbol);
  return refs;
}

/**
 * Everything on a row that is a function of its data, applied in place. Account
 * 1's size/risk VALUES are not touched here: they are synced by the view's own
 * `syncValue(refs.balanceInput…)` lines, the same ones that serve single mode.
 */
function syncAccountRow(
  refs: AccountRowRefs,
  row: AccountRow,
  isPrimary: boolean,
  assetSymbol: string,
): void {
  const name = labelName(row.name);
  refs.row.setAttribute('data-enabled', String(row.enabled));
  refs.row.classList.toggle('lotaje-account--off', !row.enabled);
  refs.include.checked = row.enabled;
  refs.include.setAttribute('aria-label', `Incluir ${name}`);
  syncValue(refs.nameInput, row.name);
  refs.balanceInput.setAttribute('aria-label', `Tamaño de ${name}`);
  if (!isPrimary) syncValue(refs.balanceInput, row.balanceText);
  refs.brokerSelect.setAttribute('aria-label', `Broker de ${name}`);
  syncBrokerOptionLabels(refs.brokerSelect, assetSymbol, true);
  syncBrokerSelect(refs.brokerSelect, row.broker);
  if (refs.riskInput) {
    refs.riskInput.setAttribute('aria-label', `Riesgo de ${name}`);
    if (!isPrimary) syncValue(refs.riskInput, riskText(row));
  }
  if (refs.riskUnit) {
    refs.riskUnit.root.setAttribute('aria-label', `${RISK_UNIT_LABEL} de ${name}`);
    syncRiskUnitControl(refs.riskUnit, row.effectiveRiskUnit);
  }
  // RFC-024 D.24.5: an excluded account says so in words, in the cell that would hold its risk.
  refs.riskUsd.textContent = row.enabled
    ? formatMoney(row.derived.requestedRiskUsd)
    : EXCLUDED_LABEL;
  refs.remove.setAttribute('aria-label', `Quitar ${name}`);
  refs.remove.title = `Quitar ${name}`;
}

/** Account 1's reparented risk field in shared mode: beside the mode control, never inside an account row. */
function buildSharedRiskSlot(doc: Document, primary: PrimaryFields): HTMLElement {
  const slot = doc.createElement('div');
  slot.className = 'lotaje-shared-risk';
  const label = doc.createElement('label');
  label.className = 'lotaje-shared-risk-label';
  label.htmlFor = primary.riskInput.id;
  label.textContent = 'Riesgo común';
  primary.riskInput.setAttribute('aria-label', 'Riesgo común');
  slot.append(label, primary.riskField);
  return slot;
}

/**
 * RFC-024 D.24.5 — the table's head, with real `th scope="col"` cells (and explicit roles,
 * O5). The «Incluir» head holds the master checkbox; the last head, over the remove buttons,
 * is a visually hidden «Quitar». Below 840 px CSS hides every head except the master.
 */
function buildTableHead(
  doc: Document,
  perAccountRisk: boolean,
  cb: AccountsCallbacks,
): { root: HTMLElement; master: HTMLInputElement } {
  const head = doc.createElement('thead');
  head.setAttribute('role', 'rowgroup');
  const tr = doc.createElement('tr');
  tr.setAttribute('role', 'row');
  const th = (kind: string): HTMLTableCellElement => {
    const cell = doc.createElement('th');
    cell.scope = 'col';
    cell.className = `lotaje-th lotaje-th--${kind}`;
    cell.setAttribute('role', 'columnheader');
    return cell;
  };

  const master = doc.createElement('input');
  master.type = 'checkbox';
  master.className = 'lotaje-account-check lotaje-accounts-master';
  master.setAttribute('aria-label', MASTER_LABEL);
  master.addEventListener('change', () => cb.onToggleAll(master.checked));
  const includeHead = th('include');
  const includeTarget = doc.createElement('label');
  includeTarget.className = 'lotaje-check-target';
  const includeText = doc.createElement('span');
  includeText.className = 'lotaje-th-text';
  includeText.textContent = 'Incluir';
  const includeMore = doc.createElement('span');
  includeMore.className = 'lotaje-th-more';
  includeMore.textContent = ' todas';
  includeTarget.append(master, includeText, includeMore);
  includeHead.append(includeTarget);
  tr.append(includeHead);

  // RFC-023: the unit lives in each risk field, so the caption no longer names «%».
  const captions: [string, string][] = [
    ['name', 'Cuenta'],
    ['broker', 'Broker'],
    ['balance', 'Tamaño · USD'],
  ];
  if (perAccountRisk) captions.push(['risk', 'Riesgo']);
  captions.push(['usd', 'Riesgo · $']);
  for (const [kind, text] of captions) {
    const cell = th(kind);
    cell.textContent = text;
    tr.append(cell);
  }
  const removeHead = th('remove');
  const removeText = doc.createElement('span');
  removeText.className = 'lotaje-th-hidden';
  removeText.textContent = 'Quitar';
  removeHead.append(removeText);
  tr.append(removeHead);
  head.append(tr);
  return { root: head, master };
}

/** Checked when every account is included, `indeterminate` when only some are. */
function syncMaster(master: HTMLInputElement, rows: readonly AccountRow[]): void {
  const included = rows.filter((r) => r.enabled).length;
  master.checked = rows.length > 0 && included === rows.length;
  master.indeterminate = included > 0 && included < rows.length;
}

/**
 * RFC-024 D.24.5 — «4 de 5 activas · Riesgo total $2245.50». The total is the one the answer's
 * footer states (actual risk of the valid active accounts); without one, only the count.
 */
export function accountsCounterText(derived: MultiAccountDerived): string {
  const count = `${derived.enabledCount} de ${derived.rows.length} activas`;
  return derived.validEnabledCount > 0
    ? `${count} · Riesgo total ${formatMoney(derived.totalActualRiskUsd)}`
    : count;
}

/** Rewrites the live region only when its text changes, so a no-op edit announces nothing. */
function syncCounter(counter: HTMLElement, derived: MultiAccountDerived): void {
  const text = accountsCounterText(derived);
  if (counter.textContent === text) return;
  const doc = counter.ownerDocument;
  const strong = (value: string): HTMLElement => {
    const span = doc.createElement('span');
    span.className = 'lotaje-counter-strong';
    span.textContent = value;
    return span;
  };
  const count = `${derived.enabledCount} de ${derived.rows.length} activas`;
  counter.replaceChildren(strong(count));
  if (derived.validEnabledCount > 0) {
    counter.append(' · Riesgo total ', strong(formatMoney(derived.totalActualRiskUsd)));
  }
}

/**
 * RFC-024 O3: the mini's header counter, «N de M activas», or `null` when it adds nothing —
 * every account is active (the list shows them all) or there is a single account.
 */
export function companionCountText(derived: MultiAccountDerived): string | null {
  const total = derived.rows.length;
  if (total < 2 || derived.enabledCount >= total) return null;
  return `${derived.enabledCount} de ${total} activas`;
}

function buildCounter(doc: Document, derived: MultiAccountDerived): HTMLElement {
  const counter = doc.createElement('p');
  counter.className = 'lotaje-accounts-counter';
  counter.setAttribute('role', 'status');
  counter.setAttribute('aria-live', 'polite');
  syncCounter(counter, derived);
  return counter;
}

function buildAddButton(
  doc: Document,
  accounts: AccountsState,
  cb: AccountsCallbacks,
): HTMLButtonElement {
  const addButton = doc.createElement('button');
  addButton.type = 'button';
  addButton.className = 'lotaje-add-account';
  addButton.textContent = 'Agregar cuenta';
  if (1 + accounts.extras.length >= MAX_ACCOUNTS) {
    addButton.disabled = true;
    addButton.title = `Máximo ${MAX_ACCOUNTS} cuentas`;
  }
  addButton.addEventListener('click', () => cb.onAdd());
  return addButton;
}

/**
 * Clears `root` and builds the section for the current accounts. In single mode
 * that is just «Agregar cuenta» (D.22.4); account 1's inputs are then left
 * untouched wherever the caller put them.
 *
 * `layout.kind === 'page'` with several accounts builds the «Respuesta primero»
 * composition: `root` holds only the (hideable) editor region, and the status
 * line + toggle come back as `bar`, for the caller to attach beside the asset.
 */
export function renderAccountsSection(
  doc: Document,
  root: HTMLElement,
  input: AccountsSectionInput,
  cb: AccountsCallbacks,
  icon: AccountsIconFactory,
  primary: PrimaryFields,
  layout: AccountsLayout,
): AccountsSectionRefs {
  root.innerHTML = '';
  const { accounts, derived } = input;
  const multi = isMultiAccount(accounts);
  const perAccountRisk = multi && accounts.riskMode === 'per-account';
  const page = layout.kind === 'page';

  // Account 1's inputs carry an account-specific name only when they sit in a
  // list of several; alone they keep the plain `<label for>` they were built with.
  // The same holds for the `data-field` hook: absent whenever the element is not
  // inside an account row, so single mode is today's DOM attribute for attribute.
  if (!multi) {
    primary.balanceInput.removeAttribute('aria-label');
    primary.balanceInput.removeAttribute('data-field');
    // RFC-023: alone, the select is named by its `<label for>`.
    primary.brokerSelect.removeAttribute('aria-label');
  }
  // RFC-024: «Broker · SÍMBOLO» options exist only in the page's editor rows (set there).
  if (!(multi && page)) syncBrokerOptionLabels(primary.brokerSelect, '', false);
  if (!perAccountRisk) {
    primary.riskInput.removeAttribute('aria-label');
    primary.riskInput.removeAttribute('data-field');
    // Single or common field: one unit control, named for what it is.
    primary.riskUnit?.root.setAttribute('aria-label', RISK_UNIT_LABEL);
  }

  if (!page) {
    // The companion's size input is carried, never shown: it stays detached with
    // its listener, and `syncValue` keeps its text in step with the state.
    return {
      modeOptions: null,
      rows: [],
      addButton: null,
      bar: null,
      editor: null,
      master: null,
      counter: null,
      risk: renderCompanionRisk(doc, root, input, cb, primary),
    };
  }

  let modeOptions: Record<RiskMode, HTMLInputElement> | null = null;
  let master: HTMLInputElement | null = null;
  let counter: HTMLElement | null = null;
  const rows: AccountRowRefs[] = [];
  let bar: AccountsBarRefs | null = null;
  let editor: HTMLElement | null = null;
  // The page's editor wraps mode control, list and add.
  let host: HTMLElement = root;
  if (multi) {
    bar = buildAccountsBar(
      doc,
      accountsStatusText(accounts, derived, input.riskPctText),
      layout.editorOpen,
      cb,
    );
    editor = doc.createElement('div');
    editor.id = ACCOUNTS_EDITOR_ID;
    editor.className = 'lotaje-accounts-editor';
    editor.setAttribute('role', 'group');
    editor.setAttribute('aria-label', 'Cuentas');
    editor.hidden = !layout.editorOpen;
    root.append(editor);
    host = editor;
  }

  if (multi) {
    const mode = buildModeControl(doc, accounts.riskMode, cb);
    modeOptions = mode.options;
    counter = buildCounter(doc, derived);
    const top = doc.createElement('div');
    top.className = 'lotaje-accounts-editor-top';
    top.append(mode.root);
    if (!perAccountRisk) top.append(buildSharedRiskSlot(doc, primary));
    top.append(counter);

    // RFC-024 D.24.5: a native table; every part carries its role explicitly (O5) so the
    // semantics survive the `display` change that stacks the rows into cards below 840 px.
    const table = doc.createElement('table');
    table.className = 'lotaje-accounts';
    table.setAttribute('role', 'table');
    table.setAttribute('aria-label', 'Tabla de cuentas');
    const head = buildTableHead(doc, perAccountRisk, cb);
    master = head.master;
    const body = doc.createElement('tbody');
    body.setAttribute('role', 'rowgroup');
    const assetSymbol = input.assetSymbol ?? '';
    for (const row of derived.rows) {
      const refs = buildAccountRow(doc, row, perAccountRisk, cb, icon, primary, assetSymbol);
      rows.push(refs);
      body.append(refs.row);
    }
    syncMaster(master, derived.rows);
    table.append(head.root, body);
    host.append(top, table);
  }

  // Creating accounts is a rare context change that belongs to the page.
  const addButton = buildAddButton(doc, accounts, cb);
  if (editor) {
    const foot = doc.createElement('div');
    foot.className = 'lotaje-accounts-foot';
    foot.append(addButton);
    // RFC-024 D.24.5: «5 de 8 cuentas», beside the button.
    const count = doc.createElement('span');
    count.className = 'lotaje-accounts-count';
    count.textContent = `${1 + accounts.extras.length} de ${MAX_ACCOUNTS} cuentas`;
    foot.append(count);
    if (addButton.disabled) {
      const limit = doc.createElement('span');
      limit.className = 'lotaje-add-limit';
      limit.textContent = `Máximo ${MAX_ACCOUNTS} cuentas`;
      foot.append(limit);
    }
    editor.append(foot);
  } else {
    root.append(addButton);
  }

  return { modeOptions, rows, addButton, bar, editor, master, counter, risk: null };
}

// ---- Companion · risk settings ----------------------------------------------

export const COMPANION_RISK_NOTE = 'El tamaño de cada cuenta se cambia en la página.';

/**
 * The name a companion line shows: the account's own, or «Cuenta N» (its 1-based
 * position among ALL accounts, which is also what a name-less account is called
 * everywhere else) when it was left blank.
 */
function displayName(row: AccountRow, index: number): string {
  if (row.name.trim() !== '') return row.name;
  return index === 0 ? DEFAULT_PRIMARY_NAME : `Cuenta ${index + 1}`;
}

function enabledRows(derived: MultiAccountDerived): { row: AccountRow; index: number }[] {
  return derived.rows.map((row, index) => ({ row, index })).filter(({ row }) => row.enabled);
}

function buildRiskLabel(doc: Document, text: string, htmlFor: string): HTMLLabelElement {
  const label = doc.createElement('label');
  label.className = 'lotaje-risk-label';
  label.htmlFor = htmlFor;
  label.textContent = text;
  return label;
}

/**
 * Risk, and only risk, in the page's mode (D.22.8 amendment of 2026-12-05):
 *  - per-account: «Riesgo por cuenta», one line per ENABLED account (name · % · $);
 *  - shared: «Riesgo común», ONE % input and a read-only list of each $;
 *  - single: «Riesgo», the shared layout with the one account.
 * Account 1's % input is the existing `#lotaje-risk` (reparented, never rebuilt).
 * No size input exists here: the sizes are carried in the state and used, but only
 * the page edits them.
 */
function renderCompanionRisk(
  doc: Document,
  root: HTMLElement,
  input: AccountsSectionInput,
  cb: AccountsCallbacks,
  primary: PrimaryFields,
): CompanionRiskRefs {
  const { accounts, derived } = input;
  const multi = isMultiAccount(accounts);
  const perAccount = multi && accounts.riskMode === 'per-account';
  const visible = enabledRows(derived);

  const head = doc.createElement('div');
  head.className = 'lotaje-risk-head';
  const title = doc.createElement('h2');
  title.className = 'lotaje-risk-title';
  title.textContent = perAccount ? 'Riesgo por cuenta' : multi ? 'Riesgo común' : 'Riesgo';
  head.append(title);
  if (perAccount || multi) {
    const hint = doc.createElement('span');
    hint.className = 'lotaje-risk-hint';
    hint.textContent = perAccount ? 'riesgo $' : `igual para las ${visible.length} cuentas`;
    head.append(hint);
  }
  root.append(head);

  if (!perAccount) {
    // One risk for everyone. Account 1's own input, named for what it is now.
    if (multi) primary.riskInput.setAttribute('aria-label', 'Riesgo común');
    const common = doc.createElement('div');
    common.className = 'lotaje-risk-common';
    common.append(
      buildRiskLabel(
        doc,
        multi ? 'Cada cuenta arriesga' : 'Riesgo por operación',
        primary.riskInput.id,
      ),
      primary.riskField,
    );
    root.append(common);
  }

  const list = doc.createElement('ul');
  list.className = 'lotaje-risk-list';
  const lines: RiskRowRefs[] = [];
  for (const { row, index } of visible) {
    const isPrimary = row.id === PRIMARY_ACCOUNT_ID;
    const item = doc.createElement('li');
    item.className = 'lotaje-risk-row';
    item.classList.toggle('lotaje-risk-row--input', perAccount);
    item.setAttribute('data-account-id', row.id);
    const name = doc.createElement('span');
    name.className = 'lotaje-risk-name';
    item.append(name);

    let riskInput: HTMLInputElement | null = null;
    let riskSuffix: HTMLElement | null = null;
    if (perAccount) {
      if (isPrimary) {
        riskInput = primary.riskInput;
        riskInput.setAttribute('data-field', 'risk');
        item.append(primary.riskField);
      } else {
        // RFC-023: the line shows and edits the text of the account's own unit; the
        // unit itself is changed on the page only, so the suffix is static text.
        riskInput = buildNumericInput(doc, row.id, 'risk', riskText(row), (v) =>
          cb.onRisk(row.id, v),
        );
        riskInput.setAttribute('data-field', 'risk');
        const field = buildInputField(doc, riskInput, riskUnitSuffix(row), 'risk');
        riskSuffix = field.querySelector('.lotaje-field-suffix');
        item.append(field);
      }
    }
    const riskUsd = doc.createElement('span');
    riskUsd.className = 'lotaje-risk-usd';
    item.append(riskUsd);

    const refs: RiskRowRefs = { id: row.id, row: item, name, riskInput, riskSuffix, riskUsd };
    syncRiskRow(refs, row, index, isPrimary);
    lines.push(refs);
    list.append(item);
  }
  root.append(list);

  const note = doc.createElement('p');
  note.className = 'lotaje-risk-note';
  note.textContent = COMPANION_RISK_NOTE;
  const done = doc.createElement('button');
  done.type = 'button';
  done.className = 'lotaje-risk-done';
  done.textContent = 'Listo';
  done.addEventListener('click', () => cb.onSettingsDone());
  root.append(note, done);

  return { rows: lines, done };
}

/** Everything on a companion risk line that is a function of its data, applied in place. */
function syncRiskRow(refs: RiskRowRefs, row: AccountRow, index: number, isPrimary: boolean): void {
  const name = displayName(row, index);
  refs.name.textContent = name;
  refs.riskUsd.textContent = formatMoney(row.derived.requestedRiskUsd);
  if (refs.riskInput) {
    refs.riskInput.setAttribute('aria-label', `Riesgo de ${name}`);
    // Account 1's text is synced by the view's own `syncValue(riskPctInput…)`.
    if (!isPrimary) syncValue(refs.riskInput, riskText(row));
  }
  if (refs.riskSuffix) refs.riskSuffix.textContent = riskUnitSuffix(row);
}

/** In-place sync for edits that never change the section's structure. */
export function syncAccountsSection(refs: AccountsSectionRefs, input: AccountsSectionInput): void {
  const { accounts, derived } = input;
  if (refs.modeOptions) syncModeOptions(refs.modeOptions, accounts.riskMode);
  refs.rows.forEach((rowRefs, index) => {
    const row = derived.rows[index];
    if (row) {
      syncAccountRow(rowRefs, row, rowRefs.id === PRIMARY_ACCOUNT_ID, input.assetSymbol ?? '');
    }
  });
  if (refs.master) syncMaster(refs.master, derived.rows);
  if (refs.counter) syncCounter(refs.counter, derived);
  if (refs.bar) {
    refs.bar.status.textContent = accountsStatusText(accounts, derived, input.riskPctText);
  }
  if (refs.risk) {
    for (const line of refs.risk.rows) {
      const index = derived.rows.findIndex((r) => r.id === line.id);
      if (index >= 0) syncRiskRow(line, derived.rows[index], index, line.id === PRIMARY_ACCOUNT_ID);
    }
  }
}

// ---- Zone 3 · multi-row answer ---------------------------------------------

export type CompanionDensity = 'cards' | 'comfortable' | 'compact';

/**
 * The companion's answer density, a function of how many rows the list renders
 * (D.22.8, second amendment of 2026-12-05); `count` is the number of lines the list
 * stacks (rows plus floor warnings, see `buildMultiAnswerBody`): 1-2 get a card each, 3-4 a
 * comfortable row, 5 or more today's compact row. A pure number-to-name map so the
 * choice is testable without a layout engine; the CSS keys on `data-density`.
 */
export function companionDensity(count: number): CompanionDensity {
  if (count <= 2) return 'cards';
  if (count <= 4) return 'comfortable';
  return 'compact';
}

export interface MultiAnswerDeps {
  readonly companion: boolean;
  readonly icon: AccountsIconFactory;
  /** `lotaje-view`'s copy lifecycle: one handler, every row's button and feedback. */
  readonly onCopy: (button: HTMLButtonElement, feedback: HTMLElement, payload: string) => void;
  /**
   * Companion only: when set, the answer is this message and nothing else (no
   * asset is chosen, and choosing one is the page's job).
   */
  readonly notice?: string | null;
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

/**
 * The mini's subline (RFC-024 O8): «Broker · SÍMBOLO · $riesgo real», or «$riesgo real» alone
 * without a broker. Every droppable piece is its own element WITH its separator inside it, so
 * the compact tier (CSS) can hide the broker and the risk and keep the symbol, as the owner
 * asked («mostrar el símbolo en lugar del riesgo en $»). With no symbol the risk is the only
 * thing there is: `--solo` keeps it visible in every tier.
 */
function buildCompanionSub(doc: Document, row: AccountRow): HTMLElement {
  const d = row.derived;
  const part = (cls: string, text: string): HTMLElement => {
    const span = doc.createElement('span');
    span.className = cls;
    span.textContent = text;
    return span;
  };
  const sub = doc.createElement('span');
  sub.className = 'lotaje-answer-sub';
  const hasSymbol = row.broker !== null && d.brokerSymbol !== null;
  if (row.broker !== null && d.brokerSymbol !== null) {
    const brokerPart = doc.createElement('span');
    brokerPart.className = 'lotaje-answer-brokerpart';
    brokerPart.append(
      part('lotaje-answer-broker', calculatorBrokerLabel(row.broker)),
      part('lotaje-answer-sep', ' · '),
    );
    sub.append(brokerPart, part('lotaje-answer-symbol', d.brokerSymbol));
  }
  const riskPart = doc.createElement('span');
  riskPart.className = hasSymbol
    ? 'lotaje-answer-riskpart'
    : 'lotaje-answer-riskpart lotaje-answer-riskpart--solo';
  if (hasSymbol) riskPart.append(part('lotaje-answer-sep', ' · '));
  riskPart.append(part('lotaje-answer-risk', formatMoney(d.actualRiskUsd)));
  sub.append(riskPart);
  return sub;
}

/**
 * The companion's row (D.22.8 amendment of 2026-12-05): the WHOLE row is the copy
 * button — name · «Broker · SÍMBOLO · $riesgo» · lots + «lotes» · copy glyph — a click anywhere
 * on it copies that account's figure. The live region and the failure line are the
 * row's own children AFTER the button (a button's children are presentational, so a
 * status inside it would never be announced). An account without a figure renders
 * no button at all: its muted name and its own reason.
 */
function buildCompanionAnswerRow(
  doc: Document,
  row: AccountRow,
  index: number,
  deps: MultiAnswerDeps,
): HTMLElement {
  const item = doc.createElement('li');
  item.className = 'lotaje-answer-row';
  item.setAttribute('data-account-id', row.id);

  const name = doc.createElement('span');
  name.className = 'lotaje-answer-name';
  name.textContent = displayName(row, index);

  const d = row.derived;
  if (!showsFigure(row)) {
    item.append(name, buildMessage(doc, d.invalidReason ?? DASH));
    return item;
  }

  const payload = formatLots(d.lots);
  const feedback = buildFeedback(doc);
  const copyAction = doc.createElement('button');
  copyAction.type = 'button';
  copyAction.className = 'lotaje-copy-action';
  // The account name is part of the accessible name: a correct figure copied from
  // the wrong row is the one error this surface cannot afford (RFC-022 §8).
  copyAction.setAttribute('aria-label', `Copiar ${payload} lotes de ${displayName(row, index)}`);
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
  // RFC-024 D.24.6 / O8: the name over «Broker · SÍMBOLO · $riesgo real» (one text block, so
  // the compact tier can lay the name and the symbol on one line). The contract size is
  // never shown (owner rule 1).
  const text = doc.createElement('span');
  text.className = 'lotaje-answer-text';
  text.append(name, buildCompanionSub(doc, row));
  // While `--copied`, the word «Copiado» (the row's live region) and the check glyph
  // replace the lots and the copy glyph (CSS, keyed on `--copied`): colour is never
  // the only success cue.
  copyAction.append(
    text,
    content,
    deps.icon(doc, 'copy', 'lotaje-copy-glyph lotaje-copy-glyph--copy'),
    deps.icon(doc, 'check', 'lotaje-copy-glyph lotaje-copy-glyph--check'),
  );
  copyAction.addEventListener('click', () => deps.onCopy(copyAction, feedback, payload));
  item.append(copyAction, feedback);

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

function buildAnswerRow(doc: Document, row: AccountRow, deps: MultiAnswerDeps): HTMLElement {
  const item = doc.createElement('li');
  item.className = 'lotaje-answer-row';
  item.setAttribute('data-account-id', row.id);

  const name = doc.createElement('span');
  name.className = 'lotaje-answer-name';
  const nameText = doc.createElement('span');
  nameText.className = 'lotaje-answer-name-text';
  nameText.textContent = row.name;
  name.append(nameText);
  const d = row.derived;
  // RFC-024 D.24.4: «Broker · SÍMBOLO» under the name (symbol in the body colour) and,
  // when this account's risk is a fixed dollar amount, «· riesgo fijo $150». Without a
  // broker only the fixed-risk part shows, and nothing at all for a % risk (O4). Each part
  // is its own no-wrap span, so a narrow row wraps between parts, never inside one. The
  // contract size is never shown (owner rule 1).
  const parts: HTMLElement[] = [];
  const part = (text: string, cls = ''): HTMLElement => {
    const span = doc.createElement('span');
    span.className = `lotaje-answer-part ${cls}`.trim();
    span.textContent = text;
    return span;
  };
  if (row.broker !== null && d.brokerSymbol !== null) {
    parts.push(
      part(calculatorBrokerLabel(row.broker)),
      part(d.brokerSymbol, 'lotaje-answer-symbol'),
    );
  }
  if (d.riskUnit === 'usd') parts.push(part(`riesgo fijo ${formatMoney(d.requestedRiskUsd)}`));
  if (parts.length > 0) {
    const broker = doc.createElement('span');
    broker.className = 'lotaje-answer-broker';
    parts.forEach((p, i) => {
      if (i > 0) broker.append(' · ');
      broker.append(p);
    });
    name.append(broker);
  }
  // Stacked layout (< 840 px): the second line is «SÍMBOLO · $riesgo real», the broker name
  // and «riesgo fijo» dropped. Only one of the two sublines is displayed (CSS).
  if (showsFigure(row)) {
    const sub = doc.createElement('span');
    sub.className = 'lotaje-answer-sub-narrow';
    const money = formatMoney(d.actualRiskUsd);
    sub.textContent =
      row.broker !== null && d.brokerSymbol !== null ? `${d.brokerSymbol} · ${money}` : money;
    name.append(sub);
  }
  item.append(name);
  if (!showsFigure(row)) {
    // An honest state REPLACES the figure, per account (product design §5.3).
    item.append(buildMessage(doc, d.invalidReason ?? DASH));
    return item;
  }

  const payload = formatLots(d.lots);
  // The page answers with the ACTUAL risk after lot rounding (D.22.4 amendment):
  // the number the trader is really exposed to, one column to the left of the lots.
  const risk = doc.createElement('span');
  risk.className = 'lotaje-answer-risk';
  risk.textContent = formatMoney(d.actualRiskUsd);
  item.append(risk);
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
  // RFC-024 D.24.4: the visible «Copiar» word (it becomes «Copiado» + check through CSS
  // while `--copied`; the row's own live region is what announces it). The accessible
  // name stays the aria-label above, which starts with the visible word.
  const cue = doc.createElement('span');
  cue.className = 'lotaje-copy-cue';
  const cueLabel = doc.createElement('span');
  cueLabel.className = 'lotaje-copy-cue-label';
  cueLabel.textContent = 'Copiar';
  cue.append(
    deps.icon(doc, 'copy', 'lotaje-copy-glyph lotaje-copy-glyph--copy'),
    deps.icon(doc, 'check', 'lotaje-copy-glyph lotaje-copy-glyph--check'),
    cueLabel,
  );
  copyAction.append(cue);
  copyAction.addEventListener('click', () => deps.onCopy(copyAction, feedback, payload));
  figure.append(content, copyAction, feedback);
  item.append(figure);

  // Clickable row: a primary click anywhere on the row delegates to the row's own button, so
  // there is one code path and one accessible control (no role, no tabindex on the row, and no
  // marker class: the page DOM is pinned, so the CSS keys on :has(.lotaje-copy-action)).
  // A click on the button itself (it bubbles here) or on the failure line is left alone, and
  // so is a click that ends a text selection inside the row.
  item.addEventListener('click', (event) => {
    if (event.button !== 0) return;
    const target = event.target as Node | null;
    if (target !== null && (copyAction.contains(target) || feedback.contains(target))) return;
    const selection = doc.getSelection();
    if (selection !== null && !selection.isCollapsed && selection.toString() !== '') {
      const anchor = selection.anchorNode;
      if (anchor !== null && item.contains(anchor)) return;
    }
    copyAction.click();
  });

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

  if (deps.notice) {
    container.append(buildMessage(doc, deps.notice, 'lotaje-copy-unavailable-reason'));
    return;
  }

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

  if (!deps.companion) {
    // RFC-024 D.24.4: column heads. Decorative (aria-hidden): every row names its own
    // figures, and the narrow layout stacks each row into a card where they would
    // have nothing to sit over.
    const head = doc.createElement('div');
    head.className = 'lotaje-answer-head';
    head.setAttribute('aria-hidden', 'true');
    for (const [cls, text] of [
      ['name', 'Cuenta · símbolo en su broker'],
      ['risk', 'Riesgo real'],
      ['lots', 'Lote'],
    ] as const) {
      const cell = doc.createElement('span');
      cell.className = `lotaje-answer-head-${cls}`;
      cell.textContent = text;
      head.append(cell);
    }
    container.append(head);
  }
  const list = doc.createElement('ul');
  list.className = 'lotaje-answer-rows';
  list.classList.toggle('lotaje-answer-rows--page', !deps.companion);
  if (deps.companion) {
    // A floor warning takes a line of its own, so it counts as a row: the density is
    // chosen from what the list will actually stack. Same condition as the one under
    // which `buildCompanionAnswerRow` appends `.lotaje-floor-warning`.
    const warnings = enabled.filter((r) => showsFigure(r) && r.derived.minLotWarning !== null);
    list.setAttribute('data-density', companionDensity(enabled.length + warnings.length));
  }
  for (const row of enabled) {
    list.append(
      deps.companion
        ? buildCompanionAnswerRow(doc, row, multi.rows.indexOf(row), deps)
        : buildAnswerRow(doc, row, deps),
    );
  }
  container.append(list);

  // The companion shows no total (D.22.8 amendment of 2026-12-05): the page does.
  if (!deps.companion && multi.validEnabledCount > 0) {
    // The count is the ACTIVE accounts (the bar and the editor counter say the same); the
    // total sums only the valid rows among them.
    const n = multi.enabledCount;
    const noun = n === 1 ? 'cuenta activa' : 'cuentas activas';
    // Once, at the foot, as label + value so the value lines up under the risk column.
    const total = doc.createElement('div');
    total.className = 'lotaje-answer-total lotaje-answer-total--page';
    const label = doc.createElement('span');
    label.className = 'lotaje-answer-total-label';
    label.append('Riesgo total');
    // Below 480 px the count is visually hidden (CSS), not removed: assistive tech still reads it.
    const count = doc.createElement('span');
    count.className = 'lotaje-answer-total-count';
    count.textContent = ` · ${n} ${noun}`;
    label.append(count);
    const value = doc.createElement('span');
    value.className = 'lotaje-answer-total-value';
    value.textContent = formatMoney(multi.totalActualRiskUsd);
    total.append(label, value);
    container.append(total);
  }
}
