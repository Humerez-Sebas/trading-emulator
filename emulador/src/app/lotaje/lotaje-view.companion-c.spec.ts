import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  type AccountsState,
  type ExtraAccount,
  type RiskMode,
} from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { formatLots, formatMoney } from './format';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, MSG_NON_POSITIVE, type LotajeState } from './sizing-view-model';

/**
 * RFC-022 Task T6 — companion redesign C (D.22.8 amendment of 2026-12-05).
 * One composition for one account and for several: header (asset as text, risk
 * settings, close) · the stop field · one copy row per enabled account; the ⚙
 * panel changes risk only and replaces the question and answer while open.
 *
 * Structure, attributes, text, classes, focus and persistence only: jsdom has no
 * layout engine, so «fits at 320×340», «no horizontal overflow» and alignment are
 * checked in a real browser afterwards, never asserted here.
 *
 * Golden numbers (XAUUSD, contractSize 100, distance 5): 100 000 @ 1 % = 2.00
 * lots / $1000, 50 000 @ 0.5 % = 0.50 lots / $250, 50 000 @ 1 % = 1.00 / $500.
 * The suite runs with isolate:false, so both storage keys are scrubbed around
 * every test and every window double carries its own storage spy.
 */

/**
 * One line per element: tag, sorted attributes, own text. SVG internals are
 * dropped (only their class is kept) so the dump stays readable.
 */
function dumpDom(el: Element, depth = 0, out: string[] = []): string[] {
  const isSvg = el.tagName.toLowerCase() === 'svg';
  const attrs = Array.from(el.attributes)
    .filter((a) => !isSvg || a.name === 'class')
    .map((a) => `${a.name}=${a.value}`)
    .sort()
    .join(' ');
  const own = Array.from(el.childNodes)
    .filter((n) => n.nodeType === 3)
    .map((n) => (n.textContent ?? '').trim())
    .filter(Boolean)
    .join('|');
  out.push(`${'  '.repeat(depth)}${el.tagName.toLowerCase()} [${attrs}]${own ? ` "${own}"` : ''}`);
  if (isSvg) return out;
  for (const child of Array.from(el.children)) dumpDom(child, depth + 1, out);
  return out;
}

// Captured at ad4fc9f, before T6 (see the describe below). Re-captured for RFC-023 T3 with the
// same `dumpDom` and inputs (owner-authorized, RFC-023 §5): every changed line is a D.23.6 control.
// PAGE_PER_ACCOUNT / PAGE_SHARED were re-captured again for RFC-024 T2 (D.24.5, owner spec): the
// editor is a table, its mode control native radios, with a master checkbox and a live counter.
// And for D.24.9 / D.24.10 (owner-authorized): the edit icons of each row and of the common risk,
// and the status line and «Editar cuentas» in parts a phone can stack or shorten; same text.
const PAGE_SINGLE = String.raw`div [class=lotaje-root]
  header [class=lotaje-header]
    div [class=lotaje-header-identity]
      span [class=lotaje-header-mark]
        svg [class=lotaje-icon]
      h1 [class=lotaje-title id=lotaje-title] "Calculadora de lotes"
    div [class=lotaje-header-actions]
      button [class=lotaje-companion-trigger type=button]
        svg [class=lotaje-icon]
        span [] "Abrir mini calculadora"
  section [aria-label=Contexto class=lotaje-zone lotaje-zone--context]
    div [class=lotaje-summary]
      div [class=lotaje-summary-cell lotaje-summary-cell--asset]
        span [class=lotaje-label id=lotaje-asset-label] "Activo"
        div [class=lotaje-asset-select]
          button [aria-controls=lotaje-asset-menu aria-expanded=false aria-haspopup=listbox aria-labelledby=lotaje-asset-label lotaje-asset-trigger class=lotaje-asset-trigger id=lotaje-asset-trigger role=combobox type=button]
            span [aria-hidden=true class=lotaje-asset-mark data-tone=warning] "Au"
            span [class=lotaje-symbol-value] "XAUUSD"
            span [class=lotaje-symbol-badge hidden=] "heurística"
            svg [class=lotaje-caret]
          div [aria-label=Selecciona un activo class=lotaje-asset-menu hidden= id=lotaje-asset-menu role=listbox]
            p [aria-hidden=true class=lotaje-asset-menu-title] "Selecciona un activo"
            button [aria-selected=false class=lotaje-asset-option data-symbol=NAS100 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=accent] "N"
              span [class=lotaje-asset-option-symbol] "NAS100"
              span [class=lotaje-asset-option-name] "US Tech 100"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=false class=lotaje-asset-option data-symbol=SP500 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=down] "S"
              span [class=lotaje-asset-option-symbol] "SP500"
              span [class=lotaje-asset-option-name] "S&P 500"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=false class=lotaje-asset-option data-symbol=US30 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=accent] "30"
              span [class=lotaje-asset-option-symbol] "US30"
              span [class=lotaje-asset-option-name] "US Wall Street 30"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=true class=lotaje-asset-option data-symbol=XAUUSD role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=warning] "Au"
              span [class=lotaje-asset-option-symbol] "XAUUSD"
              span [class=lotaje-asset-option-name] "Oro / Dólar"
              svg [class=lotaje-asset-option-check]
      div [class=lotaje-summary-cell lotaje-summary-cell--broker]
        label [class=lotaje-label for=lotaje-broker] "Broker"
        div [class=lotaje-broker-field]
          select [aria-describedby=lotaje-broker-symbol class=lotaje-broker-select id=lotaje-broker name=broker]
            option [value=] "Sin broker"
            option [value=five-percent-online] "The5ers"
            option [value=ftmo] "FTMO"
            option [value=fundednext] "FundedNext"
            option [value=audacity] "Audacity"
            option [value=exness] "Exness"
        span [class=lotaje-broker-symbol hidden= id=lotaje-broker-symbol]
      div [class=lotaje-summary-cell lotaje-summary-cell--balance]
        label [class=lotaje-label for=lotaje-balance] "Tamaño de cuenta"
        div [class=lotaje-field lotaje-field-balance]
          input [class=ui-input id=lotaje-balance inputmode=decimal name=balance type=text]
          span [class=lotaje-field-suffix] "USD"
      div [class=lotaje-summary-cell lotaje-summary-cell--risk]
        label [class=lotaje-label for=lotaje-risk] "Riesgo por operación"
        div [class=lotaje-field lotaje-field-risk]
          input [class=ui-input id=lotaje-risk inputmode=decimal name=riskPct type=text]
          div [aria-label=Unidad del riesgo class=lotaje-unit-toggle role=radiogroup]
            button [aria-checked=true aria-label=Porcentaje class=lotaje-unit-option lotaje-unit-option--selected data-risk-unit=pct role=radio tabindex=0 type=button] "%"
            button [aria-checked=false aria-label=Dólares class=lotaje-unit-option data-risk-unit=usd role=radio tabindex=-1 type=button] "$"
      div [class=lotaje-summary-cell lotaje-summary-cell--risk-usd]
        span [class=lotaje-label] "Riesgo en USD"
        span [class=lotaje-risk-usd] "$1000.00"
    div [class=lotaje-accounts-section]
      button [class=lotaje-add-account type=button] "Agregar cuenta"
  section [aria-label=La pregunta class=lotaje-zone lotaje-zone--question]
    div [class=lotaje-method]
      span [class=lotaje-label id=lotaje-method-label] "Modo"
      div [aria-labelledby=lotaje-method-label class=lotaje-method-toggle role=radiogroup]
        label [class=lotaje-method-option lotaje-method-option--selected data-method=distance]
          input [class=lotaje-method-input name=lotaje-method type=radio value=distance]
          svg [class=lotaje-icon]
          span [] "Distancia"
        label [class=lotaje-method-option data-method=prices]
          input [class=lotaje-method-input name=lotaje-method type=radio value=prices]
          svg [class=lotaje-icon]
          span [] "Precios"
    div [class=lotaje-question-fields]
      div [class=lotaje-field-group lotaje-field-group--distance]
        label [class=lotaje-label for=lotaje-distance] "Distancia del stop"
        div [class=lotaje-distance-control]
          button [aria-label=Disminuir distancia del stop class=lotaje-stop-step type=button] "-"
          div [class=lotaje-field lotaje-field-stop]
            input [class=ui-input id=lotaje-distance inputmode=decimal name=distance type=text]
            span [class=lotaje-field-suffix lotaje-stop-unit] "pts"
          button [aria-label=Aumentar distancia del stop class=lotaje-stop-step type=button] "+"
  section [aria-label=La respuesta class=lotaje-zone lotaje-zone--answer]
    div [class=lotaje-result]
      span [class=lotaje-result-mark]
        svg [class=lotaje-icon]
      div [class=lotaje-result-lede]
        h2 [class=lotaje-result-title] "Tamaño de posición"
        p [class=lotaje-result-hint] "Con los parámetros actuales, puedes operar el siguiente tamaño."
      div [class=lotaje-result-body]
        div [class=lotaje-copy-shell]
          div [class=lotaje-hero]
            button [aria-label=Copiar 2.00 lotes class=lotaje-copy-action title=Copiar lotaje type=button]
              span [class=lotaje-copy-content]
                span [class=lotaje-lots-value] "2.00"
                span [class=lotaje-lots-label] "lotes"
          span [aria-atomic=true aria-live=polite class=lotaje-copy-feedback role=status]
      p [class=lotaje-result-note] "Valor aproximado. Verifica siempre antes de operar."`;
