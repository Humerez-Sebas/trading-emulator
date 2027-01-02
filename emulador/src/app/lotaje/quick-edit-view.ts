/**
 * DOM of the quick edit (`./quick-edit-model`), in its three shapes:
 *
 *  - page, risk only: a small dialog that hangs from the icon that opened it;
 *  - page, whole account: a form that unfolds inside the account's own answer row;
 *  - mini, risk only: a dialog at the bottom of the window; the common risk's one also holds the
 *    risk mode (D.24.13).
 *
 * Builders and an in-place sync only. `lotaje-view` owns the draft, places the element,
 * decides focus and handles Escape / Enter / outside presses. The element is built once per
 * edit and never rebuilt while it is open, so the field being typed into keeps its caret.
 */
import { ACCOUNT_NAME_MAX, type AccountRow, type RiskMode } from './accounts-model';
import {
  RISK_UNIT_LABEL,
  buildBrokerField,
  buildInputField,
  buildModeSwitch,
  buildRiskUnitControl,
  buildRiskUnitSwitch,
  syncBrokerOptionLabels,
  syncBrokerSelect,
  syncRiskUnitControl,
  syncRiskUnitSwitch,
  type AccountsIconFactory,
  type ModeButtons,
  type RiskUnitControl,
} from './accounts-view';
import type { CalculatorBrokerId } from './brokers';
import { formatLots, formatMoney } from './format';
import {
  canSaveQuickEdit,
  draftRiskText,
  hasPositiveRisk,
  type QuickEdit,
} from './quick-edit-model';
import type { RiskUnit } from './sizing-view-model';

export const ALL_ACCOUNTS_LABEL = 'Todas las cuentas';
export const MSG_POSITIVE_RISK = 'Escribe un riesgo mayor que 0.';

export interface QuickEditCallbacks {
  onName(value: string): void;
  onBroker(broker: CalculatorBrokerId | null): void;
  onBalance(value: string): void;
  onRisk(value: string): void;
  onRiskUnit(unit: RiskUnit): void;
  onRiskStep(direction: -1 | 1): void;
  /** Mini only: one risk for all, or one per account. Not part of the draft: it applies at once. */
  onModeSelect(mode: RiskMode): void;
  onSave(): void;
  onCancel(): void;
}

export interface QuickEditInput {
  readonly edit: QuickEdit;
  readonly companion: boolean;
  /** The edited account (account 1 for the common risk), derived WITH the draft. */
  readonly row: AccountRow;
  /** Every enabled account, derived with the draft: the common risk states their total. */
  readonly enabledRows: readonly AccountRow[];
  /** «1 %» while every account shares one risk (what the others keep); `null` in per-account mode. */
  readonly commonRisk: string | null;
  readonly assetSymbol: string;
}

export interface QuickEditorRefs {
  readonly root: HTMLElement;
  readonly nameInput: HTMLInputElement | null;
  readonly brokerSelect: HTMLSelectElement | null;
  readonly balanceInput: HTMLInputElement | null;
  readonly riskInput: HTMLInputElement | null;
  /** Page only; in the mini the unit is one button (D.24.14). */
  readonly riskUnit: RiskUnitControl | null;
  readonly unitSwitch: HTMLButtonElement | null;
  /** The mini's common risk only. */
  readonly modeButtons: ModeButtons | null;
  /** «0.50 lotes · $500.00 de riesgo real», live. */
  readonly summary: HTMLElement;
  readonly save: HTMLButtonElement;
}

