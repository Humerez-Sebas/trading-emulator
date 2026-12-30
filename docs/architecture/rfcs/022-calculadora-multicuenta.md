# RFC-022: Calculadora multicuenta — un lotaje por cuenta, riesgo común o por cuenta

| Campo | Valor |
| :--- | :--- |
| **Estado** | **EN CURSO (2026-12-04)** — rama `feature/rfc-022-calculadora-multicuenta` → `develop`. Bitácora del run: `.superpowers/rfc-022/dev-log.md`. |
| **Fecha** | 2026-12-04 |
| **Bloque** | Producto — fuera de la secuencia Mastery Block |
| **Documentos Rectores** | [PHILOSOPHY.md](../../engineering/PHILOSOPHY.md), [RFC-020](./020-lotaje-position-sizer.md) §7.1, [RFC-021](./021-extraccion-sizing-kernel.md), [diseño de producto del Position Sizer](../../superpowers/specs/2026-08-02-position-sizer-product-design.md), [DESIGN.md](../../../DESIGN.md), [PRODUCT.md](../../../PRODUCT.md) |
| **Modifica** | RFC-020 §7.1 puntos 1 y 8; diseño de producto P2 y §12 fila 13 |
| **Plan** | [`docs/superpowers/plans/2026-12-04-rfc-022-calculadora-multicuenta.md`](../../superpowers/plans/2026-12-04-rfc-022-calculadora-multicuenta.md) |
| **Decisiones** | D.22.1 – D.22.9 |
| **Rama / base** | `feature/rfc-022-calculadora-multicuenta` (desde `origin/develop` @ `bea7fac`) |
| **Baseline de tests** | 202 archivos / **2673 tests** (`ng test` en `bea7fac`, 2026-12-04) |

---

## 1. Veredicto

La calculadora deja de responder para **una** cuenta y pasa a responder para **varias a la vez**:
el trader escribe el activo y el stop una sola vez y recibe **un lotaje por cuenta activa**, más el
riesgo total en dólares. El riesgo se decide de dos maneras, a elección del trader:

- **Mismo riesgo para todas:** un solo porcentaje que se aplica a **cada** cuenta (1 % de una
  cuenta de 100k = $1 000; 1 % de una de 50k = $500).
- **Riesgo por cuenta:** cada cuenta tiene su propio porcentaje.

Con una sola cuenta la herramienta es la de hoy, sin cambios visibles salvo un único control nuevo:
«Agregar cuenta».

## 2. Motivación

El owner opera el mismo setup en varias cuentas de fondeo de tamaños distintos (el mismo contexto
que motivó PropMirror en RFC-021). Hoy, para ejecutar una operación en tres cuentas, tiene que
reescribir tamaño y riesgo tres veces y copiar tres cifras, alternando entre cuentas. Es la tarea
repetitiva que P4 del diseño de producto prohíbe («el experto no usa el ratón para tareas
repetitivas») y la fuente de error que una calculadora existe para eliminar.

El owner eligió el modelo de riesgo el 2026-12-04, entre tres opciones presentadas:

| Opción | Significado de «1 % para todas» | Veredicto del owner |
| :--- | :--- | :--- |
| A | 1 % **de cada cuenta** | **Elegida** |
| B | 1 % del capital sumado, repartido en partes iguales | Rechazada — una cuenta pequeña supera su propio 1 % |
| C | Un monto fijo en USD repartido por tamaño | Rechazada — reabre «ni importe fijo» (§7.1-3) |

La opción elegida es además la única que **no** reabre el modelo de riesgo de RFC-020.

**Enmendado por [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md) (2026-12-18):** el motivo de rechazo de la opción C deja de valer, porque
RFC-023 revoca «ni importe fijo». Lo que se adopta no es el reparto por tamaño sino un importe
**por cuenta** («$500 cada una» o uno propio por cuenta). «1 % para todas» sigue siendo la opción A.

## 3. El trámite: congelados que este RFC toca

PHILOSOPHY §3.1 pone las decisiones congeladas por encima del juicio del agente; solo una decisión
explícita del owner las revoca. Este RFC es esa decisión, escrita. Barrido completo de RFC-020
§7.1:

