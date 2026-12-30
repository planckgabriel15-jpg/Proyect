# Notas de pedido – Grupo HIPER · Abasto · G-TEC (prototipo)

Programa web que reemplaza la nota de pedido en papel, para las tres empresas del grupo: **Abasto Soluciones**
(venta al público y plegados a medida), **HIPER Argentina** (zinguería y perfiles para construcción en seco, venta
mayorista) y **G-TEC** (piezas metalmecánicas a medida y servicios industriales). Cada vendedor entra con su empresa:
ve su logo, su catálogo (con "ver todo el grupo" ve el de las tres) y sus sucursales; la hoja impresa sale con el
encabezado de la empresa que emite y cada renglón va solo a la planta que lo fabrica. Qué vende y fabrica cada una,
con fuentes: [`docs/CATALOGO_GRUPO.md`](docs/CATALOGO_GRUPO.md).

El vendedor:

1. completa el encabezado casi sin escribir (fecha y número salen solos; la factura se pega) y elige **dónde retira el cliente**;
2. elige la pieza de una galería (arriba, **lo último que usó y lo que más usa**; el buscador entiende varias palabras y el vocabulario del mostrador: "extractor 150", "durlock"), con los productos de su empresa (primero los **estándar de la plegadora**: cumbrera D30, media cumbrera D33, limahoya, canaleta Hiper, esquinero americano, babeta y cumbrera articulada T101; después canaletas con sus tapas y boquetas, babetas, cumbreras, limahoya, cenefas, chapa lisa, boquetas, troneras, caños, curvas, codos, ramales, tapas y sombreros circulares o rectangulares), o dibuja una a mano;
3. carga largo, cantidad, medidas y material en **una sola ficha** (el material arranca como el de la pieza anterior; lo que se usa poco está plegado) y ve **al mismo tiempo** el dibujo 2D acotado y la pieza en 3D **con todas sus cotas**; si prefiere, abre el **editor 3D** a pantalla completa (también en el celular) y cambia las medidas tocando las cotas, agrega tramos con "+" o borra la parte que elija;
   los plegados pueden ser **con pendiente**: se cargan las medidas de las dos puntas y el 3D muestra cómo cambia la pieza a lo largo;
   a cualquier plegado se le pueden hacer **cortes** (con pared o aletas alrededor); las canaletas llevan **tapas** (también a medida) y **boquetas** de cualquier tipo, en el fondo o en una tapa, y la chapa queda cortada donde van; si la pieza mide más que la chapa, se arma el **empalme** (2,44 + resto, partes iguales o a mano);
4. obtiene solo el **desarrollo**, la **banda** y el **código** (de la tabla de facturación o, si el producto no está, un código genérico como CL1010N);
5. elige material, calibre, color y cantidad de piezas (la nota muestra además la **cantidad de chapas** = piezas × largo ÷ 2,44 y el **tiempo estándar** de fabricación);
6. emite e imprime (o guarda en PDF) una nota prolija para producción, **con cada dato una sola vez** (el 3D es opcional por nota y por renglón); si falta algo, se marca al lado del campo;
7. para trabajos especiales (tapa cielo, gabinete, replegado…) toca **Dibujar un trabajo especial**: un tablero con formas para empezar (caja, bandeja, tapa, caño, embudo, codo…), líneas, medidas y textos, que se imprime en la nota; los plegados se dibujan y corrigen **arrastrando los puntos del perfil** (**Dibujar un plegado**); si necesita pliegues, cortes y agujeros toca **Diseñar en 3D** (el **taller de chapa**): trabaja sobre la pieza armada o la chapa abierta y la nota sale con las dos vistas y la tabla de corte; lo estándar va sin dibujo, como en el talonario;
8. puede **repetir** una nota anterior (mismo cliente y mismas piezas) y ve en Inicio el **estado de producción** de sus notas.

Además de piezas plegadas y especiales, una nota puede llevar **artículos de reventa**, **piezas metalmecánicas a
medida** (descripción, medidas, material, espesor en mm, procesos y plano) y **servicios** (alcance, horas o
unidades y lugar).

Y en **Producción** (sección 8), el jefe de producción de cada planta (taller de Abasto, HIPER o G-TEC) ve el tablero de estados, agrupa renglones de distintas notas en **lotes** para hacer el setup una sola vez, asigna a los operarios por día y turno, mide la **eficiencia** y la chapa necesaria; cada operario marca sus trabajos como **HECHA** desde el celular.

> **Para probarlo en 10 minutos:** seguí [`GUIA-PRUEBA-10-MIN.md`](GUIA-PRUEBA-10-MIN.md).
> **Lo que falta confirmar con la empresa:** [`PENDIENTES.md`](PENDIENTES.md).
> **Producción por dentro:** [`docs/PRODUCCION.md`](docs/PRODUCCION.md) y [`docs/AGRUPAMIENTO.md`](docs/AGRUPAMIENTO.md).
> **Por qué se cambió cada cosa (con mediciones y fuentes):** [`docs/DIAGNOSTICO.md`](docs/DIAGNOSTICO.md), [`docs/REFERENCIAS.md`](docs/REFERENCIAS.md) y [`docs/CAMBIOS.md`](docs/CAMBIOS.md).

