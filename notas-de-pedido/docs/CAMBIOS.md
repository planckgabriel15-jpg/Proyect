# Cambios: qué se cambió, por qué y cómo se comprobó que producción no pierde nada

Cada cambio dice: **qué cambió**, **qué problema resolvía**, **en qué se apoya** (número de fuente de
[`REFERENCIAS.md`](REFERENCIAS.md), fricción F… o redundancia R… de [`DIAGNOSTICO.md`](DIAGNOSTICO.md)) y
**cómo se verificó** que producción y facturación siguen recibiendo lo mismo.

Regla que se respetó en todos: **nunca se elimina un dato que usa producción** (medidas, ángulos, largo, material,
calibre, color, lado de pintura, cantidad, observaciones, corte láser, tapas y boquetas) **ni facturación**
(descripción, código, cantidad). "Redundante" es solo lo que se dice dos veces en el mismo documento o un dato
calculado que se vuelve a escribir.

---

## Etapa C: grupo de empresas y catálogo unificado

### C1. Empresa como dato: una sola unión vendedor → sucursal → empresa

- **Qué cambió.** Archivo nuevo `datos/empresas.json` (las tres empresas, con logo o texto de reemplazo, colores,
  prefijo y planta; y las plantas). Cada sucursal de `sucursales.json` lleva `empresaId`. La nota guarda
  `empresaId` (la empresa que emite). Lógica nueva y pura en `src/logica/empresas.js`.
- **Problema.** El programa era de una sola empresa: logo y colores fijos en `config.json`, un solo catálogo,
  un solo taller.
- **En qué se apoya.** Pedido explícito (sirve a las tres empresas). El diseño "cada dato una vez": la empresa
  **no se elige**, sale de la sucursal del vendedor (fuentes 3 y 23: valores por defecto y no volver a cargar datos).
- **Producción no pierde nada.** La nota sigue con su sucursal y su número; solo se **agrega** `empresaId`.
  Pruebas: "grupo: tres empresas…" y "numeración por empresa y sucursal…" en `tests/grupo-empresas.test.js`.

### C2. Numeración: correlativa por sucursal (sin cambios) + identificador con prefijo

- **Qué cambió.** El número sigue siendo correlativo por sucursal (regla confirmada 5.1, **no se tocó**). Como cada
  sucursal es de una sola empresa, queda "por empresa y sucursal". Se agrega el identificador completo
  `PREFIJO-LETRA-NÚMERO` (por ejemplo `AB-C-123`), que se usa como nombre del PDF y se ve en las listas.
- **Problema.** Con tres empresas, "nota 12" podía ser de cualquiera.
- **Producción no pierde nada.** Los contadores guardados no cambian de formato (no hizo falta migrarlos).
  La hoja impresa muestra el número igual que antes. Prueba: tres empresas emitiendo intercaladas dan 1, 2 / 1, 2 / 1
  y cinco identificadores distintos.

### C3. Catálogo unificado: 51 plantillas de antes + 178 relevadas = 229

- **Qué cambió.** Se cargó en `datos/catalogo.json` todo lo publicado por las tres empresas (ver
  [`CATALOGO_GRUPO.md`](CATALOGO_GRUPO.md)). Cada plantilla dice quién la vende (`empresas`, vacío = las tres),
  dónde se hace (`fabricaEn`) y si sale de stock o se fabrica (`abastecimiento`). Lo hace una herramienta
  (`herramientas/cargar-relevamiento.js`) a partir de `docs/relevamiento/`, para que se pueda repetir.
- **Problema.** Faltaban los productos de HIPER, la reventa de Abasto y todo G-TEC.
- **En qué se apoya.** Fuentes 29, 30 y 31 (los tres sitios). **No se inventó nada**: nombres y modelos son los
  publicados; sin código de facturación → "código pendiente"; sin medidas publicadas → [A CONFIRMAR]; sin dibujo.
- **Producción no pierde nada.** Las 51 plantillas anteriores conservan id y medidas (la herramienta solo les agrega
  los tres campos nuevos y palabras para el buscador). Pruebas: "catálogo: cada plantilla dice quién la vende…" y
  "productos relevados: llevan su fuente y NO se les inventó código, medida ni dibujo".

### C4. Cada vendedor ve el catálogo de su empresa; "Ver todo el grupo" muestra el resto

- **Qué cambió.** La galería del asistente muestra solo las plantillas de la empresa que emite; un interruptor
  (que queda recordado) muestra las de las tres. Lo que es de otra empresa lleva una etiqueta. Los grupos de
  artículos (sin dibujo) aparecen plegados con la cantidad entre paréntesis y se abren con un toque o al buscar.
  Si la búsqueda no encuentra nada en la empresa pero sí en el grupo, lo dice.
- **Problema.** Con 229 plantillas la galería entera era imposible de recorrer (F4 del diagnóstico: ya con 51
  había 55 controles a la vista).
- **En qué se apoya.** Ley de Hick (fuente 16), divulgación progresiva (fuente 2) y reconocer en vez de recordar
  (fuente 7).
- **Producción no pierde nada.** Es solo qué se muestra: el renglón que se crea es el mismo. Prueba: "catálogo
  filtrado…".

### C5. Buscador: varias palabras, modelos, marca y palabras del mostrador

- **Qué cambió.** Antes buscaba el texto entero dentro de "nombre + palabras clave". Ahora cada palabra se busca
  por separado y en cualquier orden, también dentro de los modelos y la marca ("extractor 150", "durlock").
- **Problema.** El vendedor tenía que saber cómo se llama la plantilla; el cliente pide "algo para la gotera"
  o "un extractor de 150" (pedido de la etapa D: buscador con el vocabulario del mostrador). Las palabras cargadas
  son un punto de partida [SUPUESTO] a validar con los vendedores.
- **Compatibilidad.** Buscar una sola palabra da lo mismo que antes (la prueba "buscador de plantillas" de siempre
  sigue pasando). Prueba nueva: "buscador: varias palabras en cualquier orden…".

### C6. Dos tipos de renglón nuevos: pieza metalmecánica a medida y servicio

- **Qué cambió.** `tipoPieza` admite `metalmecanica` (descripción, medidas, material, espesor en mm, procesos y
  plano opcional) y `servicio` (alcance, unidad y lugar; cantidad con decimales). Los parámetros de una plantilla
  pueden ser de texto libre o de varias casillas. Límites publicados por G-TEC como control: lo que la planta no
  puede hacer **no se deja emitir** (por ejemplo, corte láser de más de 20 mm).
- **Problema.** G-TEC no vende perfiles por tramos: sus trabajos no entraban en ningún tipo.
- **En qué se apoya.** Fuentes 20 a 23 (configuradores de venta y Lantek: pieza = geometría o plano + material +
  espesor + cantidad + procesos) y fuente 29 (límites de G-TEC). Poka-yoke (fuente 17): el error se frena al cargar.
- **Producción no pierde nada.** Los renglones plegados, especiales y artículos se calculan igual (los 16 casos
  obligatorios y las pruebas de siempre pasan sin cambios). Los calibres C30–C20 no se tocaron: los espesores en
  mm son una lista aparte (`materiales.json` → `industriales`). Pruebas: "pieza metalmecánica a medida…",
  "servicio…", "tipos de renglón…".

### C7. Productos sin código de facturación: "código pendiente", nunca un código inventado

- **Qué cambió.** Las plantillas relevadas nacen con `codigoPendiente`. No se busca en la tabla ni se arma un
  código genérico. Cuando administración tenga el código lo escribe en `catalogo.json` (`codigo`), en la plantilla
  o en cada modelo, y el aviso desaparece solo.
- **Problema.** Sin esto, o el renglón no se podía emitir, o tomaba un código de otra cosa.
- **Facturación no pierde nada.** El aviso "Código pendiente: lo completa administración" ya existía y sale en la
  nota y en la hoja. Pruebas: "código cargado en el catálogo…" y la adaptación de la prueba del catálogo (abajo).