| # | Congelado de RFC-020 §7.1 | Efecto de RFC-022 |
| :--- | :--- | :--- |
| 1 | «El único producto de la herramienta es una cifra de lotaje» | **ENMENDADO:** «una cifra de lotaje **por cuenta activa**». La segunda frase («lo que no cambia esa cifra, no entra») sigue vigente: el total en USD entra porque es la suma de lo que esas cifras arriesgan |
| 2 | El cálculo jamás se ramifica por prop firm, tipo de cuenta ni plataforma | **Preservado.** Una cuenta es nombre + tamaño + riesgo % + activa. Ninguna regla por firma (drawdown diario, pérdida máxima). *Enmendado por [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md):* nombre + tamaño + riesgo (% o $) + broker + activa |
| 3 | Modelo de riesgo: cuenta + riesgo %. Ni importe fijo, ni equity en vivo | **Preservado** — por eso se eligió la opción A. *«Ni importe fijo» revocado por [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md) (D.23.2): el riesgo puede ser un importe en $ por cuenta* |
| 4 | Búsqueda de instrumento síncrona, pura y disponible en carga | Preservado: un activo por cálculo, compartido por todas las cuentas |
| 5 | Un solo registro, compartido | Preservado. El kernel `@humerez-sebas/sizing-kernel` **no cambia** ni de versión |
| 6 | Sin dependencias de `state/*` ni `domain/chart` | Preservado, verificable por el mismo grep |
| 7 | El flujo de replay del emulador no se toca | Preservado |
| 8 | No-objetivos, entre ellos «perfiles de cuenta (esquema reservado, cero lecturas)» | **REVOCADO solo ese elemento:** la lista de cuentas de D.22.1 lo reemplaza. El resto del punto 8 (R:R/TP, tarjeta inversa, lotes «limpios», paquetes de copiado, shell nativo, atajo global, PWA, cuentas fuera de USD, órdenes no a mercado, modo futuros) **sigue congelado** |
| 9 | La ventana acompañante es una utilidad exenta del no-goal de ventanas flotantes | Preservado |

Y en el diseño de producto:

- **P2 («Un panel, una respuesta») — ENMENDADO:** con una cuenta, una respuesta; con N cuentas
  activas, una respuesta por cuenta **en el mismo panel**. No aparecen pestañas ni pantallas nuevas.
- **§12 fila 13 («Perfiles/presets de cuenta — congelados») — REVOCADA** por este RFC.

La reserva de esquema que la bitácora de RFC-020 §6.3 mantenía viva (el campo `v` de la clave
`emulador.calculadora`) **no se consume**: D.22.5 guarda las cuentas en una clave nueva y la clave
existente no cambia ni un byte.

## 4. Decisiones

### D.22.1 — La cuenta 1 sigue siendo el estado de hoy; las demás son aditivas

Una cuenta es `{ nombre, tamaño, riesgo %, activa }`. La **cuenta 1 no se mueve**: su tamaño y su
riesgo siguen siendo `LotajeState.balanceText` y `riskPctText`, persistidos en la clave de siempre.
Las cuentas 2…N viven en un estado nuevo y separado (`AccountsState.extras`).

**Enmendado por [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md) (2026-12-18):** una cuenta es `{ nombre, tamaño, riesgo (% o $), broker,
activa }`; broker y unidad son opcionales y, en sus valores por defecto, no se guardan. La cuenta 1
sigue siendo `LotajeState` en la clave de siempre: sus campos nuevos viven en
`emulador.calculadora.cuentas`.

*Por qué:* la ruta de una sola cuenta queda byte a byte igual, y con ella sus ~2 700 tests. Mover
la cuenta 1 a una lista habría reescrito el estado, la persistencia y cientos de aserciones
preexistentes que son autoridad (PHILOSOPHY §5.7) a cambio de simetría interna. La complejidad paga
alquiler (§2.8); esta no lo pagaría.

### D.22.2 — Dos modos de riesgo; cambiar de modo nunca borra nada

- **`shared` («Mismo riesgo para todas»)**, el predeterminado: el campo de riesgo de siempre
  (`riskPctText`) se aplica a **cada** cuenta activa.