---

## Atajos de teclado

**F1** muestra en cualquier pantalla la lista de atajos disponibles en ese momento. Cada botón tiene su atajo escrito al lado.

| Dónde | Atajo | Qué hace |
|---|---|---|
| Inicio | Alt+N | Nueva nota de pedido |
| Inicio | Alt+K | Ir al buscador de notas |
| Nota | Alt+P | Agregar pieza |
| Nota | Ctrl+S | Guardar borrador |
| Nota | Ctrl+Enter | Emitir nota (la segunda vez confirma: "Emitir e imprimir") |
| Asistente | Ctrl+Enter (o Alt+flecha derecha) | Agregar la pieza a la nota |
| Asistente | Alt+flecha izquierda | Volver a la galería |
| Asistente | Esc | Cerrar el asistente |
| Tabla de tramos | Alt+T / Alt+I / Alt+B | Agregar tramo / insertar antes / borrar tramo |
| Tabla de tramos | Ctrl+Z / Ctrl+Y | Deshacer / rehacer |
| Tabla de tramos | Alt+1 / Alt+2 | Aleta al inicio / aleta al final |
| Tabla de tramos | Alt+3 / Alt+4 | Dobladillo al inicio / dobladillo al final |
| Tabla de tramos | Alt+J / Alt+M | Espejar / dibujar el perfil de cero |
| Canaleta | Alt+Q | Agregar boqueta |
| Plegados | Alt+R | Agregar un corte en la chapa |
| Vista 3D | Alt+0 / Alt+7 / Alt+8 / Alt+9 | Vista inicial / frente / lateral / isométrica |
| Vista 3D | Alt+C | Mostrar u ocultar las cotas |
| Vista 3D | Alt+G | Abrir el editor 3D a pantalla completa (Alt+G o Esc lo cierran) |
| Plegados | Alt+L | Con pendiente sí / no |
| Editor 3D | Supr | Borrar el tramo, la tapa, la boqueta o el corte elegido |
| Editor 3D | Alt+flecha derecha / Alt+flecha izquierda | Elegir el tramo siguiente / anterior |
| Cota en el 3D | Enter / Esc | Confirmar la medida nueva / dejarla como estaba |
| Todas | Enter | Pasar al campo siguiente |

No se usaron Alt+F, Alt+E ni Alt+D porque Chrome y Edge los usan para sus menús.

---

## 1. Cómo abrirlo (paso a paso)

### Qué hace falta