### C8. La nota se reparte sola entre plantas

- **Qué cambió.** Cada trabajo de producción lleva `planta`. Regla: lo que se fabrica a pedido va a la planta que
  lo hace (aunque la nota la emita otra empresa del grupo); lo de stock y la reventa de otras marcas lo prepara el
  depósito de la empresa que emite. Si la nota tiene renglones de más de una planta, la pantalla de la nota lo avisa
  y la hoja impresa dice quién hace cada renglón. La máquina del modelo de tiempos se pasa a la equivalente de
  esa planta (`reemplazaA` o mismo tipo en `produccion.json`).
- **Problema.** Un solo taller para todo.
- **Producción no pierde nada.** En una nota de Abasto con productos de Abasto, planta y máquina son las de siempre.
  Prueba decisiva: **las 500 notas de la demo de Abasto y sus registros de producción salen idénticos** a antes
  del cambio (se comparó la huella de las notas y de los registros generados con la versión anterior y con la
  nueva: `90506c94a397` y `44fc3a505689` en las dos). Pruebas: "planta de cada renglón…", "máquina equivalente…",
  "producción: los trabajos llevan planta…".

### C9. Producción por planta

- **Qué cambió.** El jefe elige planta al ingresar (o "todas") y la puede cambiar arriba en Producción. Tablero,
  lotes, asignación, operarios, material e indicadores muestran solo esa planta. El operario ve la suya.
  No se arma un lote con trabajos de dos plantas.
- **Producción no pierde nada.** Mirando "Taller de plegado de Abasto" se ve lo mismo que antes. Al guardar
  operarios de una planta, los de las otras no se tocan.

### C10. Tiempos de lo nuevo

- **Qué cambió.** Servicio vendido por hora: el tiempo es el vendido (1 h = 60 min, sin suplementos ni preparación).
  Servicios por pieza, metro o trabajo completo y piezas metalmecánicas: dos filas nuevas en "Productos sin perfil"
  (15 min + 10 min por unidad, **[SUPUESTO]**, editables en Producción → Parámetros). Artículos de grupos nuevos:
  el tiempo de "artículos" (buscar y preparar).
- **Producción no pierde nada.** Ningún tiempo existente cambió (la prueba del ejemplo EJ1 = 931,196 s y las de
  tiempos pasan sin tocar). Si el jefe había editado la tabla, sus valores mandan y las filas nuevas se suman.

### C11. Logo y encabezado de la empresa que emite

- **Qué cambió.** Menú, pantalla de ingreso y hoja impresa usan el logo de la empresa (la hoja, la de la empresa
  **que emitió la nota**, no la de quien la mira). HIPER y G-TEC todavía no tienen archivo de logo: se muestra su
  nombre en un recuadro, configurable. Se quitó `marca` de `config.json`: logo y colores están una sola vez.
- **Producción no pierde nada.** La hoja de Abasto se ve igual, con el nombre de la empresa al lado del logo.

### C12. Hoja impresa sin recuadro vacío

- **Qué cambió.** Artículos, servicios y piezas con plano no llevan el recuadro "producto de catálogo: sin dibujo".
- **Problema.** Media hoja gastada en un dibujo que no dice nada (R del diagnóstico: información sin contenido).
- **Producción no pierde nada.** Descripción, código, cantidad y avisos siguen; solo se va el recuadro.

### C13. Cantidad de un servicio con su unidad

- **Qué cambió.** "2,5 h", "30 m", "10 u." en vez de "2.5 u.".
- **Facturación no pierde nada.** Es el mismo número; solo se escribe con coma y con la unidad elegida.

### C14. Error que ya estaba: la palabra "null" arriba del tablero

- **Qué cambió.** Cuando no había alertas, el tablero de producción escribía "null". Corregido.

### Migración (versión de datos 3)

`almacenamiento.migrarDatos` corre una sola vez al abrir el programa. **Solo agrega campos**:

| Dato | Antes | Después |
|---|---|---|
| `nota.empresaId` | no existía | la empresa de la sucursal de la nota (las notas viejas son de Abasto) |
| `renglon.fabricaEn`, `renglon.abastecimiento` | no existían | los del catálogo para esa plantilla |
| Sucursales editadas en Configuración | sin `empresaId` | se completa y se suman las de HIPER y G-TEC, sin pisar lo editado |
| Número, cliente, descripción, código, cantidad, foto del cálculo | — | **no se tocan** |

Prueba: "migración (versión 3)…" compara la foto de una nota emitida antes y después (idéntica) y confirma que la
segunda corrida no escribe nada. Aunque no se migre, la empresa y la planta salen bien (se resuelven por la
sucursal y el catálogo).

### Pruebas que ya existían y hubo que adaptar

Todas las demás pasan sin cambios. Estas cuatro medían, justamente, el dato que se pidió cambiar:

| Prueba | Qué afirmaba | Qué afirma ahora | Por qué |
|---|---|---|---|
| "vendedores numerados" (`catalogo-y-especiales`) | 30 vendedores | 36 | Se sumaron 3 de HIPER y 3 de G-TEC |
| "cargar datos base" (`codigos-y-almacenamiento`) | 10 sucursales, 30 vendedores | 12 y 36, y que 10 siguen siendo de Abasto | Se sumaron las sucursales de HIPER y G-TEC |
| "catálogo: ids únicos, grupos existentes…" | `tipoPieza` es `plegada` o `especial` | también `metalmecanica` o `servicio` | Los dos tipos de renglón pedidos |
| "catálogo: cada plantilla da un renglón sin errores y con código" | todas dan un código | las que no tienen código de facturación dan **"código pendiente"** (y ningún código); las "a medida" se prueban aparte porque nacen con datos por completar | No inventar códigos |

La prueba de la demo ("50 notas por local") no se tocó: sigue pidiendo 50 por cada sucursal y ahora son 12.

---

## Etapa D: rediseño para el comercial

Cada idea del pedido se **evaluó**; las que no se justificaban se descartaron y está dicho por qué (al final).

### D1. Asistente de 2 pasos: una sola ficha para medidas, material y cantidad

- **Qué cambió.** Antes: 1) galería, 2) medidas y dibujo, 3) material y cantidad. Ahora: 1) galería y 2) **la pieza**,
  con largo y cantidad arriba, la tabla de medidas, el material y el dibujo 2D en la misma pantalla.
  "Agregar a la nota" está siempre a la vista (Ctrl+Enter).
- **Problema.** F1 y F2 del diagnóstico: el artículo de reventa pasaba por 3 pantallas para elegir un modelo y una
  cantidad; el material estaba escondido en otro paso.
- **En qué se apoya.** Fuente 8 (los asistentes por pasos sirven para tareas que se hacen pocas veces; molestan a
  quien la repite todo el día), fuente 4 (formularios: lo relacionado junto), fuente 9 (aceleradores para el experto).
- **Producción no pierde nada.** El renglón que se guarda tiene exactamente los mismos campos (medidas, ángulos,
  largo, material, calibre, terminación, color, lado de pintura, cantidad, observaciones, accesorios, cortes,
  empalme, pendiente). Las pruebas de cálculo, tiempos y agrupamiento no se tocaron y pasan.
  Una pieza a medio cargar guardada en el viejo "paso 3" se abre en la ficha.

### D2. Lo que se usa poco está plegado, con su resumen a la vista