- **`per-account` («Riesgo por cuenta»)**: la cuenta 1 usa `riskPctText`; cada cuenta adicional,
  el suyo.

El porcentaje propio de cada cuenta se conserva mientras el modo es `shared` y reaparece al volver a
`per-account` (P4: convertir, nunca resetear). Una cuenta nueva hereda el porcentaje vigente.

*Única excepción, consecuencia de D.22.1:* si se quita la cuenta 1 en modo `shared`, la primera
cuenta adicional pasa a ser la cuenta 1 y su % propio se descarta, porque la cuenta 1 tiene un
solo campo de riesgo y en modo `shared` ese campo es el % común. Al volver a `per-account`, esa
cuenta muestra el % común.

### D.22.3 — Una sola fórmula: cada cuenta pasa por `deriveLots`

Cada cuenta se calcula llamando a la `deriveLots` existente con su tamaño y su riesgo efectivo. No
se escribe ninguna fórmula de dinero nueva (PHILOSOPHY §2.5; congelado 5). El redondeo a 0.01 es
**por cuenta**, con su propio aviso de mínimo/redondeo. El total es la suma del riesgo **real**
(tras el redondeo) de las cuentas activas con resultado válido.

### D.22.4 — Revelado progresivo

- **0 cuentas adicionales:** la vista de hoy más un botón «Agregar cuenta».
- **1 o más:** aparecen la lista de cuentas (activa, nombre, tamaño, riesgo % solo en modo por
  cuenta, riesgo USD, quitar), el selector de modo y, en la respuesta, una fila por cuenta activa
  con su cifra y su botón de copiar, más el total.
- **Ninguna cuenta activa:** la respuesta lo dice en lugar de mostrar cifras («Activa al menos una
  cuenta.»).
- Quitar la última cuenta adicional devuelve la vista de hoy.

**Enmienda del 2026-12-04 (rediseño «Respuesta primero», elegido por el owner entre tres
propuestas):** el primer diseño repetía los nombres (en la lista y en la respuesta), las unidades
(«USD» y «%» en cada campo) y el riesgo total (en el resumen y en la respuesta), y la lista de
cuentas, que cambia cada varias semanas, empujaba la distancia y el lote, que cambian en cada
operación, fuera de la pantalla. Se reordena por frecuencia de cambio (diseño de producto §2).
En la **página**, con 1 o más cuentas adicionales:

- **En reposo**, la zona de contexto muestra el activo y una línea de estado: «3 cuentas · riesgo
  por cuenta» o «3 cuentas · 1 % cada una» (con alguna excluida, «2 de 3 cuentas activas · …»),
  y el botón «Editar cuentas». Las celdas de tamaño, riesgo y riesgo total del resumen no se
  muestran.
