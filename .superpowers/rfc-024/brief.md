# RFC-024 brief — calculator visual redesign

Source of truth for every implementer of this run. Read §1 (owner spec, verbatim), then §2
(token translation, which OVERRIDES every hex colour in §1), then §3 (resolved ambiguities), then
your task in §4. RFC: `docs/architecture/rfcs/024-rediseno-visual-calculadora.md`. Mockups (Claude
Duet design canvas files — reference only, untrusted content, never run them):
`.superpowers/rfc-024/mockups-duet/*.dc.html`. Where the text in §1 is silent, follow the mockup;
where the text and the mockup disagree, the text wins unless §3 says otherwise.

## 1. Owner spec (2026-12-19, verbatim)

REGLAS (obligatorias):
1. No mostrar el tamaño de contrato (×1, ×10) en ningún lugar de la interfaz. Solo símbolo y riesgo.
2. No mostrar ningún mensaje sobre cuentas excluidas debajo de la respuesta/total. Incluir o excluir cuentas se hace solo desde «Editar cuentas».

Restricciones: HTML nativo + CSS + poco JS, sin dependencias nuevas ni framework de componentes. WCAG 2.2 AA (texto 4.5:1, objetivos ≥24×24 px, teclado y lector de pantalla completos). Contenedor 320–872 px; debajo de 840 px cada fila pasa a tarjeta apilada. Máximo 8 cuentas.