- Una computadora con **Chrome o Edge** (recomendados para imprimir con "Página X de Y").
- **Internet**, para que se vea el 3D (Three.js se baja de internet). Sin internet funciona todo menos el 3D.
- Uno de estos dos programas, solo para "servir" la página:
  - **Node.js** 20 o más nuevo (https://nodejs.org), o
  - **Python 3** (en Linux y Mac suele venir instalado).

> ¿Por qué un "servidor"? El navegador no deja cargar los archivos del programa con doble clic en `index.html`: necesita que se los entregue un servidor, aunque sea uno local en tu misma PC.

### Pasos

1. Abrí una terminal (en Windows: "Símbolo del sistema" o "PowerShell").
2. Entrá a la carpeta del programa:
   ```bash
   cd notas-de-pedido
   ```
3. Arrancá el servidor (elegí **uno**):
   ```bash
   npx serve .                  # con Node.js  → abre en http://localhost:3000
   python3 -m http.server 8000  # con Python   → abre en http://localhost:8000
   ```
4. Abrí en el navegador la dirección que aparece en la terminal.
5. Elegí tu nombre de la lista y tocá **Entrar**.

Para cerrarlo, en la terminal apretá `Ctrl + C`.

### Usarlo desde el celular

Con la PC y el celular en el mismo wifi, en el celular abrí `http://IP-DE-LA-PC:8000`. La IP de la PC se ve con `ipconfig` en Windows o con `ip addr` en Linux. Ojo: el celular guarda **sus propias** notas (ver "Dónde se guardan los datos").

---

## 2. Cómo correr las pruebas automáticas

```bash
cd notas-de-pedido
npm test          # es lo mismo que:  node --test
```

Tiene que terminar con `# fail 0`. Hay 263 pruebas; los **16 casos obligatorios** de la especificación están en `tests/casos-obligatorios.test.js`. Las pruebas no usan el navegador: prueban la lógica (`src/logica/`), el almacenamiento (con un "navegador falso" en memoria) y los dibujos 2D.

---

## 3. Cómo está hecho (para el programador que lo mantenga)

Sin frameworks y sin "paso de compilación": HTML + CSS + JavaScript moderno (módulos ES). Lo que se escribe es lo que corre.

### Las tres capas

| Capa | Carpeta | Qué hace | Regla |
|---|---|---|---|
| Lógica | `src/logica/` | Cálculos puros: desarrollo, banda, código, geometría, cotas, pendiente, cortes, accesorios de canaleta, empalme, corte láser, descripción, validaciones, numeración, chapas, tiempos MTM, agrupamiento, producción, demo | No usa el navegador ni Three.js. Todo se prueba con `node --test` |
| Datos | `src/datos/almacenamiento.js` | **Única puerta** para guardar y leer | Nadie más usa `localStorage`. Todas sus funciones son `async` |
| Interfaz | `src/pantallas/`, `src/vistas2d/`, `src/vistas3d/`, `src/estilos/` | Pantallas, dibujos 2D (SVG) y 3D (Three.js) | Llama a la lógica y al almacenamiento; no calcula reglas de negocio |

### Archivos principales

```
index.html                     página única (las pantallas cambian con #inicio, #nota/…, #imprimir/…)
src/app.js                     arranque y elección de pantalla según la dirección
.
recursos/logo.png              logo oficial de Abasto Soluciones (los de HIPER y G-TEC: ver sección 4)
src/pantallas/
  atajos.js                    atajos de teclado (F1 muestra la lista)
  inicio.js                    ingreso (comercial, jefe de producción u operario) e inicio (lista de notas de la sucursal)
  nota.js                      nota de pedido: encabezado, renglones, autoguardado, emisión
  asistente.js                 "Agregar pieza" en 3 pasos (galería → medidas y dibujo → material)
  pizarraPerfil.js             el plegado editado sobre el dibujo 2D (reglas en logica/pizarra.js)
  croquis.js                   tablero para dibujar trabajos especiales (reglas en logica/tablero.js)
  taller.js                    taller de chapa: diseño en 3D y 2D (cuentas en logica/taller.js, dibujos en vistas2d/tallerSvg.js y vistas3d/taller3d.js)
  editorTramos.js              tabla de tramos (Enter, deshacer/rehacer, atajos, corte láser, columnas de la punta final)
  editor3d.js                  editor 3D a pantalla completa: herramientas, propiedades de la parte elegida, resumen
  panelesPieza.js              paneles de tapas (también a medida), boquetas, cortes y empalme (paso 2 y editor 3D)
  impresion.js                 hoja A4 para imprimir o guardar en PDF
  produccion.js                centro de producción (pestañas según el rol)
  produccionTablero.js, produccionLotes.js, produccionAsignacion.js, produccionOperarios.js,
  produccionIndicadores.js (material, KPIs, incidencias), produccionParametros.js, produccionDemo.js
  contextoProduccion.js        junta notas, registros, lotes y tiempos para esas pestañas
  operario.js                  trabajos del día del operario (HECHA, iniciar, pausar)
  hojaRuta.js                  hoja de ruta imprimible por operario o lote
  stock.js, panelStock.js      stock de cortes láser, chapas y recortes; aviso del depósito dentro de la nota
  hojaCorte.js                 hoja de corte de una nota y pedido al láser, imprimibles
  configuracion.js             sucursales, último número, importar códigos, copias de seguridad
  util.js, estado.js           herramientas chicas y datos compartidos
src/vistas2d/
  perfilSvg.js                 dibujo 2D acotado del perfil (referencia oficial para fabricar)
  corteLaserSvg.js             vista de frente de la cara con corte láser
  especialSvg.js               esquemas acotados de boquetas, caños, codos, sombreros…
  plantaCanaletaSvg.js         vista desde arriba de la canaleta con tapas y boquetas acotadas
  pendienteSvg.js              vista de costado de un plegado con pendiente (alturas exageradas)
  carasSvg.js                  cara con sus cortes acotados y tapa a medida dentro del perfil de la canaleta
  croquisSvg.js                dibujo de los trabajos especiales (tarjeta, ficha, hoja impresa)
src/vistas3d/
  cargar3d.js                  carga el 3D solo si hay internet (si no, el programa sigue igual)
  escena.js                    visor 3D (girar, zoom, vistas, resaltar, cotas que se editan en el lugar, foto)
  cotas3d.js                   líneas de cota y textos del 3D (perfil, ángulos, largo, empalme, boquetas, cortes, piezas especiales)
  huecos3d.js                  contorno de los agujeros que se recortan de la chapa
  extrusion.js                 piezas plegadas: cada tramo es una chapa estirada a lo largo (o, con pendiente, de un perfil al otro)
  piezasEspeciales3d.js        caños, boquetas, codos, ramales, sombreros, troneras, tapas
  modelo.js                    junta pieza + tapas y boquetas puestas + regla del largo
  capturas.js                  fotos 3D para tarjetas e impresión (un solo dibujador)
  encuadre.js, materiales3d.js cámara y colores
src/logica/                    (ver tabla de arriba)
datos/*.json                   configuración del negocio (ver sección 4); empresas.json = las tres empresas y sus plantas
herramientas/generar-codigos-ejemplo.js
herramientas/cargar-relevamiento.js    productos relevados de las webs (docs/relevamiento) → datos/catalogo.json y docs/CATALOGO_GRUPO.md
herramientas/medir-flujo.mjs           cuenta clics, campos y tiempo de tres casos de carga (docs/DIAGNOSTICO.md)
docs/CATALOGO_GRUPO.md         qué vende y fabrica cada empresa del grupo, con sus fuentes
docs/DIAGNOSTICO.md, docs/REFERENCIAS.md, docs/CAMBIOS.md  por qué se cambió cada cosa y con qué respaldo
herramientas/importar-modelo-mtm.py    planilla "Modelo MTM Zinguería" → datos/tiempos-mtm.json
docs/PRODUCCION.md, docs/AGRUPAMIENTO.md  cómo funciona producción y por qué se agrupa así
tests/                         pruebas automáticas
docs/ESPECIFICACION.md         la especificación original
```

### Cómo fluye un cálculo

`calcularRenglon(renglon, datos)` (en `src/logica/calculoRenglon.js`) hace todo en orden: **desarrollo** (suma de tramos; con pendiente, el mayor de las dos puntas; o fórmula en piezas especiales) → **banda** (`banda.js`) → **código** (lo **busca** en la tabla, `codigos.js`) → **descripción** (`descripcion.js`) → **errores y avisos** (`validaciones.js`, `corteLaser.js`). El panel de resultados del asistente, las tarjetas de la nota y la impresión usan esa misma función.

---

## 4. Cómo cambiar cosas sin programar (archivos de `datos/`)

| Quiero… | Archivo | Qué tocar |
|---|---|---|
| Cambiar las bandas (D10, D15, D20, D24, D30, D40, D50, D61, D70… D120) | `config.json` | `bandas.lista` |
| Cambiar la medida de la chapa (largo: empalme y cantidad de chapas; ancho) | `config.json` | `largoMaximoChapaCm`, `anchoChapaCm` |
| Cambiar qué productos llevan 3D por defecto | `config.json` | `vista3d.gruposApagadosPorDefecto` |
| Cambiar operarios, máquinas, turnos, plazo por defecto, causas de incidencias, clave del jefe | `produccion.json` (los operarios también desde Producción → Operarios) | `operarios`, `maquinas`, `turnos`, `plazoPorDefectoDiasHabiles`, `causasIncidencia`, `claveJefeProduccion` |
| Cambiar parámetros de tiempos (setup, velocidades, suplementos…) | pantalla **Producción → Parámetros de tiempos** (o `tiempos-mtm.json`) | ver sección 8 |
| Cambiar los mínimos del corte láser (3,6 cm) | `config.json` | `corteLaser.anchoMinimoCaraCm`, `corteLaser.alturaMinimaOndaCm` |
| Cambiar el solape de caños y boquetas | `config.json` | `solapeEngrafeCm` |
| Cambiar el solape entre tramos de un empalme | `config.json` | `empalme.solapeCm` (hoy 0: 2,44 + 0,56 = 3,00) |
| Cambiar lo mínimo de chapa alrededor de un corte | `config.json` | `cortes.margenMinimoCm` |
| Cambiar la pestaña de apoyo de las tapas o la boqueta nueva | `config.json` | `accesoriosCanaleta.pestanaTapaCm`, `accesoriosCanaleta.boquetaPorDefecto` |
| Cambiar la clave de Configuración | `config.json` | `claveConfiguracion` |
| Agregar un color de prepintado | `materiales.json` | copiar una línea de `colores` y cambiar `id`, `nombre` y `hex` |
| Cambiar el código de espesor de un calibre | `materiales.json` | `calibres` → `codigoEspesor` |
| Agregar una pieza a la galería | `catalogo.json` | copiar una plantilla parecida, cambiarle el `id` (único) y las medidas |
| Cambiar la demora del láser, quién lo hace o los días de producción al volver | `config.json` | `laser` (`demoraDiasHabiles`, `plantaId`, `diasDeProduccionDespues`) |
| Pasar de códigos provisorios a los reales | `config.json` y `catalogo.json` | importar la tabla (abajo), cargar el `codigo` de cada producto (hoy `TMP-…`), borrar `codigoProvisorio` y poner `codigosProvisorios: false` |
| Poner la lista real de códigos | pantalla **Configuración → Códigos → Importar** (CSV o JSON), o reemplazar `codigos.json` | columnas `elemento, material, espesor, terminacion, banda, codigo` |
| Agregar un término al glosario ("?") | `glosario.json` | copiar una línea |
| Cambiar la sigla o el teléfono de una sucursal (lo grande de la hoja: JBJ, D.A.…) | `sucursales.json` | `abreviatura`, `telefono` |
| Cambiar el logo de una empresa | `recursos/` y `empresas.json` | copiar el archivo a `recursos/` y escribir su ruta en `logo` de esa empresa (por ejemplo `"recursos/logo-hiper.png"`). Mientras `logo` esté en `null` se muestra el texto de `logoTexto` en un recuadro |
| Poner los nombres reales de los vendedores | `vendedores.json` | cambiar `nombre` (hoy "Vendedor 1", "Vendedor 2"…) |
| Cambiar las opciones del lado de la pintura | `config.json` | `ladosPintura` (afuera, adentro, los dos lados) |
| Poner los colores de una empresa | `empresas.json` | `colorPrincipal`, `colorPrincipalOscuro`, `colorAcento` de esa empresa |
| Cambiar nombre, prefijo (AB, HI, GT) o planta de una empresa | `empresas.json` | `nombre`, `nombreCorto`, `prefijo`, `plantaPorDefecto` |
| Agregar una sucursal a una empresa | `sucursales.json` | copiar una línea, cambiar `id`, `nombre`, `letra` y poner el `empresaId` (`abasto`, `hiper` o `gtec`) |
| Agregar una planta | `empresas.json` y `produccion.json` | una línea en `plantas`; después, sus máquinas y operarios con `"planta": "<id>"` |
| Decir qué empresa vende un producto | `catalogo.json` | `empresas` de la plantilla: `["abasto"]`, `["hiper", "abasto"]`… Vacío (`[]`) = lo venden las tres |
| Stock: familias, recorte mínimo, nivel de servicio, plazos | `stock.json` | Cada dato tiene su explicación al lado |
| Decir dónde se hace un producto | `catalogo.json` | `fabricaEn`: `taller_abasto`, `planta_hiper`, `planta_gtec`, `"tercero"` (otra marca) o `null` (la planta de quien vende). `abastecimiento`: `"stock"` (sale de depósito) o `"a_pedido"` (se fabrica para la nota) |
| Cargar el código de facturación de un producto relevado | `catalogo.json` | agregar `"codigo": "…"` en la plantilla o, si tiene modelos, en cada opción de `variante`. Con código cargado deja de salir "código pendiente" |
| Agregar un modelo a un producto de catálogo | `catalogo.json` | en el parámetro `variante` de la plantilla, copiar una opción (`valor` y `etiqueta` iguales) |
| Agregar un servicio | `catalogo.json` | copiar una plantilla `gt_…` de tipo `servicio` y cambiar `id`, `nombre`, `maquina` y los límites (`maximo` del espesor) |
| Agregar un material o un espesor en mm (piezas metalmecánicas) | `materiales.json` → `industriales` | copiar una línea y volver a correr `node herramientas/cargar-relevamiento.js` |
| Agregar una palabra del mostrador al buscador | `catalogo.json` | `palabrasClave` de la plantilla |
| Volver a cargar lo relevado de las webs | `docs/relevamiento/*.tsv` y `g-tec.json` | editar y correr `node herramientas/cargar-relevamiento.js` (reescribe lo que tiene `"origen": "relevamiento"` y la tabla de `docs/CATALOGO_GRUPO.md`) |
| Cambiar cómo se arma el código genérico | `catalogo.json` y `materiales.json` | `codigoGenerico` de cada producto (siglas y medidas) y `letraCodigoGenerico` de colores y materiales |

> Después de tocar un `.json`, recargá la página. Si algo deja de andar, seguramente quedó una coma de más o de menos: los JSON son muy estrictos.

**Cómo es una plantilla plegada:** `perfil.direccionInicial` es hacia dónde arranca el tramo 1 (`"arriba"`, `"abajo"`, `"izquierda"`, `"derecha"` o grados). Cada tramo tiene `medidaCm`, `anguloPliegue` (ángulo interior: 90 = escuadra), `sentido` (`izquierda` = gira antihorario, `derecha` = horario), `tipo` (`normal`, `dobladillo`, `dobladillo_aplastado` o `pestana_engrafe`) y `corteLaser` (`null` o `{ "tipo": "sinusoidal", "alturaOndaCm": 3.6, "separacionVallesCm": 7.6 }`).

**Canaletas con tapas y boquetas:** las plantillas con `"admiteAccesorios": true` muestran, debajo de la tabla, la tapa izquierda y la derecha (ninguna, soldada o engrampada) y las boquetas (forma redonda, cuadrada o rectangular, medida, largo de la boca y posición desde la punta izquierda). Todo queda en el mismo renglón de la canaleta.

**Código genérico:** `"codigoGenerico": { "siglas": "CL", "medidas": ["tramo1", "largoCm"] }` arma CL + 10 + 10 + letra (N si es prepintada negra). Las medidas pueden ser un parámetro (`diametroCm`), `tramo1`, `largoCm` o `desarrolloPerfil`. Con `siglasPorForma` y `medidasPorForma` cambian según la forma elegida. Primero siempre se busca en la tabla una fila para ese elemento.

**Tipos de renglón.** Hay cinco: pieza **plegada** (`tipoPieza: "plegada"`), pieza **especial** (`"especial"`), **artículo de reventa** (especial con `"sinMaterial": true`), **pieza metalmecánica a medida** (`"metalmecanica"`: descripción, medidas, material, espesor en mm, procesos y plano opcional) y **servicio** (`"servicio"`: alcance, unidad —horas, piezas, metros o trabajo completo— y lugar; la cantidad admite decimales con `"cantidadDecimal": true`). Los artículos, servicios y piezas con plano llevan `"sinDibujo": true`.

**Parámetros de una plantilla:** `tipo` puede ser `numero`, `diametro`, `opciones`, `texto` (texto libre) o `multiple` (varias casillas). Con `"opcional": true` se puede dejar vacío. Un número admite `minimo`, `maximo` (pasarlo es un error: no se puede emitir) y `avisoDesde` (avisa sin frenar). En `textoDescripcion`, lo que va entre corchetes solo aparece si el dato está cargado: `"Placa Estandar[ {presentacion}]"`.

**Cómo es una plantilla especial:** `calculoDesarrollo` es uno de `perimetroRedondo`, `perimetroRectangular`, `perimetroSegunForma`, `mediaCana` o `unidad`; `generador3d` es el nombre del dibujo 3D (ver `GENERADORES` en `piezasEspeciales3d.js`); `parametros` es la lista de medidas que se piden; `textoDescripcion` lleva `{nombreDelParametro}` para armar la descripción, por ejemplo `"codo {anguloGrados}° Ø{diametroCm}"`.

---

## 5. Dónde se guardan los datos (importante en el prototipo)

El prototipo guarda las notas **en el navegador de cada equipo** (localStorage). Eso quiere decir que:

- cada PC o celular tiene **sus propias** notas y su **propia** numeración;
- si se borran los datos del navegador, se pierden las notas: en **Configuración → Datos** se puede bajar una copia de seguridad;
- lo de producción (asignaciones, HECHA, lotes, incidencias, parámetros editados) también queda en el navegador: el jefe y los operarios tienen que usar **el mismo equipo** hasta pasar a Google;
- los datos de demostración (600 notas de las tres empresas) ocupan unos 2,6 MB (el navegador da unos 5 MB): se borran desde Producción → Datos de demostración;
- también se guarda, por vendedor, lo que el programa **recuerda** (último material, piezas recientes y frecuentes, última boqueta); entra en la copia de seguridad;
- al abrir una versión nueva, las notas guardadas se **completan solas una vez** (versión de datos 3: se les agrega la empresa y la planta de cada renglón; número, descripción, código y cantidad no se tocan);
- los borradores se guardan solos cada 5 segundos, y también la pieza que se está cargando. Si se corta la luz o internet, al volver a abrir la nota aparece "Quedó una pieza sin terminar → Recuperarla".

Esto se resuelve en la versión con Google (ver "Próximos pasos").

---

## 6. Problemas comunes

| Problema | Solución |
|---|---|
| La página queda en blanco o dice "No se pudieron cargar los datos" | La abriste con doble clic. Usá el servidor (sección 1) |
| No aparece el 3D | No hay internet, o el navegador bloquea WebGL. El resto funciona igual y el 2D es la referencia oficial |
| No sale "Página X de Y" al imprimir | Imprimí desde Chrome o Edge (Firefox no muestra esos pies de página) |
| La impresión sale con encabezados del navegador (fecha, dirección) | En la ventana de impresión, "Más opciones" → destildá "Encabezados y pies de página" |
| Se cambió la tabla de códigos y una nota vieja muestra otro código | No pasa: al emitir, la nota guarda una "foto" de su descripción y su código |

---

## 7. Próximos pasos (fuera del alcance de este prototipo)

1. **Conexión a Google Apps Script + Sheets + Drive.** Reemplazar el interior de `src/datos/almacenamiento.js` por llamadas a `google.script.run` (cada función ya es `async`, así que las pantallas no cambian). Las notas van a una hoja de Sheets y el PDF a una carpeta de Drive, nombrado con la letra de la sucursal y el número.
2. **Numeración segura entre varios vendedores:** el número se asigna en el servidor con `LockService`, un candado para que dos vendedores que emiten a la vez no saquen el mismo número.
3. **Ingreso con la cuenta de Google** de la empresa, en lugar de elegir el nombre de una lista.
4. **Producción compartida entre equipos:** hoy el tablero, las asignaciones y las HECHAS viven en un solo navegador; con Google quedan en Sheets y cada operario marca desde su celular.
5. **Integración con el sistema de facturación**, para traer la factura y los códigos automáticamente.
6. **Trabajo sin internet con sincronización** posterior.

---

## 8. Producción (jefe de producción y operarios)

**Entrar:** en "¿Quién sos?" se elige el rol. Comercial (vendedor), **jefe de producción** (clave `jefe2026`, en `datos/produccion.json`) u **operario** (elige su nombre). No es seguridad real: es un prototipo.

**Pestañas del jefe** (Producción):

| Pestaña | Para qué |
|---|---|
| Tablero | Estado de cada nota (pendiente, programada, en curso, hecha, demorada), filtros, alertas y orden de la cola (arrastrar o ↑ ↓). "Detalle" muestra los renglones y el historial |
| Lotes (agrupar) | Criterios (perfil, desarrollo, material, producto, largo, pliegues, herramental), pesos, nivel de similitud y restricciones → "Proponer lotes" → aceptar, sacar, mover, dividir o deshacer. Muestra el setup ahorrado en minutos y % |
| Asignación | Carga por operario y día y por máquina (tiempo estándar ÷ capacidad), asignar a mano o automáticamente, reprogramar y hoja de ruta |
| Operarios y eficiencia | Eficiencia (estándar ÷ real) por día, semana o mes, evolución, y la lista de operarios |
| Material | Chapa necesaria para lo pendiente, por material, calibre y color |
| Indicadores | Entregas a tiempo, eficiencia, pendiente, demoradas, ahorro por lotes, incidencias, desvío; bajar a Excel o imprimir |
| Incidencias | Retrabajos, demoras e incidentes con su causa |
| Parámetros de tiempos | Los valores del modelo MTM con unidad, fuente y estado (ver abajo) |
| Datos de demostración | Cargar o borrar 50 notas por local (no tocan las reales) |
| Notas emitidas | La lista de antes, para abrir e imprimir |

El comercial ve el Tablero (para saber cuándo está lista una nota) y las notas emitidas. El **operario** ve sus trabajos del día con el dibujo y marca **HECHA** (la hora se guarda sola); si quiere, usa Iniciar / Pausar / Reanudar para que el tiempo real sea exacto.

**Editar los parámetros de tiempos:** Producción → Parámetros de tiempos. Cada fila tiene el valor, la unidad, el estado (DATO, [SUPUESTO] o [A VALIDAR]) y la fuente; arriba se ve cómo cambia el ejemplo EJ1 de la planilla. "Guardar cambios" los aplica a todos los tiempos; "Volver a los valores del estudio" los descarta. Para traer los valores de la planilla de Google: hoja PARAMETROS_API → Archivo → Descargar → CSV → "Importar CSV de PARAMETROS_API". Para regenerar todo el archivo desde la planilla (también actividades, materiales, pliegues y detalles): `python3 -I herramientas/importar-modelo-mtm.py "Modelo MTM Zinguería.xlsx"`.

**Recalibrar:** los tiempos son estimaciones hasta cronometrar en planta. En Parámetros → "Recalibración con lo real" se ve el desvío de cada nota terminada (semáforo ±5 % / ±10 %) y la eficiencia observada, que se puede cargar como `p_eficiencia`. Orden recomendado (informe MTM, secciones 11 y 13): primero revisar si el método real coincide con el modelado; después cronometrar y cargar los parámetros [A VALIDAR] que más pesan (setup de plegadora y guillotina, ciclo por golpe, umbral de dos operarios, detalles); con 30 notas o más, ajustar por regresión. Conviene usar los tiempos del cronómetro: los de la casilla HECHA sola incluyen esperas.

---

### Stock

Menú **Stock**. Lo carga el jefe de producción; el comercial solo mira.

1. **Primera vez:** Cortes láser → **Importar una planilla (CSV)**, o "Contar / editar" en cada pieza. En **Chapas** y **Recortes** se carga lo que hay hoy. Lo que no se contó dice "Sin contar".
2. **Al emitir una nota** se descuentan solos los cortes láser y las chapas. Primero se usan los recortes de la misma chapa. El botón **Hoja de corte**, en la nota impresa, dice de dónde cortar cada tira y qué recortes guardar con su número.
3. Si el recorte no está: **No está o no sirve** en la hoja de corte, y se arma otro plan.
4. Las **tapas estándar** (americana, Hiper) salen del depósito; las demás aparecen "para fabricar" en la hoja de corte. Si una boqueta de una nota ya existe en el depósito con otro nombre: abrila en Cortes láser y tocá **Es la misma**.
5. **Pedido al láser** dice cada cuánto y cuántas piezas mandar. Al llegar: **Llegó: cargar lo recibido**.

Las cuentas aparecen a partir de 4 semanas de notas (o con la demanda de una planilla). Los porcentajes y plazos se cambian en **Parámetros**.

---

## 9. Fuentes de los datos de ejemplo

Todas las fuentes están en la sección 14 de `docs/ESPECIFICACION.md` y cada plantilla tiene su campo `referencia` en `datos/catalogo.json`. Las principales:

- Nota de pedido real de la empresa: reglas de desarrollo, banda y código, y el ejemplo CG05P60. Ejemplo de código genérico (CL1010N): área comercial.
- Productos que fabrica la empresa: [plegados y cortes](https://abastosoluciones.com.ar/7-plegados-y-cortes), [zinguería para techos](https://abastosoluciones.com.ar/4-zingueria-para-techos), [caños, codos y curvas](https://abastosoluciones.com.ar/6-canos-codos-y-curvas), [sombreros](https://abastosoluciones.com.ar/30-sombreros) y [productos marca Abasto](https://abastosoluciones.com.ar/brand/4-abasto). Se relevaron con un buscador web porque el sitio no se pudo abrir directo desde el entorno de desarrollo.
- Artículos de reventa (ronda 5): [zinguería](https://abastosoluciones.com.ar/3-zingueria), [línea gas](https://abastosoluciones.com.ar/5-linea-gas), [cenefa punta de lis](https://abastosoluciones.com.ar/zingueria/81-cenefa-punta-de-lis-2-mt.html) y [embudo colector moldura](https://abastosoluciones.com.ar/zingueria/84-embudo-colector-moldura.html).
- Tiendas de zinguería en Mercado Libre, con calibres, babetas, cumbreras, canaletas y venturi: [Rapimetal](https://www.mercadolibre.com.ar/tienda/rapimetal), [GEA Zinguería](https://www.mercadolibre.com.ar/pagina/geazingueria), [grampas en pulgadas](https://www.mercadolibre.com.ar/tienda/zingueriagea/clips) y [listado de cenefas](https://listado.mercadolibre.com.ar/cenefa).
- [Tapa de canaleta izquierda (Easy)](https://www.easy.com.ar/tapa-moldura-d-embut-ch-gv-nº30-15-cm-iz/p).
- [Guía Leroy Merlin de canalones](https://biblioteca.org.ar/libros/210136.pdf) y [tabla de chapas de la UNCuyo](https://aulaabierta.ingenieria.uncuyo.edu.ar/mod/resource/view.php?id=6819).
- Documentación de Three.js: [ExtrudeGeometry](https://threejs.org/docs/pages/ExtrudeGeometry.html), [OrbitControls](https://threejs.org/docs/#examples/en/controls/OrbitControls) y [OrthographicCamera](https://threejs.org/docs/#api/en/cameras/OrthographicCamera) (vistas de frente y lateral sin perspectiva).
- Editor 3D y plegados con pendiente (chapa entre dos perfiles): [Autodesk Inventor – Lofted Flange](https://help.autodesk.com/cloudhelp/2026/ENU/Inventor-Help/files/GUID-B6271A15-FD68-4672-9461-C86F8D55DA87.htm), [Inventor – lofted flange de plegadora](https://help.autodesk.com/cloudhelp/2014/ENU/Inventor/files/GUID-85FE3FCA-16B6-4310-B900-925291A73FA1.htm), [Onshape – Sheet Metal Loft](https://cad.onshape.com/help/es/Content/PartStudio/sheet_metal_loft.htm) y [Onshape – Loft (misma cantidad de vértices en los dos perfiles)](https://cad.onshape.com/help/Content/loft.htm?cshid=loft).
- Productos estándar: fotos de la pantalla de la plegadora Delem DA-66T de la empresa (15/04/2026): CUMBRERA D30 CH30, MEDIA CUMBRERA D33, LIMAHOYA CH30, CANALETA HIPER, ESQ AMER CH30, BABETA T101~SINUS y CUM ART T101 PREP MACHO. Pasadas de mm a cm.
- Modelo de tiempos: planilla e informe "Modelo MTM Zinguería" v1.0 (28/10/2026), con sus fuentes (tarjetas MTM-1, MTM-MEK y MTM-SD de MTM ASSOCIATION e.V.; OIT, Kanawaty 1992; fichas Durma HAP 30120 y CORMAK NC SHARK) y el paper de Almeida y Ferreira (FAIM 2009). Agrupamiento: ver las fuentes de `docs/AGRUPAMIENTO.md`.
- Pendientes de canaletas como referencia (no se aplicó ningún mínimo): [Victorian Building Authority – Box Gutters (1:200 a 1:40)](https://www.bpc.vic.gov.au/__data/assets/pdf_file/0009/22005/Plumbing_RP-02_Box-Gutters_CURRENT_01-Aug-2023.pdf) y [BRANZ – Internal gutter design](https://prod.branz.co.nz/documents/3986/BU556-Internal-gutter-design.pdf).