function element(doc: Document, tag: string, className: string, text?: string): HTMLElement {
  const el = doc.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function textButton(
  doc: Document,
  text: string,
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = `lotaje-quick-button ${className}`.trim();
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

function textInput(
  doc: Document,
  field: string,
  label: string,
  onInput: (value: string) => void,
): HTMLInputElement {
  const input = doc.createElement('input');
  input.type = 'text';
  input.name = `quick-${field}`;
  input.className = 'ui-input';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

/** `data-numeric` is what the view's select-on-focus rule keys on (`isAccountNumericInput`). */
function numericInput(
  doc: Document,
  field: string,
  label: string,
  onInput: (value: string) => void,
): HTMLInputElement {
  const input = textInput(doc, field, label, onInput);
  input.inputMode = 'decimal';
  input.setAttribute('data-numeric', 'true');
  return input;
}

/** «Riesgo · FTMO 100k» / «Riesgo · Todas las cuentas»: whose risk this is. */
function ownerName(input: QuickEditInput): string {
  return input.edit.kind === 'common' ? ALL_ACCOUNTS_LABEL : accountName(input);
}

/** The name the edit opened with, so a dialog is not renamed under the reader while typing. */
function accountName(input: QuickEditInput): string {
  const name = input.edit.initial.name.trim();
  return name === '' ? 'cuenta' : name;
}

/** `[−] [ value %|$ ] [+]` */
function buildRiskControl(
  doc: Document,
  input: QuickEditInput,
  cb: QuickEditCallbacks,
  icon: AccountsIconFactory,
): Pick<QuickEditorRefs, 'riskUnit' | 'unitSwitch'> & {
  root: HTMLElement;
  riskInput: HTMLInputElement;
} {
  const { draft } = input.edit;
  const riskInput = numericInput(doc, 'risk', `Riesgo de ${ownerName(input)}`, cb.onRisk);
  const riskUnit = input.companion
    ? null
    : buildRiskUnitControl(doc, draft.riskUnit, RISK_UNIT_LABEL, cb.onRiskUnit);
  const unitSwitch = input.companion ? buildRiskUnitSwitch(doc, riskInput, cb.onRiskUnit) : null;
  const step = (direction: -1 | 1): HTMLButtonElement => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'lotaje-quick-step';
    button.setAttribute('aria-label', direction === 1 ? 'Subir riesgo' : 'Bajar riesgo');
    button.append(icon(doc, direction === 1 ? 'plus' : 'minus', 'lotaje-icon'));
    button.addEventListener('click', () => cb.onRiskStep(direction));
    return button;
  };
  const root = element(doc, 'div', 'lotaje-quick-risk');
  root.append(
    step(-1),
    buildInputField(doc, riskInput, riskUnit?.root ?? unitSwitch, 'risk'),
    step(1),
  );
  return { root, riskInput, riskUnit, unitSwitch };
}

function buildHead(doc: Document, name: string): HTMLElement {
  const head = element(doc, 'div', 'lotaje-quick-head');
  head.append(
    element(doc, 'span', 'lotaje-quick-title', 'Riesgo'),
    element(doc, 'span', 'lotaje-quick-name', name),
  );
  return head;
}

/** A visible caption over its field. The field carries its own accessible name. */
function captioned(doc: Document, text: string, control: HTMLElement): HTMLElement {
  const group = element(doc, 'div', 'lotaje-quick-group');
  const caption = element(doc, 'span', 'lotaje-quick-label', text);
  caption.setAttribute('aria-hidden', 'true');
  group.append(caption, control);
  return group;
}

export function buildQuickEditor(
  doc: Document,
  input: QuickEditInput,
  cb: QuickEditCallbacks,
  icon: AccountsIconFactory,
): QuickEditorRefs {
  const summary = element(doc, 'p', 'lotaje-quick-summary');
  summary.setAttribute('role', 'status');
  const save = textButton(doc, 'Listo', 'lotaje-quick-button--primary', cb.onSave);
  const root = doc.createElement('div');
  // Focusable by script only: on a touch screen focus moves here, so the keyboard stays down
  // until the number itself is tapped.
  root.tabIndex = -1;

  let refs: QuickEditorRefs;
  if (input.edit.kind === 'account') {
    refs = buildAccountForm(doc, root, input, cb, icon, summary, save);
  } else {
    const risk = buildRiskControl(doc, input, cb, icon);
    const name = ownerName(input);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', `Riesgo · ${name}`);
    const notice = input.edit.kind === 'risk' ? buildSplitNotice(doc, input) : null;
    const head = buildHead(doc, name);
    const mode =
      input.companion && input.edit.kind === 'common'
        ? buildModeSwitch(doc, 'shared', cb.onModeSelect)
        : null;
    if (mode) head.append(mode.root);
    root.append(head, risk.root, ...(notice ? [notice] : []));
    if (input.companion) {
      root.className = 'lotaje-quick lotaje-quick--sheet';
      root.append(summary, save);
    } else {
      root.className = 'lotaje-quick lotaje-quick--pop';
      root.append(buildFoot(doc, summary, cb, save));
    }
    refs = {
      root,
      nameInput: null,
      brokerSelect: null,
      balanceInput: null,
      riskInput: risk.riskInput,
      riskUnit: risk.riskUnit,
      unitSwitch: risk.unitSwitch,
      modeButtons: mode?.buttons ?? null,
      summary,
      save,
    };
  }
  syncQuickEditor(refs, input);
  return refs;
}

function buildFoot(
  doc: Document,
  summary: HTMLElement,
  cb: QuickEditCallbacks,
  save: HTMLButtonElement,
): HTMLElement {
  const actions = element(doc, 'div', 'lotaje-quick-actions');
  actions.append(textButton(doc, 'Cancelar', '', cb.onCancel), save);
  const foot = element(doc, 'div', 'lotaje-quick-foot');
  foot.append(summary, actions);
  return foot;
}

function buildAccountForm(
  doc: Document,
  root: HTMLElement,
  input: QuickEditInput,
  cb: QuickEditCallbacks,
  icon: AccountsIconFactory,
  summary: HTMLElement,
  save: HTMLButtonElement,
): QuickEditorRefs {
  root.className = 'lotaje-quick lotaje-quick--form';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', `Editar ${accountName(input)}`);

  const nameInput = textInput(doc, 'name', 'Nombre de la cuenta', cb.onName);
  nameInput.maxLength = ACCOUNT_NAME_MAX;
  const broker = buildBrokerField(doc, null, 'quick-broker', cb.onBroker);
  broker.select.setAttribute('aria-label', 'Broker de la cuenta');
  const balanceInput = numericInput(doc, 'balance', 'Tamaño de la cuenta', cb.onBalance);

  const grid = element(doc, 'div', 'lotaje-quick-grid');
  grid.append(
    captioned(doc, 'Nombre', buildInputField(doc, nameInput, null, 'account-name')),
    captioned(doc, 'Broker', broker.root),
    captioned(doc, 'Tamaño', buildInputField(doc, balanceInput, 'USD', 'balance')),
  );

  const risk = buildRiskControl(doc, input, cb, icon);
  const riskGroup = captioned(doc, 'Riesgo', risk.root);
  const notice = buildSplitNotice(doc, input);
  if (notice) riskGroup.append(notice);
  grid.append(riskGroup);
  root.append(grid, buildFoot(doc, summary, cb, save));
  return {
    root,
    nameInput,
    brokerSelect: broker.select,
    balanceInput,
    riskInput: risk.riskInput,
    riskUnit: risk.riskUnit,
    unitSwitch: risk.unitSwitch,
    modeButtons: null,
    summary,
    save,
  };
}

/** Said before it happens: one account's own risk ends the common one, and nobody else's changes. */
function buildSplitNotice(doc: Document, input: QuickEditInput): HTMLElement | null {
  if (input.commonRisk === null) return null;
  const others = `Las demás siguen en ${input.commonRisk}.`;
  return element(
    doc,
    'p',
    'lotaje-quick-notice',
    input.companion
      ? `Solo esta cuenta. ${others}`
      : `Al cambiarlo pasas a riesgo por cuenta. ${others}`,
  );
}

function strong(doc: Document, text: string): HTMLElement {
  return element(doc, 'strong', 'lotaje-quick-figure', text);
}

const hasFigure = (row: AccountRow): boolean =>
  row.derived.invalidReason === null && Number.isFinite(row.derived.lots);

/** Alternating plain text and figures, so a test (or a reader) sees one sentence. */
function summaryParts(doc: Document, input: QuickEditInput): (Node | string)[] {
  const { edit, row, enabledRows, companion } = input;
  if (edit.kind !== 'account' && !hasPositiveRisk(edit.draft)) return [MSG_POSITIVE_RISK];

  if (edit.kind === 'common') {
    const valid = enabledRows.filter(hasFigure);
    if (valid.length > 0) {
      const total = valid.reduce((sum, r) => sum + r.derived.actualRiskUsd, 0);
      return [
        strong(doc, formatMoney(total)),
        companion ? ' de riesgo real en total' : ' en total',
      ];
    }
    // No stop typed yet: there is no real risk to state, only what was asked for.
    const asked = enabledRows.reduce((sum, r) => sum + r.derived.requestedRiskUsd, 0);
    return [strong(doc, formatMoney(asked)), ' de riesgo pedido'];
  }

  if (!hasFigure(row)) return [row.derived.invalidReason ?? formatLots(row.derived.lots)];
  const risk = strong(doc, formatMoney(row.derived.actualRiskUsd));
  return edit.kind === 'risk' && !companion
    ? [risk, ' riesgo real']
    : [strong(doc, formatLots(row.derived.lots)), ' lotes · ', risk, ' de riesgo real'];
}

function syncText(input: HTMLInputElement | null, text: string): void {
  if (input && input.value !== text) input.value = text;
}

/** In place after every draft change; a field already holding its text is never touched. */
export function syncQuickEditor(refs: QuickEditorRefs, input: QuickEditInput): void {
  const { draft } = input.edit;
  syncText(refs.nameInput, draft.name);
  syncText(refs.balanceInput, draft.balanceText);
  syncText(refs.riskInput, draftRiskText(draft));
  if (refs.brokerSelect) {
    syncBrokerOptionLabels(refs.brokerSelect, input.assetSymbol, true);
    syncBrokerSelect(refs.brokerSelect, draft.broker);
  }
  if (refs.riskUnit) syncRiskUnitControl(refs.riskUnit, draft.riskUnit);
  if (refs.unitSwitch) syncRiskUnitSwitch(refs.unitSwitch, draft.riskUnit, ownerName(input));
  refs.save.disabled = !canSaveQuickEdit(input.edit);
  const next = summaryParts(refs.summary.ownerDocument, input);
  const text = next.map((part) => (typeof part === 'string' ? part : part.textContent)).join('');
  // A live region: rewritten only when it says something new.
  if (refs.summary.textContent !== text) refs.summary.replaceChildren(...next);
}