const PAGE_PER_ACCOUNT = String.raw`div [class=lotaje-root]
  header [class=lotaje-header]
    div [class=lotaje-header-identity]
      span [class=lotaje-header-mark]
        svg [class=lotaje-icon]
      h1 [class=lotaje-title id=lotaje-title] "Calculadora de lotes"
    div [class=lotaje-header-actions]
      button [class=lotaje-companion-trigger type=button]
        svg [class=lotaje-icon]
        span [] "Abrir mini calculadora"
  section [aria-label=Contexto class=lotaje-zone lotaje-zone--context]
    div [class=lotaje-summary lotaje-summary--multi]
      div [class=lotaje-summary-cell lotaje-summary-cell--asset]
        span [class=lotaje-label id=lotaje-asset-label] "Activo"
        div [class=lotaje-asset-select]
          button [aria-controls=lotaje-asset-menu aria-expanded=false aria-haspopup=listbox aria-labelledby=lotaje-asset-label lotaje-asset-trigger class=lotaje-asset-trigger id=lotaje-asset-trigger role=combobox type=button]
            span [aria-hidden=true class=lotaje-asset-mark data-tone=warning] "Au"
            span [class=lotaje-symbol-value] "XAUUSD"
            span [class=lotaje-symbol-badge hidden=] "heurística"
            svg [class=lotaje-caret]
          div [aria-label=Selecciona un activo class=lotaje-asset-menu hidden= id=lotaje-asset-menu role=listbox]
            p [aria-hidden=true class=lotaje-asset-menu-title] "Selecciona un activo"
            button [aria-selected=false class=lotaje-asset-option data-symbol=NAS100 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=accent] "N"
              span [class=lotaje-asset-option-symbol] "NAS100"
              span [class=lotaje-asset-option-name] "US Tech 100"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=false class=lotaje-asset-option data-symbol=SP500 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=down] "S"
              span [class=lotaje-asset-option-symbol] "SP500"
              span [class=lotaje-asset-option-name] "S&P 500"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=false class=lotaje-asset-option data-symbol=US30 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=accent] "30"
              span [class=lotaje-asset-option-symbol] "US30"
              span [class=lotaje-asset-option-name] "US Wall Street 30"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=true class=lotaje-asset-option data-symbol=XAUUSD role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=warning] "Au"
              span [class=lotaje-asset-option-symbol] "XAUUSD"
              span [class=lotaje-asset-option-name] "Oro / Dólar"
              svg [class=lotaje-asset-option-check]
      div [class=lotaje-summary-cell lotaje-summary-cell--broker hidden=]
        label [class=lotaje-label for=lotaje-broker] "Broker"
        span [class=lotaje-broker-symbol hidden= id=lotaje-broker-symbol]
      div [class=lotaje-summary-cell lotaje-summary-cell--balance hidden=]
        label [class=lotaje-label for=lotaje-balance] "Tamaño de cuenta"
      div [class=lotaje-summary-cell lotaje-summary-cell--risk hidden=]
        label [class=lotaje-label for=lotaje-risk] "Riesgo por operación"
      div [class=lotaje-summary-cell lotaje-summary-cell--risk-usd hidden=]
        span [class=lotaje-label] "Riesgo total"
        span [class=lotaje-risk-usd] "$1250.00"
      div [class=lotaje-summary-cell lotaje-summary-cell--accounts]
        span [class=lotaje-accounts-status]
          span [class=lotaje-status-count] "2 cuentas"
          span [class=lotaje-status-separator] "·"
          span [class=lotaje-status-mode] "riesgo por cuenta"
        h2 [class=lotaje-accounts-heading hidden=] "Editar cuentas"
        button [aria-controls=lotaje-accounts-editor aria-expanded=false class=lotaje-accounts-toggle type=button] "Editar"
          span [class=lotaje-wide-only] "cuentas"
    div [class=lotaje-accounts-section]
      div [aria-label=Cuentas class=lotaje-accounts-editor hidden= id=lotaje-accounts-editor role=group]
        div [class=lotaje-accounts-editor-top]
          div [class=lotaje-mode]
            span [aria-hidden=true class=lotaje-mode-label] "Riesgo"
            div [aria-label=Modo de riesgo class=lotaje-mode-toggle role=radiogroup]
              label [class=lotaje-mode-option data-risk-mode=shared]
                input [class=lotaje-mode-input name=lotaje-risk-mode type=radio value=shared]
                span [] "Mismo para todas"
              label [class=lotaje-mode-option lotaje-mode-option--selected data-risk-mode=per-account]
                input [class=lotaje-mode-input name=lotaje-risk-mode type=radio value=per-account]
                span [] "Por cuenta"
          p [aria-live=polite class=lotaje-accounts-counter role=status] "· Riesgo total"
            span [class=lotaje-counter-strong] "2 de 2 activas"
            span [class=lotaje-counter-strong] "$1250.00"
        table [aria-label=Tabla de cuentas class=lotaje-accounts role=table]
          thead [role=rowgroup]
            tr [role=row]
              th [class=lotaje-th lotaje-th--include role=columnheader scope=col]
                label [class=lotaje-check-target]
                  input [aria-label=Incluir todas las cuentas class=lotaje-account-check lotaje-accounts-master type=checkbox]
                  span [class=lotaje-th-text] "Incluir"
                  span [class=lotaje-th-more] "todas"
              th [class=lotaje-th lotaje-th--name role=columnheader scope=col] "Cuenta"
              th [class=lotaje-th lotaje-th--broker role=columnheader scope=col] "Broker"
              th [class=lotaje-th lotaje-th--balance role=columnheader scope=col] "Tamaño · USD"
              th [class=lotaje-th lotaje-th--risk role=columnheader scope=col] "Riesgo"
              th [class=lotaje-th lotaje-th--usd role=columnheader scope=col] "Riesgo · $"
              th [class=lotaje-th lotaje-th--remove role=columnheader scope=col]
                span [class=lotaje-th-hidden] "Quitar"
          tbody [role=rowgroup]
            tr [class=lotaje-account lotaje-account--risk data-account-id=primary data-enabled=true role=row]
              td [class=lotaje-cell lotaje-cell--include role=cell]
                label [class=lotaje-check-target]
                  input [aria-label=Incluir Cuenta 1 class=lotaje-account-check type=checkbox]
                  span [aria-hidden=true class=lotaje-cell-caption] "Incluir"
              td [class=lotaje-cell lotaje-cell--name role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Cuenta"
                div [class=lotaje-field lotaje-field-account-name]
                  input [aria-label=Nombre de la cuenta autocomplete=off class=ui-input data-field=name maxlength=24 name=account-name-primary type=text]
              td [class=lotaje-cell lotaje-cell--broker role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Broker"
                div [class=lotaje-broker-field]
                  select [aria-describedby=lotaje-broker-symbol aria-label=Broker de Cuenta 1 class=lotaje-broker-select id=lotaje-broker name=broker]
                    option [value=] "Sin broker"
                    option [value=five-percent-online] "The5ers · XAUUSD"
                    option [value=ftmo] "FTMO · XAUUSD"
                    option [value=fundednext] "FundedNext · XAUUSD"
                    option [value=audacity] "Audacity · XAUUSD"
                    option [value=exness] "Exness · XAUUSDm"
              td [class=lotaje-cell lotaje-cell--balance role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Tamaño · USD"
                div [class=lotaje-field lotaje-field-balance]
                  input [aria-label=Tamaño de Cuenta 1 class=ui-input data-field=balance id=lotaje-balance inputmode=decimal name=balance type=text]
                  span [class=lotaje-field-suffix] "USD"
              td [class=lotaje-cell lotaje-cell--risk role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Riesgo"
                div [class=lotaje-field lotaje-field-risk]
                  input [aria-label=Riesgo de Cuenta 1 class=ui-input data-field=risk id=lotaje-risk inputmode=decimal name=riskPct type=text]
                  div [aria-label=Unidad del riesgo de Cuenta 1 class=lotaje-unit-toggle role=radiogroup]
                    button [aria-checked=true aria-label=Porcentaje class=lotaje-unit-option lotaje-unit-option--selected data-risk-unit=pct role=radio tabindex=0 type=button] "%"
                    button [aria-checked=false aria-label=Dólares class=lotaje-unit-option data-risk-unit=usd role=radio tabindex=-1 type=button] "$"
              td [class=lotaje-cell lotaje-cell--usd role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Riesgo · $"
                span [class=lotaje-account-risk-usd] "$1000.00"
              td [class=lotaje-cell lotaje-cell--remove role=cell]
                button [aria-label=Quitar Cuenta 1 class=lotaje-account-remove title=Quitar Cuenta 1 type=button]
                  svg [class=lotaje-icon]
            tr [class=lotaje-account lotaje-account--risk data-account-id=a1 data-enabled=true role=row]
              td [class=lotaje-cell lotaje-cell--include role=cell]
                label [class=lotaje-check-target]
                  input [aria-label=Incluir Cuenta 2 class=lotaje-account-check type=checkbox]
                  span [aria-hidden=true class=lotaje-cell-caption] "Incluir"
              td [class=lotaje-cell lotaje-cell--name role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Cuenta"
                div [class=lotaje-field lotaje-field-account-name]
                  input [aria-label=Nombre de la cuenta autocomplete=off class=ui-input data-field=name maxlength=24 name=account-name-a1 type=text]
              td [class=lotaje-cell lotaje-cell--broker role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Broker"
                div [class=lotaje-broker-field]
                  select [aria-label=Broker de Cuenta 2 class=lotaje-broker-select name=account-broker-a1]
                    option [value=] "Sin broker"
                    option [value=five-percent-online] "The5ers · XAUUSD"
                    option [value=ftmo] "FTMO · XAUUSD"
                    option [value=fundednext] "FundedNext · XAUUSD"
                    option [value=audacity] "Audacity · XAUUSD"
                    option [value=exness] "Exness · XAUUSDm"
              td [class=lotaje-cell lotaje-cell--balance role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Tamaño · USD"
                div [class=lotaje-field lotaje-field-balance]
                  input [aria-label=Tamaño de Cuenta 2 class=ui-input data-field=balance data-numeric=true inputmode=decimal name=account-balance-a1 type=text]
                  span [class=lotaje-field-suffix] "USD"
              td [class=lotaje-cell lotaje-cell--risk role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Riesgo"
                div [class=lotaje-field lotaje-field-risk]
                  input [aria-label=Riesgo de Cuenta 2 class=ui-input data-field=risk data-numeric=true inputmode=decimal name=account-risk-a1 type=text]
                  div [aria-label=Unidad del riesgo de Cuenta 2 class=lotaje-unit-toggle role=radiogroup]
                    button [aria-checked=true aria-label=Porcentaje class=lotaje-unit-option lotaje-unit-option--selected data-risk-unit=pct role=radio tabindex=0 type=button] "%"
                    button [aria-checked=false aria-label=Dólares class=lotaje-unit-option data-risk-unit=usd role=radio tabindex=-1 type=button] "$"
              td [class=lotaje-cell lotaje-cell--usd role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Riesgo · $"
                span [class=lotaje-account-risk-usd] "$250.00"
              td [class=lotaje-cell lotaje-cell--remove role=cell]
                button [aria-label=Quitar Cuenta 2 class=lotaje-account-remove title=Quitar Cuenta 2 type=button]
                  svg [class=lotaje-icon]
        div [class=lotaje-accounts-foot]
          button [class=lotaje-add-account type=button] "Agregar cuenta"
          span [class=lotaje-accounts-count] "2 de 8 cuentas"
  section [aria-label=La pregunta class=lotaje-zone lotaje-zone--question]
    div [class=lotaje-method]
      span [class=lotaje-label id=lotaje-method-label] "Modo"
      div [aria-labelledby=lotaje-method-label class=lotaje-method-toggle role=radiogroup]
        label [class=lotaje-method-option lotaje-method-option--selected data-method=distance]
          input [class=lotaje-method-input name=lotaje-method type=radio value=distance]
          svg [class=lotaje-icon]
          span [] "Distancia"
        label [class=lotaje-method-option data-method=prices]
          input [class=lotaje-method-input name=lotaje-method type=radio value=prices]
          svg [class=lotaje-icon]
          span [] "Precios"
    div [class=lotaje-question-fields]
      div [class=lotaje-field-group lotaje-field-group--distance]
        label [class=lotaje-label for=lotaje-distance] "Distancia del stop"
        div [class=lotaje-distance-control]
          button [aria-label=Disminuir distancia del stop class=lotaje-stop-step type=button] "-"
          div [class=lotaje-field lotaje-field-stop]
            input [class=ui-input id=lotaje-distance inputmode=decimal name=distance type=text]
            span [class=lotaje-field-suffix lotaje-stop-unit] "pts"
          button [aria-label=Aumentar distancia del stop class=lotaje-stop-step type=button] "+"
  section [aria-label=La respuesta class=lotaje-zone lotaje-zone--answer]
    div [class=lotaje-result lotaje-result--multi]
      span [class=lotaje-result-mark]
        svg [class=lotaje-icon]
      div [class=lotaje-result-lede]
        h2 [class=lotaje-result-title] "Tamaño de posición"
        p [class=lotaje-result-hint] "Con los parámetros actuales, puedes operar el siguiente tamaño."
      div [class=lotaje-result-body]
        div [aria-hidden=true class=lotaje-answer-head]
          span [class=lotaje-answer-head-name] "Cuenta · símbolo en su broker"
          span [class=lotaje-answer-head-risk] "Riesgo real"
          span [class=lotaje-answer-head-lots] "Lote"
        ul [class=lotaje-answer-rows lotaje-answer-rows--page]
          li [class=lotaje-answer-row data-account-id=primary]
            span [class=lotaje-answer-name]
              span [class=lotaje-answer-name-text] "Cuenta 1"
              button [aria-expanded=false aria-label=Editar Cuenta 1 class=lotaje-edit-trigger lotaje-edit-account data-quick-edit=account title=Editar Cuenta 1 type=button]
                svg [class=lotaje-icon]
              span [class=lotaje-answer-sub-narrow] "$1000.00"
            span [class=lotaje-answer-risk] "$1000.00"
            span [class=lotaje-edit-risk-tool]
              button [aria-expanded=false aria-haspopup=dialog aria-label=Cambiar riesgo de Cuenta 1 class=lotaje-edit-trigger lotaje-edit-risk data-quick-edit=risk title=Cambiar riesgo de Cuenta 1 type=button]
                svg [class=lotaje-icon]
            div [class=lotaje-answer-figure]
              span [class=lotaje-copy-content]
                span [class=lotaje-lots-value] "2.00"
                span [class=lotaje-lots-label] "lotes"
              button [aria-label=Copiar 2.00 lotes de Cuenta 1 class=lotaje-copy-action title=Copiar lotaje type=button]
                span [class=lotaje-copy-cue]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--copy]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--check]
                  span [class=lotaje-copy-cue-label] "Copiar"
              span [aria-atomic=true aria-live=polite class=lotaje-copy-feedback role=status]
          li [class=lotaje-answer-row data-account-id=a1]
            span [class=lotaje-answer-name]
              span [class=lotaje-answer-name-text] "Cuenta 2"
              button [aria-expanded=false aria-label=Editar Cuenta 2 class=lotaje-edit-trigger lotaje-edit-account data-quick-edit=account title=Editar Cuenta 2 type=button]
                svg [class=lotaje-icon]
              span [class=lotaje-answer-sub-narrow] "$250.00"
            span [class=lotaje-answer-risk] "$250.00"
            span [class=lotaje-edit-risk-tool]
              button [aria-expanded=false aria-haspopup=dialog aria-label=Cambiar riesgo de Cuenta 2 class=lotaje-edit-trigger lotaje-edit-risk data-quick-edit=risk title=Cambiar riesgo de Cuenta 2 type=button]
                svg [class=lotaje-icon]
            div [class=lotaje-answer-figure]
              span [class=lotaje-copy-content]
                span [class=lotaje-lots-value] "0.50"
                span [class=lotaje-lots-label] "lotes"
              button [aria-label=Copiar 0.50 lotes de Cuenta 2 class=lotaje-copy-action title=Copiar lotaje type=button]
                span [class=lotaje-copy-cue]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--copy]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--check]
                  span [class=lotaje-copy-cue-label] "Copiar"
              span [aria-atomic=true aria-live=polite class=lotaje-copy-feedback role=status]
        div [class=lotaje-answer-total lotaje-answer-total--page]
          span [class=lotaje-answer-total-label] "Riesgo total"
            span [class=lotaje-answer-total-count] "· 2 cuentas activas"
          span [class=lotaje-answer-total-value] "$1250.00"
      p [class=lotaje-result-note] "Valor aproximado. Verifica siempre antes de operar."`;
