# RFC-024: Rediseño visual de la calculadora (página, editor de cuentas y mini calculadora)

| Campo | Valor |
| :--- | :--- |
| **Estado** | **ENTREGADA** — en `develop` con el PR #81 (2026-12-20), más D.24.9 y D.24.10 (PR #84) y D.24.11 (2026-12-30); publicada en `main` con el PR #86. D.24.12 (2026-12-30): PR #89, publicada con el PR #90. D.24.13 y D.24.14 (2027-01-01) son posteriores a esa publicación. Bitácora: `.superpowers/rfc-024/dev-log.md`. |
| **Fecha** | 2026-12-19 |
| **Bloque** | Producto — fuera de la secuencia Mastery Block |
| **Documentos Rectores** | [PHILOSOPHY.md](../../engineering/PHILOSOPHY.md), [RFC-022](./022-calculadora-multicuenta.md), [RFC-023](./023-broker-por-cuenta-y-riesgo-usd.md), [DESIGN_SYSTEM.md](../../../DESIGN_SYSTEM.md) |
| **Modifica** | RFC-022 D.22.4, D.22.7 y D.22.8; RFC-023 D.23.6 y D.23.7 (solo presentación; ningún cálculo cambia) |
| **Especificación** | `.superpowers/rfc-024/brief.md` (especificación del owner, traducción a tokens y reparto en tareas) |
| **Mockups** | `.superpowers/rfc-024/mockups-duet/` (hechos en Claude Duet a partir de la investigación de patrones) |
| **Decisiones** | D.24.1 – D.24.12 |

---

## 1. Veredicto

La calculadora cambia de forma, no de cálculo. La página muestra la respuesta con encabezados y un
botón «Copiar» visible; el editor de cuentas pasa a ser una tabla con una casilla maestra y un
contador en vivo; la mini calculadora gana el símbolo del broker en cada fila. Todas las cifras,
mensajes, atajos y datos guardados siguen iguales.

## 2. Motivación

Tras RFC-023 el owner pidió (2026-12-19) que elegir el broker y elegir las cuentas activas «se vea
más bonito», investigado contra buenas prácticas actuales. La investigación y los mockups se
hicieron en Claude Duet; el owner entregó la especificación resultante y pidió aplicarla con los
tokens del emulador o sus equivalentes, no con los colores fijos de la especificación.

## 3. Decisiones

### D.24.1 — El riesgo se elige con un interruptor % | $

Opción A de la pasada de diseño de RFC-023, elegida por el owner el 2026-12-19: una sola pista con
la unidad elegida como pastilla rellena. Mismo control (`radiogroup`), mismo comportamiento: cambiar
de unidad nunca borra el otro valor (P4).

### D.24.2 — Tokens del emulador, sin tokens nuevos

Los colores de la especificación se traducen a los tokens registrados (`DESIGN.md`,
`DESIGN_SYSTEM.md` §2.1); la tabla está en el brief. No se agrega ningún token: hacerlo exige el
procedimiento de `DESIGN_SYSTEM.md` §6.4. El tema claro sigue funcionando, porque nada usa un color
fijo.

### D.24.3 — Dos reglas del owner

1. El tamaño de contrato (×1, ×10) no se muestra en ningún lugar. Solo el símbolo y el riesgo.
2. Debajo de la respuesta no hay ningún mensaje sobre cuentas excluidas. Incluir o excluir se hace
   solo desde «Editar cuentas».

### D.24.4 — Página en reposo

La respuesta tiene encabezados de columna («Cuenta · símbolo en su broker», «Riesgo real», «Lote»).
Bajo cada nombre va «Broker · SÍMBOLO» y, si el riesgo de esa cuenta es en dólares, «· riesgo fijo
$150». El copiado es un botón visible «Copiar» que pasa a «Copiado»; la fila copiada se resalta. Un clic en
cualquier parte de la fila copia lo mismo que el botón (no si se está seleccionando texto); el botón es el único
control de teclado de la fila que copia (los dos iconos de D.24.9 son aparte).
El pie dice «Riesgo total · N cuentas activas». Distancia | Precios usa radios nativos.

