import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState, type ExtraAccount } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { CALCULATOR_BROKERS, type CalculatorBrokerId } from './brokers';
import { formatMoney } from './format';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-024 Task T1 — the page at rest with several accounts (D.24.4): column heads,
 * the «Broker · SÍMBOLO» / «· riesgo fijo $X» subline, the visible «Copiar» →
 * «Copiado» cue with the row tint, the «cuentas activas» footer and the native
 * Distancia | Precios radios. Structure, text and classes only: jsdom has no layout.
 * The suite runs with isolate:false, so both storage keys are scrubbed around every test.
 */
describe('lotaje-view: page at rest (RFC-024 T1)', () => {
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
      vi.useRealTimers();
      vi.restoreAllMocks();
      scrubStorage();
    }
  });

  const brokerId = (label: string): CalculatorBrokerId => {
    const found = CALCULATOR_BROKERS.find((b) => b.label === label);
    if (!found) throw new Error(`no broker ${label}`);
    return found.id;
  };
  const EXNESS = brokerId('Exness');
  const FTMO = brokerId('FTMO');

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
  function multi(over: Partial<AccountsState> = {}, extras = [extra()]): AccountsState {
    return { ...INITIAL_ACCOUNTS, riskMode: 'per-account', extras, ...over };
  }

  function mountPage(
    state: LotajeState,
    accounts: AccountsState,
    writeText: (text: string) => Promise<void> = () => Promise.resolve(),
  ): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    const win = {
      navigator: { clipboard: { writeText } } as unknown as Navigator,
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    } as unknown as Window;
    mount(doc, win, state, accounts);
    return doc;
  }

  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  function q<T extends Element>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const rowOf = (doc: Document, id: string) =>
    q<HTMLElement>(doc, `.lotaje-answer-row[data-account-id=${id}]`);
  const sublineOf = (doc: Document, id: string) =>
    rowOf(doc, id).querySelector<HTMLElement>('.lotaje-answer-broker');
  const textOf = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';

  describe('answer heads', () => {
    it('lists the three column heads over the rows, decorative, and keeps each row named', () => {
      const doc = mountPage(US30, multi());
      const head = q<HTMLElement>(doc, '.lotaje-answer-head');
      expect(Array.from(head.children).map(textOf)).toEqual([
        'Cuenta · símbolo en su broker',
        'Riesgo real',
        'Lote',
      ]);
      expect(head.getAttribute('aria-hidden')).toBe('true');
      expect(head.nextElementSibling?.classList.contains('lotaje-answer-rows')).toBe(true);
      expect(
        q<HTMLElement>(rowOf(doc, 'primary'), '.lotaje-copy-action').getAttribute('aria-label'),
      ).toMatch(/^Copiar \d+\.\d{2} lotes de Cuenta 1$/);
    });

    it('the companion list has no heads', () => {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      frames.push(frame);
      const doc = frame.contentDocument!;
      doc.documentElement.setAttribute('data-lotaje-companion', 'true');
      mount(doc, window, US30, multi());
      expect(doc.querySelector('.lotaje-answer-head')).toBeNull();
      expect(doc.querySelector('.lotaje-copy-cue')).toBeNull();
    });
  });

  describe('subline under the account name', () => {
    it('broker only (risk in %): «Broker · SÍMBOLO» with the symbol in its own span', () => {
      const doc = mountPage(US30, multi({ primaryBroker: EXNESS }));
      const line = sublineOf(doc, 'primary')!;
      expect(textOf(line)).toBe('Exness · US30m');
      expect(textOf(line.querySelector('.lotaje-answer-symbol'))).toBe('US30m');
    });

    it('broker + risk in $: «Broker · SÍMBOLO · riesgo fijo $X»', () => {
      const doc = mountPage(
        US30,
        multi({}, [extra({ broker: FTMO, riskUnit: 'usd', riskUsdText: '150' })]),
      );
      const line = sublineOf(doc, 'a1')!;
      expect(textOf(line)).toBe(`FTMO · US30.cash · riesgo fijo ${formatMoney(150)}`);
      expect(textOf(line.querySelector('.lotaje-answer-symbol'))).toBe('US30.cash');
    });

    it('no broker + risk in $: only «riesgo fijo $X»', () => {
      const doc = mountPage(US30, multi({}, [extra({ riskUnit: 'usd', riskUsdText: '150' })]));
      const line = sublineOf(doc, 'a1')!;
      expect(textOf(line)).toBe(`riesgo fijo ${formatMoney(150)}`);
      expect(line.querySelector('.lotaje-answer-symbol')).toBeNull();
    });

    it('no broker + risk in %: no subline at all', () => {
      const doc = mountPage(US30, multi());
      expect(sublineOf(doc, 'a1')).toBeNull();
      expect(sublineOf(doc, 'primary')).toBeNull();
    });

    it('never shows a contract size (owner rule 1)', () => {
      const doc = mountPage(
        US30,
        multi({ primaryBroker: EXNESS }, [
          extra({ broker: FTMO, riskUnit: 'usd', riskUsdText: '150' }),
        ]),
      );
      const text = q<HTMLElement>(doc, '.lotaje-result').textContent ?? '';
      expect(text).not.toMatch(/×\s*\d|contrato|contract/i);
    });
  });

  describe('footer', () => {
    it('reads «Riesgo total · N cuentas activas», singular for one', () => {
      const doc = mountPage(US30, multi());
      expect(textOf(q(doc, '.lotaje-answer-total-label'))).toBe('Riesgo total · 2 cuentas activas');
      unmount();
      const one = mountPage(US30, multi({}, [extra({ enabled: false })]));
      expect(textOf(q(one, '.lotaje-answer-total-label'))).toBe('Riesgo total · 1 cuenta activa');
    });

    it('says nothing about excluded accounts under the answer (owner rule 2)', () => {
      const doc = mountPage(US30, multi({}, [extra({ enabled: false })]));
      const text = q<HTMLElement>(doc, '.lotaje-result').textContent ?? '';
      expect(text).not.toMatch(/exclu|desactiv|oculta|no se cuenta|sin activar/i);
      expect(doc.querySelectorAll('.lotaje-answer-row')).toHaveLength(1);
    });
  });

  describe('copy cue', () => {
    it('shows a visible «Copiar» in each row, whose accessible name is unchanged', () => {
      const doc = mountPage(US30, multi());
      for (const id of ['primary', 'a1']) {
        const row = rowOf(doc, id);
        expect(textOf(row.querySelector('.lotaje-copy-cue-label'))).toBe('Copiar');
        const button = q<HTMLButtonElement>(row, '.lotaje-copy-action');
        expect(button.getAttribute('aria-label')).toMatch(/^Copiar \d+\.\d{2} lotes de /);
        expect(button.contains(q(row, '.lotaje-copy-cue'))).toBe(true);
      }
    });

    it('«Copiado» through the row status, tint on the row and the check, cleared at 1200 ms', async () => {
      vi.useFakeTimers();
      const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
      const doc = mountPage(US30, multi(), writeText);
      const first = rowOf(doc, 'primary');
      const second = rowOf(doc, 'a1');
      const button = q<HTMLButtonElement>(first, '.lotaje-copy-action');
      const feedback = q<HTMLElement>(first, '.lotaje-copy-feedback');
      expect(feedback.getAttribute('role')).toBe('status');
      expect(feedback.textContent).toBe('');
      expect(first.classList.contains('lotaje-answer-row--copied')).toBe(false);

      button.click();
      await settle();

      expect(writeText).toHaveBeenCalledWith(textOf(q(first, '.lotaje-lots-value')));
      expect(feedback.textContent).toBe('Copiado');
      expect(button.classList.contains('lotaje-copy-action--copied')).toBe(true);
      expect(button.querySelector('svg.lotaje-copy-glyph--check[aria-hidden="true"]')).not.toBe(
        null,
      );
      expect(first.classList.contains('lotaje-answer-row--copied')).toBe(true);
      expect(second.classList.contains('lotaje-answer-row--copied')).toBe(false);

      // Copying the other row moves the tint: only one row is ever tinted.
      q<HTMLButtonElement>(second, '.lotaje-copy-action').click();
      await settle();
      expect(first.classList.contains('lotaje-answer-row--copied')).toBe(false);
      expect(second.classList.contains('lotaje-answer-row--copied')).toBe(true);
      expect(feedback.textContent).toBe('');

      vi.advanceTimersByTime(1200);
      expect(second.classList.contains('lotaje-answer-row--copied')).toBe(false);
      expect(textOf(q(second, '.lotaje-copy-feedback'))).toBe('');
    });

    it('a failed copy shows the failure, with no tint and no «Copiado»', async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>().mockRejectedValue(new Error('no'));
      const doc = mountPage(US30, multi(), writeText);
      const first = rowOf(doc, 'primary');
      q<HTMLButtonElement>(first, '.lotaje-copy-action').click();
      await settle();
      await settle();
      expect(first.classList.contains('lotaje-answer-row--copied')).toBe(false);
      expect(textOf(q(first, '.lotaje-copy-feedback'))).not.toBe('');
      expect(textOf(q(first, '.lotaje-copy-feedback'))).not.toBe('Copiado');
      expect(first.querySelector('.lotaje-copy-action--copied')).toBeNull();
    });
  });

  describe('stacked and wide layouts share one DOM (CSS picks which line shows)', () => {
    it('each row carries the stacked second line «SÍMBOLO · $riesgo real», or just the amount without a broker', () => {
      const doc = mountPage(US30, multi({ primaryBroker: EXNESS }));
      const withBroker = textOf(rowOf(doc, 'primary').querySelector('.lotaje-answer-sub-narrow'));
      const risk = textOf(rowOf(doc, 'primary').querySelector('.lotaje-answer-risk'));
      expect(withBroker).toBe(`US30m · ${risk}`);
      expect(textOf(rowOf(doc, 'a1').querySelector('.lotaje-answer-sub-narrow'))).toBe(
        textOf(rowOf(doc, 'a1').querySelector('.lotaje-answer-risk')),
      );
    });

    it('the name is its own element, so the wide subline can never split it', () => {
      const doc = mountPage(US30, multi({ primaryBroker: EXNESS }));
      const name = q<HTMLElement>(rowOf(doc, 'primary'), '.lotaje-answer-name');
      expect(textOf(q(name, '.lotaje-answer-name-text'))).toBe('Cuenta 1');
      // Every part of the wide subline is a no-wrap unit separated by « · ».
      const parts = Array.from(name.querySelectorAll('.lotaje-answer-broker .lotaje-answer-part'));
      expect(parts.map(textOf)).toEqual(['Exness', 'US30m']);
    });

    it('the copy button keeps its accessible name; the lots are outside it', () => {
      const doc = mountPage(US30, multi());
      const row = rowOf(doc, 'primary');
      const button = q<HTMLButtonElement>(row, '.lotaje-copy-action');
      const lots = textOf(q(row, '.lotaje-lots-value'));
      expect(button.getAttribute('aria-label')).toBe(`Copiar ${lots} lotes de Cuenta 1`);
      expect(button.querySelector('.lotaje-lots-value')).toBeNull();
      expect(row.querySelector('.lotaje-answer-figure > .lotaje-copy-content')).not.toBeNull();
    });

    it('copying changes no markup that takes space: same button content, same row children', async () => {
      const doc = mountPage(US30, multi());
      const row = rowOf(doc, 'primary');
      const button = q<HTMLButtonElement>(row, '.lotaje-copy-action');
      const shape = () => ({
        button: button.innerHTML,
        children: Array.from(row.querySelectorAll('*')).length,
        aria: button.getAttribute('aria-label'),
      });
      const before = shape();
      button.click();
      await settle();
      expect(button.classList.contains('lotaje-copy-action--copied')).toBe(true);
      expect(shape()).toEqual(before);
    });

    it('the footer count sits in its own span, inside the label text', () => {
      const doc = mountPage(US30, multi());
      const label = q<HTMLElement>(doc, '.lotaje-answer-total-label');
      expect(label.firstChild?.textContent).toBe('Riesgo total');
      expect(textOf(q(label, '.lotaje-answer-total-count'))).toBe('· 2 cuentas activas');
    });
  });

  describe('header launcher', () => {
    it('keeps its accessible name as visible text the stylesheet can hide', () => {
      const doc = mountPage(US30, multi());
      const trigger = q<HTMLButtonElement>(doc, '.lotaje-companion-trigger');
      expect(textOf(trigger)).toBe('Abrir mini calculadora');
    });
  });

  describe('Distancia | Precios radios', () => {
    const radios = (doc: Document) =>
      Array.from(doc.querySelectorAll<HTMLInputElement>('.lotaje-method-input'));

    it('are native radios in one group, labelled, with the active one checked and filled', () => {
      const doc = mountPage(US30, multi());
      const [distance, prices] = radios(doc);
      expect([distance.type, prices.type]).toEqual(['radio', 'radio']);
      expect(prices.name).toBe(distance.name);
      expect([distance.checked, prices.checked]).toEqual([true, false]);
      expect(Array.from(doc.querySelectorAll('.lotaje-method-option')).map(textOf)).toEqual([
        'Distancia',
        'Precios',
      ]);
      expect(distance.closest('label')?.classList.contains('lotaje-method-option--selected')).toBe(
        true,
      );
      expect(doc.querySelector('.lotaje-method-toggle')?.getAttribute('role')).toBe('radiogroup');
    });

    it('choosing Precios converts the stop as before and moves the fill; choosing it back restores Distancia', () => {
      const doc = mountPage(US30, multi());
      const [distance, prices] = radios(doc);
      prices.click();
      expect(prices.checked).toBe(true);
      expect(prices.closest('label')?.classList.contains('lotaje-method-option--selected')).toBe(
        true,
      );
      expect(distance.closest('label')?.classList.contains('lotaje-method-option--selected')).toBe(
        false,
      );
      expect(doc.querySelector('input[name="entry"]')).not.toBeNull();
      expect(doc.querySelector('input[name="distance"]')).toBeNull();

      distance.click();
      expect(distance.checked).toBe(true);
      expect(doc.querySelector('input[name="distance"]')).not.toBeNull();
      expect(doc.querySelector('input[name="entry"]')).toBeNull();
    });
  });
});