const PAGE_SHARED = String.raw`div [class=lotaje-root]
  header [class=lotaje-header]
    div [class=lotaje-header-identity]
      span [class=lotaje-header-mark]
        svg [class=lotaje-icon]
      h1 [class=lotaje-title id=lotaje-title] "Calculadora de lotes"
    div [class=lotaje-header-actions]
      button [class=lotaje-companion-trigger type=button]
        svg [class=lotaje-icon]
        span [] "Abrir mini calculadora"
  section [aria-label=Contexto class=lotaje-zone lotaje-zone--context]
    div [class=lotaje-summary lotaje-summary--multi]
      div [class=lotaje-summary-cell lotaje-summary-cell--asset]
        span [class=lotaje-label id=lotaje-asset-label] "Activo"
        div [class=lotaje-asset-select]
          button [aria-controls=lotaje-asset-menu aria-expanded=false aria-haspopup=listbox aria-labelledby=lotaje-asset-label lotaje-asset-trigger class=lotaje-asset-trigger id=lotaje-asset-trigger role=combobox type=button]
            span [aria-hidden=true class=lotaje-asset-mark data-tone=warning] "Au"
            span [class=lotaje-symbol-value] "XAUUSD"
            span [class=lotaje-symbol-badge hidden=] "heurística"
            svg [class=lotaje-caret]
          div [aria-label=Selecciona un activo class=lotaje-asset-menu hidden= id=lotaje-asset-menu role=listbox]
            p [aria-hidden=true class=lotaje-asset-menu-title] "Selecciona un activo"
            button [aria-selected=false class=lotaje-asset-option data-symbol=NAS100 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=accent] "N"
              span [class=lotaje-asset-option-symbol] "NAS100"
              span [class=lotaje-asset-option-name] "US Tech 100"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=false class=lotaje-asset-option data-symbol=SP500 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=down] "S"
              span [class=lotaje-asset-option-symbol] "SP500"
              span [class=lotaje-asset-option-name] "S&P 500"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=false class=lotaje-asset-option data-symbol=US30 role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=accent] "30"
              span [class=lotaje-asset-option-symbol] "US30"
              span [class=lotaje-asset-option-name] "US Wall Street 30"
              svg [class=lotaje-asset-option-check]
            button [aria-selected=true class=lotaje-asset-option data-symbol=XAUUSD role=option type=button]
              span [aria-hidden=true class=lotaje-asset-mark data-tone=warning] "Au"
              span [class=lotaje-asset-option-symbol] "XAUUSD"
              span [class=lotaje-asset-option-name] "Oro / Dólar"
              svg [class=lotaje-asset-option-check]
      div [class=lotaje-summary-cell lotaje-summary-cell--broker hidden=]
        label [class=lotaje-label for=lotaje-broker] "Broker"
        span [class=lotaje-broker-symbol hidden= id=lotaje-broker-symbol]
      div [class=lotaje-summary-cell lotaje-summary-cell--balance hidden=]
        label [class=lotaje-label for=lotaje-balance] "Tamaño de cuenta"
      div [class=lotaje-summary-cell lotaje-summary-cell--risk hidden=]
        label [class=lotaje-label for=lotaje-risk] "Riesgo por operación"
      div [class=lotaje-summary-cell lotaje-summary-cell--risk-usd hidden=]
        span [class=lotaje-label] "Riesgo total"
        span [class=lotaje-risk-usd] "$1500.00"
      div [class=lotaje-summary-cell lotaje-summary-cell--accounts]
        span [class=lotaje-accounts-status]
          span [class=lotaje-status-count] "2 cuentas"
          span [class=lotaje-status-separator] "·"
          span [class=lotaje-status-mode] "1 % cada una"
        span [class=lotaje-edit-risk-tool]
          button [aria-expanded=false aria-haspopup=dialog aria-label=Cambiar el riesgo de todas las cuentas class=lotaje-edit-trigger lotaje-edit-risk data-quick-edit=common title=Cambiar el riesgo de todas las cuentas type=button]
            svg [class=lotaje-icon]
        h2 [class=lotaje-accounts-heading hidden=] "Editar cuentas"
        button [aria-controls=lotaje-accounts-editor aria-expanded=false class=lotaje-accounts-toggle type=button] "Editar"
          span [class=lotaje-wide-only] "cuentas"
    div [class=lotaje-accounts-section]
      div [aria-label=Cuentas class=lotaje-accounts-editor hidden= id=lotaje-accounts-editor role=group]
        div [class=lotaje-accounts-editor-top]
          div [class=lotaje-mode]
            span [aria-hidden=true class=lotaje-mode-label] "Riesgo"
            div [aria-label=Modo de riesgo class=lotaje-mode-toggle role=radiogroup]
              label [class=lotaje-mode-option lotaje-mode-option--selected data-risk-mode=shared]
                input [class=lotaje-mode-input name=lotaje-risk-mode type=radio value=shared]
                span [] "Mismo para todas"
              label [class=lotaje-mode-option data-risk-mode=per-account]
                input [class=lotaje-mode-input name=lotaje-risk-mode type=radio value=per-account]
                span [] "Por cuenta"
          div [class=lotaje-shared-risk]
            label [class=lotaje-shared-risk-label for=lotaje-risk] "Riesgo común"
            div [class=lotaje-field lotaje-field-risk]
              input [aria-label=Riesgo común class=ui-input id=lotaje-risk inputmode=decimal name=riskPct type=text]
              div [aria-label=Unidad del riesgo class=lotaje-unit-toggle role=radiogroup]
                button [aria-checked=true aria-label=Porcentaje class=lotaje-unit-option lotaje-unit-option--selected data-risk-unit=pct role=radio tabindex=0 type=button] "%"
                button [aria-checked=false aria-label=Dólares class=lotaje-unit-option data-risk-unit=usd role=radio tabindex=-1 type=button] "$"
          p [aria-live=polite class=lotaje-accounts-counter role=status] "· Riesgo total"
            span [class=lotaje-counter-strong] "2 de 2 activas"
            span [class=lotaje-counter-strong] "$1500.00"
        table [aria-label=Tabla de cuentas class=lotaje-accounts role=table]
          thead [role=rowgroup]
            tr [role=row]
              th [class=lotaje-th lotaje-th--include role=columnheader scope=col]
                label [class=lotaje-check-target]
                  input [aria-label=Incluir todas las cuentas class=lotaje-account-check lotaje-accounts-master type=checkbox]
                  span [class=lotaje-th-text] "Incluir"
                  span [class=lotaje-th-more] "todas"
              th [class=lotaje-th lotaje-th--name role=columnheader scope=col] "Cuenta"
              th [class=lotaje-th lotaje-th--broker role=columnheader scope=col] "Broker"
              th [class=lotaje-th lotaje-th--balance role=columnheader scope=col] "Tamaño · USD"
              th [class=lotaje-th lotaje-th--usd role=columnheader scope=col] "Riesgo · $"
              th [class=lotaje-th lotaje-th--remove role=columnheader scope=col]
                span [class=lotaje-th-hidden] "Quitar"
          tbody [role=rowgroup]
            tr [class=lotaje-account data-account-id=primary data-enabled=true role=row]
              td [class=lotaje-cell lotaje-cell--include role=cell]
                label [class=lotaje-check-target]
                  input [aria-label=Incluir Cuenta 1 class=lotaje-account-check type=checkbox]
                  span [aria-hidden=true class=lotaje-cell-caption] "Incluir"
              td [class=lotaje-cell lotaje-cell--name role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Cuenta"
                div [class=lotaje-field lotaje-field-account-name]
                  input [aria-label=Nombre de la cuenta autocomplete=off class=ui-input data-field=name maxlength=24 name=account-name-primary type=text]
              td [class=lotaje-cell lotaje-cell--broker role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Broker"
                div [class=lotaje-broker-field]
                  select [aria-describedby=lotaje-broker-symbol aria-label=Broker de Cuenta 1 class=lotaje-broker-select id=lotaje-broker name=broker]
                    option [value=] "Sin broker"
                    option [value=five-percent-online] "The5ers · XAUUSD"
                    option [value=ftmo] "FTMO · XAUUSD"
                    option [value=fundednext] "FundedNext · XAUUSD"
                    option [value=audacity] "Audacity · XAUUSD"
                    option [value=exness] "Exness · XAUUSDm"
              td [class=lotaje-cell lotaje-cell--balance role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Tamaño · USD"
                div [class=lotaje-field lotaje-field-balance]
                  input [aria-label=Tamaño de Cuenta 1 class=ui-input data-field=balance id=lotaje-balance inputmode=decimal name=balance type=text]
                  span [class=lotaje-field-suffix] "USD"
              td [class=lotaje-cell lotaje-cell--usd role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Riesgo · $"
                span [class=lotaje-account-risk-usd] "$1000.00"
              td [class=lotaje-cell lotaje-cell--remove role=cell]
                button [aria-label=Quitar Cuenta 1 class=lotaje-account-remove title=Quitar Cuenta 1 type=button]
                  svg [class=lotaje-icon]
            tr [class=lotaje-account data-account-id=a1 data-enabled=true role=row]
              td [class=lotaje-cell lotaje-cell--include role=cell]
                label [class=lotaje-check-target]
                  input [aria-label=Incluir Cuenta 2 class=lotaje-account-check type=checkbox]
                  span [aria-hidden=true class=lotaje-cell-caption] "Incluir"
              td [class=lotaje-cell lotaje-cell--name role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Cuenta"
                div [class=lotaje-field lotaje-field-account-name]
                  input [aria-label=Nombre de la cuenta autocomplete=off class=ui-input data-field=name maxlength=24 name=account-name-a1 type=text]
              td [class=lotaje-cell lotaje-cell--broker role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Broker"
                div [class=lotaje-broker-field]
                  select [aria-label=Broker de Cuenta 2 class=lotaje-broker-select name=account-broker-a1]
                    option [value=] "Sin broker"
                    option [value=five-percent-online] "The5ers · XAUUSD"
                    option [value=ftmo] "FTMO · XAUUSD"
                    option [value=fundednext] "FundedNext · XAUUSD"
                    option [value=audacity] "Audacity · XAUUSD"
                    option [value=exness] "Exness · XAUUSDm"
              td [class=lotaje-cell lotaje-cell--balance role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Tamaño · USD"
                div [class=lotaje-field lotaje-field-balance]
                  input [aria-label=Tamaño de Cuenta 2 class=ui-input data-field=balance data-numeric=true inputmode=decimal name=account-balance-a1 type=text]
                  span [class=lotaje-field-suffix] "USD"
              td [class=lotaje-cell lotaje-cell--usd role=cell]
                span [aria-hidden=true class=lotaje-cell-caption] "Riesgo · $"
                span [class=lotaje-account-risk-usd] "$500.00"
              td [class=lotaje-cell lotaje-cell--remove role=cell]
                button [aria-label=Quitar Cuenta 2 class=lotaje-account-remove title=Quitar Cuenta 2 type=button]
                  svg [class=lotaje-icon]
        div [class=lotaje-accounts-foot]
          button [class=lotaje-add-account type=button] "Agregar cuenta"
          span [class=lotaje-accounts-count] "2 de 8 cuentas"
  section [aria-label=La pregunta class=lotaje-zone lotaje-zone--question]
    div [class=lotaje-method]
      span [class=lotaje-label id=lotaje-method-label] "Modo"
      div [aria-labelledby=lotaje-method-label class=lotaje-method-toggle role=radiogroup]
        label [class=lotaje-method-option lotaje-method-option--selected data-method=distance]
          input [class=lotaje-method-input name=lotaje-method type=radio value=distance]
          svg [class=lotaje-icon]
          span [] "Distancia"
        label [class=lotaje-method-option data-method=prices]
          input [class=lotaje-method-input name=lotaje-method type=radio value=prices]
          svg [class=lotaje-icon]
          span [] "Precios"
    div [class=lotaje-question-fields]
      div [class=lotaje-field-group lotaje-field-group--distance]
        label [class=lotaje-label for=lotaje-distance] "Distancia del stop"
        div [class=lotaje-distance-control]
          button [aria-label=Disminuir distancia del stop class=lotaje-stop-step type=button] "-"
          div [class=lotaje-field lotaje-field-stop]
            input [class=ui-input id=lotaje-distance inputmode=decimal name=distance type=text]
            span [class=lotaje-field-suffix lotaje-stop-unit] "pts"
          button [aria-label=Aumentar distancia del stop class=lotaje-stop-step type=button] "+"
  section [aria-label=La respuesta class=lotaje-zone lotaje-zone--answer]
    div [class=lotaje-result lotaje-result--multi]
      span [class=lotaje-result-mark]
        svg [class=lotaje-icon]
      div [class=lotaje-result-lede]
        h2 [class=lotaje-result-title] "Tamaño de posición"
        p [class=lotaje-result-hint] "Con los parámetros actuales, puedes operar el siguiente tamaño."
      div [class=lotaje-result-body]
        div [aria-hidden=true class=lotaje-answer-head]
          span [class=lotaje-answer-head-name] "Cuenta · símbolo en su broker"
          span [class=lotaje-answer-head-risk] "Riesgo real"
          span [class=lotaje-answer-head-lots] "Lote"
        ul [class=lotaje-answer-rows lotaje-answer-rows--page]
          li [class=lotaje-answer-row data-account-id=primary]
            span [class=lotaje-answer-name]
              span [class=lotaje-answer-name-text] "Cuenta 1"
              button [aria-expanded=false aria-label=Editar Cuenta 1 class=lotaje-edit-trigger lotaje-edit-account data-quick-edit=account title=Editar Cuenta 1 type=button]
                svg [class=lotaje-icon]
              span [class=lotaje-answer-sub-narrow] "$1000.00"
            span [class=lotaje-answer-risk] "$1000.00"
            span [class=lotaje-edit-risk-tool]
              button [aria-expanded=false aria-haspopup=dialog aria-label=Cambiar riesgo de Cuenta 1 class=lotaje-edit-trigger lotaje-edit-risk data-quick-edit=risk title=Cambiar riesgo de Cuenta 1 type=button]
                svg [class=lotaje-icon]
            div [class=lotaje-answer-figure]
              span [class=lotaje-copy-content]
                span [class=lotaje-lots-value] "2.00"
                span [class=lotaje-lots-label] "lotes"
              button [aria-label=Copiar 2.00 lotes de Cuenta 1 class=lotaje-copy-action title=Copiar lotaje type=button]
                span [class=lotaje-copy-cue]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--copy]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--check]
                  span [class=lotaje-copy-cue-label] "Copiar"
              span [aria-atomic=true aria-live=polite class=lotaje-copy-feedback role=status]
          li [class=lotaje-answer-row data-account-id=a1]
            span [class=lotaje-answer-name]
              span [class=lotaje-answer-name-text] "Cuenta 2"
              button [aria-expanded=false aria-label=Editar Cuenta 2 class=lotaje-edit-trigger lotaje-edit-account data-quick-edit=account title=Editar Cuenta 2 type=button]
                svg [class=lotaje-icon]
              span [class=lotaje-answer-sub-narrow] "$500.00"
            span [class=lotaje-answer-risk] "$500.00"
            span [class=lotaje-edit-risk-tool]
              button [aria-expanded=false aria-haspopup=dialog aria-label=Cambiar riesgo de Cuenta 2 class=lotaje-edit-trigger lotaje-edit-risk data-quick-edit=risk title=Cambiar riesgo de Cuenta 2 type=button]
                svg [class=lotaje-icon]
            div [class=lotaje-answer-figure]
              span [class=lotaje-copy-content]
                span [class=lotaje-lots-value] "1.00"
                span [class=lotaje-lots-label] "lotes"
              button [aria-label=Copiar 1.00 lotes de Cuenta 2 class=lotaje-copy-action title=Copiar lotaje type=button]
                span [class=lotaje-copy-cue]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--copy]
                  svg [class=lotaje-copy-glyph lotaje-copy-glyph--check]
                  span [class=lotaje-copy-cue-label] "Copiar"
              span [aria-atomic=true aria-live=polite class=lotaje-copy-feedback role=status]
        div [class=lotaje-answer-total lotaje-answer-total--page]
          span [class=lotaje-answer-total-label] "Riesgo total"
            span [class=lotaje-answer-total-count] "· 2 cuentas activas"
          span [class=lotaje-answer-total-value] "$1500.00"
      p [class=lotaje-result-note] "Valor aproximado. Verifica siempre antes de operar."`;