### D.24.5 — Editor de cuentas

Una tabla con semántica de tabla, también cuando sus filas se apilan como tarjetas por debajo de
840 px. Una casilla maestra con tres estados incluye o excluye todas las cuentas; un contador en
vivo dice cuántas están activas y el riesgo total. Una cuenta excluida sigue editable y su celda
«Riesgo · $» dice «Excluida»; no se atenúa como si estuviera deshabilitada. Sus valores conservan
el color de texto normal, porque el gris secundario no llega a 4,5:1 sobre esa superficie; la
exclusión se marca con la casilla, el borde punteado de sus campos y «Excluida». El modo de riesgo se
llama «Mismo para todas | Por cuenta». Cada opción del broker lleva su símbolo («Exness · US30m»);
el `<select>` sigue siendo nativo y usa `appearance: base-select` donde el navegador lo soporta.
Junto a «Agregar cuenta» se lee «5 de 8 cuentas».

### D.24.6 — Mini calculadora

La cabecera muestra cuántas cuentas están activas cuando alguna está excluida, porque la mini solo
lista las activas. Cada fila muestra el broker, el símbolo y el riesgo; en la lista compacta (5 a 8
cuentas), la fila muestra solo el símbolo: el broker y el riesgo en dólares se ocultan siempre que
haya símbolo, porque el CSS no puede medir si entran los dos (sin broker, se ve el riesgo). La fila copiada se resalta con un
fondo y una barra a la izquierda. Las tres densidades de RFC-022 (tarjetas, filas cómodas, lista
compacta) se mantienen.

### D.24.7 — Lo que no cambia

Cálculo, payload del copiado, atajos (`Alt+1`…`Alt+8`, `Enter`), nombres accesibles de copiado,
persistencia y su clave. La vista con una sola cuenta cambia solo en lo que comparte con la de
varias: la zona de la pregunta (D.24.4), el interruptor de D.24.1, el botón de la mini calculadora
que queda solo con el icono por debajo de 560 px, y el color de texto normal en las etiquetas que
no llegaban a 4,5:1 (zona de contexto, marca del activo, texto del botón de la mini).

*Enmienda del 2026-12-19, tras revisar T1 en el navegador:* la respuesta de la página usa dos
composiciones. Desde 840 px, la grilla de cuatro columnas con encabezados; por debajo, la fila de
dos líneas del mockup de 320 px (nombre y lote arriba; símbolo y riesgo real abajo; copiar como
botón de icono con el mismo nombre accesible). Con la grilla ancha en contenedores angostos, la
columna del nombre quedaba en unos 40 px.

### D.24.8 — Tests

El owner pidió seguir con la especificación (2026-12-19). Las aserciones existentes que fijan lo que
esta especificación reemplaza se reescriben, y cada una queda anotada en la bitácora (archivo, test,
antes y después). Ninguna aserción sobre cálculo, copiado o persistencia se toca.

### D.24.9 — Editar una cuenta desde la respuesta

*Pedido del owner (2026-12-29), sobre mockups que eligió y aprobó.* Cambiar un riesgo obligaba a abrir
«Editar cuentas», buscar la cuenta en la tabla y cerrarla. Con varias cuentas, la respuesta ofrece ahora
dos iconos por fila, y la mini uno:

| Dónde | Icono | Qué abre | Qué se puede cambiar |
| :--- | :--- | :--- | :--- |
| Página | Lápiz, junto al nombre | La fila se despliega | Nombre, broker, tamaño y riesgo |
| Página | Controles, junto a «Riesgo real» | Una ventana junto al icono | Solo el riesgo (% o $) |
| Mini | Controles, a la izquierda de la fila | Un panel en la parte de abajo | Solo el riesgo, en la unidad de la cuenta |