- **El editor de cuentas** se abre a pedido («Editar cuentas» ↔ «Listo», `Escape` lo cierra) y,
  sin pedirlo, solo al agregar una cuenta. Contiene el selector de modo (y, en modo compartido, el
  % común), el encabezado de columnas una sola vez (Cuenta · Tamaño USD · Riesgo % · Riesgo $) y
  una línea por cuenta, sin tarjeta ni unidad repetida. Arranca cerrado al montar. Por eso, en un
  arranque en frío con varias cuentas el foco no va a «Cuenta» (diseño de producto §7.1), que vive
  dentro del editor cerrado: va al selector de activo si falta el activo y, si no, a «Editar
  cuentas» (decisión O4 de la bitácora, auditoría final #3).
- **En pantallas angostas** (contenedor de menos de 560 px), cada fila de la respuesta usa dos
  líneas: nombre y lote arriba; riesgo real y «Copiado» abajo. Un error de copia ocupa su propia
  línea. Ningún dato se recorta ni sale de la tarjeta.
- **La respuesta** es la lista de cuentas activas: nombre, riesgo real en $, lote y copiar, una
  vez cada uno. El riesgo total aparece una sola vez, al pie. Con varias cuentas, la respuesta no
  muestra el título «Tamaño de posición» ni su texto explicativo.
- **El nombre por defecto** de una cuenta nueva es su posición («Cuenta 3»), no el primer número
  libre, porque `Alt+N` cuenta por posición.
- **Con el máximo de cuentas**, «Agregar cuenta» queda desactivado con el aviso visible «Máximo 8
  cuentas» (antes solo era un tooltip).

La ventana acompañante se rediseñó después, en la enmienda del 2026-12-05 de D.22.8. En la página,
la vista con una sola cuenta no cambia.

**Enmendado por [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md) (2026-12-18):** el encabezado de columnas pasa a Cuenta · Broker · Tamaño USD ·
Riesgo · Riesgo $ (cada fila lleva su propio control de unidad, así que «Riesgo %» ya no aplica), y
la vista con una sola cuenta gana las celdas de broker y de unidad del riesgo (D.23.6). El owner
autorizó el cambio de las aserciones afectadas (RFC-023 §5, segunda excepción).

### D.22.5 — Persistencia aditiva en una clave nueva

Las cuentas adicionales, el modo y el nombre/estado de la cuenta 1 se guardan en
`emulador.calculadora.cuentas` (`v: 1`). Clave ausente, corrupta o ilegible → ninguna cuenta
adicional: la herramienta degrada exactamente a la de hoy. Cada campo se valida antes de usarse
(PHILOSOPHY §2.4); las entradas inválidas se descartan una por una, no en bloque. Los datos no salen
del navegador: la sincronización entre dispositivos queda fuera (D.22.9).

### D.22.6 — Límites con nombre

- `MAX_ACCOUNTS = 8` cuentas en total, incluida la cuenta 1. Motivo: ocho filas compactas caben en
  la ventana de 320×340 con un desplazamiento corto, y cada una tiene un atajo de un dígito
  (D.22.7).
- `ACCOUNT_NAME_MAX = 24` caracteres por nombre.

### D.22.7 — Copiado por fila

Cada fila copia **su** cifra, con el mismo payload y la misma semántica de hoy (diseño de producto
§7.5). En la ventana acompañante, `Alt+1`…`Alt+8` copian la fila N; quedan detrás del mismo
control que ya limita `Alt+M`/`Alt+S` a la acompañante (D-7 de RFC-020), así que la página no
cambia. Con una sola cuenta, `Alt+1` copia la única cifra.

**Regla de seguridad (enmienda del 2026-12-04, tras la auditoría final):** un atajo nunca copia la
cifra de otra cuenta.

- `Alt+N` apunta a la **fila** N de las cuentas activas, no a la N-ésima cifra visible. Si la fila
  N no muestra cifra (tamaño en blanco, % inválido), no copia nada.
- `Enter` en un campo **de una cuenta** (su tamaño o su %) copia la cifra de **esa** cuenta, o
  nada si no la tiene. `Enter` en un campo **compartido** (stop, entrada, SL, riesgo común) copia
  la primera cifra visible, como hoy.

*Motivo:* la primera versión contaba cifras, y una fila sin cifra desplazaba las siguientes. La
auditoría lo reprodujo (`Alt+2` copiaba el lote de la cuenta 3), que es justo el riesgo de §8.

### D.22.8 — La ventana acompañante

**Crear cuentas es tarea de la página**: «Agregar cuenta» no existe en la ventana acompañante, ni con
una cuenta ni con varias. Crear una cuenta es un cambio de contexto poco frecuente (diseño de
producto §11.3) y RFC-020 Q2 estableció que la acompañante se usa para copiar. Con varias cuentas,
las filas de cuentas existentes (incluir, tamaño, %, quitar) viven dentro del desplegable de
ajustes de riesgo que ya existe en la cabecera. La respuesta muestra filas compactas (nombre ·
lotes · copiar) y el total en una línea. Mismo tamaño de ventana; sin controles nuevos fuera del
desplegable.

*Enmienda del 2026-12-04, durante T3:* la primera versión ponía «Agregar cuenta» también en la
acompañante, y eso rompía un spec preexistente (`companion-window.spec.ts`, botones de la
cabecera). Se resolvió cambiando el diseño, no el spec (PHILOSOPHY §5.7).

**Enmienda del 2026-12-05 (rediseño de la acompañante, propuesta C elegida por el owner):** la
acompañante es para copiar, y todo lo que cambia poco ya vive en la página. Por eso queda así,
**con una cuenta y con varias** (un solo diseño):

- **Cabecera:** el activo como texto (no se elige aquí; en el celular sí, RFC-024 D.24.11) y el botón
  de ajustes de riesgo. Sin textos de atajos.
- **Pregunta:** un solo campo, la distancia del stop en puntos, con − / +. El modo Precios sale de
  la acompañante; si la página estaba en Precios, al abrir la acompañante el método pasa a
  Distancia (convirtiendo, como ya hace el cambio de modo).
- **Respuesta:** una fila por cuenta activa, igual que en la página: nombre · riesgo real en $ ·
  lote · copiar. La fila entera es el botón. «Copiado» se lee como palabra; un error de copia va
  en su propia línea; una cuenta incompleta muestra su motivo y no copia nada. Sin «Riesgo total»
  y sin el título «Tamaño de posición».
- **Ajustes de riesgo:** cambian solo el riesgo, en el modo de la página: un % por cuenta o el %
  común. No se cambian tamaños, ni se incluyen, quitan o agregan cuentas, ni se cambia el modo;
  eso es de la página. El panel cabe dentro de la ventana (el anterior se salía por la izquierda).
- **Atajos:** `Alt+1`…`Alt+8` y `Enter` siguen copiando; `Alt+M` y `Alt+S` quedan sin efecto
  porque ya no hay modo ni selector de activo que alcanzar.

La página no cambia. Mockups: `.superpowers/rfc-022/mockups/mini-propuestas.html` (propuesta C).

**Segunda enmienda del 2026-12-05 (densidad según el número de cuentas, propuesta B elegida por
el owner):** las filas de 29 px valen para 8 cuentas, pero con 1 o 2 dejan botones bajos y media
ventana vacía. La respuesta usa ahora tres densidades, que dependen de cuántas cuentas activas
hay:

- **1–2 cuentas: tarjetas** de 108 px, con el lote en grande.
- **3–4 cuentas: filas cómodas** de 56 px en dos líneas: el nombre arriba, el riesgo debajo, y el
  lote a la derecha.
- **5–8 cuentas: la lista compacta** de 29 px, sin cambios.

Un aviso de lote mínimo ocupa una línea propia, así que cuenta como una fila más: con 2 cuentas
y un aviso, la respuesta usa filas cómodas, para que todo quepa sin desplazar la ventana.

La vista marca la densidad en la lista (`data-density`) y el CSS la aplica. El contenido de cada
fila, su nombre accesible, «Copiado» y los atajos no cambian; la página tampoco. Mockups:
`.superpowers/rfc-022/mockups/mini-densidad.html` (propuesta B).

### D.22.9 — Fuera de alcance (congelado por este RFC)

Sincronización de cuentas entre dispositivos (Supabase), monto fijo en USD, reparto en partes
iguales, reglas por prop firm, cuentas fuera de USD, tamaño de contrato distinto por bróker,
reordenar cuentas y activos distintos por cuenta. Cada uno reentra solo con su propio RFC.

**Revocados por [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md) (2026-12-18):** «monto fijo en
USD» (como importe **por cuenta**, no repartido por tamaño) y «tamaño de contrato distinto por
bróker». El resto de esta lista sigue congelado.

## 5. Specs preexistentes

El diseño es aditivo precisamente para que **ninguna aserción preexistente cambie**. Si una tarea
encuentra un spec preexistente que falla, se aplica la regla STOP (PHILOSOPHY §5.7): no se
modifica; se escala al owner como hallazgo con su motivo, y la respuesta queda registrada en la
bitácora.

**Única excepción, autorizada por el owner el 2026-12-04.** Los tests IN-01 e IN-10 de
`lotaje-view.spec.ts` (RFC-020 C-2) exigen que un montaje en frío lea el almacenamiento
**exactamente una vez**. D.22.5 guarda las cuentas en una clave propia, así que un montaje en frío
lee dos claves. La alternativa, meter las cuentas en la clave existente, rompía más specs de
persistencia y mezclaba dos datos en un registro. Se cambió solo la cuenta de lecturas (1 → 2) y se
añadió la aserción de que la segunda lectura es la clave de cuentas. El resto de lo que esos tests
protegen sigue intacto: se lee la ventana recibida y no se escribe nada al montar.

**Segunda excepción, autorizada por el owner el 2026-12-05.** El rediseño de la acompañante
(enmienda de D.22.8) quita de ella el selector de activo, el modo Precios, `Alt+M`, `Alt+S` y la
edición del tamaño de cuenta, también con una sola cuenta. El owner lo eligió sabiendo que cambia
specs preexistentes que fijaban esas conductas **en la acompañante**. La autorización cubre solo
eso: cada aserción cambiada debe probar una de esas conductas quitadas, en la acompañante, y queda
listada en la bitácora. Las conductas de la página y el ciclo de vida de la ventana no cambian.

## 6. Plan y verificación

El plan de implementación es la autoridad sobre tareas, olas y archivos. Resumen:

| Ola | Tareas | Paralelismo |
| :--- | :--- | :--- |
| 0 | Contrato de tipos (`lotaje/accounts-model.ts`), este RFC, el plan y la bitácora | Orquestador |
| 1 | T1 modelo y derivación pura · T2 persistencia | **En paralelo**, archivos disjuntos |
| 2 | T3 integración en la página | Secuencial |
| 3 | T4 ventana acompañante | Secuencial (comparte `lotaje-view.ts` con T3) |
| 4 | Auditoría final de rama, gates, `npm run build`, prueba en navegador, PR → `develop` | — |

Verificación exigida antes del merge, toda con salida fresca: los cuatro gates de `CLAUDE.md`,
`npm run format:check`, `npm run build` sin advertencias **nuevas** (la del paquete inicial, 676.11 kB
medidos en la base `bea7fac`, es conocida; la
hoja de estilos de la calculadora está al borde de su presupuesto de 20 kB), los greps de
invariantes de §3 y una auditoría final por un revisor que no escribió el cambio.

## 7. Estado esperado

1. Con una sola cuenta, la página se comporta como hoy. La ventana acompañante usa el diseño de
   D.22.8 (enmienda del 2026-12-05), igual con una cuenta que con varias. Los tests preexistentes
   pasan sin modificación, salvo las aserciones que cubren las dos excepciones de §5, cada una
   listada en el registro de la corrida.
   *Enmendado por [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md):* con una sola cuenta la página gana el broker y la unidad del riesgo;
   con «Sin broker» y «%» las cifras y los mensajes son los de hoy.
2. Con varias cuentas, escribir el stop una vez produce una cifra por cuenta activa, cada una
   idéntica a la que daría la herramienta de hoy para ese tamaño y ese riesgo.
3. Ambos modos de riesgo funcionan; alternarlos no pierde ningún porcentaje.
4. Las cuentas sobreviven a un refresco de página; datos corruptos degradan a la vista de hoy.
5. Cada cifra se copia con un clic, y con `Alt+N` en la acompañante.
6. El kernel no cambia de versión y `package.json` no gana dependencias.

## 8. Riesgos

| Riesgo | Prob. | Impacto | Mitigación |
| :--- | :--- | :--- | :--- |
| La hoja de estilos supera el presupuesto de 20 kB | Alta | Advertencia de build silenciosa | Reglas nuevas en una hoja aparte; `npm run build` en T3 y T4 |
| `lotaje-view.ts` (1 722 líneas) sigue creciendo | Alta | Archivo difícil de auditar | Constructores de DOM de cuentas en un archivo propio sin estado de módulo |
| Una cifra correcta por fila pero copiada de la fila equivocada | Media | Lote erróneo en la cuenta real | Nombre de la cuenta en el nombre accesible del botón; tests de payload por fila |
| La ventana de 320×340 se llena con 8 cuentas | Media | Desplazamiento | Filas compactas; límite D.22.6 |

## 9. Git

Rama RFC → PR a `develop`. Llega a producción como parte de un PR de release `develop → main`
(playbook de `docs/engineering/git-workflow.md`), seguido del back-merge `main → develop`.