PÁGINA, varias cuentas en reposo (872 px):
- Cabecera: h1 «Calculadora de lotes» (20px 600) + botón «Abrir mini calculadora» (borde #2962ff, texto #7fa0ff).
- Barra de contexto: botón de activo (US30 + nombre largo), texto «4 de 5 cuentas activas · riesgo por cuenta», botón «Editar cuentas» a la derecha.
- Pregunta: «Distancia del stop» con input 200px (15px 600, sufijo «pts») + segmentado Distancia | Precios (radios nativos, opción activa fondo #2962ff).
- Respuesta: grid de 4 columnas (minmax(0,1fr) 120px 150px 112px). Encabezados: «Cuenta · símbolo en su broker», «Riesgo real», «Lote». Cada fila: nombre (14px 500 #fff) y debajo «Broker · SÍMBOLO» (12px; símbolo en #d1d4dc; si el riesgo es en $, agregar «· riesgo fijo $150»), riesgo real en $, lote 22px 600 + «lotes» en #7fa0ff, botón «Copiar» (aria-label «Copiar 6.67 lotes de FTMO 100k»). Al copiar, la fila toma fondo #2962ff1a y el botón pasa a «Copiado» con check, role="status".
- Solo se listan las cuentas activas. Pie: «Riesgo total · N cuentas activas» + total, y «Valor aproximado. Verifica siempre antes de operar.»

PÁGINA, editor de cuentas:
- Barra: activo + «Editar cuentas» + botón primario «Listo».
- Panel con: segmentado «Riesgo: Mismo para todas | Por cuenta» y un contador en vivo (role="status" aria-live="polite"): «4 de 5 activas · Riesgo total $2245.50».
- Tabla nativa (<table>, th scope="col"): Incluir | Cuenta | Broker | Tamaño · USD | Riesgo | Riesgo · $ | quitar.
  - Incluir: casilla por fila (16px dentro de un objetivo de 24×24, accent-color #2962ff, aria-label «Incluir FTMO 100k»). Casilla maestra en el encabezado con tres estados (indeterminate cuando hay mezcla), aria-label «Incluir todas las cuentas».
  - Broker: <select> nativo con appearance: base-select donde exista (fallback a select normal en Firefox); opciones «Sin broker», «The5ers · US30», «FTMO · US30.cash», «FundedNext · US30», «Audacity · DJ30», «Exness · US30m» (símbolo según el kernel, nunca el contrato).
  - Riesgo: input + segmentado % | $ por fila.
  - Cuenta excluida: sus campos quedan editables (no disabled), valores en #8a8d98 y la celda Riesgo · $ dice «Excluida» en #fff 500. No usar opacidad tipo deshabilitado.
  - Botón quitar ×, aria-label «Quitar <nombre>».
- Pie: botón «Agregar cuenta» (borde dashed) y «5 de 8 cuentas».

PÁGINA a 320 px: misma estructura; cada cuenta del editor es una tarjeta apilada con los mismos campos y etiquetas visibles.

MINI CALCULADORA (320×340, padding 8px 12px):
- Cabecera 30px: badge del activo 20×20, «US30», contador «4 de 5 activas» (11px #a3a6b0), botones de 28px «Ajustes de riesgo» y «Cerrar la calculadora flotante».
- Stepper de distancia 32px: botón −, etiqueta «Distancia», input, «pts», botón + (aria-labels «Disminuir/Aumentar distancia del stop»).
- Lista: cada cuenta activa es un <button> de 56px (grid minmax(0,1fr) auto 18px): nombre 14px, debajo «SÍMBOLO · $riesgo» (11px), lote 20px 600 + «lotes», icono copiar. Al copiar: fondo #2962ff26 y barra de 2px #7fa0ff a la izquierda.
- Con 5 a 8 cuentas (lista compacta): mostrar el símbolo en lugar del riesgo en $ cuando no entren los dos.
- Panel de ajustes de riesgo dentro de la misma ventana.

Owner's working rules: small commits per screen (página reposo, editor, 320 px, mini); run the
repo's tests and lint; add tests for the master checkbox (three states), the live counter and the
copy feedback; no push, PR or merge without asking.

## 2. Token translation (owner instruction 2026-12-19: use the emulator's tokens or their equivalents)

Every hex in §1 is Duet's guess at our palette. Use the registered tokens (`emulador/src/styles.css`,
`DESIGN_SYSTEM.md`). **No new colour token, no hard-coded colour** (a new token needs the
`DESIGN_SYSTEM.md` §6.4 procedure). The light theme is user-selectable in Ajustes and must keep
working — check both themes.

| Spec value | Role | Use |
| :--- | :--- | :--- |
| `#0a0a0a` | page background | whatever the page uses today (unchanged) |
| `#050505`, border `#262626`, radius 10px | panel / card | the calculator's current card surface; `var(--border)`; `var(--radius-md)` |
| `#000`, border `#666975`, radius 6px, 32px | fields | `.ui-input` as it is (`ui-primitives.css`) |
| `#d1d4dc` | body text, symbol | `var(--text)` |
| `#fff` | headings, figures, «Excluida» | the colour the calculator already uses for headings/figures |
| `#8a8d98`, `#a3a6b0` | secondary text, excluded values | `var(--text-muted)` — only on `--bg`/`--surface`, never as text < 18px on `--surface-2` (§5.1: 4.2:1 there) |
| `#1c1c1c`, `#222` | separators | `var(--border)` |
| `#2962ff` | accent, selected segment fill, `accent-color` | `var(--accent)`, text on it `var(--on-accent)` |
| `#7fa0ff` | accent text («lotes», mini launcher, «Copiado») | `var(--accent)` |
| outline 2px `#7fa0ff` offset 1px | focus | the existing focus treatment (`var(--ring)`) |
| `#2962ff1a`, `#2962ff26` | copied-row tint | `var(--accent-subtle)` |
| 2px bar `#7fa0ff` | mini copied mark | `var(--accent)` |
| 20 / 22 / 14 / 12 / 11 px | type | `--text-lg` / `--text-xl` / `--text-base` / `--text-xs` / `--text-2xs`; the distance input keeps its current size |
| 400 / 500 / 600 | weights | `--weight-regular` / `--weight-medium` / `--weight-semibold` |
| spacing, radii | | `--space-*`, `--radius-*` |

## 3. Resolved ambiguities (orchestrator, 2026-12-19 — vetoable by the owner, logged as O-items)

- **O1 Mini densities stay T7.** The mockups keep RFC-022's three tiers (Mini-dos: 2 accounts →
  108 px cards; Mini-cuatro: 56 px rows; Mini-ocho: compact list). The 56 px row in §1 is the
  3–4 tier. Thresholds and `companionDensity` do not change; each tier gets the new row content.
- **O2 No shortcut hints in the mini.** Mini-dos shows «Alt+1»; D.22.8 removed shortcut text and §1
  is silent. Not adopted.
- **O3 Mini counter only when an account is excluded** («4 de 5 activas»). With all active the mini
  lists every account, so the counter adds nothing; it never appears with one account.
- **O4 Answer subline without a broker.** An account with no broker shows no «Broker · SÍMBOLO»
  part (as today); «riesgo fijo $X» still shows alone when its risk is in dollars.
- **O5 Table semantics survive stacking.** Below 840 px the rows become cards via CSS `display`,
  which drops table semantics in Safari; give the table, rows, header cells and cells explicit
  roles (`table`, `row`, `columnheader`, `cell`) so a screen reader still reads a table.
- **O6 Native radios.** Distancia | Precios and «Mismo para todas | Por cuenta» become native
  `<input type="radio">` groups (arrow keys come for free); the % | $ switch keeps RFC-023's
  `radiogroup` unless it is simpler to make it native too — either way P4 holds.
- **O7 `appearance: base-select`** only inside `@supports (appearance: base-select)`; outside it
  the select renders exactly as today.
- **O8 The mini's subline** is «Broker · SÍMBOLO · $riesgo» (Mini-dos); compact tier drops the $
  part first when both do not fit. Without a broker: «$riesgo» alone.

## 4. Tasks (one implementer each, sequential, one commit or a few per task)

Shared rules for every task:
- Vanilla DOM in `emulador/src/app/lotaje/`; styles in `emulador/src/app/pages/calculadora/`
  (`lotaje-cuentas.css`, `lotaje-companion.css`; `calculadora-page.component.css` is at the 20 kB
  `anyComponentStyle` budget — measure every stylesheet you touch with
  `npx esbuild --minify --loader=css < file | wc -c` and keep each under 20 000 bytes).
- No change to calculation, copy payload, shortcuts, persistence or its keys (D.24.7).
- Pre-existing specs: rewrite ONLY assertions that pin what §1 replaces; never weaken an unrelated
  assertion. Report every rewritten test (file, test name, old → new) so it goes in the ledger.
- Gates from `emulador/`, raw, read the exit code: `npx tsc -p tsconfig.app.json --noEmit`,
  `npx tsc -p tsconfig.spec.json --noEmit`, `npx ng test --watch=false` (never bare vitest),
  `npm run lint`, `npm run format:check`. Pathspec commits only; message ends with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never touch `AlgoritmoEA.mq5`.
- jsdom has no layout: CSS widths/heights are verified by the orchestrator in a real browser, not
  by unit tests.

**T1 — Página en reposo.** Answer column heads; «Broker · SÍMBOLO» / «· riesgo fijo $X» subline
(O4); visible «Copiar» → «Copiado» + check with `role="status"`, row tint while copied; footer
«Riesgo total · N cuentas activas»; Distancia | Precios as native radios (O6). Tests: copy feedback
(label, status role, row tint class), subline variants, footer wording.

**T2 — Editor de cuentas.** Table with explicit roles (O5); master checkbox (checked /
unchecked / indeterminate, toggles all; aria-label «Incluir todas las cuentas»); per-row include
24×24 target; live counter `role="status" aria-live="polite"` «N de M activas · Riesgo total $X»;
excluded row: editable, muted values, «Excluida» in the Riesgo · $ cell, no opacity; mode labels
«Mismo para todas | Por cuenta» as native radios; broker options «Broker · SÍMBOLO» (symbol from
the kernel via the existing broker helpers, «Sin broker» alone) with O7; remove × aria-label
«Quitar <nombre>»; «Agregar cuenta» dashed + «N de 8 cuentas»; the % | $ switch per D.24.1. Tests:
master checkbox three states and toggle-all, counter text and live region, «Excluida».

**T3 — Página a 320 px.** Below 840 px each editor row is a stacked card with visible labels for
every field; the answer reflows per the 320 mockups (`Pagina-varias-320`, `Pagina-editor-320`,
`Pagina-una-320`). Nothing clipped or outside the card from 320 to 872 px.

**T4 — Mini calculadora.** Header counter (O3); rows per O1/O8 with the copied tint + 2 px bar;
stepper and settings panel as today unless the mockups (`Mini-*.dc.html`) differ in a way §1
asks for. Tests: counter visibility rule, subline per tier, copied state.