1. **Es un borrador.** Mientras está abierto, el lote, el total y la línea de estado se recalculan con lo
   que se escribe, pero no se guarda nada. «Listo» o `Enter` guardan una sola vez; «Cancelar», `Escape` o
   una pulsación fuera lo descartan. Guardar sin cambios no escribe.
2. **− y +** suman o restan 0,25 % o $25, y nunca llegan a cero. Un riesgo que no es positivo no se puede
   guardar desde la ventana ni desde el panel; el formulario completo guarda igual que la tabla.
3. **Nunca copia.** Pulsar un icono, o dentro del editor, no copia la fila. Pulsar «Copiar» en otra cuenta
   con el editor abierto lo cierra y copia, en un solo clic.
4. **«Mismo para todas».** El riesgo común se cambia junto a «1 % cada una» en la página, y en la mini con
   el botón de la cabecera, que muestra el valor («1 %») y abre el mismo panel, titulado «Todas las
   cuentas». Ese panel reemplaza los ajustes «Riesgo común» de la mini. Las filas llevan también su icono:
   cambiar el riesgo de **una** cuenta pasa todas a «riesgo por cuenta». El editor lo avisa antes («Las demás
   siguen en 1 %»), y las demás parten del valor común, así que ningún otro lote se mueve. Eso reemplaza el
   riesgo propio que alguna guardara de antes. Cancelar, o volver al valor común, no cambia el modo; tampoco
   guardar solo el nombre, el broker o el tamaño.
5. **Visibilidad.** En la mini, la fila editada queda siempre a la vista: la lista sube por filas enteras.
   En la página, la ventana se abre hacia arriba si no entra en la tarjeta. En las filas cómodas de la mini
   (3 o 4 cuentas) el icono ocupa el lugar del nombre del broker; el símbolo se mantiene.
   Una fila de la mini sin lote sigue sin controles: el tamaño se corrige en la página y el riesgo, desde la cabecera.
6. **Por debajo de 840 px** los iconos van en su propia línea bajo el nombre. En pantallas táctiles la zona
   de toque es de 44 px, los campos usan 16 px y abrir un editor no despliega el teclado.
7. **«Editar cuentas» se queda** para agregar, quitar e incluir cuentas y para cambiar el modo de riesgo.
   Con una sola cuenta no cambia nada.

Sin dependencias nuevas: los dibujos son los de Lucide (ISC), copiados como trazos al registro de iconos.

### D.24.10 — La calculadora en el celular

*Pedido del owner (2026-12-29 y 30), tras probarla en su iPhone y revisar un prototipo.* Dos defectos, los dos
del código:

1. **Tocar un campo agrandaba la página.** Safari en iPhone amplía la página al enfocar un campo con letra
   menor de 16 px, y no la devuelve a su tamaño. Los campos de la calculadora usaban 13 px. En pantallas
   táctiles todos usan ahora 16 px. El owner pidió corregirlo del todo (2026-12-30), así que la regla vive en
   `styles.css` y cubre **todas** las pantallas, también el inicio de sesión. Además, dos toques seguidos
   sobre un control (− y +) son dos pulsaciones, no un doble toque para ampliar. Ampliar con los dedos sigue
   permitido.
2. **La mini se veía diminuta.** El iPhone no tiene ventanas flotantes: la mini se abre como una pestaña
   entera, y esa pestaña no declaraba su ancho, así que Safari la dibujaba a 980 px y la encogía. Ahora lo
   declara.

Con eso resuelto, una composición pensada para 320 × 340 dejaba media pantalla vacía. En un celular en
vertical la mini usa letra más grande y reparte el alto entre las filas, con zonas de toque de 44 px o más.
Con 3 o 4 cuentas las filas no muestran el nombre del broker; el símbolo se mantiene. En la computadora y
con el celular en horizontal, la mini no cambia.

Además, por debajo de 560 px con varias cuentas, el activo, el estado y «Editar» comparten una fila de 44 px,
sin tarjeta propia. «Activo» y «cuentas» dejan de verse, pero siguen en los nombres accesibles.

### D.24.11 — Cambiar el activo desde la mini en el celular

