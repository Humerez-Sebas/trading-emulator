# RFC-023: Broker por cuenta y riesgo en dólares en la calculadora multicuenta

| Campo | Valor |
| :--- | :--- |
| **Estado** | **ENTREGADA** — en `develop` con el PR #77 (2026-12-20); publicada en `main` con el PR #86 (2026-12-30). Bitácora del run: `.superpowers/rfc-023/dev-log.md`. |
| **Fecha** | 2026-12-18 |
| **Bloque** | Producto — fuera de la secuencia Mastery Block |
| **Documentos Rectores** | [PHILOSOPHY.md](../../engineering/PHILOSOPHY.md), [RFC-020](./020-lotaje-position-sizer.md) §7.1, [RFC-021](./021-extraccion-sizing-kernel.md), [RFC-022](./022-calculadora-multicuenta.md), [DESIGN_SYSTEM.md](../../../DESIGN_SYSTEM.md), kernel `docs/DECISIONS.md` (K-D3, K-D4) |
| **Modifica** | RFC-020 §7.1 puntos 2, 3 y 5; RFC-022 §2 opción C, §3 filas 2 y 3, D.22.1, D.22.4, D.22.9, §5 y §7 punto 1 |
| **Plan** | [`docs/superpowers/plans/2026-12-18-rfc-023-broker-y-riesgo-usd.md`](../../superpowers/plans/2026-12-18-rfc-023-broker-y-riesgo-usd.md) |
| **Decisiones** | D.23.1 – D.23.8 |
| **Rama / base** | `feature/rfc-023-broker-y-riesgo-usd` (desde `origin/develop` @ `35b91e4`) |
| **Baseline de tests** | 211 archivos / **2914 tests** (`ng test` en `35b91e4`); 2919 tras subir el kernel a 1.5.0 (`1f7c72c`) |
| **Kernel** | `@humerez-sebas/sizing-kernel` **1.5.0** (Exness; publicado el 2026-12-18, PR #6 del kernel) |

---

## 1. Veredicto

Cada cuenta de la calculadora puede declarar su **broker**, y su riesgo puede escribirse en **%
o en dólares**. Con eso la misma operación da el lote correcto en cuentas cuyos contratos son
distintos: una cuenta de Exness (contrato 1 en US30) y una de FundedNext (contrato 10) no reciben
la misma cifra para el mismo riesgo, y una cuenta de Exness puede arriesgar «$1 000» en vez de un
porcentaje.

Una cuenta **sin broker** y con riesgo en **%** calcula exactamente como hoy: cifra por cifra y
mensaje por mensaje.

## 2. Motivación

El owner abrió el 2026-12-18 una cuenta demo de Exness (MT5, cuenta Standard, símbolos con sufijo
`m`) y quiere dimensionar en ella y en sus cuentas de fondeo con una sola calculadora. Dos cosas lo
impiden hoy:

1. **El contrato es único.** La calculadora toma el contrato del registro del kernel, que es la
   exportación de The5ers: contrato 1 en los índices. En FundedNext y Audacity el contrato de US30,
   NAS100 y SP500 es **10**. Para esas cuentas la calculadora da hoy un lote **diez veces más
   grande** del correcto.
2. **El riesgo solo es %.** En una cuenta personal el owner piensa el riesgo en dólares, no como
   porcentaje de un saldo que cambia.

El kernel ya tiene los datos que hacen falta. Desde la 1.1.0 trae, por broker, la ficha exportada
de la terminal: contrato, tick, lote mínimo y paso. La 1.5.0 añadió Exness, verificado contra un
caso real de la terminal del owner: 50 lotes de `US30m` con un stop de 100,6 puntos arriesgan
$5 030.

Datos que usa este RFC (kernel 1.5.0, fijados en `state/trading/sizing-kernel.contract.spec.ts`):

| Broker | Contrato US30 / NAS100 / SP500 | Contrato XAUUSD | Lote mínimo | Nombres |
| :--- | :--- | :--- | :--- | :--- |
| The5ers (`five-percent-online`) | 1 | 100 | 0.01 | US30, NAS100, SP500, XAUUSD |
| FTMO | 1 | 100 | 0.01 | US30.cash, US100.cash, US500.cash, XAUUSD |
| FundedNext | **10** | 100 | 0.01 | US30, NDX100, SPX500, XAUUSD |
| Audacity | **10** | 100 | 0.01 | DJ30, TECH100, SPX500, XAUUSD |
| Exness | 1 | 100 | **0.05 / 0.05 / 0.14**; XAUUSD 0.01 | US30m, USTECm, US500m, XAUUSDm |

## 3. El trámite: congelados que este RFC toca

PHILOSOPHY §3.1 pone las decisiones congeladas por encima del juicio del agente; solo una decisión
explícita del owner las revoca. El owner tomó dos el **2026-12-18**:

- **(a)** el broker de cada cuenta es un **dato del instrumento**, no una regla: la fórmula sigue
  siendo una;
- **(b)** el riesgo puede ser un **importe en dólares**.

Este RFC las escribe. Barrido completo de RFC-020 §7.1:

| # | Congelado de RFC-020 §7.1 | Efecto de RFC-023 |
| :--- | :--- | :--- |
| 1 | «Una cifra de lotaje por cuenta activa» (ya enmendado por RFC-022) | Preservado |
| 2 | El cálculo **jamás** se ramifica por prop firm, tipo de cuenta ni plataforma | **ENMENDADO (decisión (a)):** una cuenta puede declarar su broker, y el broker solo cambia los **números del instrumento** (contrato, lote mínimo) que el kernel exportó de la terminal de ese broker. La fórmula es la misma para todos. No entra ninguna regla por firma (drawdown, pérdida diaria, lotes máximos por cuenta). El código no contiene ramas por broker: el id solo se usa para consultar `brokerSpec` y para la etiqueta del selector (verificable por grep, §6) |
| 3 | Modelo de riesgo: cuenta + riesgo %. **Ni importe fijo**, ni equity en vivo | **REVOCADO «ni importe fijo» (decisión (b))**: el riesgo puede ser un importe en USD. «Ni equity en vivo» **sigue congelado** |
| 4 | Búsqueda de instrumento síncrona, pura y disponible en carga | Preservado: `brokerSpec` es síncrona y pura, y viene en el mismo paquete |
| 5 | **Un solo registro**, compartido; procedencia siempre declarada | **ENMENDADO:** sigue habiendo **una sola fuente de datos**, el paquete del kernel. Sin broker se usa el registro de siempre (`resolveAsset`), el mismo que usa el replay. Con broker se usa la ficha de ese broker del mismo paquete. La procedencia se declara: la fila muestra el broker y su nombre del símbolo. El replay del emulador sigue usando solo el registro |
| 6 | Sin dependencias de `state/*` ni `domain/chart` | Preservado; mismo grep |
| 7 | El flujo de replay no se toca | Preservado |
| 8 | No-objetivos (R:R/TP, lotes «limpios», cuentas fuera de USD, …) | Preservado. Las cuentas siguen siendo en USD |
| 9 | La acompañante es una utilidad exenta | Preservado |

Y en RFC-022:

- **§2, opción C rechazada** («un monto fijo en USD repartido por tamaño»): su motivo de rechazo,
  que reabría «ni importe fijo», **deja de valer** por la decisión (b). Lo que se adopta, sin
  embargo, **no es** el reparto por tamaño. Es un importe **por cuenta**: «$500 cada una» en el
  modo común, o un importe propio por cuenta. «1 % para todas» sigue significando 1 % de cada
  cuenta (opción A).
- **§3 fila 2** («una cuenta es nombre + tamaño + riesgo % + activa»): **ENMENDADA** a «nombre +
  tamaño + riesgo (% o $) + broker + activa».
- **D.22.9, fuera de alcance:** se **revocan** «monto fijo en USD» y «tamaño de contrato distinto
  por bróker». El resto sigue congelado: sincronización entre dispositivos, reparto en partes
  iguales, reglas por prop firm, cuentas fuera de USD, reordenar cuentas y activos distintos por
  cuenta.
- **D.22.1** («una cuenta es `{ nombre, tamaño, riesgo %, activa }`»): **ENMENDADA** como la fila 2
  de §3. La cuenta 1 sigue siendo `LotajeState` en la clave de siempre; su broker y su unidad
  viven en `emulador.calculadora.cuentas` (D.23.5).
- **D.22.4 (la página)**: **ENMENDADA** en dos puntos. El encabezado de columnas cambia «Riesgo %»
  por «Riesgo» y gana «Broker», porque cada fila lleva su propio control de unidad; y «la vista con
  una sola cuenta no cambia» deja de valer, porque gana el broker y la unidad (D.23.6). Las
  aserciones que fijaban lo anterior se cambiaron con autorización del owner (§5, segunda
  excepción).
- **D.22.3 (una sola fórmula)**: preservada y extendida (D.23.3).
- **D.22.5 (persistencia aditiva)**: preservada y extendida (D.23.5). La clave
  `emulador.calculadora` no cambia ni un byte.
- **§7 punto 1** («con una sola cuenta, la página se comporta como hoy»): **ENMENDADO.** La página
  con una cuenta gana dos controles, el broker y la unidad del riesgo (D.23.6). Con «Sin broker» y
  «%» las cifras y los mensajes son los de hoy.

Y en el kernel: **K-D3** (redondeo al 0.01 más cercano, mínimo 0.01) **no cambia**. Su nota del
2026-12-18 asigna al host la comprobación del mínimo de cada broker; D.23.4 es esa comprobación.

## 4. Decisiones

### D.23.1 — Broker por cuenta, como dato del instrumento

Cada cuenta (la 1 y las adicionales) tiene un broker, a elegir entre:

| Opción | Id del kernel |
| :--- | :--- |
| **Sin broker** (predeterminada) | — |
| The5ers | `five-percent-online` |
| FTMO | `ftmo` |
| FundedNext | `fundednext` |
| Audacity | `audacity` |
| Exness | `exness` |

- **Sin broker:** contrato y unidad salen de `resolveAsset`, como hoy.
- **Con broker:** el contrato sale de `brokerSpec(broker, activo).contractSize` y el lote mínimo,
  de `volumeMin` (D.23.4). La unidad de la distancia (puntos = 1,0 de precio en los índices) sigue
  saliendo del activo y es común a todas las cuentas: la pregunta es una sola. Por eso los
  decimales de cada broker no cambian la fórmula.
- **El activo se escribe en canónico** (`US30`), una vez para todas las cuentas. Cada cuenta con
  broker muestra el nombre que usa su broker (`US30m`, `DJ30`, `US30.cash`), para que el trader
  sepa qué símbolo abrir en cada terminal.
- **Falla cerrado.** Si el broker de una cuenta no tiene ficha para el activo (por ejemplo, EURUSD
  en cualquier broker del kernel), esa cuenta muestra «Exness no tiene datos de EURUSD.» en lugar
  de una cifra y no copia nada. Las demás cuentas siguen calculando. Mientras no hay activo, el
  broker no añade ningún mensaje: la cuenta se comporta como hoy.

### D.23.2 — Riesgo en % o en $, elegido en el propio campo de riesgo

Cada campo de riesgo lleva su unidad, `%` o `$`, y la unidad se cambia en ese mismo campo. Es una
sola regla, válida en cada lugar donde hay un campo de riesgo:

- **Una cuenta:** el campo «Riesgo por operación» de la cuenta 1.
- **«Mismo riesgo para todas»:** el campo común. Su unidad vale para todas: «1 % cada una» o «$500
  cada una». Es la propuesta del owner: un selector % / $ para el valor común.
- **«Riesgo por cuenta»:** el campo de cada cuenta. Cada cuenta elige su unidad, también según la
  propuesta del owner.

**P4, convertir nunca resetea:** cada cuenta guarda **los dos** textos, el % y el $. Cambiar de
unidad muestra el otro texto, y volver devuelve el anterior intacto. Una cuenta nueva hereda la
unidad y los textos de la cuenta 1, como hoy hereda su %.

**Con riesgo en $, el tamaño de la cuenta no interviene en el lote.** Una cuenta con riesgo en $ y
tamaño vacío calcula igual. El riesgo en $ es válido si es un número mayor que cero, y la columna
«Riesgo · $» muestra ese importe.

*Por qué en el campo y no en el selector de modo:* el modo común ya es «un campo para todas», así
que poner la unidad en el campo cumple las dos propuestas del owner con un solo mecanismo. Además
funciona igual con una sola cuenta, donde no hay selector de modo.

### D.23.3 — Una sola fórmula: `deriveLots` con los datos de la cuenta

`deriveLots(state)` gana un segundo argumento opcional con los datos de la cuenta: broker, unidad
y texto en $. **Sin ese argumento, o con «sin broker» y «%», el resultado es idéntico al de hoy**,
campo por campo, y eso lo prueba un test. Con riesgo en $, el lote sale de
`lotsForRiskDistance(riesgoUsd, distancia, contrato)`, en los dos métodos. En el método por
precios, la distancia es `priceDistance(entrada, SL)`. No se escribe ninguna fórmula de dinero
nueva (PHILOSOPHY §2.5).

### D.23.4 — El lote mínimo del broker se comprueba en el host

El kernel redondea a 0.01 con mínimo 0.01 (K-D3) y eso no cambia. Después, si la cuenta tiene
broker y el lote del kernel queda **por debajo de `volumeMin`**:

- la fila muestra **el mínimo del broker**, porque es el lote más pequeño que el broker acepta, y
  copiar 0.03 en Exness daría una orden rechazada;
- y el aviso de mínimo de siempre, con el riesgo real a ese mínimo (`riskForLots` del kernel):
  «El mínimo de 0.05 lotes arriesga $8.95, por encima de los $5.00 solicitados.»

Sin broker, el aviso es el de hoy byte a byte («El mínimo de 0.01 lotes …»). Es la misma doctrina
que el kernel aplica a su propio mínimo: nunca redondear hacia abajo y avisar del riesgo real.

*Alternativa descartada:* mostrar 0.03 con un aviso aparte. Daría una cifra que el broker rechaza,
y la cifra es el único producto de la herramienta (§7.1-1).

El **lote máximo** del broker (`volumeMax`; FundedNext acepta 40 por orden) queda fuera de
alcance (D.23.8).

### D.23.5 — Persistencia aditiva en la clave de cuentas

- **La clave `emulador.calculadora` (cuenta 1: tamaño, %, activo, método) no cambia ni un byte.**
- Los datos nuevos se guardan en `emulador.calculadora.cuentas`, junto al nombre de la cuenta 1:
  - el broker, la unidad y el texto en $ de la cuenta 1;
  - el broker, la unidad y el texto en $ de cada cuenta adicional.
- **Cada campo nuevo es opcional y solo se escribe cuando difiere de su valor por defecto** («sin
  broker», «%», texto vacío). Por eso unos datos sin broker ni $ se guardan y se leen exactamente
  como hoy, y los datos guardados por la versión actual abren sin cambios.
- **Validación campo por campo (PHILOSOPHY §2.4):**
  - un broker que no está en la lista de D.23.1, o que el kernel no conoce (`isBrokerId`), se
    descarta y la cuenta queda «sin broker»;
  - una unidad desconocida se lee como «%»;
  - un texto en $ que no es texto se descarta.
- El campo `v` sigue en `1`: el cambio es aditivo y no hace falta migración (la reserva del campo
  no se consume).

### D.23.6 — Dónde viven los controles

**Página con una cuenta:**

- una celda nueva, «Broker», después de «Activo», con el selector de broker. Con broker y activo,
  la celda muestra también el nombre del símbolo en ese broker;
- el sufijo «%» del campo «Riesgo por operación» pasa a ser el control de unidad, `%` / `$`.

**Página con varias cuentas** (el editor de cuentas de D.22.4):

- cada fila del editor gana el selector de broker, con el encabezado de columna «Broker» una sola
  vez;
- el campo de riesgo de cada fila (modo por cuenta) o el campo común (modo común) lleva su control
  de unidad;
- la línea de estado dice «3 cuentas · $500.00 cada una» cuando el riesgo común está en $;
- **en la respuesta, cada cuenta con broker muestra el símbolo de su broker junto al nombre**:
  «Exness · US30m».

**Mismo patrón que D.22.1:** el selector de broker y el campo de riesgo de la cuenta 1 se
construyen una vez y se **mueven**, no se recrean. Con una sola cuenta viven en sus celdas del
resumen; con varias, en la fila de la cuenta 1 del editor.

**Ventana acompañante:** los ajustes de riesgo muestran cada campo con su unidad (`%` o `$`) y
editan su valor. La unidad y el broker **se cambian solo en la página**: son ajustes poco
frecuentes, y D.22.8 dejó en la acompañante solo el valor del riesgo. Las filas de respuesta, sus
densidades y sus atajos no cambian; la cifra de cada fila ya es la de su broker.

### D.23.7 — Accesibilidad y diseño

Los controles siguen `DESIGN_SYSTEM.md`:

- el selector de broker es un `<select>` nativo con etiqueta;
- el control de unidad tiene nombre accesible («Unidad del riesgo de Cuenta 2») y su estado no se
  comunica solo con color;
- el nombre del símbolo del broker se muestra como texto atenuado, no como un control.

La hoja de estilos de la calculadora está al borde de su presupuesto de 20 kB: las reglas nuevas
van en una hoja aparte si hace falta, y se miden con `npm run build`.

### D.23.8 — Fuera de alcance (congelado por este RFC)

- el conversor de puntos de MT5 a puntos de la calculadora (pedido D del owner: «no por ahora»);
- el lote máximo por orden del broker (`volumeMax`);
- escribir el activo con el nombre del broker (`US30m`): se escribe en canónico;
- cambiar la unidad o el broker desde la ventana acompañante;
- brokers sin exportación de terminal en el kernel. Para añadir uno, se publica una versión nueva
  del kernel y se agrega la opción a la lista;
- y lo que D.22.9 sigue congelando: sincronización entre dispositivos, reparto en partes iguales,
  reglas por prop firm, cuentas fuera de USD, reordenar cuentas y activos distintos por cuenta.

Cada uno reentra solo con su propio RFC.

## 5. Specs preexistentes

El diseño es aditivo para que las aserciones preexistentes no cambien:

- los campos nuevos del estado y de la persistencia son opcionales;
- se omiten al guardar cuando valen su valor por defecto;
- `deriveLots` sin segundo argumento es la de hoy.

Si una tarea encuentra un spec preexistente que falla, se aplica la regla STOP (PHILOSOPHY §5.7):
no se modifica; se escala al owner y la respuesta queda en la bitácora.

**Excepción autorizada por el owner el 2026-12-18 («Sí, retómalas»).**
`lotaje-view.companion-c.spec.ts` (RFC-022 T6) compara **el DOM completo de la página** con tres
capturas (una cuenta, riesgo por cuenta, riesgo común), tomadas antes del rediseño de la
acompañante para probar que ese rediseño no tocaba la página. RFC-023 cambia la página a
propósito (D.23.6), así que esas tres capturas no pueden seguir iguales.

La propuesta es **volver a capturarlas** con el diseño de este RFC, de modo que la guarda siga
fijando la página entera. Condiciones:

- cada línea que cambie debe ser uno de los controles de D.23.6 (celda y selector de broker,
  control de unidad, columna «Broker», nombre del símbolo del broker);
- cada línea cambiada queda listada en la bitácora;
- cualquier otra diferencia es un defecto.

**Segunda excepción, autorizada por el owner el 2026-12-18 («Sí, cámbialas»).** La tarea T3 encontró
tres aserciones de `lotaje-view.redesign-b.spec.ts` (RFC-022 T5) que fijan justo lo que D.23.6
reemplaza, y que el barrido de este RFC no había listado:

- el encabezado de columnas en modo por cuenta decía «Riesgo · %»; ahora dice «Riesgo», porque
  cada fila tiene su propia unidad, y «Riesgo · $» se mantiene;
- el campo común en modo compartido tenía el sufijo fijo «%»; ahora tiene el control «Unidad del
  riesgo» con «%» elegido;
- la fila de una cuenta adicional tenía los sufijos «USD» y «%»; ahora tiene «USD» y el control
  «Unidad del riesgo de Cuenta 2» con «%» elegido.

Cada aserción sigue protegiendo lo mismo, que la unidad se ve junto al campo y que por defecto es
%, ahora a través del control nuevo.

Ninguna otra aserción preexistente puede cambiar.

## 6. Plan y verificación

El plan de implementación es la autoridad sobre tareas y archivos. Resumen:

| Ola | Tareas | Paralelismo |
| :--- | :--- | :--- |
| 0 | Subida del kernel a 1.5.0 (`1f7c72c`), contrato de tipos, este RFC, el plan y la bitácora | Orquestador |
| 1 | T1 derivación y modelo de cuentas · T2 persistencia | Un solo implementador, dos commits |
| 2 | T3 página | Secuencial; necesita la autorización de §5 |
| 3 | T4 acompañante | Secuencial (comparte `lotaje-view.ts` con T3) |
| 4 | Auditoría final de rama, gates, `npm run build`, prueba en navegador, PR → `develop` | — |

Verificación exigida antes del merge, toda con salida fresca:

- los cuatro gates de `CLAUDE.md`, `npm run format:check` y `npm run build` sin advertencias
  **nuevas** (la del paquete inicial, 676.11 kB, es conocida). **Medido en la auditoría final #1:**
  este RFC sube el paquete inicial a **681.21 kB** (+5.10 kB; +0.71 kB transferidos). El código de
  trading de carga inicial importa el kernel, así que su chunk compartido es inicial, y
  `brokerSpec`/`toBrokerSymbol` vuelven vivos en ese chunk los datos de los brokers. Se acepta con
  la medición a la vista (decisión O8 de la bitácora): evitarlo exige un export por subruta en el
  kernel (una versión nueva) o reestructurar el import de trading, y ambos cuestan más que 0.71 kB;
- los greps de invariantes:
  - `lotaje/` sigue sin importar `state/*` ni `domain/chart`;
  - ningún id de broker aparece en `lotaje/*.ts` fuera de la lista de opciones de D.23.1, es
    decir, no hay `if (broker === …)`;
  - `persistence.ts` no cambia;
- y una auditoría final hecha por un revisor que no escribió el cambio.

## 7. Estado esperado

1. **Sin broker y con riesgo en %**, cada cuenta da la misma cifra y el mismo aviso que hoy.
2. **Casos del owner (2026-12-18)**, todos con tests:
   - 1 % de 10 000 a 178.9 pts: **0.56** lotes en Exness US30 y **0.06** en FundedNext US30;
   - **$1 000** a 50 pts en Exness US30: **20.00** lotes;
   - por precios, entrada 48446.7 y SL 48346.1: 50 lotes arriesgan **$5 030.00**, y **$5 030**
     da **50.00** lotes;
   - **$5** a 178.9 pts en Exness US30: **0.05** lotes, con el aviso del riesgo real a 0.05
     (**$8.95**).
3. Cambiar de % a $ y volver no borra ningún valor (P4).
4. Un estado guardado por la versión actual abre sin cambios; datos corruptos degradan campo por
   campo.
5. El kernel está fijado en 1.5.0 exacto y `package.json` no gana dependencias.

## 8. Riesgos

| Riesgo | Prob. | Impacto | Mitigación |
| :--- | :--- | :--- | :--- |
| Un lote 10× por elegir mal el broker | Media | Pérdida real en la cuenta | El nombre del símbolo del broker en cada fila de la respuesta hace visible qué ficha se usó; el selector muestra el broker en texto, no un código |
| La hoja de estilos supera los 20 kB | Alta | Advertencia de build | Hoja aparte; `npm run build` en T3 y T4 |
| `lotaje-view.ts` (2 219 líneas) sigue creciendo | Alta | Difícil de auditar | Los constructores nuevos van en `accounts-view.ts` o en un archivo propio sin estado de módulo |
| El riesgo en $ se confunde con el riesgo derivado en $ | Media | Lectura errónea | El campo editable lleva el control de unidad; la cifra derivada sigue sin borde de campo (diseño de producto §3.1) |

## 9. Git

Rama RFC → PR a `develop`. Llega a producción dentro de un PR de release `develop → main`
(playbook de `docs/engineering/git-workflow.md`), seguido del back-merge `main → develop`.
