import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  MAX_ACCOUNTS,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { getMountedAccounts, mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 Task T2 — the account editor (D.24.5): a native table with explicit roles, the master
 * checkbox (three states), the live counter, the «Excluida» cell, the «Broker · SÍMBOLO» options,
 * the «Mismo para todas | Por cuenta» native radios, «N de 8 cuentas» and the primary «Listo».
 * Structure, text, roles and state only: jsdom has no layout, so widths, the stacked cards and
 * `appearance: base-select` are checked in a real browser. The suite runs with isolate:false,
 * so both storage keys are scrubbed around every test.
 */
describe('lotaje-view: account editor (RFC-024 T2)', () => {
  const frames: HTMLIFrameElement[] = [];

  function scrubStorage(): void {
    window.localStorage.removeItem(LOTAJE_STORAGE_KEY);
    window.localStorage.removeItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
  }
  beforeEach(scrubStorage);
  afterEach(() => {
    try {
      unmount();
    } finally {
      for (const frame of frames.splice(0)) frame.remove();
      vi.restoreAllMocks();
      scrubStorage();
    }
  });

  /** US30, 1 % of 10 000, 178.9 pts. */
  const US30: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '10000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '178.9',
  };

  function extra(over: Partial<ExtraAccount> = {}): ExtraAccount {
    return {
      id: 'a1',
      name: 'Cuenta 2',
      balanceText: '10000',
      riskPctText: '1',
      enabled: true,
      ...over,
    };
  }
  /** Account 1 + two extras: three accounts. */
  function three(over: Partial<AccountsState> = {}): AccountsState {
    return {
      ...INITIAL_ACCOUNTS,
      riskMode: 'per-account',
      extras: [extra(), extra({ id: 'a2', name: 'Cuenta 3', riskPctText: '0.5' })],
      ...over,
    };
  }

  function mountEditor(state: LotajeState, accounts: AccountsState, open = true): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    const win = {
      navigator: { clipboard: { writeText: () => Promise.resolve() } } as unknown as Navigator,
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    } as unknown as Window;
    mount(doc, win, state, accounts);
    if (open) q<HTMLButtonElement>(doc, '.lotaje-accounts-toggle').click();
    return doc;
  }

  function q<T extends Element>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const all = <T extends Element>(root: ParentNode, selector: string): T[] =>
    Array.from(root.querySelectorAll<T>(selector));
  const textOf = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';
  const master = (doc: Document) => q<HTMLInputElement>(doc, '.lotaje-accounts-master');
  const counter = (doc: Document) => q<HTMLElement>(doc, '.lotaje-accounts-counter');
  const rows = (doc: Document) => all<HTMLElement>(doc, '.lotaje-accounts .lotaje-account');
  const includeOf = (row: HTMLElement) => q<HTMLInputElement>(row, '.lotaje-account-check');
  const enabledFlags = () => {
    const a = getMountedAccounts();
    return [a.primaryEnabled, ...a.extras.map((e) => e.enabled)];
  };
  /** The total the answer's footer states (same figure the counter must repeat). */
  const footerTotal = (doc: Document) => textOf(doc.querySelector('.lotaje-answer-total-value'));

  describe('the table (O5)', () => {
    it('is a native table whose parts all carry their explicit roles', () => {
      const doc = mountEditor(US30, three());
      const table = q<HTMLTableElement>(doc, '.lotaje-accounts');
      expect(table.tagName).toBe('TABLE');
      expect(table.getAttribute('role')).toBe('table');
      expect(table.getAttribute('aria-label')).toBeTruthy();
      expect(all(table, 'thead, tbody').map((g) => g.getAttribute('role'))).toEqual([
        'rowgroup',
        'rowgroup',
      ]);
      const heads = all<HTMLTableCellElement>(table, 'th');
      expect(heads.every((th) => th.getAttribute('scope') === 'col')).toBe(true);
      expect(heads.every((th) => th.getAttribute('role') === 'columnheader')).toBe(true);
      const trs = all(table, 'tr');
      expect(trs).toHaveLength(1 + 3);
      expect(trs.every((tr) => tr.getAttribute('role') === 'row')).toBe(true);
      const cells = all(table, 'tbody td');
      expect(cells).toHaveLength(3 * 7);
      expect(cells.every((td) => td.getAttribute('role') === 'cell')).toBe(true);
    });

    it('heads read Incluir | Cuenta | Broker | Tamaño · USD | Riesgo | Riesgo · $ | Quitar', () => {
      const doc = mountEditor(US30, three());
      const heads = all(doc, '.lotaje-accounts th').map(textOf);
      expect(heads).toEqual([
        'Incluir todas',
        'Cuenta',
        'Broker',
        'Tamaño · USD',
        'Riesgo',
        'Riesgo · $',
        'Quitar',
      ]);
    });

    it('shared mode drops the Riesgo column (and its cells) but keeps the rest', () => {
      const doc = mountEditor(US30, three({ riskMode: 'shared' }));
      expect(all(doc, '.lotaje-accounts th').map(textOf)).not.toContain('Riesgo');
      expect(all(doc, '.lotaje-accounts tbody td')).toHaveLength(3 * 6);
      expect(all(doc, '.lotaje-cell--risk')).toHaveLength(0);
    });

    it('every field in a row keeps its own accessible name, and the card captions are decorative', () => {
      const doc = mountEditor(US30, three());
      const row = rows(doc)[1];
      expect(includeOf(row).getAttribute('aria-label')).toBe('Incluir Cuenta 2');
      expect(q(row, 'select').getAttribute('aria-label')).toBe('Broker de Cuenta 2');
      expect(q(row, '[data-field="balance"]').getAttribute('aria-label')).toBe(
        'Tamaño de Cuenta 2',
      );
      expect(q(row, '[data-field="risk"]').getAttribute('aria-label')).toBe('Riesgo de Cuenta 2');
      const captions = all(row, '.lotaje-cell-caption');
      expect(captions.map(textOf)).toEqual([
        'Incluir',
        'Cuenta',
        'Broker',
        'Tamaño · USD',
        'Riesgo',
        'Riesgo · $',
      ]);
      expect(captions.every((c) => c.getAttribute('aria-hidden') === 'true')).toBe(true);
    });
  });

  describe('the master checkbox', () => {
    it('is named «Incluir todas las cuentas» and sits in the Incluir head', () => {
      const doc = mountEditor(US30, three());
      expect(master(doc).type).toBe('checkbox');
      expect(master(doc).getAttribute('aria-label')).toBe('Incluir todas las cuentas');
      expect(master(doc).closest('th')?.classList.contains('lotaje-th--include')).toBe(true);
    });

    it('is checked when every account is included', () => {
      const doc = mountEditor(US30, three());
      expect(master(doc).checked).toBe(true);
      expect(master(doc).indeterminate).toBe(false);
    });

    it('is unchecked, not indeterminate, when none is included', () => {
      const doc = mountEditor(
        US30,
        three({
          primaryEnabled: false,
          extras: [extra({ enabled: false }), extra({ id: 'a2', enabled: false })],
        }),
      );
      expect(master(doc).checked).toBe(false);
      expect(master(doc).indeterminate).toBe(false);
    });

    it('is indeterminate when only some are included', () => {
      const doc = mountEditor(
        US30,
        three({ extras: [extra({ enabled: false }), extra({ id: 'a2' })] }),
      );
      expect(master(doc).indeterminate).toBe(true);
      expect(master(doc).checked).toBe(false);
    });

    it('follows the row checkboxes in place: all → mixed → none → all, never rebuilt, focus kept', () => {
      const doc = mountEditor(US30, three());
      const el = master(doc);
      const first = includeOf(rows(doc)[0]);
      first.focus();

      first.click();
      expect(el.indeterminate).toBe(true);
      expect(el.checked).toBe(false);
      expect(doc.activeElement).toBe(first);

      includeOf(rows(doc)[1]).click();
      includeOf(rows(doc)[2]).click();
      expect(el.indeterminate).toBe(false);
      expect(el.checked).toBe(false);

      first.click();
      includeOf(rows(doc)[1]).click();
      includeOf(rows(doc)[2]).click();
      expect(el.checked).toBe(true);
      expect(el.indeterminate).toBe(false);
      expect(master(doc)).toBe(el);
    });

    it('from checked, one click excludes every account (account 1 and the extras)', () => {
      const doc = mountEditor(US30, three());
      master(doc).click();
      expect(enabledFlags()).toEqual([false, false, false]);
      expect(rows(doc).every((r) => !includeOf(r).checked)).toBe(true);
      expect(master(doc).checked).toBe(false);
      expect(master(doc).indeterminate).toBe(false);
    });

    it('from unchecked, one click includes every account', () => {
      const doc = mountEditor(
        US30,
        three({
          primaryEnabled: false,
          extras: [extra({ enabled: false }), extra({ id: 'a2', enabled: false })],
        }),
      );
      master(doc).click();
      expect(enabledFlags()).toEqual([true, true, true]);
      expect(master(doc).checked).toBe(true);
      expect(master(doc).indeterminate).toBe(false);
    });

    it('from indeterminate, one click includes every account', () => {
      const doc = mountEditor(
        US30,
        three({ extras: [extra({ enabled: false }), extra({ id: 'a2' })] }),
      );
      expect(master(doc).indeterminate).toBe(true);
      master(doc).click();
      expect(enabledFlags()).toEqual([true, true, true]);
      expect(master(doc).checked).toBe(true);
      expect(master(doc).indeterminate).toBe(false);
    });

    it('keeps the focus on itself and the rows in place while it toggles', () => {
      const doc = mountEditor(US30, three());
      const before = rows(doc);
      master(doc).focus();
      master(doc).click();
      expect(doc.activeElement).toBe(master(doc));
      expect(rows(doc)).toEqual(before);
    });

    it('excluding everything leaves the honest «Activa al menos una cuenta.» answer', () => {
      const doc = mountEditor(US30, three());
      master(doc).click();
      expect(textOf(q(doc, '.lotaje-zone--answer'))).toContain('Activa al menos una cuenta.');
    });
  });

  describe('the live counter', () => {
    it('is a polite status region reading «N de M activas · Riesgo total $X» (the footer total)', () => {
      const doc = mountEditor(US30, three());
      const el = counter(doc);
      expect(el.getAttribute('role')).toBe('status');
      expect(el.getAttribute('aria-live')).toBe('polite');
      expect(el.closest('.lotaje-accounts-editor')).not.toBeNull();
      const total = footerTotal(doc);
      expect(total).toMatch(/^\$\d+\.\d{2}$/);
      expect(textOf(el)).toBe(`3 de 3 activas · Riesgo total ${total}`);
    });

    it('updates on an include toggle, in the same element', () => {
      const doc = mountEditor(US30, three());
      const el = counter(doc);
      includeOf(rows(doc)[2]).click();
      expect(counter(doc)).toBe(el);
      expect(textOf(el)).toBe(`2 de 3 activas · Riesgo total ${footerTotal(doc)}`);
      master(doc).click(); // mixed → include all
      expect(textOf(el)).toBe(`3 de 3 activas · Riesgo total ${footerTotal(doc)}`);
    });

    it('updates on a risk edit without moving the focus', () => {
      const doc = mountEditor(US30, three());
      const before = textOf(counter(doc));
      const risk = q<HTMLInputElement>(rows(doc)[1], '[data-field="risk"]');
      risk.focus();
      risk.value = '2';
      risk.dispatchEvent(new Event('input', { bubbles: true }));
      expect(doc.activeElement).toBe(risk);
      expect(textOf(counter(doc))).not.toBe(before);
      expect(textOf(counter(doc))).toBe(`3 de 3 activas · Riesgo total ${footerTotal(doc)}`);
    });

    it('says only «N de M activas» when no active account yields a total', () => {
      const doc = mountEditor({ ...US30, distanceText: '' }, three());
      expect(textOf(counter(doc))).toBe('3 de 3 activas');
      master(doc).click();
      expect(textOf(counter(doc))).toBe('0 de 3 activas');
    });
  });

  describe('an excluded account', () => {
    function excluded(): Document {
      return mountEditor(
        US30,
        three({ extras: [extra({ enabled: false }), extra({ id: 'a2', name: 'Cuenta 3' })] }),
      );
    }

    it('says «Excluida» in its Riesgo · $ cell, and a dollar figure in the others', () => {
      const doc = excluded();
      const usd = rows(doc).map((r) => textOf(q(r, '.lotaje-cell--usd .lotaje-account-risk-usd')));
      expect(usd[1]).toBe('Excluida');
      expect(usd[0]).toMatch(/^\$/);
      expect(usd[2]).toMatch(/^\$/);
    });

    it('stays fully editable: nothing is disabled, aria-disabled or read-only', () => {
      const doc = excluded();
      const row = rows(doc)[1];
      expect(row.getAttribute('data-enabled')).toBe('false');
      const controls = all<HTMLElement>(row, 'input, select, button');
      expect(controls.length).toBeGreaterThan(6);
      for (const control of controls) {
        expect((control as HTMLInputElement).disabled).toBe(false);
        expect(control.getAttribute('aria-disabled')).toBeNull();
        expect((control as HTMLInputElement).readOnly).toBeFalsy();
      }
    });

    it('typing in an excluded account still edits it, and including it brings its dollars back', () => {
      const doc = excluded();
      const risk = q<HTMLInputElement>(rows(doc)[1], '[data-field="risk"]');
      risk.value = '3';
      risk.dispatchEvent(new Event('input', { bubbles: true }));
      expect(getMountedAccounts().extras[0].riskPctText).toBe('3');
      includeOf(rows(doc)[1]).click();
      expect(textOf(q(rows(doc)[1], '.lotaje-account-risk-usd'))).toMatch(/^\$\d/);
    });

    it('does not dim the row with an opacity class and shows no message under the answer (rule 2)', () => {
      const doc = excluded();
      expect(rows(doc)[1].className).not.toMatch(/opacity|disabled/);
      expect(textOf(q(doc, '.lotaje-zone--answer'))).not.toMatch(/exclu|inactiv/i);
    });
  });

  describe('«Riesgo: Mismo para todas | Por cuenta»', () => {
    const radios = (doc: Document) => all<HTMLInputElement>(doc, '.lotaje-mode-input');

    it('is a labelled group of two native radios, with the saved mode checked', () => {
      const doc = mountEditor(US30, three());
      expect(textOf(q(doc, '.lotaje-mode-label'))).toBe('Riesgo');
      const group = q(doc, '.lotaje-mode-toggle');
      expect(group.getAttribute('role')).toBe('radiogroup');
      expect(all(group, 'label').map(textOf)).toEqual(['Mismo para todas', 'Por cuenta']);
      expect(radios(doc).map((r) => r.type)).toEqual(['radio', 'radio']);
      expect(radios(doc).map((r) => r.checked)).toEqual([false, true]);
    });

    it('switching modes and back keeps every value, % and $ alike', () => {
      const doc = mountEditor(
        US30,
        three({
          extras: [
            extra({ riskPctText: '0.7', riskUnit: 'usd', riskUsdText: '125' }),
            extra({ id: 'a2', name: 'Cuenta 3', riskPctText: '0.5' }),
          ],
        }),
      );
      radios(doc)[0].click();
      expect(getMountedAccounts().riskMode).toBe('shared');
      expect(all(doc, '.lotaje-cell--risk')).toHaveLength(0);
      q<HTMLInputElement>(doc, '.lotaje-mode-option[data-risk-mode="per-account"] input').click();
      const after = getMountedAccounts();
      expect(after.riskMode).toBe('per-account');
      expect(after.extras[0].riskPctText).toBe('0.7');
      expect(after.extras[0].riskUsdText).toBe('125');
      expect(after.extras[1].riskPctText).toBe('0.5');
      expect(q<HTMLInputElement>(rows(doc)[1], '[data-field="risk"]').value).toBe('125');
    });
  });

  describe('the broker select', () => {
    const optionLabels = (doc: Document, rowIndex: number) =>
      all<HTMLOptionElement>(rows(doc)[rowIndex], 'option').map((o) => o.textContent);

    it('lists «Sin broker» and «Broker · SÍMBOLO» with the kernel symbol of US30', () => {
      const doc = mountEditor(US30, three());
      const expected = [
        'Sin broker',
        'The5ers · US30',
        'FTMO · US30.cash',
        'FundedNext · US30',
        'Audacity · DJ30',
        'Exness · US30m',
      ];
      expect(optionLabels(doc, 0)).toEqual(expected);
      expect(optionLabels(doc, 1)).toEqual(expected);
    });

    it('takes the symbols from the current asset (NAS100)', () => {
      const doc = mountEditor({ ...US30, symbolText: 'NAS100' }, three());
      const labels = optionLabels(doc, 1);
      expect(labels[0]).toBe('Sin broker');
      expect(labels).toContain('FundedNext · NDX100');
      expect(labels).toContain('Exness · USTECm');
    });

    it('relabels in place when the asset changes, keeping the element and the selection', () => {
      const doc = mountEditor(
        US30,
        three({ extras: [extra({ broker: 'exness' }), extra({ id: 'a2', name: 'Cuenta 3' })] }),
      );
      const select = q<HTMLSelectElement>(rows(doc)[1], 'select');
      expect(select.value).toBe('exness');
      q<HTMLButtonElement>(doc, '.lotaje-asset-trigger').click();
      q<HTMLButtonElement>(doc, '.lotaje-asset-option[data-symbol="NAS100"]').click();
      expect(q<HTMLSelectElement>(rows(doc)[1], 'select')).toBe(select);
      expect(select.value).toBe('exness');
      expect(optionLabels(doc, 1)).toContain('Exness · USTECm');
      expect(textOf(select.selectedOptions[0])).toBe('Exness · USTECm');
    });

    it('shows the broker alone when there is no asset symbol', () => {
      const doc = mountEditor({ ...US30, symbolText: '' }, three());
      expect(optionLabels(doc, 1)).toEqual([
        'Sin broker',
        'The5ers',
        'FTMO',
        'FundedNext',
        'Audacity',
        'Exness',
      ]);
    });

    it('never mentions a contract size anywhere in the editor (rule 1)', () => {
      const doc = mountEditor(
        US30,
        three({ extras: [extra({ broker: 'ftmo' }), extra({ id: 'a2' })] }),
      );
      const text = textOf(q(doc, '.lotaje-accounts-editor'));
      expect(text).not.toMatch(/contrato|contract/i);
      expect(text).not.toMatch(/×\s*\d|\bx\d+\b/i);
    });

    it('choosing a broker still persists it exactly as before (id, not label)', () => {
      const doc = mountEditor(US30, three());
      const select = q<HTMLSelectElement>(rows(doc)[1], 'select');
      select.value = 'ftmo';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      expect(getMountedAccounts().extras[0].broker).toBe('ftmo');
    });

    it('the single view keeps the plain broker names (no symbols outside the editor rows)', () => {
      const doc = mountEditor(US30, { ...INITIAL_ACCOUNTS }, false);
      const labels = all<HTMLOptionElement>(doc, '#lotaje-broker option').map((o) => o.textContent);
      expect(labels).toEqual(['Sin broker', 'The5ers', 'FTMO', 'FundedNext', 'Audacity', 'Exness']);
    });
  });

  describe('the % | $ switch', () => {
    it('is one radiogroup per row; switching never clears the other unit’s value (P4)', () => {
      const doc = mountEditor(US30, three());
      const row = () => rows(doc)[1];
      const toggle = q(row(), '.lotaje-unit-toggle');
      expect(toggle.getAttribute('role')).toBe('radiogroup');
      expect(toggle.getAttribute('aria-label')).toBe('Unidad del riesgo de Cuenta 2');
      const unit = (u: 'pct' | 'usd') => q<HTMLButtonElement>(row(), `[data-risk-unit="${u}"]`);
      expect(unit('pct').getAttribute('aria-checked')).toBe('true');
      expect(unit('pct').classList.contains('lotaje-unit-option--selected')).toBe(true);

      unit('usd').click();
      expect(unit('usd').getAttribute('aria-checked')).toBe('true');
      const input = q<HTMLInputElement>(row(), '[data-field="risk"]');
      input.value = '150';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      expect(getMountedAccounts().extras[0].riskUsdText).toBe('150');
      expect(getMountedAccounts().extras[0].riskPctText).toBe('1');

      unit('pct').click();
      expect(q<HTMLInputElement>(row(), '[data-field="risk"]').value).toBe('1');
      expect(getMountedAccounts().extras[0].riskUsdText).toBe('150');
    });
  });

  describe('remove, add and the footer', () => {
    it('«Quitar <nombre>» names each remove button', () => {
      const doc = mountEditor(US30, three());
      expect(
        rows(doc).map((r) => q(r, '.lotaje-account-remove').getAttribute('aria-label')),
      ).toEqual(['Quitar Cuenta 1', 'Quitar Cuenta 2', 'Quitar Cuenta 3']);
    });

    it('«Agregar cuenta» sits with «N de 8 cuentas», which follows adds and removals', () => {
      const doc = mountEditor(US30, three());
      const foot = q(doc, '.lotaje-accounts-foot');
      expect(textOf(q(foot, '.lotaje-add-account'))).toBe('Agregar cuenta');
      expect(textOf(q(foot, '.lotaje-accounts-count'))).toBe(`3 de ${MAX_ACCOUNTS} cuentas`);
      q<HTMLButtonElement>(doc, '.lotaje-add-account').click();
      expect(textOf(q(doc, '.lotaje-accounts-count'))).toBe(`4 de ${MAX_ACCOUNTS} cuentas`);
      q<HTMLButtonElement>(rows(doc)[3], '.lotaje-account-remove').click();
      expect(textOf(q(doc, '.lotaje-accounts-count'))).toBe(`3 de ${MAX_ACCOUNTS} cuentas`);
    });

    it('at the limit the button disables and «Máximo 8 cuentas» stays visible', () => {
      const extras = Array.from({ length: MAX_ACCOUNTS - 1 }, (_, i) =>
        extra({ id: `a${i + 1}`, name: `Cuenta ${i + 2}` }),
      );
      const doc = mountEditor(US30, three({ extras }));
      const add = q<HTMLButtonElement>(doc, '.lotaje-add-account');
      expect(add.disabled).toBe(true);
      expect(textOf(q(doc, '.lotaje-add-limit'))).toBe(`Máximo ${MAX_ACCOUNTS} cuentas`);
      expect(textOf(q(doc, '.lotaje-accounts-count'))).toBe(
        `${MAX_ACCOUNTS} de ${MAX_ACCOUNTS} cuentas`,
      );
    });

    it('«Listo» is the primary button while the editor is open, «Editar cuentas» a plain one', () => {
      const doc = mountEditor(US30, three(), false);
      const toggle = q<HTMLButtonElement>(doc, '.lotaje-accounts-toggle');
      expect(textOf(toggle)).toBe('Editar cuentas');
      expect(toggle.classList.contains('lotaje-accounts-toggle--primary')).toBe(false);
      toggle.click();
      expect(textOf(toggle)).toBe('Listo');
      expect(toggle.classList.contains('lotaje-accounts-toggle--primary')).toBe(true);
      toggle.click();
      expect(textOf(toggle)).toBe('Editar cuentas');
      expect(toggle.classList.contains('lotaje-accounts-toggle--primary')).toBe(false);
    });
  });
});