- **Qué cambió.** Tapas y boquetas, cortes en la chapa y "más opciones" (con pendiente, desarrollo a mano,
  observaciones) son secciones plegadas. El título dice lo que tienen adentro ("Tapas y boquetas: tapa izq. soldada y
  1 boqueta", "Cortes en la chapa: ninguno") y se abren solas si ya tienen algo cargado, con un error adentro o al
  usar su atajo (Alt+Q, Alt+R, Alt+L). El empalme sigue apareciendo solo cuando la pieza supera la chapa.
- **Problema.** F2: 59 controles a la vista en una canaleta sin tocar nada.
- **En qué se apoya.** Divulgación progresiva (fuente 2) y ley de Hick (fuente 16).
- **Producción no pierde nada.** Nada se quitó: está a un toque. El resumen evita que algo cargado quede escondido.

### D3. Tabla de tramos en "vista simple"

- **Qué cambió.** Para una pieza del catálogo la tabla muestra N°, medida y ángulo. Sentido, tipo, láser,
  observación, "arranca hacia", aletas, dobladillos, espejar y dibujar a mano aparecen con "Ver todas las columnas y
  herramientas" (se recuerda la elección del vendedor). Se pasa sola a la tabla completa al **agregar un tramo** y
  arranca completa si la pieza tiene corte láser u observaciones o es una pieza libre (sin tramos).
- **Problema.** F3: 8 columnas siempre visibles para cambiar una medida.
- **Producción no pierde nada.** Las columnas ocultas conservan su valor; el tipo de tramo además está escrito en el
  2D. Nunca se oculta una columna que tenga algo cargado fuera de lo común (láser u observación).
- **Costo reconocido.** Cargar un corte láser pide un toque más (ver la medición del caso 2).

### D4. El material no se vuelve a cargar

- **Qué cambió.** Una pieza nueva arranca con el material, calibre, terminación, color y lado de pintura de la
  **pieza anterior de la misma nota**; si la nota está vacía, con los últimos que usó el vendedor. Un cartel chico lo
  avisa ("Igual que la pieza anterior de esta nota. Si es otro, cambialo acá"). También se recuerda la última
  boqueta (forma y medidas, no la posición).
- **Problema.** F5 y R19/R20: cada pieza arrancaba en galvanizado C25 natural.
- **En qué se apoya.** Fuente 3 (valores por defecto: la mayoría los deja como están, por eso tienen que ser los
  más probables) y fuente 15 (reducir la carga de memoria).
- **Riesgo y cómo se cubre.** Un valor por defecto equivocado se puede pasar por alto (fuente 6, "slips"). Por eso
  el material está **a la vista en la misma ficha**, con el aviso de dónde salió, y figura en la descripción del pie.
  Si el material recordado ya no existe en `materiales.json`, no se usa.
- **Producción no pierde nada.** Son los mismos campos del renglón, con otro valor inicial. Prueba: "preferencias:
  se recuerda el último material…".

### D5. Lo último y lo más usado, arriba de la galería

- **Qué cambió.** Sin texto en el buscador, la galería empieza con "Lo último que usaste" y "Lo que más usás"
  (hasta 6 cada una, por vendedor, solo de lo que puede ver).
- **Problema.** F4: la galería no recordaba nada.
- **En qué se apoya.** Fuente 7 (reconocer es más fácil que recordar) y fuente 9 (aceleradores).
- **Prueba.** "preferencias: recientes… y frecuentes…".

### D6. Cliente con sugerencias

- **Qué cambió.** Al escribir el cliente se ofrecen los de notas anteriores de la empresa (los más recientes
  primero). Se puede escribir uno nuevo igual.
- **Problema.** F6. **En qué se apoya.** Fuente 11 (autocompletar: menos tipeo y menos variantes del mismo nombre).
- **Producción no pierde nada.** El cliente sigue siendo texto libre. Prueba: "clientes conocidos…".

### D7. Repetir una nota

- **Qué cambió.** Botón "Repetir" en la lista de notas y en la hoja: arma una nota **nueva** con el mismo cliente
  y las mismas piezas. No copia número, factura, fecha de entrega ni prioridad (son de cada pedido), ni la foto del
  cálculo (se calcula con los códigos de hoy).
- **Problema.** F11. **Prueba.** "repetir una nota…": la original queda idéntica y la copia tarda y se agrupa igual.

### D8. Lo que falta se marca en su lugar; no se puede emitir lo que no se puede fabricar

- **Qué cambió.** (a) En la ficha, cada problema aparece **al lado del campo** y en una lista corta al pie que
  lleva al campo con un toque. (b) Ya no hay cartel "La pieza tiene problemas… ¿Agregarla igual?": la pieza se
  agrega y queda marcada en la nota con "Falta: … [Corregir]". (c) Al emitir, lo que falta se marca en el encabezado
  y en una lista que lleva a cada renglón. (d) Emitir sigue **bloqueado** mientras haya un error (regla sin cambios),
  incluidos los límites de planta de G-TEC.
- **Problema.** F9: los errores aparecían al final, en un cartel del navegador, lejos del dato.
- **En qué se apoya.** Fuentes 5, 13 y 14 (el mensaje junto al campo, diciendo qué falta y cómo se arregla) y
  fuente 17 (poka-yoke).
- **Producción no pierde nada.** `validarNota` no se tocó; la lista nueva (`faltantesDeNota`) da los mismos
  errores con su lugar. Prueba: "faltantes: dicen DÓNDE se corrige…".

### D9. Hoja impresa: cada dato una sola vez

- **Qué cambió.** El contenido de la hoja lo arma un módulo nuevo y puro (`logica/hojaImpresa.js`), que se prueba
  sin navegador. Tabla de lo que se quitó y dónde quedó cada dato:

| Dato | Antes | Ahora (una vez) | ¿Producción lo sigue viendo? |
|---|---|---|---|
| Desarrollo (R1) | Descripción, "Desarrollo: 60 cm" y "= 60" | Descripción ("D60") | Sí. Si se corrigió a mano, queda el aviso |
| Medidas de tramos (R2) | Cotas del 2D y texto "Tramos: 1 + 20 + 32 + 7" | Cotas del 2D | Sí: el 2D es la referencia oficial |
| Lado de pintura (R3) | Leyenda del 2D, detalle y flecha | **Ficha de material** + flecha en el dibujo | Sí, más visible (recuadro junto al 2D) |
| Material, calibre, color (R4) | Solo abreviados en la descripción | Descripción + **ficha** con el nombre completo y el espesor en mm | Sí, mejor que antes |
| Tapas (R6) | Descripción, fila con código, 2 líneas de detalle y vista desde arriba | Fila con código (factura) + vista desde arriba (fabrica) | Sí. Pestaña especial o tapa a medida: siguen escritas |
| Boquetas (R7) | Descripción, fila con código, detalle largo, vista desde arriba y cara | Fila con código + vista desde arriba (tamaño y posición a lo largo) + cara (posición a través) + nota con la **boca** | Sí: cada cota una vez |
| Cortes (R8) | Descripción, detalle y cara | Cara acotada; nota solo si lleva **pared** | Sí |
| Corte láser | Texto y vista de frente | Vista de frente (onda y valles) | Sí |
| Largo (R9) | Descripción y en cada vista extra | Descripción + una vista | Sí |
| Código pendiente / genérico (R11, R12) | Columna, detalle y aviso | Columna: "PENDIENTE" o "CL1010N (genérico)" | Sí |
| Fecha (R13) | Encabezado y pie | Encabezado; en el pie, la **hora** | Sí |
| Empalme (R15) | Descripción, detalle y aviso | Descripción ("empalme 2,44 + 0,56") | Sí |
| Recuadro "sin dibujo" de un artículo | Media hoja | No se imprime | No lo necesitaba |

- **Se agregó** (no estaba y producción lo usa): **entrega comprometida** y **URGENTE** en el encabezado, si se
  cargaron; y qué planta hace cada renglón cuando la nota se reparte.
- **No se tocó:** la descripción (es la "foto" de lo facturado y una regla confirmada), las columnas Piezas y
  Cantidad (R10: no son el mismo dato; el título ahora dice "Cantidad (chapas)"), los ángulos, las observaciones,
  el vendedor y el 3D opcional.
- **Única superposición que queda**, pedida en el encargo: material, calibre y color figuran abreviados en la
  descripción y completos en la ficha junto al 2D. También la descripción nombra tapas y boquetas que después tienen
  su fila con código: es la regla confirmada de la descripción; anotado en `PENDIENTES.md` (punto 119).
- **Cómo se verificó.** Prueba "hoja impresa: ningún dato aparece dos veces": arma la hoja del caso 1 con sus
  dibujos, cuenta cuántas veces aparece cada dato en la zona de fabricación (una) y comprueba que **los 18 datos
  que antes se imprimían siguen estando**. Otras dos pruebas cubren código pendiente, genérico, empalme, cortes con
  pared, láser, observaciones, tapa a medida y que una nota emitida sigue mostrando su foto aunque cambie la tabla
  de códigos. Se imprimió a PDF en A4 y se revisó en blanco y negro (todo es texto y línea negra; el color no lleva
  información).

### D10. Resultado en una línea, con "ver cálculo"

- **Qué cambió.** Al pie de la ficha: la descripción y el código. Desarrollo, fórmula, banda, códigos de tapas y
  boquetas y avisos están en "ver cálculo". En la tarjeta del renglón: descripción, código y cantidad; el tiempo
  estándar y el consumo físico de chapa pasaron a "ver cálculo" (y siguen en Producción).
- **Problema.** F7, R16, R17 y R18. **Producción no pierde nada:** los cálculos son los mismos; solo cambia dónde se ven.

### D11. Cantidad editable en la tarjeta y botones en vez de listas cortas

- **Qué cambió.** La cantidad se cambia en la tarjeta del renglón sin abrir la pieza. Terminación, lado de pintura y
  tipo de tapa son botones (2 o 3 opciones a la vista) en lugar de listas desplegables.
- **En qué se apoya.** Fuente 12 (las listas desplegables son el último recurso con pocas opciones).

### D12. Emitir: confirmación en la página y la impresión se abre sola

- **Qué cambió.** "Emitir nota" muestra, en la misma pantalla, "Vas a emitir la nota Nº 124 de Colón. Después no
  se puede modificar", con los avisos y el botón "Emitir e imprimir" (Ctrl+Enter dos veces). Al emitir, la hoja se
  abre con la ventana de impresión ya abierta.
- **Se evaluó quitar la confirmación** (F8) y se **mantuvo**: emitir asigna el número correlativo y no se deshace
  (fuente 15: las acciones irreversibles se confirman). Lo que se quitó es el cartel del navegador, que no decía el
  número ni dejaba ver la nota, y el clic de "Imprimir".

### D13. El comercial ve el estado de sus notas

- **Qué cambió.** La lista de Inicio muestra el estado de producción de cada nota emitida (pendiente, programada,
  en curso, hecha, demorada). En Producción, el comercial ve "Estado de mis notas" (solo las suyas; puede tildar
  "ver también las de otros vendedores") y "Notas emitidas". El jefe y el operario no cambian.
- **Problema.** F10: con la demo, el comercial veía un tablero de 500 notas de todas las sucursales.

### D14. El 3D se carga cuando se pide

- **Qué cambió.** El 3D del asistente se baja al abrir su panel (abierto por defecto en pantallas anchas, cerrado en
  el celular; se recuerda) o el editor 3D. Un artículo o un servicio nunca lo cargan. El 3D sigue siendo opcional por
  nota y por renglón, como antes.
- **Producción no pierde nada.** El 2D acotado es la referencia oficial y está siempre.

### Ideas evaluadas y descartadas (o achicadas)

| Idea | Decisión | Por qué |
|---|---|---|
| Edición de todo en la tarjeta del renglón, sin asistente | **Solo la cantidad** | Medidas y tramos necesitan el dibujo al lado para no equivocarse; en la tarjeta no hay lugar |
| Quitar la confirmación de emitir | **Se mantiene**, en la página | Emitir no se deshace |
| Agregar un artículo directo desde la galería, sin ficha | **Descartado por ahora** | Casi todos tienen modelo o medida para elegir; saltear la ficha haría cargar un modelo equivocado |
| Abrir "Tapas y boquetas" siempre en las canaletas | **Descartado** | Vuelve a los 59 controles; un toque lo abre y el resumen dice qué tiene |
| Quitar la columna "Piezas" | **Descartado** | No es el mismo dato que "Cantidad (chapas)" (R10) |
| Sacar tapas y boquetas de la descripción | **No se hace sin la empresa** | La descripción es una regla confirmada y la foto de lo facturado |
| Guardar el archivo del plano | **Solo el nombre o enlace** | El navegador da unos 5 MB para todo |

---

## Etapa E: mediciones antes y después

Mismos tres casos y mismos datos que en el diagnóstico, con la misma herramienta
(`node herramientas/medir-flujo.mjs despues`) y el mismo modelo de tiempo (KLM, fuente 18;
"orientarse en una pantalla nueva" = 1,5 s es [SUPUESTO]). Vendedor que entra por primera vez, sin nada recordado.
**Son estimaciones de modelo, no cronometraje con vendedores**: sirven para comparar, no como tiempo real.

| Caso | | Clics | Listas | Campos | Teclas | Decisiones | Pantallas | Tiempo estimado |
|---|---|---|---|---|---|---|---|---|
| 1. Canaleta con tapas y boqueta | antes | 11 | 5 | 5 | 36 | 8 | 9 | 90 s |
| | después | 13 | 2 | 5 | 36 | 8 | 7 | **80 s (−11 %)** |
| 2. Babeta a medida con corte láser | antes | 10 | 3 | 7 | 43 | 6 | 9 | 88 s |
| | después | 10 | 2 | 7 | 43 | 6 | 7 | **81 s (−8 %)** |
| 3. Artículo de reventa sin dibujo | antes | 9 | 2 | 4 | 39 | 4 | 9 | 70 s |
| | después | 7 | 2 | 4 | 39 | 4 | 7 | **62 s (−11 %)** |

Lectura honesta: la **primera** vez la mejora es chica (8 a 11 %): salen dos pantallas, el clic de imprimir y varias
listas, pero se suma un toque para abrir "Tapas y boquetas" (caso 1) y otro para ver la columna del láser (caso 2).
La mejora grande está en lo que el programa **ahora recuerda**, que antes no existía:

| Situación (caso 1) | Clics | Listas | Campos | Teclas | Pantallas | Tiempo estimado |
|---|---|---|---|---|---|---|
| Segunda nota del día: pieza en "lo último que usaste", material y boqueta recordados, cliente sugerido | 11 | 0 | 3 | 20 | 6 | **54 s** |
| "Repetir" la nota de la vez pasada (solo se carga la factura nueva) | 3 | 0 | 1 | 15 | 3 | **20 s** |

(Estas dos no incluyen elegir el vendedor al entrar, unos 8 s que se hacen una vez por día; "antes" esa misma
segunda nota costaba los 90 s completos menos esos 8.)

**Controles a la vista** (campos, listas, casillas y botones; mismo método de conteo):

| Pantalla | Antes | Después |
|---|---|---|
| Galería | 55 (51 plantillas, todas) | 43 (de 219 plantillas de Abasto se ven 40; el resto, en 8 grupos plegados o por el buscador) |
| Canaleta sin tocar nada | 59 (medidas) + 37 (material) en dos pantallas | **38 en una sola** |
| Canaleta con 2 tapas, boqueta y prepintada | 74 + 37 | 68 en una sola |
| Artículo de reventa | 2 pantallas | **12 en una** |

**Pruebas automáticas:** 137 al empezar → **166** (29 nuevas). Los 16 casos obligatorios de la especificación pasan
sin cambios. Pruebas nuevas pedidas: empresa y numeración, catálogo filtrado, tipos de renglón, migración y "ningún
dato aparece dos veces en la hoja impresa" (`tests/grupo-empresas.test.js` y `tests/rediseno-comercial.test.js`).

**Revisado a mano en el navegador** (Chromium automático, sin errores de consola): los tres roles; nota con
canaleta + artículo de HIPER + servicio de G-TEC; hoja impresa a PDF en A4; celular de 360 px de ancho (sin
desplazamiento horizontal); F1; producción con la demo de 600 notas en las tres plantas (tablero, lotes,
asignación automática, operarios, material, indicadores, vista del operario y hoja de ruta).

---

## Uso rudo: probar el programa como un vendedor que intenta romperlo (14/11/2026)

Se usó el programa en el navegador (Chromium automático) haciendo lo que no se debe: textos con código HTML,
números absurdos, letras donde van números, doble clic, dos pestañas con la misma nota, direcciones inventadas,
celular. Lo que **ya estaba bien** y no se tocó: el código HTML que se escribe en cliente, factura, observaciones o
alcance de un servicio se muestra como texto y **nunca se ejecuta**; el doble clic en "Emitir e imprimir" emite una
sola vez; una nota emitida no se puede abrir para editar; las direcciones inventadas muestran "No se encontró la
nota"; ángulos fuera de 1° a 179°, medidas 0 o negativas y boquetas fuera de la canaleta ya se frenaban.

Lo que **estaba mal** y se corrigió (cada uno con su prueba en `tests/pruebas-de-uso-rudo.test.js`):

| # | Qué hizo el "vendedor" | Qué pasaba | Ahora |
|---|---|---|---|
| U1 | Emitir con un renglón incompleto | Se abría solo el asistente "Agregar pieza", tapando la nota | Se muestra qué falta; el renglón se abre solo si se toca el enlace |
| U2 | Largo 99999 m | Se aceptaba y la descripción se llenaba con 40.000 "2,44 +" | Error "El largo es muy grande (máximo 30 m por pieza)" |
| U3 | Largo 0,001 m | Se aceptaba ("0,00 mts canaleta") | Error "El largo es muy chico" |
| U4 | Cantidad 99999999999999999999 | Se aceptaba; agregada a la nota **congelaba la pestaña** (el cálculo de chapa repartía pieza por pieza) | Error arriba de 100.000; aviso "¿sobra un cero?" desde 1.000; el cálculo de chapa no se intenta con valores imposibles |
| U5 | Medida de tramo 0,0001 cm | Se aceptaba | Error "la medida mínima es 0,5 cm" |
| U6 | Cantidad "abc" en la tarjeta | El campo mostraba "NaN" | Queda lo escrito ("abc") marcado como error |
| U7 | La misma nota abierta en dos pestañas; una la emite | La otra repetía "No se pudo guardar" cada 5 s, para siempre, y en otras pantallas | Un solo cartel claro, se deja de guardar y hay un botón para ver la nota emitida |
| U8 | La misma nota editada en dos pestañas sin emitir | La que guardaba última **borraba en silencio** lo de la otra | La segunda no pisa: avisa "se cambió en otra ventana" y ofrece abrir la versión guardada |
| U9 | Confirmar la emisión y después borrar el cliente | Se podía emitir con datos ya no revisados | Cualquier cambio cierra la confirmación y al emitir se vuelve a revisar todo |
| U10 | Misma factura en dos notas; entrega en 2020 | Sin ningún aviso | Aviso en la confirmación (no frena) |
| U11 | Configuración: letra de sucursal vacía o repetida | Se guardaba, y dos sucursales daban el mismo identificador (AB-C-5) | No deja guardar y dice cuál está mal |
| U12 | Escribir a mano `#nota/repetir-<id>` de otra empresa | Copiaba cliente y pedido de otra empresa del grupo | No lo copia y avisa |
| U13 | Cliente o factura de 500 caracteres sin espacios | La hoja impresa medía 7 veces el ancho de la hoja | Se corta dentro de la hoja; los campos tienen tope (120 y 40) |
| U14 | Inicio en el celular | La tabla de notas corría la página de costado (también pasaba antes) | La tabla se desplaza dentro de su recuadro; la página mide 360 px |
| U15 | Pieza libre sin tramos o medida con letras | Error interno del 3D ("NaN") | El 3D no se intenta hasta que la medida sea válida (el 2D y el error se ven igual) |

Los límites nuevos están en `datos/config.json` (`medidaMinimaTramoCm`, `largoMinimoPiezaCm`, `largoMaximoPiezaCm`,
`cantidadMaxima`, `cantidadAvisoDesde`) y se pueden cambiar sin programar. **Producción no pierde nada:** ningún
pedido real queda afuera (la canaleta más larga de la demo mide 4 m y el pedido más grande es de 200 piezas), y las
175 pruebas pasan.

---

## Pedido del 09/12/2026: notas de pedido reales como referencia

El área comercial mandó fotos de notas de pedido reales (JBJ, D.A., MONSE, CIRCU, O) y pidió seis cosas.

| # | Pedido | Qué se hizo | Cómo se verificó |
|---|---|---|---|
| F1 | Logos originales de HIPER y G-TEC | Se bajaron de sus sitios (`hiperargentina.com/img/logo-1694821164.jpg` y `gtecdesarrollosyservicios.com/wp-content/uploads/2024/05/gtec-logo-180px-b.png`, 09/12/2026) a `recursos/`. Los colores del menú salen de cada logo (rojo HIPER; gris y verde G-TEC) | Prueba "logos originales" (los archivos existen); captura del menú de cada empresa |
| F2 | Lo estándar sin dibujo (ni 2D ni 3D); dibujo solo para trabajos específicos | Regla nueva en `logica/dibujo.js`: lleva dibujo un perfil cambiado o dibujado, tapas, boquetas, cortes, corte láser, pendiente, empalme elegido a mano, desarrollo a mano o croquis. Un producto del catálogo tal cual no lleva dibujo, ni en la tarjeta ni en la hoja ni en 3D. En "Más opciones" se puede forzar ("Dibujo en la nota: automático / sí / no") | Pruebas "dibujo: lo estándar no lleva…" y "un pedido de productos estándar sale sin dibujos". **Producción no pierde nada**: lo estándar se identifica por la descripción y el código; la cara pintada se escribe en la hoja ("Pintura: 1 cara, AFUERA") |
| F3 | Todo el catálogo disponible | La galería muestra por defecto **todo el grupo** (233 plantillas); la casilla permite ver solo la propia empresa. Se sumaron productos de las notas reales: **trabajo especial** (desarrollo escrito a mano + croquis), **mano de obra** (código `MO`), **gabinete de gas a medida** y **grampa plana 5x10** (código `GP510`) | Prueba "mano de obra, gabinete de gas y grampa plana" |
| F4 | No se prepinta de los dos lados | Se sacó la opción; un borrador viejo con "los dos lados" marca el error (las notas ya emitidas no cambian) | Prueba "prepintada de los dos lados: ya no se puede" (adaptada: antes pedía que se aceptara) |
| F5 | "Pongo adentro y marca afuera": que se pinte una cara y se pueda cambiar a la otra | Se revisó: 2D y 3D marcan siempre la misma cara (se comprobó con capturas en canaleta, limahoya y babeta). La confusión es de las palabras: el programa llama "afuera" a la cara de afuera del pliegue, y en una limahoya esa es la de **abajo**. Ahora la cara pintada queda **marcada a lo largo de toda la pieza** con una línea gruesa cortada y el botón **"⇄ Pintar la otra cara"** la cambia; se elige mirando el dibujo, no las palabras | Prueba "pintura: una sola cara; la cara pintada queda marcada…" |
| F6 | La nota armada como el talonario | Hoja nueva: sigla de la sucursal en grande (JBJ, D.A., MONSE, O, CIRCU…), teléfono abajo, cuadradito (X si es urgente), "NOTA DE PEDIDO", **Nº con 7 dígitos** (0011506), **fecha en casillas**, Cliente y Factura en una línea, y la tabla **Cantidad · Descripción · Código · Cantidad** con el dibujo debajo de la descripción | Prueba "hoja: sigla de la sucursal, número con ceros…"; PDF A4 revisado |
| F7 | Dibujar trabajos especiales | **Croquis a mano** (lápiz, línea, rectángulo, círculo, cota con su medida y texto; deshacer y borrar), con mouse o dedo, en cualquier renglón. Se guarda con la nota, se ve en la tarjeta y se imprime debajo de la descripción | Prueba "croquis: limpia datos rotos, escapa el texto…"; dibujado con el mouse en el navegador y abierto en un celular de 360 px |

---

## Respuesta del área comercial (09/12/2026)

| # | Qué dijeron | Qué se hizo | Cómo se verificó |
|---|---|---|---|
| G1 | Las bandas son D10, D20, D24, D30, D40, D50, D61, D70 y de 10 en 10 hasta D120 (algunas notas reales tienen errores) | `datos/config.json` → `bandas.lista`; `logica/banda.js` toma la primera banda que contiene al desarrollo. Cambia la regla confirmada 5.3 (constancia en `ESPECIFICACION.md`). La tabla de códigos de ejemplo se regeneró con las 13 bandas (546 filas) | Casos obligatorios 2, 3, 5 y 6 adaptados (D60 → 61 / CG05P61; D20 → 20; D30,1 → 40; D60,5 → 61; también D36,5 → 40, D47 → 50, D104 → 110). **La cantidad de chapas no cambia** (depende del largo, no de la banda) |
| G2 | "Ya te voy a pasar la lista de códigos; por ahora cargá un número" | Cada producto sin código (y cada modelo) tiene un código provisorio fijo `TMP-12345`, distinto para cada uno y que no cambia al volver a correr la herramienta. Nota y hoja avisan en una línea que los códigos son provisorios (`config.json` → `codigosProvisorios`) | Pruebas "códigos provisorios: todos distintos y fijos" y las adaptadas de productos relevados |
| G3 | La hoja de control (ENVIAR A, CONTROLÓ, BULTOS) no va: el talonario impreso es parte del control | No se agregó | — |
| G4 | También existe la banda D15 | `bandas.lista`: D10, **D15**, D20, D24, D30… (D14 → D15). La tabla de códigos de ejemplo se regeneró (588 filas) | Caso obligatorio 3 ampliado (D14 → 15, D15,1 → 20) |
| G5 | Todo plegado que pasa por láser tiene una demora de 5 días: se hace una orden de producción para láser; el láser hace el trabajo y lo manda al local de retiro (si quedó terminado) o a producción (si le falta algo) | `logica/laser.js`: (1) **qué pasa por láser**: plegados con algún tramo con corte láser; (2) **a dónde va después**: al local de retiro de la nota si sale terminado, o a producción si le faltan tapas, boquetas, cortes o uniones de un empalme (el vendedor lo puede cambiar en la ficha); (3) **fecha de entrega**: no antes de emisión + 5 días hábiles (+ 2 días de producción si vuelve, supuesto); si se pide antes, la confirmación lo avisa; (4) **orden de producción para láser** imprimible (`#orden-laser/<nota>`, botón en la hoja): qué cortar con su dibujo, piezas, para cuándo y a dónde mandarlo; (5) **producción**: la orden aparece como trabajo en la planta del láser (G-TEC, a confirmar) y, si vuelve, el trabajo del taller no se programa antes de que llegue | `tests/laser.test.js` (5 pruebas); probado en el navegador con la babeta de la nota D.A. 9667 (13,42 m: vuelve a producción por las uniones) |

---

## Respuesta del área comercial (09/12/2026, segunda parte): frente de la canaleta y 3D de piezas largas

| # | Qué dijeron | Qué se hizo | Cómo se verificó |
|---|---|---|---|
| H1 | "El láser pliega también" | Era lo que el programa ya suponía (vuelve a producción solo si le faltan tapas, boquetas, cortes o uniones): queda **confirmado** en `PENDIENTES.md` (138). No cambia el cálculo | Las 5 pruebas de `tests/laser.test.js` siguen pasando |
| H2 | "Hay que indicar el frente de la canaleta para saber cuál es izquierda y cuál derecha, por si se lleva una sola tapa" | Dato nuevo `frente` en cada canaleta (`logica/frente.js`): de qué lado del dibujo del perfil está el frente. **Izquierda y derecha se dicen mirando la canaleta de frente.** Se marca en: (1) el **perfil 2D** ("FRENTE" con una flecha de ese lado), (2) la **vista desde arriba** (borde del frente grueso, "FRENTE" y la leyenda "Izquierda y derecha: mirando la canaleta de frente"), (3) el **detalle** de la hoja (primera línea), (4) el **3D** ("FRENTE" sobre la cara del frente y "punta izq." / "punta der."). El botón **"⇄ El frente es el otro lado"** (en Tapas y boquetas) lo cambia; **espejar** el perfil también lo pasa al otro lado (es la misma canaleta vista desde la otra punta). Para el 3D, si el frente está a la derecha del dibujo la pieza se arma espejada, así la tapa izquierda queda siempre a la mano izquierda de quien mira el frente. **No cambia nada de lo que se fabrica ni se factura** (código, desarrollo, chapas) | `tests/frente-y-vista-cortada.test.js` (4 pruebas); en el navegador: canaleta de 6 m con una tapa, cambiando el frente de lado (2D, vista desde arriba, 3D y hoja impresa) |
| H3 | "Los 3D de plegados muy largos no se aprecian; poner uno abajo del otro o hacer un corte y mostrar las partes importantes (las tapas)" | Se eligió el **corte** (como en los planos): **vista cortada** (`logica/vistaCortada.js` arma el plan y `vistas3d/vistaCortada3d.js` lo aplica). En un plegado que mide más de 8 veces su perfil se ven solo **las dos puntas (con las tapas)** y lo que hay **alrededor de cada boqueta, corte y unión del empalme**; el largo que no tiene nada se saca y queda un corte angosto con una línea en serrucho y el cartel **"corte ≈ 1,48 m"**. Las cotas siguen diciendo las medidas reales (6,00 m, chapa 1: 2,44 m…). Botón **"Vista cortada"** (Alt+V) en el asistente y en el editor 3D para ver el largo completo. La foto 3D de la hoja impresa también sale cortada. Los carteles del 3D ("FRENTE", "punta izq.", "corte ≈…") se muestran como etiquetas que se leen del mismo tamaño aunque la pieza sea larga. Para no confundir con el frente de la canaleta, los botones de vista se llaman ahora **"Perfil"** (antes "Frente") y **"De frente (largo)"** (antes "Lateral") | 3 pruebas en `tests/frente-y-vista-cortada.test.js` (no corta lo corto; las puntas, boquetas, cortes y uniones quedan a la vista; el orden se conserva); en el navegador: canaleta de 6 m, babeta de 13,42 m con láser (6 chapas), con pendiente y en el editor 3D, sin errores en la consola |
| H4 | "En caso de que tenga tapas y/o boquetas tenés que seleccionar cuál es el frente para que el operario se ubique" | El frente **ya no viene elegido** (se sacaron los lados supuestos del catálogo). Con **tapas o boquetas** el vendedor lo tiene que elegir con dos botones: **"← Frente a la izquierda del dibujo"** o **"Frente a la derecha del dibujo →"** (en Tapas y boquetas, resaltado mientras falte). Sin elegirlo, el error queda al lado de los botones, la tarjeta dice **"Falta: Elegí de qué lado del dibujo está el FRENTE…"** con "Corregir", y la nota **no se emite** (es la regla del programa para cualquier dato que falta: la pieza se agrega igual y se completa antes de emitir). Sin elegir no se dibuja FRENTE (izquierda y derecha todavía no están definidas). Espejar el perfil cambia de lado el frente elegido | Prueba "frente: no viene elegido; con tapas o boquetas hay que elegirlo"; 3 pruebas de tapas y boquetas adaptadas (eligen el frente). En el navegador: canaleta de 6 m con una tapa → la nota no se emite; "Editar", elegir el frente → se emite |
| H5 | "Que no se pueda agregar la pieza sin elegir el frente en caso de que tenga accesorio" | En el asistente, **"Agregar a la nota" (botón, Ctrl+Enter o Alt+→) no agrega** una canaleta con tapas o boquetas sin frente: aparece el aviso "Antes de agregar la pieza elegí de qué lado del dibujo está el FRENTE…", se abre la sección y el foco queda en los botones del frente. Es la **única excepción** a la regla del programa de agregar la pieza aunque falte algo. Sin tapas ni boquetas se agrega como siempre. Si llega a la nota una canaleta sin frente por otro camino (un borrador guardado antes), sigue marcada "Falta" y la nota no se emite | En el navegador: con una tapa y sin frente, Ctrl+Enter y el botón no agregan; eligiendo el frente se agrega; una canaleta sin accesorios se agrega directo |

Pruebas: 196 pasan (189 de antes, 5 adaptadas —el detalle de la canaleta empieza con la línea de izquierda y derecha, y las canaletas con tapas o boquetas eligen el frente— y 7 nuevas).

---

## Pedido del área comercial: programa interactivo y todo lo especial dibujable (28/12/2026)

> "Quiero que hagas el programa lo más interactivo posible para los comerciales. Tené en cuenta que todos los
> trabajos especiales se deben poder dibujar con el programa."

| # | Qué se hizo | Cómo se verificó |
|---|---|---|
| I1 | **El plegado se edita sobre el dibujo 2D** (`logica/pizarra.js`, `pantallas/pizarraPerfil.js`). Arrastrar un punto cambia **un solo tramo**, el resto acompaña sin cambiar de medida; el imán va de a 1 cm, 5 mm o 1 mm y los ángulos de a 15°. Tocar una medida o un ángulo permite escribirlo (Enter pasa al siguiente). "+" agrega un tramo en cada punta; "Dibujar de cero" traza el perfil entero. Reemplaza la ventana "Dibujar a mano" (`dibujoAMano.js`, borrado). Todo pasa por la tabla de tramos: mismo desarrollo, banda, código y deshacer | 8 pruebas; en el navegador con mouse (1366 px) y con el dedo (390 px) |
| I2 | **Tablero para trabajos especiales** (`logica/tablero.js`, `pantallas/croquis.js`): 10 formas para empezar, 11 herramientas (elegir, lápiz, línea, plegado, rectángulo, círculo, curva, línea oculta, medida, flecha, texto), mover, estirar, girar, espejar, duplicar, deshacer. Las formas vienen con las medidas en **"?"**: el programa no inventa ninguna y avisa cuántas faltan. Si se dibuja un plegado, **ofrece** su suma como desarrollo con un botón; nunca lo carga solo | 7 pruebas; caja, embudo, tapa y plegado dibujados, guardados, corregidos e impresos |
| I3 | **Entradas a la vista:** dos tarjetas arriba de la galería ("Dibujar un plegado" y "Dibujar un trabajo especial"); en lo especial el dibujo queda al lado de los datos; en la nota, botón "Dibujar / Corregir dibujo" y la miniatura se toca. Lo **estándar sigue sin dibujo** (F2) | Prueba que recorre **todo el catálogo**: cualquier pieza acepta un dibujo y sale en la hoja; las piezas y servicios a medida tienen su forma de dibujarse a la vista |
| I4 | **Celular:** la ficha entra con el dibujo en la primera pantalla y el dedo dibuja sin deslizar la página | 390 px sin desplazamiento de costado ni errores |
| I5 | Defectos encontrados al revisar: tarjeta de un renglón sin miniatura desarmada; rótulo del dobladillo encima del tramo; cartel "punta der." cortado en la foto 3D; croquis con mucho blanco alrededor en la hoja | Capturas antes y después |

**No cambia** ninguna regla de desarrollo, banda, código ni cantidad. Los croquis guardados antes se ven igual.

**Respaldo del diseño** (consultado el 28/12/2026):

- *Manipulación directa*: actuar sobre el objeto que se ve, con acciones físicas, de a poco y que se pueden deshacer,
  con el efecto a la vista. Nielsen Norman Group, "Direct Manipulation": https://www.nngroup.com/articles/direct-manipulation/ → I1 e I2.
- *Permitir deshacer con facilidad*: Ben Shneiderman, "The Eight Golden Rules of Interface Design" ("Permit easy
  reversal of actions"): https://www.cs.umd.edu/users/ben/goldenrules.html → un arrastre es un solo paso de deshacer.
- *Arrastrar no puede ser la única forma*: W3C, WCAG 2.2, criterio 2.5.7: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
  → en los plegados todo se puede hacer también desde la tabla o tocando una medida y escribiéndola.

Pruebas: 212 pasan (196 de antes y 16 nuevas, `tests/dibujar-sobre-el-programa.test.js`).

### Respuesta del 29/12/2026: "Exigir las medidas"

| # | Qué se hizo | Cómo se verificó |
|---|---|---|
| I6 | Un dibujo con medidas en "?" o en blanco **no se puede agregar a la nota** (`validarCroquis`): "Agregar a la nota" abre el tablero en la primera que falta. Desde la nota, "Corregir dibujo" no guarda hasta completarlas. En la ficha se puede guardar a medias para no perder el dibujo. Un borrador guardado antes queda marcado "Falta" y no se emite. Sin dibujo no se exige nada. Es la segunda excepción a "la pieza se agrega aunque falte algo" (la otra es el frente, H5) | 1 prueba nueva (213 en total) y en el navegador, 1366 px y 390 px |
| I7 | Los avisos flotantes quedaban debajo del tablero, y en el celular tapaban "Guardar": ahora van arriba y dejan tocar lo de abajo | Navegador, 390 px |

---

## Pedido del área comercial: medidas solas, base con pendiente, código editable y local de retiro (29/12/2026)

> "En el dibujo de trabajos especiales que salgan las medidas de las líneas, rectángulos, círculos porque si no hacés
> un dibujo sin medidas. Acordate que hay base estándar de una medida o bases especiales que son como bases estándar
> pero con pendiente, o sea el cogote está inclinado y cortado distinto. El código que se autocomplete solo por ahora
> genéricamente pero que se pueda modificar antes de hacer la nota de pedido completa. El local de origen no importa
> sino el local de retiro por el cliente."

| # | Qué se hizo | Cómo se verificó |
|---|---|---|
| I8 | **Las figuras salen con su medida** a la escala del dibujo (`cotasDeFigura`, `ponerConMedidas` en `logica/tablero.js`): largo de la línea, ancho y alto del rectángulo, **Ø del círculo**, abertura y altura de la curva. Se ven mientras se arrastra, van por fuera del dibujo y acompañan a la figura cuando se corrige. Tocando el número se escribe otro (y ese queda). "Quitar medidas / Poner medidas" para la figura elegida. El lápiz y la línea oculta no se miden. El desarrollo que se ofrece sigue saliendo **solo** del plegado | 4 pruebas nuevas; navegador, 1366 px y 390 px |
| I9 | **Base especial con pendiente** (`base_con_pendiente`): Ø del cogote, pendiente en %, alto del lado corto y chapa. El **lado largo** se calcula: corto + Ø × pendiente. Lleva 2D acotado y 3D. Nace **sin ninguna medida** y no se agrega hasta completarlas. La base estándar sigue siendo la de HIPER ("Bases extractores eólicos"), sin dibujo. En el tablero hay dos formas nuevas: "Base" y "Base con pendiente" | 1 prueba nueva; Ø40, 30 %, corto 15 → largo 27 |
| I10 | **El código se completa solo y se puede cambiar hasta emitir**, en la ficha y en la tarjeta de la nota (también los de tapas y boquetas). Vacío = vuelve el automático. La nota guarda el código escrito y el automático | 3 pruebas nuevas; navegador |
| I11 | **Local de retiro** (`nota.retiroId`): se le pregunta al cliente, **no viene elegido** y sin él la nota no se emite. En la hoja va en grande "Retira en"; al pie, "Tomada en". Es el destino después del láser y el local que muestran producción, hoja de ruta y orden de láser. La sucursal que toma el pedido pasa a las opciones plegadas y sigue definiendo el **número** de la nota. Al repetir una nota se vuelve a preguntar. El local de retiro ve en su Inicio las notas emitidas que se retiran ahí. Las notas de antes se consideran retiradas donde se tomaron | 1 prueba nueva; navegador: tomada en Colón, retira en Donato Álvarez |
| I12 | Defecto encontrado al revisar: en la hoja impresa y en la hoja de ruta los esquemas de piezas por medidas salían **recortados** a la derecha y abajo | Prueba y captura de la hoja |

**Cambio de regla (5.4, código).** Mientras `config.json` → `codigosProvisorios` sea `true`, lo que no está en la tabla
lleva un código provisorio `TMP-…` (a igual pieza, igual código) en lugar de frenar con "Código no encontrado". Con la
lista real cargada y ese valor en `false`, vuelve la regla original. No cambian desarrollo, banda ni cantidad.

Pruebas: 222 pasan (213 de antes, 5 adaptadas —la nota lleva local de retiro, el caso 12 corre con la lista real y la
base con pendiente entra en los recorridos del catálogo— y 9 nuevas, `tests/retiro-codigo-y-medidas.test.js`).

### Respuesta del 29/12/2026: cómo traen la pendiente los clientes

> "Generalmente los clientes traen la altura del muro más alto y la altura del muro más abajo y ahí el operario lo
> saca, sino a veces vienen con el porcentaje o por la elevación por metro horizontal."

| # | Qué se hizo | Cómo se verificó |
|---|---|---|
| I13 | La base con pendiente pregunta **cómo trae la pendiente el cliente**: altura de los dos muros (viene elegida), porcentaje o cuánto sube por metro. Con los muros la saca el programa: (alto − bajo) ÷ distancia horizontal × 100. Las tres maneras dan la misma pieza y el mismo código. El dato original queda en el dibujo impreso para que el operario lo controle. Con los muros pide también la **distancia** entre ellos, porque sin ella no hay forma de calcular la pendiente (`conPendienteResuelta` en `logica/piezasEspeciales.js`) | 1 prueba nueva (223 en total): muros 320 y 260 a 400 → 15 %, lado largo 21; navegador, 1366 px y 390 px |

**Confirmado el 29/12/2026 ("Exigir la distancia"):** con los dos muros, sin la distancia entre ellos la pieza no se agrega a la nota. Ya funcionaba así; no cambió el programa.

## Pedido del 29/12/2026: stock de cortes láser, chapas y recortes, con la demanda

| # | Qué se hizo | Cómo se verificó |
|---|---|---|
| I14 | **Cada nota emitida descuenta sola** los cortes láser (piezas del depósito y tapas y boquetas puestas en las canaletas) y las chapas que abre de verdad (`logica/stock.js`). Una nota no descuenta dos veces; borradores y notas de demostración no descuentan. Lo nunca contado dice "sin contar", no 0 | Pruebas; navegador |
| I15 | **Plan de corte con recortes** (`logica/corteDeChapa.js`): primero usa los recortes de la misma chapa (material, calibre y color), después abre chapas, y guarda con número lo que sobra desde 10 × 30 cm. **Hoja de corte** imprimible, con "No está o no sirve" para armar otro plan | Pruebas (la superficie cierra); 2000 piezas con 300 recortes en 46 ms |
| I16 | **En qué nota sirve cada recorte:** en Stock → Recortes, contra borradores y notas sin empezar; y en la nota, el panel "Depósito" dice qué recorte se puede usar y si alcanza el stock (no frena la venta) | Prueba; navegador |
| I17 | **Demanda, stock de seguridad, cada cuánto y cuánto manda el láser** (`logica/demanda.js`): por semana, con 5 días hábiles de plazo. Con menos de 4 semanas de historia no se calcula. Pedido al láser imprimible, que queda en camino y entra al stock al recibirlo | Prueba con un caso hecho a mano |
| I18 | **Importar la planilla del depósito** (CSV): reconoce las columnas, se corrigen a mano, y se ve todo antes de guardar. "1.200" se lee como mil doscientos cuando toda la columna usa ese formato | Pruebas; navegador |

**No cambia ninguna regla confirmada.** La "Cantidad" que se factura sigue siendo piezas × largo ÷ 2,44; las chapas del
stock son las que se abren de verdad y van aparte. Pruebas: 243 pasan (223 de antes y 20 nuevas, `tests/stock.test.js`).
Recorrido completo en navegador a 1366 y 390 px, sin errores. Supuestos y faltantes: `PENDIENTES.md`, puntos 149 a 159.

### Respuesta del 30/12/2026: "No todas las tapas salen de depósito, solo las estándar como las tapas americanas"

| # | Qué se hizo | Cómo se verificó |
|---|---|---|
| I19 | La tapa puesta en una canaleta descuenta del depósito **solo si es estándar**: su perfil es igual al de la canaleta americana o la Hiper del catálogo (`tapasEstandar` en `datos/stock.json`), y descuenta de ese mismo artículo (izquierda o derecha). Las demás, y las tapas sueltas a medida, figuran **"para fabricar"** en la nota y en la hoja de corte. Corrige lo que I14 daba por supuesto | 1 prueba nueva y 2 adaptadas (245 en total, con una más de ida y vuelta de la planilla); navegador |

## Pedido del 30/12/2026: animaciones, guía para el comercial y taller para diseñar en 2D y 3D

> "Usaste la skill de diseño para que el programa tenga animaciones y sea intuitivo para el comercial. También para
> trabajos muy especiales que pueda tener un entorno para dibujar en 2D o en 3D, donde pueda hacer cortes, dobleces,
> agujeros y todas las herramientas para hacer cualquier tipo de diseño."

**Cómo estaba:** la guía de diseño se había usado para colores, tamaños y foco, pero el programa no tenía ninguna animación.
El 3D solo servía para los plegados de perfil.

| # | Qué se hizo | Cómo se verificó |
|---|---|---|
| I20 | **Taller de chapa** (`logica/taller.js`, `pantallas/taller.js`, `vistas3d/taller3d.js`): se empieza con una chapa, disco, bandeja, L, U, Z, caño, cono o contorno dibujado, y se trabaja tocando la pieza **en el 3D o en la chapa abierta (2D)**. Herramientas: plegar un lado, doblar por una línea, cortar, agujero (redondo, rectangular o ranura, también en filas y columnas), calado libre, esquina (diagonal, redondeada o cuadrada) y muesca. Lo nuevo se ve en naranja antes de aplicarlo. Deshacer y rehacer. "Abrir la chapa" muestra cómo se pliega | 18 pruebas nuevas (263 en total); navegador a 1366 y 390 px con todas las herramientas |
| I21 | **Las medidas son obligatorias:** sin la medida no se aplica. No deja agujeros fuera de la cara o encimados, cortes que dejen un pedazo suelto ni pliegues encimados. Avisa si la pieza no sale de una sola chapa o no entra en 1,22 × 2,44 | Pruebas |
| I22 | **El diseño se imprime** con la pieza armada, la chapa abierta acotada y una **tabla de corte**: cada agujero numerado con su centro, los radios, las puntas de los contornos inclinados y el abanico de los conos | Pruebas; hoja A4 en PDF |
| I23 | La chapa abierta se **ofrece** como desarrollo y largo del renglón: no se carga sola. El desarrollo es la suma de los lados, igual que siempre (sin descontar el radio del pliegue) | Prueba; navegador |
| I24 | **Animaciones** cortas y con motivo: pantalla y ventanas que aparecen, pieza nueva marcada en la nota, paso completado, avisos. Sin ninguna si el sistema pide "reducir movimiento", ni al imprimir | Navegador: 0 animaciones con esa opción. Fuentes: `REFERENCIAS.md`, sección 7 |
| I25 | **Guía de pasos en la nota** (Datos del pedido → Piezas → Emitir e imprimir): dice qué falta y tocándola lleva al lugar | Navegador |

**No cambia ninguna regla confirmada.** El tablero de dibujo a mano sigue igual y se puede usar además del taller. Sin
internet el taller funciona con el 2D y una vista fija de la pieza. Supuestos y límites: `PENDIENTES.md`, puntos 162 a 166.