*Pedido del owner (2026-12-30), tras probarla en su iPhone.* La mini muestra el activo como texto porque
en la computadora la página está al lado (RFC-022 D.22.8). En el celular la mini es una pestaña que tapa la
página, y cambiar de activo obligaba a cerrarla.

En pantallas táctiles, el activo de la cabecera es ahora el mismo selector de la página: los mismos activos,
teclas y nombre accesible. Elegir uno recalcula todos los lotes, conserva la distancia y se guarda; al cerrar
la mini, la página lo recibe. Abrir la lista descarta un cambio de riesgo sin guardar, como cualquier toque
fuera del panel. Sin activo elegido, la mini dice «Elige un activo arriba». En la computadora no cambia nada.

### D.24.12 — «Editar cuentas» en el celular, nombre según el broker y un solo scroll

*Pedido del owner (2026-12-30), tras usarla en su iPhone; eligió la opción A de los mockups.* En el celular,
«Editar» desplegaba el editor encima de la distancia y de los lotes, y había que desplazarse para cambiar un
dato. A veces, además, la página se quedaba trabada con una zona negra al final.

**Ventana propia.** Con varias cuentas, en un teléfono, «Editar» abre una ventana a pantalla completa solo con
las cuentas. Cada una es una línea (incluida, nombre, broker, tamaño y riesgo); al tocarla despliega sus cuatro
campos, una a la vez. Ocho cuentas con una desplegada entran en la pantalla de un iPhone 16 sin desplazarse.
Los cambios se guardan al escribirlos, como en el editor de la página, y «Listo» solo cierra. «Agregar cuenta»
abre la ventana en la cuenta nueva, sin teclado. Con el teclado abierto, la ventana ocupa el área que queda a la
vista. Es un `<dialog>` nativo con los mismos controles y operaciones que el editor de la página, que sigue igual
en la computadora y en la tableta.

**Nombre según el broker.** Elegir un broker nombra la cuenta «Exness Demo» («Exness Demo 2» si ya hay otra).
Vale en todos los sitios donde se elige broker. Solo reemplaza un nombre que nadie escribió: vacío, «Cuenta N» o
uno puesto por esta misma regla. Quitar el broker no cambia el nombre. Se decide mirando el texto, así que no se
guarda nada nuevo y vale también para las cuentas ya guardadas.

**Un solo scroll.** Hasta 760 px de ancho se desplaza el documento, con la barra de navegación fija arriba, y
cada página se abre desde el principio. Antes la página se desplazaba dentro de un marco de `100vh`, más alto que
el área visible del iPhone, y las etiquetas ocultas del editor alargaban el documento por debajo del contenido:
de ahí la zona negra. Vale para todas las páginas; por encima de 760 px no cambia nada.

### D.24.13 — Elegir el modo de riesgo desde la mini

*Pedido del owner (2027-01-01).* La mini cambiaba el riesgo, pero no si era uno para todas o uno por cuenta:
eso solo estaba en «Editar cuentas», en la página. Cambiar el riesgo de una fila pasaba todas a «por cuenta»
(D.24.9) y desde la mini no había vuelta.

El botón de riesgo de la cabecera abre, en los dos modos, una ventana titulada «Riesgo» con el mismo selector de
la página al lado: «Mismo para todas | Por cuenta». Elegir el otro cambia de ventana en el acto: el panel de
abajo con el riesgo común, o la lista con el riesgo de cada cuenta. Es la misma operación que en la página: cada
modo conserva sus valores, así que ir y volver no pierde ninguno. «Mismo para todas» usa el riesgo de la cuenta 1.
Un riesgo común escrito sin pulsar «Listo» se descarta al cambiar. Con una sola cuenta, y en el panel de una
fila, no aparece.

Se descartaron un botón propio en la cabecera, que no entra a 320 px junto a «7 de 8 activas» y cambiaría todos
los lotes sin enseñar antes los riesgos, y un enlace solo para volver, que dejaría la ida escondida en las filas.