describe('lotaje-view: companion redesign C (RFC-022 T6)', () => {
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

  const XAU: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '100000',
    riskPctText: '1',
    symbolText: 'XAUUSD',
    method: 'distance',
    distanceText: '5',
  };

  function extra(over: Partial<ExtraAccount> = {}): ExtraAccount {
    return {
      id: 'a1',
      name: 'Cuenta 2',
      balanceText: '50000',
      riskPctText: '0.5',
      enabled: true,
      ...over,
    };
  }

  function multi(mode: RiskMode = 'per-account', extras: ExtraAccount[] = [extra()]) {
    return { ...INITIAL_ACCOUNTS, riskMode: mode, extras } satisfies AccountsState;
  }

  function freshDoc(companion = true): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    if (companion) doc.documentElement.setAttribute('data-lotaje-companion', 'true');
    return doc;
  }

  interface Target {
    readonly win: Window;
    readonly setItem: ReturnType<typeof vi.fn>;
    readonly writeText: ReturnType<typeof vi.fn>;
  }

  /** A window double whose storage and clipboard are spies, so every write is countable. */
  function target(
    writeText: (text: string) => Promise<void> = () => Promise.resolve(),
    stored: Record<string, string> = {},
  ): Target {
    const setItem = vi.fn();
    const write = vi.fn(writeText);
    const win = {
      navigator: { clipboard: { writeText: write } } as unknown as Navigator,
      localStorage: { getItem: (k: string) => stored[k] ?? null, setItem },
      setTimeout: vi.fn(window.setTimeout.bind(window)),
      clearTimeout: vi.fn(window.clearTimeout.bind(window)),
    } as unknown as Window;
    return { win, setItem, writeText: write };
  }

  function mountCompanion(
    state: LotajeState,
    accounts: AccountsState = INITIAL_ACCOUNTS,
    t: Target = target(),
  ): { doc: Document; t: Target } {
    const doc = freshDoc(true);
    mount(doc, t.win, state, accounts);
    return { doc, t };
  }

  function q<T extends Element>(doc: ParentNode, selector: string): T {
    const el = doc.querySelector<T>(selector);
    if (!el) throw new Error(`no ${selector}`);
    return el;
  }
  const all = <T extends Element>(doc: ParentNode, selector: string): T[] =>
    Array.from(doc.querySelectorAll<T>(selector));

  const rows = (doc: Document) => all<HTMLElement>(doc, '.lotaje-answer-row');
  const gear = (doc: Document) => q<HTMLButtonElement>(doc, '.lotaje-settings-trigger');
  const panel = (doc: Document) => q<HTMLElement>(doc, '#lotaje-risk-settings');
  const stop = (doc: Document) => q<HTMLInputElement>(doc, '#lotaje-distance');
  const textOf = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';

  function key(el: Element, k: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const Ctor = el.ownerDocument.defaultView?.KeyboardEvent ?? KeyboardEvent;
    const event = new Ctor('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    el.dispatchEvent(event);
    return event;
  }
  const alt = (doc: Document, digit: string) =>
    key(q(doc, '.lotaje-root'), digit, { code: `Digit${digit}`, altKey: true });

  function type(input: HTMLInputElement, text: string): void {
    input.value = text;
    input.dispatchEvent(new Event('input'));
  }

  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  const writesTo = (t: Target, storageKey: string) =>
    t.setItem.mock.calls.filter((call) => call[0] === storageKey);

  // ---------------------------------------------------------------- header
  describe('header', () => {
    it('shows the asset as TEXT — mark and ticker, no trigger, combobox, listbox or option', () => {
      const { doc } = mountCompanion(XAU);
      const header = q<HTMLElement>(doc, '.lotaje-header');

      expect(textOf(q(header, '.lotaje-symbol-value'))).toBe('XAUUSD');
      expect(header.querySelector('.lotaje-asset-mark')).not.toBeNull();
      expect(doc.querySelector('.lotaje-asset-trigger')).toBeNull();
      expect(doc.querySelector('#lotaje-asset-trigger')).toBeNull();
      expect(doc.querySelector('[role="combobox"]')).toBeNull();
      expect(doc.querySelector('[role="listbox"]')).toBeNull();
      expect(doc.querySelector('.lotaje-asset-option')).toBeNull();
      // The ticker is not inside any control.
      expect(q(header, '.lotaje-symbol-value').closest('button')).toBeNull();
    });

    it('keeps the risk-settings button (name, aria-expanded, aria-controls) and the close button', () => {
      const { doc } = mountCompanion(XAU);
      const settings = gear(doc);
      expect(settings.getAttribute('aria-label')).toBe('Ajustes de riesgo');
      expect(settings.getAttribute('aria-expanded')).toBe('false');
      expect(settings.getAttribute('aria-controls')).toBe('lotaje-risk-settings');
      expect(panel(doc).hidden).toBe(true);
      expect(q(doc, '.lotaje-companion-close').getAttribute('aria-label')).toBe(
        'Cerrar la calculadora flotante',
      );
      expect(textOf(q(doc, '.lotaje-title'))).toBe('Calculadora flotante');
    });

    it('prints no shortcut text anywhere', () => {
      const { doc } = mountCompanion(XAU, multi());
      expect(doc.body.textContent).not.toMatch(/Alt\s*\+/i);
    });

    it('with no asset reads «Sin activo» and the answer says to pick it on the page', () => {
      const { doc } = mountCompanion({ ...XAU, symbolText: '' });
      expect(textOf(q(doc, '.lotaje-header .lotaje-symbol-value'))).toBe('Sin activo');
      expect(textOf(q(doc, '#lotaje-copy-unavailable-reason'))).toBe(
        'Elige el activo en la página.',
      );
      expect(doc.querySelector('button.lotaje-copy-action')).toBeNull();
    });
    it('F6-5: an empty stop with an asset asks for the stop distance, in place of the rows', () => {
      const { doc } = mountCompanion({ ...XAU, distanceText: '  ' }, multi());
      expect(textOf(q(doc, '#lotaje-copy-unavailable-reason'))).toBe(
        'Escribe la distancia del stop para ver el lote de cada cuenta.',
      );
      expect(doc.querySelector('button.lotaje-copy-action')).toBeNull();
    });

    it('F6-5: a typed 0 keeps the existing honest message, and no asset still wins', () => {
      const zero = mountCompanion({ ...XAU, distanceText: '0' }, multi());
      expect(zero.doc.body.textContent).not.toContain('Escribe la distancia del stop');
      const none = mountCompanion({ ...XAU, symbolText: '', distanceText: '' });
      expect(textOf(q(none.doc, '#lotaje-copy-unavailable-reason'))).toBe(
        'Elige el activo en la página.',
      );
    });

    it('a non-catalogue symbol still declares its provenance (heuristic badge) in the header', () => {
      const { doc } = mountCompanion({ ...XAU, symbolText: 'EURUSD' });
      expect(textOf(q(doc, '.lotaje-header .lotaje-symbol-value'))).toBe('EURUSD');
      expect(q<HTMLElement>(doc, '.lotaje-header .lotaje-symbol-badge').hidden).toBe(false);
    });
  });

  // -------------------------------------------------------------- question
  describe('question', () => {
    it('is only the distance field with its − / + steppers; no method radiogroup anywhere', () => {
      const { doc } = mountCompanion(XAU);
      expect(doc.querySelector('[role="radiogroup"]')).toBeNull();
      expect(doc.querySelector('[role="radio"]')).toBeNull();
      expect(doc.querySelector('.lotaje-method')).toBeNull();
      expect(doc.querySelector('input[name="entry"]')).toBeNull();
      expect(doc.querySelector('input[name="sl"]')).toBeNull();
      expect(textOf(q(doc, 'label[for="lotaje-distance"]'))).toBe('Distancia');
      expect(q(doc, '.lotaje-stop-step[aria-label="Disminuir distancia del stop"]')).toBeTruthy();
      expect(q(doc, '.lotaje-stop-step[aria-label="Aumentar distancia del stop"]')).toBeTruthy();
      expect(stop(doc).value).toBe('5');
    });

    it('a carried Prices state converts to distance on mount and persists exactly once', () => {
      const t = target();
      const { doc } = mountCompanion(
        { ...XAU, method: 'prices', distanceText: '', entryText: '2000', slText: '1995' },
        INITIAL_ACCOUNTS,
        t,
      );

      expect(stop(doc).value).toBe('5');
      expect(doc.querySelector('input[name="entry"]')).toBeNull();
      expect(doc.querySelector('[role="radio"]')).toBeNull();
      const contextWrites = writesTo(t, LOTAJE_STORAGE_KEY);
      expect(contextWrites).toHaveLength(1);
      expect(JSON.parse(contextWrites[0][1] as string).method).toBe('distance');
      expect(writesTo(t, LOTAJE_ACCOUNTS_STORAGE_KEY)).toHaveLength(0);
      expect(t.setItem).toHaveBeenCalledTimes(1);
      expect(rows(doc)).toHaveLength(1);
      expect(textOf(q(rows(doc)[0], '.lotaje-lots-value'))).toBe(formatLots(2));
    });

    it('a Distance state mounts with no write at all', () => {
      const t = target();
      mountCompanion(XAU, multi(), t);
      expect(t.setItem).not.toHaveBeenCalled();
    });

    it('mounting from storage (omitted state) also converts, and still writes once', () => {
      const t = target(undefined, {
        [LOTAJE_STORAGE_KEY]: JSON.stringify({
          v: 1,
          balanceText: '100000',
          riskPctText: '1',
          symbolText: 'XAUUSD',
          method: 'prices',
        }),
      });
      const doc = freshDoc(true);
      mount(doc, t.win);
      expect(doc.querySelector('[role="radio"]')).toBeNull();
      expect(writesTo(t, LOTAJE_STORAGE_KEY)).toHaveLength(1);
    });
  });

  // ------------------------------------------------------------------ rows
  describe('answer rows', () => {
    it('single mode: ONE row named after account 1, the whole row is the copy button', () => {
      const { doc } = mountCompanion(XAU);
      const [row] = rows(doc);
      expect(rows(doc)).toHaveLength(1);

      const button = q<HTMLButtonElement>(row, 'button.lotaje-copy-action');
      expect(textOf(q(button, '.lotaje-answer-name'))).toBe('Cuenta 1');
      expect(textOf(q(button, '.lotaje-answer-risk'))).toBe(formatMoney(1000));
      expect(textOf(q(button, '.lotaje-lots-value'))).toBe('2.00');
      expect(textOf(q(button, '.lotaje-lots-label'))).toBe('lotes');
      expect(button.querySelector('svg.lotaje-copy-glyph')).not.toBeNull();
      expect(button.getAttribute('aria-label')).toBe('Copiar 2.00 lotes de Cuenta 1');
      // One button per row: nothing else in the row is a second control.
      expect(all(row, 'button')).toHaveLength(1);
    });

    it('single mode falls back to «Cuenta 1» when account 1 has no name', () => {
      const { doc } = mountCompanion(XAU, { ...INITIAL_ACCOUNTS, primaryName: '   ' });
      expect(textOf(q(rows(doc)[0], '.lotaje-answer-name'))).toBe('Cuenta 1');
      expect(q(rows(doc)[0], 'button').getAttribute('aria-label')).toBe(
        'Copiar 2.00 lotes de Cuenta 1',
      );
    });

    it('multi mode: one row per ENABLED account in order, each with name · actual risk · lots', () => {
      const accounts = multi('per-account', [
        extra({ id: 'a1', name: 'FTMO 50k' }),
        extra({ id: 'a2', name: 'Off', enabled: false }),
        extra({ id: 'a3', name: 'The 5%ers', balanceText: '10000', riskPctText: '1' }),
      ]);
      const { doc } = mountCompanion(XAU, accounts);

      expect(rows(doc).map((r) => r.getAttribute('data-account-id'))).toEqual([
        'primary',
        'a1',
        'a3',
      ]);
      expect(rows(doc).map((r) => textOf(q(r, '.lotaje-answer-name')))).toEqual([
        'Cuenta 1',
        'FTMO 50k',
        'The 5%ers',
      ]);
      expect(rows(doc).map((r) => textOf(q(r, '.lotaje-lots-value')))).toEqual([
        '2.00',
        '0.50',
        '0.20',
      ]);
      expect(q(rows(doc)[1], 'button').getAttribute('aria-label')).toBe(
        'Copiar 0.50 lotes de FTMO 50k',
      );
      expect(textOf(q(rows(doc)[1], '.lotaje-answer-risk'))).toBe(formatMoney(250));
    });

    it('shows the ACTUAL risk after rounding, not the requested one', () => {
      // 100 000 @ 1 % over 7 pts = 1.4285… lots → 1.43 lots → $1001.00 really at risk.
      const { doc } = mountCompanion({ ...XAU, distanceText: '7' });
      expect(textOf(q(rows(doc)[0], '.lotaje-lots-value'))).toBe('1.43');
      expect(textOf(q(rows(doc)[0], '.lotaje-answer-risk'))).toBe(formatMoney(1001));
    });

    it('builds no total, no «Tamaño de posición» title/hint/lede and no target mark', () => {
      for (const accounts of [INITIAL_ACCOUNTS, multi()]) {
        const { doc } = mountCompanion(XAU, accounts);
        expect(doc.querySelector('.lotaje-answer-total')).toBeNull();
        expect(doc.querySelector('.lotaje-result-title')).toBeNull();
        expect(doc.querySelector('.lotaje-result-hint')).toBeNull();
        expect(doc.querySelector('.lotaje-result-lede')).toBeNull();
        expect(doc.querySelector('.lotaje-result-mark')).toBeNull();
        expect(doc.body.textContent).not.toContain('Riesgo total');
        expect(doc.body.textContent).not.toContain('Tamaño de posición');
        unmount();
      }
    });

    it('an invalid account renders no button: muted name plus its own reason; the rest still copy', () => {
      const accounts = multi('per-account', [
        extra({ id: 'a1', name: 'Sin tamaño', balanceText: '' }),
        extra({ id: 'a2', name: 'Cuenta 3', balanceText: '10000', riskPctText: '1' }),
      ]);
      const { doc } = mountCompanion(XAU, accounts);

      const broken = rows(doc)[1];
      expect(broken.getAttribute('data-account-id')).toBe('a1');
      expect(broken.querySelector('button')).toBeNull();
      expect(textOf(q(broken, '.lotaje-answer-name'))).toBe('Sin tamaño');
      expect(textOf(q(broken, '.lotaje-invalid-state'))).toBe(MSG_NON_POSITIVE);
      expect(q(rows(doc)[2], 'button').getAttribute('aria-label')).toBe(
        'Copiar 0.20 lotes de Cuenta 3',
      );
    });

    it('«Copiado» replaces the lots as a word, with the check glyph, then clears at 1200 ms', async () => {
      vi.useFakeTimers();
      const { doc } = mountCompanion(XAU, multi());
      const [first] = rows(doc);
      const button = q<HTMLButtonElement>(first, 'button.lotaje-copy-action');

      button.click();
      await settle();

      const feedback = q<HTMLElement>(first, '.lotaje-copy-feedback');
      expect(button.classList.contains('lotaje-copy-action--copied')).toBe(true);
      expect(feedback.textContent).toBe('Copiado');
      expect(feedback.getAttribute('role')).toBe('status');
      expect(button.querySelector('svg.lotaje-copy-glyph--check')).not.toBeNull();
      // The live region is the row's, not inside the button (a button's children are presentational).
      expect(button.contains(feedback)).toBe(false);
      expect(feedback.parentElement).toBe(first);
      // Only the clicked row is in the copied state.
      expect(all(doc, '.lotaje-copy-action--copied')).toHaveLength(1);

      vi.advanceTimersByTime(1200);
      expect(button.classList.contains('lotaje-copy-action--copied')).toBe(false);
      expect(feedback.textContent).toBe('');
    });

    it('a copy failure gets its own line under the row, and the figure stays', async () => {
      const t = target(() => Promise.reject(new Error('denied')));
      const { doc } = mountCompanion(XAU, multi(), t);
      const second = rows(doc)[1];
      const button = q<HTMLButtonElement>(second, 'button.lotaje-copy-action');

      button.click();
      await settle();

      const feedback = q<HTMLElement>(second, '.lotaje-copy-feedback');
      expect(feedback.textContent).toBe('No se pudo copiar — selecciona y copia');
      expect(feedback.parentElement).toBe(second);
      expect(feedback.previousElementSibling).toBe(button);
      expect(button.classList.contains('lotaje-copy-action--copied')).toBe(false);
      expect(textOf(q(button, '.lotaje-lots-value'))).toBe('0.50');
      expect(textOf(q(rows(doc)[0], '.lotaje-copy-feedback'))).toBe('');
    });

    it('the minimum-lot warning keeps its own line beside a real figure', () => {
      const accounts = multi('per-account', [extra({ balanceText: '100', riskPctText: '0.5' })]);
      const { doc } = mountCompanion(XAU, accounts);
      const small = rows(doc)[1];
      expect(textOf(q(small, '.lotaje-lots-value'))).toBe('0.01');
      expect(q(small, '.lotaje-floor-warning').textContent).toContain('0.01');
      expect(small.querySelector('button.lotaje-copy-action')).not.toBeNull();
    });

    it('every enabled account failing for the same reason says it once (a non-positive stop)', () => {
      const { doc } = mountCompanion({ ...XAU, distanceText: '-5' }, multi());
      expect(textOf(q(doc, '#lotaje-copy-unavailable-reason'))).toBe(MSG_NON_POSITIVE);
      expect(doc.querySelector('button.lotaje-copy-action')).toBeNull();
    });
  });

  // -------------------------------------------------------------- settings
  describe('risk settings (⚙)', () => {
    function open(doc: Document): void {
      gear(doc).click();
    }

    it('per-account mode: «Riesgo por cuenta», one line per ENABLED account (name · % · $), note and «Listo»', () => {
      const accounts = multi('per-account', [
        extra({ id: 'a1', name: 'FTMO 50k' }),
        extra({ id: 'a2', name: 'Off', enabled: false }),
      ]);
      const { doc } = mountCompanion(XAU, accounts);
      open(doc);
      const p = panel(doc);

      expect(p.hidden).toBe(false);
      expect(gear(doc).getAttribute('aria-expanded')).toBe('true');
      expect(textOf(q(p, '.lotaje-risk-title'))).toBe('Riesgo por cuenta');
      const lines = all<HTMLElement>(p, '.lotaje-risk-row');
      expect(lines.map((l) => l.getAttribute('data-account-id'))).toEqual(['primary', 'a1']);
      expect(lines.map((l) => textOf(q(l, '.lotaje-risk-name')))).toEqual(['Cuenta 1', 'FTMO 50k']);
      expect(lines.map((l) => textOf(q(l, '.lotaje-risk-usd')))).toEqual([
        formatMoney(1000),
        formatMoney(250),
      ]);
      // Account 1's % is the existing #lotaje-risk element, reparented — never a copy.
      expect(q(lines[0], 'input').id).toBe('lotaje-risk');
      expect(q<HTMLInputElement>(lines[0], 'input').value).toBe('1');
      expect(q<HTMLInputElement>(lines[1], 'input').value).toBe('0.5');
      expect(all(p, 'input')).toHaveLength(2);
      expect(textOf(q(p, '.lotaje-risk-note'))).toBe(
        'El tamaño de cada cuenta se cambia en la página.',
      );
      expect(textOf(q(p, 'button.lotaje-risk-done'))).toBe('Listo');
    });

    it('shared mode: ONE % input for every account, in the bottom panel, with the real total', () => {
      const { doc } = mountCompanion(XAU, multi('shared'));
      open(doc);
      const p = q<HTMLElement>(doc, '.lotaje-quick');

      expect(textOf(q(p, '.lotaje-quick-title'))).toBe('Riesgo');
      expect(textOf(q(p, '.lotaje-quick-name'))).toBe('Todas las cuentas');
      const inputs = all<HTMLInputElement>(p, 'input');
      expect(inputs).toHaveLength(1);
      expect(inputs[0].getAttribute('aria-label')).toBe('Riesgo de Todas las cuentas');
      expect(textOf(q(p, '.lotaje-quick-summary'))).toBe(
        `${formatMoney(1500)} de riesgo real en total`,
      );
      expect(textOf(q(p, '.lotaje-quick-button'))).toBe('Listo');
    });

    it('single mode: «Riesgo», the shared layout with one account', () => {
      const { doc } = mountCompanion(XAU);
      open(doc);
      const p = panel(doc);

      expect(textOf(q(p, '.lotaje-risk-title'))).toBe('Riesgo');
      expect(all(p, 'input')).toHaveLength(1);
      expect(q<HTMLInputElement>(p, 'input').id).toBe('lotaje-risk');
      const lines = all<HTMLElement>(p, '.lotaje-risk-row');
      expect(lines).toHaveLength(1);
      expect(textOf(q(lines[0], '.lotaje-risk-name'))).toBe('Cuenta 1');
      expect(textOf(q(lines[0], '.lotaje-risk-usd'))).toBe(formatMoney(1000));
      expect(textOf(q(p, '.lotaje-risk-note'))).toBe(
        'El tamaño de cada cuenta se cambia en la página.',
      );
    });

    it('has no size inputs, include checkboxes, remove/add buttons, mode radios or total — in any mode', () => {
      for (const accounts of [INITIAL_ACCOUNTS, multi('shared'), multi('per-account')]) {
        const { doc } = mountCompanion(XAU, accounts);
        open(doc);
        const p = q<HTMLElement>(doc, '#lotaje-risk-settings, .lotaje-quick');
        expect(p.querySelector('input[type="checkbox"]')).toBeNull();
        expect(p.querySelector('input[name="balance"]')).toBeNull();
        expect(p.querySelector('[data-field="balance"]')).toBeNull();
        expect(p.querySelector('[data-field="name"]')).toBeNull();
        expect(p.querySelector('.lotaje-account-remove')).toBeNull();
        expect(p.querySelector('.lotaje-add-account')).toBeNull();
        expect(p.querySelector('[role="radio"]')).toBeNull();
        expect(p.querySelector('[role="radiogroup"]')).toBeNull();
        expect(p.textContent).not.toContain('Riesgo total');
        // The account size is carried but not reachable anywhere in the window.
        expect(doc.querySelector('#lotaje-balance')).toBeNull();
        expect(doc.querySelector('input[name="balance"]')).toBeNull();
        unmount();
      }
    });

    it('replaces the question and answer while open, and gives them back when closed', () => {
      const { doc } = mountCompanion(XAU, multi());
      const question = q<HTMLElement>(doc, '.lotaje-zone--question');
      const answer = q<HTMLElement>(doc, '.lotaje-zone--answer');
      expect([question.hidden, answer.hidden]).toEqual([false, false]);

      open(doc);
      expect([question.hidden, answer.hidden]).toEqual([true, true]);

      q<HTMLButtonElement>(panel(doc), 'button.lotaje-risk-done').click();
      expect([question.hidden, answer.hidden]).toEqual([false, false]);
      expect(panel(doc).hidden).toBe(true);
    });

    it('opening moves focus to the first risk input; «Listo» and Escape close and return focus to ⚙', () => {
      const { doc } = mountCompanion(XAU, multi());
      open(doc);
      expect(doc.activeElement).toBe(q(doc, '#lotaje-risk'));

      q<HTMLButtonElement>(panel(doc), 'button.lotaje-risk-done').click();
      expect(panel(doc).hidden).toBe(true);
      expect(gear(doc).getAttribute('aria-expanded')).toBe('false');
      expect(doc.activeElement).toBe(gear(doc));

      open(doc);
      expect(panel(doc).hidden).toBe(false);
      const event = key(q(doc, '#lotaje-risk'), 'Escape');
      expect(event.defaultPrevented).toBe(true);
      expect(panel(doc).hidden).toBe(true);
      expect(doc.activeElement).toBe(gear(doc));
      // Escape closed the panel; it did not also clear the stop field.
      expect(stop(doc).value).toBe('5');
    });

    it('with account 1 disabled, focus lands on the first visible risk input', () => {
      const accounts = { ...multi('per-account'), primaryEnabled: false } satisfies AccountsState;
      const { doc } = mountCompanion(XAU, accounts);
      open(doc);
      const lines = all<HTMLElement>(panel(doc), '.lotaje-risk-row');
      expect(lines.map((l) => l.getAttribute('data-account-id'))).toEqual(['a1']);
      expect(doc.activeElement).toBe(q(lines[0], 'input'));
    });

    it("editing account 1's % re-derives every row and persists through the context choke point", () => {
      const t = target();
      const { doc } = mountCompanion(XAU, multi('per-account'), t);
      open(doc);

      type(q<HTMLInputElement>(doc, '#lotaje-risk'), '2');

      expect(textOf(q(panel(doc), '[data-account-id="primary"] .lotaje-risk-usd'))).toBe(
        formatMoney(2000),
      );
      expect(textOf(q(rows(doc)[0], '.lotaje-lots-value'))).toBe('4.00');
      const writes = writesTo(t, LOTAJE_STORAGE_KEY);
      expect(writes).toHaveLength(1);
      expect(JSON.parse(writes[0][1] as string).riskPctText).toBe('2');
      expect(writesTo(t, LOTAJE_ACCOUNTS_STORAGE_KEY)).toHaveLength(0);
      // Still open after editing.
      expect(panel(doc).hidden).toBe(false);
    });

    it("editing an extra account's % persists through the accounts choke point only", () => {
      const t = target();
      const { doc } = mountCompanion(XAU, multi('per-account'), t);
      open(doc);

      type(q<HTMLInputElement>(panel(doc), '[data-account-id="a1"] input'), '1');

      expect(textOf(q(rows(doc)[1], '.lotaje-lots-value'))).toBe('1.00');
      expect(textOf(q(panel(doc), '[data-account-id="a1"] .lotaje-risk-usd'))).toBe(
        formatMoney(500),
      );
      const writes = writesTo(t, LOTAJE_ACCOUNTS_STORAGE_KEY);
      expect(writes).toHaveLength(1);
      expect(JSON.parse(writes[0][1] as string).extras[0].riskPctText).toBe('1');
      expect(writesTo(t, LOTAJE_STORAGE_KEY)).toHaveLength(0);
    });

    it("editing the shared % re-derives every account's $ and lots", () => {
      const t = target();
      const { doc } = mountCompanion(XAU, multi('shared'), t);
      open(doc);

      type(q<HTMLInputElement>(doc, '.lotaje-quick input'), '0.5');

      expect(rows(doc).map((r) => textOf(q(r, '.lotaje-answer-risk')))).toEqual([
        formatMoney(500),
        formatMoney(250),
      ]);
      expect(rows(doc).map((r) => textOf(q(r, '.lotaje-lots-value')))).toEqual(['1.00', '0.50']);
      expect(writesTo(t, LOTAJE_STORAGE_KEY)).toHaveLength(0);
      q<HTMLButtonElement>(doc, '.lotaje-quick-button').click();
      expect(writesTo(t, LOTAJE_STORAGE_KEY)).toHaveLength(1);
    });

    it('opening and closing the settings never writes', () => {
      const t = target();
      const { doc } = mountCompanion(XAU, multi('per-account'), t);

      open(doc);
      q<HTMLButtonElement>(panel(doc), 'button.lotaje-risk-done').click();
      open(doc);
      key(q(doc, '#lotaje-risk'), 'Escape');
      open(doc);
      gear(doc).click();

      expect(panel(doc).hidden).toBe(true);
      expect(t.setItem).not.toHaveBeenCalled();
    });

    it('an outside press closes the settings; a press inside them (or on ⚙) does not', () => {
      const { doc } = mountCompanion(XAU, multi());
      open(doc);
      const press = (el: Element) => {
        const Ctor = el.ownerDocument.defaultView?.Event ?? Event;
        el.dispatchEvent(new Ctor('pointerdown', { bubbles: true }));
      };

      press(q(panel(doc), '.lotaje-risk-title'));
      expect(panel(doc).hidden).toBe(false);
      press(gear(doc));
      expect(panel(doc).hidden).toBe(false);

      press(q(doc, '.lotaje-root'));
      expect(panel(doc).hidden).toBe(true);
    });
  });

  // -------------------------------------------------------------- keyboard
  describe('keyboard', () => {
    const SEVEN = [
      ['a1', '50000', '1.00'],
      ['a2', '25000', '0.50'],
      ['a3', '20000', '0.40'],
      ['a4', '10000', '0.20'],
      ['a5', '5000', '0.10'],
      ['a6', '2500', '0.05'],
      ['a7', '1000', '0.02'],
    ] as const;
    const eightAccounts = () =>
      multi(
        'shared',
        SEVEN.map(([id, balanceText], i) => extra({ id, name: `Cuenta ${i + 2}`, balanceText })),
      );

    it('Alt+1…Alt+8 copy row N, synchronously, and prevent default', () => {
      const { doc, t } = mountCompanion(XAU, eightAccounts());
      expect(rows(doc)).toHaveLength(8);

      const expected = ['2.00', ...SEVEN.map((e) => e[2])];
      expected.forEach((lots, i) => {
        const event = alt(doc, String(i + 1));
        expect(event.defaultPrevented).toBe(true);
        expect(t.writeText).toHaveBeenLastCalledWith(lots);
      });
      expect(t.writeText).toHaveBeenCalledTimes(8);
    });

    it('single mode: Alt+1 copies the only row; Alt+2 is left to the browser', () => {
      const { doc, t } = mountCompanion(XAU);
      const first = alt(doc, '1');
      expect(first.defaultPrevented).toBe(true);
      expect(t.writeText).toHaveBeenCalledWith('2.00');

      const second = alt(doc, '2');
      expect(second.defaultPrevented).toBe(false);
      expect(t.writeText).toHaveBeenCalledTimes(1);
    });

    it("H-1: an honest-state row copies nothing and never shifts the next row's figure", () => {
      const accounts = multi('per-account', [
        extra({ id: 'a1', name: 'Sin tamaño', balanceText: '' }),
        extra({ id: 'a2', name: 'Cuenta 3', balanceText: '10000', riskPctText: '1' }),
      ]);
      const { doc, t } = mountCompanion(XAU, accounts);

      const broken = alt(doc, '2');
      expect(broken.defaultPrevented).toBe(false);
      expect(t.writeText).not.toHaveBeenCalled();

      alt(doc, '3');
      expect(t.writeText).toHaveBeenCalledTimes(1);
      expect(t.writeText).toHaveBeenCalledWith('0.20');
    });

    it('Enter in the stop field copies the first figure; Escape there clears it', () => {
      const { doc, t } = mountCompanion(XAU, multi());
      stop(doc).focus();

      const enter = key(stop(doc), 'Enter');
      expect(enter.defaultPrevented).toBe(true);
      expect(t.writeText).toHaveBeenCalledWith('2.00');

      key(stop(doc), 'Escape');
      expect(stop(doc).value).toBe('');
    });

    it("O2: Enter inside an account's own % input copies THAT account, or nothing", () => {
      const accounts = multi('per-account', [
        extra({ id: 'a1', name: 'Cuenta 2' }),
        extra({ id: 'a2', name: 'Sin tamaño', balanceText: '' }),
      ]);
      const { doc, t } = mountCompanion(XAU, accounts);
      gear(doc).click();

      const second = q<HTMLInputElement>(panel(doc), '[data-account-id="a1"] input');
      second.focus();
      key(second, 'Enter');
      expect(t.writeText).toHaveBeenCalledTimes(1);
      expect(t.writeText).toHaveBeenLastCalledWith('0.50');

      const broken = q<HTMLInputElement>(panel(doc), '[data-account-id="a2"] input');
      broken.focus();
      const event = key(broken, 'Enter');
      expect(event.defaultPrevented).toBe(false);
      expect(t.writeText).toHaveBeenCalledTimes(1);
    });

    describe('L5-4: copying from the keyboard with ⚙ open', () => {
      const twoAccounts = () =>
        multi('per-account', [
          extra({ id: 'a1', name: 'Cuenta 2', balanceText: '25000', riskPctText: '1' }),
        ]);
      const expectCopiedOnClosedRow = async (
        doc: Document,
        t: Target,
        index: number,
        lots: string,
      ): Promise<void> => {
        await settle();
        expect(panel(doc).hidden).toBe(true);
        expect(doc.activeElement).toBe(gear(doc));
        expect(t.writeText).toHaveBeenCalledTimes(1);
        expect(t.writeText).toHaveBeenLastCalledWith(lots);
        const row = rows(doc)[index];
        expect(q(row, '.lotaje-copy-action').classList.contains('lotaje-copy-action--copied')).toBe(
          true,
        );
        expect(textOf(q(row, '.lotaje-copy-feedback'))).toBe('Copiado');
        expect(t.setItem).not.toHaveBeenCalled();
      };

      it("Enter in account 2's % input closes the panel, focuses ⚙, and copies THAT account", async () => {
        const { doc, t } = mountCompanion(XAU, twoAccounts());
        gear(doc).click();
        const input = q<HTMLInputElement>(panel(doc), '[data-account-id="a1"] input');
        input.focus();
        const event = key(input, 'Enter');
        expect(event.defaultPrevented).toBe(true);
        await expectCopiedOnClosedRow(doc, t, 1, '0.50');
      });

      it('Alt+2 with the panel open closes it first and copies row 2', async () => {
        const { doc, t } = mountCompanion(XAU, twoAccounts());
        gear(doc).click();
        const event = alt(doc, '2');
        expect(event.defaultPrevented).toBe(true);
        await expectCopiedOnClosedRow(doc, t, 1, '0.50');
      });

      it('with the panel closed nothing moves focus (Enter in the stop field)', () => {
        const { doc, t } = mountCompanion(XAU, twoAccounts());
        stop(doc).focus();
        key(stop(doc), 'Enter');
        expect(t.writeText).toHaveBeenCalledTimes(1);
        expect(doc.activeElement).toBe(stop(doc));
      });
    });

    it('Alt+M and Alt+S are inert: nothing prevented, no method change, focus where it was', () => {
      const { doc, t } = mountCompanion(XAU, multi());
      stop(doc).focus();

      for (const k of ['m', 'M', 's', 'S']) {
        const event = key(stop(doc), k, { altKey: true, code: `Key${k.toUpperCase()}` });
        expect(event.defaultPrevented).toBe(false);
      }
      expect(doc.activeElement).toBe(stop(doc));
      expect(stop(doc).value).toBe('5');
      expect(doc.querySelector('input[name="entry"]')).toBeNull();
      expect(t.setItem).not.toHaveBeenCalled();
      expect(t.writeText).not.toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------- mount focus
  describe('mount focus', () => {
    it('is always the stop field — restored, unrestored, several accounts, converted Prices', () => {
      const cases: [LotajeState, AccountsState][] = [
        [XAU, INITIAL_ACCOUNTS],
        [{ ...XAU, symbolText: '', distanceText: '' }, INITIAL_ACCOUNTS],
        [{ ...XAU, symbolText: '', balanceText: '' }, multi()],
        [{ ...XAU, method: 'prices', entryText: '2000', slText: '1995' }, INITIAL_ACCOUNTS],
      ];
      for (const [state, accounts] of cases) {
        const { doc } = mountCompanion(state, accounts);
        expect(doc.activeElement).toBe(stop(doc));
        unmount();
      }
    });
  });

  // ------------------------------------------------------- page unchanged
  /**
   * The PAGE must be exactly what it was before the companion redesign. The
   * baselines below were captured from the code at ad4fc9f (before T6) with the
   * same `dumpDom` and the same inputs, so any structural difference in the page
   * — in single or in either multi mode — fails here with a line diff.
   */
  describe('the page DOM is unchanged (single, per-account, shared)', () => {
    function pageDump(accounts: AccountsState): string {
      const doc = freshDoc(false);
      mount(doc, window, XAU, accounts);
      return dumpDom(q(doc, '.lotaje-root')).join('\n');
    }

    it('single account', () => {
      expect(pageDump(INITIAL_ACCOUNTS)).toBe(PAGE_SINGLE);
    });

    it('several accounts, risk per account', () => {
      expect(pageDump(multi('per-account'))).toBe(PAGE_PER_ACCOUNT);
    });

    it('several accounts, shared risk', () => {
      expect(pageDump(multi('shared'))).toBe(PAGE_SHARED);
    });
  });
});