El selector ocupa el lugar del rótulo «riesgo $» de la lista; los importes ya llevan su símbolo. Son dos botones y
no opciones de radio, porque con radios una flecha del teclado ya cambiaría de ventana. Esto reemplaza lo dicho en
D.24.9 (punto 7) y en RFC-022 D.22.8 sobre cambiar el modo solo en la página.

### D.24.14 — Cambiar entre % y $ desde la mini

*Pedido del owner (2027-01-01), al probar D.24.13 en el celular.* La mini mostraba la unidad de cada riesgo, pero
solo la página podía cambiarla: a una cuenta en % no se le podían poner $100.

El «%» o «$» del final del campo es ahora el botón que cambia al otro, en los tres lugares donde la mini edita un
riesgo: la lista por cuenta, el panel de abajo (el común o el de una fila) y el campo de una sola cuenta. Es la
propuesta del owner. El par `%`/`$` de la página no entra: le quitaría al número el sitio para «1000.00».

La regla es la de RFC-023 D.23.2: cada unidad guarda su propio texto y nada se convierte. Si la otra unidad nunca se
escribió, el campo queda vacío y recibe el foco, que en el celular abre el teclado. En la lista el cambio se guarda
en el acto, igual que lo que se escribe; en el panel de abajo, con «Listo». En el celular el botón mide 44 px de alto
y 44 px de ancho (36 px en pantallas de 320 px).

**El teclado del celular tapaba lo que se escribía.** Ya pasaba desde D.24.9: el panel de abajo quedaba entero detrás
del teclado, y en la lista, las últimas cuentas. Mientras se edita un riesgo, la mini mide ahora justo el área que el
teclado deja a la vista: el panel se apoya en él y la lista se desplaza hasta la cuenta que se escribe.

## 4. Barrido de decisiones congeladas

| Decisión | Qué dice hoy | Con RFC-024 |
| :--- | :--- | :--- |
| RFC-022 D.22.4 | Respuesta sin encabezados; editor como lista con encabezado decorativo; pie «N cuentas» | Enmendada por D.24.4 y D.24.5; en el celular, el editor es una ventana (D.24.12) |
| RFC-022 D.22.7 | Cada fila copia su cifra; la cifra es el botón | Enmendada en la página: la cifra queda fuera del botón «Copiar» (D.24.4), pero un clic en cualquier parte de la fila copia, igual que en la mini (pedido del owner, 2026-12-20). El botón sigue siendo el único control de la fila que copia (D.24.9 agrega los iconos de edición). Payload, atajos y nombres accesibles se mantienen. En la mini, la fila entera sigue siendo el botón, con el icono del riesgo aparte |
| RFC-022 D.22.8 | Mini: nombre · riesgo · lote; tres densidades; sin textos de atajos | Enmendada por D.24.6; densidades y «sin textos de atajos» se mantienen. En la lista compacta, una cuenta con broker ya no muestra su riesgo en dólares. Los ajustes de «Riesgo común» de la mini pasan al panel inferior (D.24.9); los tamaños se siguen cambiando solo en la página. En el celular, el activo se elige también en la mini (D.24.11), y el modo de riesgo en cualquier equipo (D.24.13) |
| RFC-023 D.23.6 | Broker en una línea suelta bajo el selector; respuesta «Broker · símbolo» solo con broker; en la mini, la unidad y el broker se cambian solo en la página | Enmendada por D.24.4 y D.24.5; la unidad se cambia también en la mini (D.24.14), el broker no |
| RFC-023 D.23.7 | `<select>` nativo, sin listbox propio | Se mantiene; `appearance: base-select` es el mismo `<select>` |
| RFC-022 D.22.9, RFC-023 D.23.8 | Fuera de alcance | Sin cambios; tampoco hay conversor de puntos MT5 |

## 5. Fuera de alcance

El cambio global de `--text-muted` y cualquier token nuevo; el rediseño del selector de activo (los mockups lo
incluyen, pero la especificación no lo pide); el kernel.
