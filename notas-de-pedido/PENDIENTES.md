# PENDIENTES – Supuestos a validar con la empresa

Todo lo de esta lista es un **SUPUESTO**: un valor provisorio para poder probar el programa.
Cada uno está en un archivo de `datos/` (se cambia sin tocar código), salvo los que dicen otra cosa.
Cuando la empresa confirme un punto, se corrige el dato y se tacha acá.

## A. Pendientes iniciales (sección 13 de la especificación)

| # | Pregunta | Qué hace hoy el programa | Dónde se cambia |
|---|---|---|---|
| 1 | ¿Tapa y boqueta van en renglón propio o como detalle del renglón de la canaleta? | **Resuelto (16/10):** las puestas en la canaleta van en el mismo renglón; las sueltas son productos aparte (ver 46 y 49) | `src/logica/accesoriosCanaleta.js` |
| 2 | ¿El ángulo por defecto es 90°? ¿Siempre se anota? | 90°. En el dibujo solo se escribe el ángulo si no es 90° | `config.json` → `anguloPorDefecto` |
| 3 | ¿Se marca siempre el lado de la pintura en prepintado? | Sí: es obligatorio en prepintado | `config.json` → `ladoPinturaObligatorio` |
| 4 | ¿Hay otras marcas de tramo además de dobladillo y aplastamiento? | Tipos: normal, dobladillo, dobladillo aplastado, pestaña de engrafe. Se agregó **corte láser** por cara | `src/logica/geometria.js` → `TIPOS_DE_TRAMO` |
| 5 | Un desarrollo de 121 o 122 cm, ¿entra en "chapa completa" o va soldado? | Límite 120: 120,1 cm ya "requiere soldar" | `config.json` → `bandas.limiteChapaCompletaCm` |
| 6 | ¿Cómo cambia el código según el tipo de elemento? Pedir la lista real de códigos | La tabla de ejemplo usa `elemento = "*"` (cualquiera). Si la tabla real trae filas por elemento, esas ganan | `datos/codigos.json` o Configuración → importar |
| 7 | Letra de terminación del galvanizado sin pintar y códigos de cincalum, inoxidable, aluminio y cobre | N = natural; CZ, IN, AL, CU | `materiales.json` |
| 8 | Código de espesor para C28, C24 y C20 | C28 = **036** (para no chocar con C27 = 04), C24 = 06, C20 = 09 | `materiales.json` → `calibres` |
| 9 | Colores de prepintado en stock | negro, rojo teja, gris, blanco, verde | `materiales.json` → `colores` |
| 10 | Medidas reales de las plantillas (americana, galponera, contramuro, limahoya, etc.) | Medidas de ejemplo (ver sección D) | `catalogo.json` |
| 11 | Fórmula de desarrollo de boquetas y caños (solape de engrafe) | Redondo: π·Ø + 1 cm. Rectangular: 2·(a+b) + 1 cm. El vendedor puede corregirlo a mano | `config.json` → `solapeEngrafeCm`; `src/logica/piezasEspeciales.js` |
| 12 | Letra de cada sucursal y último número de talonario de cada una | Letras de ejemplo (C, J, D, O, M, P, F, K, S, X). Último número = 0 | `sucursales.json` o pantalla Configuración |
| 13 | Largo máximo real de las plegadoras de la empresa | 244 cm. Más largo → aviso de empalme | `config.json` → `largoMaximoChapaCm` |

## B. Decisiones tomadas al armar el prototipo (aprobadas en el plan, falta confirmar con la empresa)

| # | Supuesto | Dónde se cambia |
|---|---|---|
| 14 | **Dobladillo en el primer tramo:** el giro de 180° va en la unión con el segundo tramo. En cualquier otro lugar, en la unión con el tramo anterior | `src/logica/geometria.js` → `giroEnTramo` |
| 15 | **Descripción del material sin pintar:** se usa la abreviatura del material ("galv", "cincalum", "inox", "alum", "cobre"). Ej.: "2,44 mts canaleta galv D60 CH 25" | `materiales.json` → `abreviatura` |
| 16 | **Clave de Configuración del prototipo:** `zingueria2026` | `config.json` → `claveConfiguracion` |
| 17 | **Descripción de piezas especiales:** se arma con su texto y medidas, por ejemplo "boqueta redonda Ø10 galv D32,4 CH 25" o "codo 90° Ø10 4 gajos galv CH 25" (sin "D" cuando va por unidad) | `catalogo.json` → `textoDescripcion` |
| 18 | **Código de piezas por unidad** (tapas, curvas, ramales, sombreros, troneras): **reemplazado (16/10)** por el código genérico (ver 44) | `catalogo.json` → `codigoGenerico` |
| 19 | **Valores con los que arranca una pieza nueva:** largo 2,44 m, galvanizado, C25, natural, pintura afuera | `config.json` → `renglonPorDefecto` |
| 20 | **Desarrollo de la canaleta media caña:** π·Ø/2 + dobladillo + pestaña | `src/logica/piezasEspeciales.js` |
| 21 | **Tapa sin vincular:** no se puede emitir, porque producción necesita el perfil de la canaleta | `src/logica/calculoRenglon.js` |

## C. Corte láser (pedido del área comercial durante la Etapa A)

La empresa **no** hace el corte láser: lo manda a hacer afuera y vuelve.

| # | Regla o supuesto | Estado | Dónde se cambia |
|---|---|---|---|
| 22 | La cara (tramo) con corte láser tiene que medir **al menos 3,6 cm**. Si mide menos, sale un **aviso** (no bloquea) | Pedido por la empresa | `config.json` → `corteLaser.anchoMinimoCaraCm` |
| 23 | La **altura de onda** tiene que ser de al menos **3,6 cm**. Si es menor, sale un **aviso** (no bloquea) | Pedido por la empresa. **¿Tiene que ser aviso o error que bloquea?** | `config.json` → `corteLaser.alturaMinimaOndaCm` |
| 24 | Con una onda de 3,6 cm sobre una cara de 3,6 cm, el corte "se come" toda la cara: el programa avisa si la onda es igual o más alta que la cara. **¿El ancho mínimo de 3,6 cm se mide antes o después de la onda?** | SUPUESTO | `src/logica/corteLaser.js` |
| 25 | Valores por defecto de la onda: sinusoidal con altura 3,6 cm y valles cada 7,6 cm; trapezoidal con altura 3,6 cm y valles cada 20 cm. **Pedir las medidas de las chapas que se usan en Córdoba** | SUPUESTO | `config.json` → `corteLaser.valoresPorDefecto` |
| 26 | Forma del trapecio: cresta 30 %, flancos 15 % cada uno y valle 40 % del paso | SUPUESTO | `config.json` → `corteLaser.proporcionesTrapecio` |
| 27 | La descripción agrega "c/ corte láser sinusoidal" para que se vea que hay un trabajo tercerizado | SUPUESTO | `src/logica/descripcion.js` |
| 28 | El corte va en el **borde libre** de la cara. ¿Puede ir en una cara del medio (que no tiene borde libre)? | A confirmar | — |
| 29 | ¿El corte láser cambia el código del producto o se factura aparte? | A confirmar | `datos/codigos.json` |

## D. Catálogo

El 16/10 el catálogo se limitó a los productos que fabrica la empresa (ver puntos 42 y 43). Todas las medidas por defecto con la marca "medidas de ejemplo" las tiene que validar producción. Las cumbreras lisas arrancan con **150°**: hay que poner el ángulo del techo.

## E. Decisiones de pantallas (Etapas B a F)

| # | Supuesto o decisión | Dónde se cambia |
|---|---|---|
| 30 | **Tapa izquierda / derecha:** la izquierda va en la punta donde arranca la canaleta, mirándola de frente desde afuera; la derecha, en la otra punta. ¿Así lo entienden en el taller? | `src/vistas3d/modelo.js` → `montarAccesorios` |
| 31 | **Posición de la boqueta:** ver punto 47 | `accesoriosCanaleta.js` |
| 32 | **Sentido del pliegue:** "izquierda" = gira en sentido antihorario mirando el dibujo; "derecha" = horario | `src/logica/geometria.js` |
| 33 | **Cara de afuera y de adentro** (para la pintura): afuera es el lado convexo del perfil (por fuera de la U). En perfiles en Z, donde no hay un lado claro, se toma el lado izquierdo del recorrido | `geometria.js` → `ladoExteriorDelPerfil` |
| 34 | Se puede **agregar a la nota una pieza con errores**: el programa avisa y no deja **emitir** hasta corregirla | `src/pantallas/asistente.js` |
| 35 | **Prototipo:** cada PC o celular guarda sus propias notas y su propia numeración (localStorage). Para probar la numeración por sucursal hay que usar siempre el mismo equipo. Se resuelve al pasar a Google | `src/datos/almacenamiento.js` |
| 36 | **Ingreso sin contraseña:** se elige el nombre de una lista (prototipo) | `src/pantallas/inicio.js` |
| 37 | Las **formas 3D** de las piezas especiales (codos, ramales, sombreros, embudos) son **aproximadas**: son una ayuda visual. La referencia para fabricar es el esquema 2D con sus medidas | `src/vistas3d/piezasEspeciales3d.js` |
| 38 | Al **emitir**, cada renglón guarda una "foto" de su descripción y su código, para que la nota impresa no cambie si después cambia la tabla de códigos | `src/pantallas/nota.js` |
| 39 | Los **borradores** se guardan solos cada **5 segundos**, también la pieza a medio cargar | `config.json` → `autoguardadoSegundos` |
| 40 | Las **notas emitidas** no se pueden modificar ni borrar. Si hay un error, ¿se anula y se hace otra? (falta definir el procedimiento de anulación) | A definir |

## F. Cambios pedidos el 16/10/2026 (logo, catálogo, códigos, tapas y boquetas)

| # | Supuesto o decisión | Dónde se cambia |
|---|---|---|
| 41 | **Logo y colores de Abasto Soluciones:** **resuelto (ronda 5)**. Se usa el logo que mandó la empresa (`recursos/logo.png`) y los colores se tomaron del logo: azul **#0054a6** (principal), azul oscuro #003d7a y rojo **#fe222c** (acento). Si el manual de marca tiene otros valores exactos, se cambian en un solo lugar | `recursos/logo.png` y `config.json` → `marca` |
| 42 | **Catálogo limitado a lo que la empresa publica que fabrica:** plegados y cortes (babetas, cumbreras, 1/2 cumbrera, limahoya, troneras, boquetas), zinguería para techos (babeta sinusoidal y trapezoidal, cenefa o perimetral), caños, codos y curvas (caño redondo de chapa N°25 o inoxidable 0,5 mm, caño rectangular, curva articulada, ramal 45° y 90°, codo rectangular vertical) y sombreros (no estándar, H, salamandra o canadiense, tipo Spiro). Se agregaron canaleta, tapa suelta y chapa lisa (corte a medida). **Confirmar que no falte ni sobre nada** | `datos/catalogo.json` |
| 43 | ~~Quedaron fuera las cenefas decorativas, artesanías, línea gas y soportes.~~ **Cambiado (ronda 5):** se agregaron todos, ver punto 53 | `datos/catalogo.json` |
| 44 | **Código genérico** para los productos que no están en la tabla de facturación: siglas + medidas importantes + letra. Ejemplos: chapa lisa 10x10 negra → **CL1010N**; curva articulada Ø10 90° galvanizada → CA1090Z; sombrero H rectangular 20x10 → SHR2010Z; tapa suelta de una canaleta D60 negra → TS60N. Si la tabla real trae una fila para ese elemento, manda la tabla. **Confirmar siglas y letras** | `catalogo.json` → `codigoGenerico`; `materiales.json` → `letraCodigoGenerico` |
| 45 | **Letra del código genérico:** en prepintado, la del color (negro N, rojo teja R, gris G, blanco B, verde V). Sin pintar, la del material (galvanizado **Z**, cincalum C, inoxidable I, aluminio A, cobre U) | `materiales.json` |
| 46 | **Tapas y boquetas puestas en la canaleta:** van en el **mismo renglón** de la canaleta. La descripción suma "c/ 2 tapas soldadas y 1 boqueta" y la hoja impresa lleva el detalle y una vista desde arriba con las posiciones. **Resuelto (ronda 5):** además del código de la canaleta se agregan los códigos de la tapa y de la boqueta (ver punto 52) | `src/logica/accesoriosCanaleta.js` |
| 47 | La **posición de la boqueta** se mide desde la punta izquierda de la canaleta hasta el **centro** de la boqueta | `accesoriosCanaleta.js` |
| 48 | **Tapa engrampada y tapa soldada:** en el 3D, la soldada lleva la pestaña hacia adentro y la engrampada la lleva abrazando por afuera (solo para que se vea la diferencia) | `src/vistas3d/modelo.js` |
| 49 | **Tapa suelta y boqueta suelta** son productos aparte. La tapa suelta copia el perfil de una canaleta de la nota o de una plantilla | `catalogo.json` |
| 50 | **Sombreros circulares o rectangulares.** Las formas 3D del sombrero H, el canadiense o salamandra y el tipo Spiro son aproximadas. Marcar "aprobado" en los sombreros a medida **no hace falta** (respuesta de la empresa, ronda 5). El "sombrerete aprobado" de la línea gas está como artículo de catálogo (punto 53) | `catalogo.json`, `piezasEspeciales3d.js` |
| 51 | **Atajos de teclado:** se evitaron Alt+F, Alt+E y Alt+D porque el navegador los usa para sus menús. F1 muestra la lista | `src/pantallas/atajos.js` y cada pantalla |

## F2. Cambios pedidos en la ronda 5 (16/10/2026)

| # | Supuesto o decisión | Dónde se cambia |
|---|---|---|
| 52 | **Códigos extra de la canaleta:** cada tapa y cada boqueta puesta en la canaleta suma su propio código en la nota (aunque la tapa vaya soldada), con el **mismo código que el producto suelto**: tapa → TS + desarrollo + letra (ej. **TS60N**); boqueta → BQ + forma + medidas + letra (ej. **BQR105N**). Cantidad = tapas (o boquetas) × cantidad de canaletas. Si las dos tapas son iguales en código, van en una sola línea ("2 tapas (izq. soldada, der. engrampada)"). En la hoja impresa salen como filas aparte debajo de la canaleta | `src/logica/calculoRenglon.js` → `codigosDeAccesorios` |
| 53 | **Catálogo completo del sitio:** se sumó el grupo **Artículos de catálogo (reventa)** con cenefa punta de lis (CPL), flor de lis (CFL) y piña (CPI), rejillas de ventilación (RV + medida), conducto pasapared (CPP), puerta con marco (PM), cerradura (CRP), puerta y marco de gabinete (PMG), sombrerete aprobado (SAP + Ø), caño enlozado (CE + Ø), balde (BA), palangana (PA), regadera (RE), soportes de canaleta (SPA, SPH, SPM) y de caño rectangular (SPR), embudo colector moldura (ECM), colector recto (COL510) y compriband (CB). **No piden material ni calibre** (se venden hechos); el código no lleva letra. Medidas y modelos tomados de los títulos del sitio: **confirmar** | `datos/catalogo.json` (generador `articulo`) |
| 54 | **Caños y boquetas de cualquier forma:** el caño quedó en un solo producto con forma **redonda, cuadrada o rectangular** (códigos CN, CNC, CNR + medidas + largo + letra; ej. CN10100Z = Ø10 × 1 m galvanizado). La boqueta suelta y la de la canaleta también pueden ser redondas, cuadradas o rectangulares | `catalogo.json` → `cano`, `boqueta_suelta` |
| 55 | **Prepintado de un lado o de los dos:** se puede elegir pintura afuera, adentro o **de los dos lados**. En la descripción se agrega "2 caras" (ej. "2,44 mts babeta 15x15 pp negro 2 caras D30 CH 25"); en el 2D salen las flechas de los dos lados y en el 3D las dos caras van pintadas. **Confirmar cómo lo escribe la empresa** ("2 caras", "doble faz"…) | `config.json` → `ladosPintura`; `src/logica/descripcion.js` |
| 56 | **Vendedores numerados:** se sacaron los nombres de ejemplo; quedan **Vendedor 1 a Vendedor 30** (3 por sucursal). Se cambian por los reales en el archivo | `datos/vendedores.json` |
| 57 | **3D más grande en la nota impresa:** la captura se hace a 760×520 píxeles y ocupa media hoja (hasta 75 mm de alto), al lado del 2D | `src/pantallas/impresion.js`, `src/estilos/impresion.css` |

## F3. Editor 3D y plegados con pendiente (ronda 6, 20/10/2026)

| # | Supuesto o decisión | Dónde se cambia |
|---|---|---|
| 58 | **Cotas en el 3D:** mientras se edita la pieza, el 3D muestra todas las cotas: la medida de cada tramo (del lado de afuera de la pieza, como en un plano), el ángulo de cada pliegue (también los de 90°), el largo, la posición de cada boqueta y el cartel de cada tapa. En las piezas especiales, las medidas principales (Ø, lados, largo, alto, boca, pestaña…) y el resto en una ficha en la esquina. Si dos textos se pisan, se esconde el menos importante y vuelve a aparecer al acercarse con el zoom | `src/vistas3d/cotas3d.js`, `src/logica/cotas.js` |
| 59 | **Editar en el 3D (estilo CAD simplificado):** tocar una cota la convierte en un campo; Enter confirma y Esc cancela (como la edición de cotas de los programas de CAD). Los cambios pasan por la tabla de tramos, así **Deshacer** también deshace lo hecho en el 3D. El 2D sigue siendo la referencia para fabricar | `src/vistas3d/escena.js`, `src/pantallas/asistente.js` |
| 60 | **Editor 3D a pantalla completa** (botón "Editar en 3D", Alt+G): tocar una cara elige el tramo (o la tapa, o la boqueta) y al costado aparecen sus datos; "+" en las puntas libres agrega un tramo de 10 cm a 90° (después se le cambia la medida); "Borrar lo elegido" (Supr) quita esa parte. En el **celular** las herramientas van en una fila que se desliza, el panel de datos va abajo y se pliega, y las cotas y los "+" son más grandes para el dedo | `src/pantallas/editor3d.js` |
| 61 | **Vista inicial "desde la punta":** en las piezas largas (una canaleta de 2,44 m con un perfil de 30 cm) la vista isométrica deja el perfil chiquito y las cotas no se leen; por eso el 3D arranca mirando desde la punta derecha. **Frente y Lateral** ahora son **sin perspectiva** (como un plano) | `src/vistas3d/escena.js`, `encuadre.js` |
| 62 | **Plegado con pendiente** (botón "Con pendiente", Alt+L): la pieza cambia de perfil de la punta izquierda (inicio) a la derecha (final), por ejemplo una canaleta más honda hacia la bajada. Se hizo como el *lofted flange* de Inventor y el *sheet metal loft* de Onshape (chapa entre dos perfiles): **los dos perfiles tienen los mismos tramos, en el mismo orden, con el mismo tipo y sentido**; cambia la medida y el ángulo de cada tramo. Los dos perfiles se dibujan desde el mismo punto de arranque (el borde de arriba queda a nivel y el fondo baja). **Confirmar que así trabaja el taller** | `src/logica/pendiente.js` |
| 63 | **Desarrollo con pendiente = el mayor de las dos puntas** (es el ancho de chapa que hace falta). La banda y el código salen de ese desarrollo. La descripción agrega "con pendiente D60 a D65". **Confirmar cómo se cotiza y cómo se escribe** | `src/logica/calculoRenglon.js`, `descripcion.js` |
| 64 | **Pendiente informada, no exigida:** se muestra cuánto baja el fondo, en mm por metro y como relación (ej. "baja 5 cm en 2,44 m (20,5 mm/m · 1:49)"). Como referencia, la guía de canaletas de la autoridad de plomería de Victoria (Australia) lista pendientes de 1:200 a 1:40, pero **no se agregó ningún mínimo** porque la empresa no lo pidió | `src/logica/pendiente.js` |
| 65 | **Tapas de una canaleta con pendiente:** la tapa derecha lleva el perfil final, así que factura con su propio código (ej. TS60Z a la izquierda y TS65Z a la derecha) | `src/logica/calculoRenglon.js` |
| 66 | Con pendiente, el **corte láser** se dibuja en el 2D pero en el 3D el borde queda recto, y el **dibujo a mano** reemplaza el perfil (la punta final vuelve a ser igual al inicio) | `src/vistas3d/extrusion.js` |

## F4. Ronda 7 (21/10/2026): productos estándar, cortes, boquetas, tapas a medida y empalme

| # | Supuesto o decisión | Dónde se cambia |
|---|---|---|
| 67 | **Productos estándar de la plegadora:** se cargaron los 7 de las fotos de la Delem DA-66T, primeros en la galería: cumbrera D30 CH30 (10+15+125+125+15+10 mm), media cumbrera D33, limahoya CH30, canaleta Hiper, esquinero canaleta americana (ESQ AMER, 30 cm de largo), babeta T101 sinusoidal y cumbrera articulada T101 macho. El desarrollo de cada uno da igual al total de la plegadora. **La plegadora tiene 5 de los 7 en medidas interiores**; el programa pide exteriores, pero con chapa de 0,3 a 0,6 mm la diferencia es de medio milímetro por pliegue, así que se cargaron igual. **Confirmar** y pasar los que falten (la empresa tiene más) | `datos/catalogo.json` (grupo "estandar") |
| 68 | Largo por defecto de los estándar: 2,00 m (CH30), 1,22 m (T101) y 0,30 m (esquinero), como en la plegadora. El calibre no se guarda en la plantilla: el vendedor elige C30 o el que corresponda. La cumbrera articulada T101 en la plegadora es prepintada: hay que elegirlo en el paso 3 | `catalogo.json` → `largoPorDefectoCm` |
| 69 | **La boqueta corta la chapa:** donde va una boqueta en el fondo, el 3D recorta el agujero en la cara (redondo o rectangular, del tamaño de la boca). Con pendiente la chapa no es plana y el agujero no se recorta en el 3D (sí figura en el 2D) | `src/logica/cortes.js`, `src/vistas3d/extrusion.js` |
| 70 | **Tipos de boqueta = los que se venden sueltos:** boqueta (redonda, cuadrada, rectangular), tronera, embudo colector moldura y colector recto. Cada una factura con el código del producto suelto (BQ…, TR…, ECM, COL510). Para el embudo colector y el colector recto se pide la medida del corte en la chapa (a × b) porque son artículos de reventa sin medida en el catálogo. **Confirmar medidas** | `src/logica/accesoriosCanaleta.js` → `TIPOS_BOQUETA` |
| 71 | **Boqueta en la tapa:** se ubica por la altura del centro sobre el fondo y el corrimiento desde el medio; sale hacia afuera por la punta. Se revisa que la boca entre en la tapa (si no, error). La tapa queda agujereada | `accesoriosCanaleta.js` → `centroDeBoquetaEnTapa` |
| 72 | **Tapa a medida:** tiene su propio perfil (por ejemplo, más baja), se dibuja desde el mismo arranque que la canaleta y **se apoya en el fondo**. Se revisa que entre en el perfil de la canaleta (todas sus esquinas y el medio de cada lado). Factura con el código de su propio desarrollo (ej. TS52Z). La pestaña de apoyo se puede cambiar (1,5 cm por defecto) | `accesoriosCanaleta.js` → `ubicarTapa`, `tapaEntra`; `config.json` → `pestanaTapaCm` |
| 73 | **Cortes en las caras:** redondos, cuadrados o rectangulares, en cualquier cara de cualquier plegado (también la chapa lisa). Se ubican por la posición desde la punta izquierda y la distancia al comienzo de la cara (vacío = al medio). Tiene que quedar 0,5 cm de chapa alrededor. **No cambian el desarrollo ni el código**; se escriben en la descripción ("c/ corte Ø10") y en la hoja va el detalle con una vista de la cara acotada. **¿Se cobran aparte?** | `src/logica/cortes.js`; `config.json` → `cortes` |
| 74 | **Pared o aletas alrededor del corte** (cuello): alto en cm, hacia afuera o hacia adentro. Se dibuja como un caño corto del tamaño del corte. **¿Es una pieza aparte soldada o se embute? ¿Cómo se cobra?** | `src/vistas3d/modelo.js` → `montarParedesDeCortes` |
| 75 | **Empalme:** si la pieza mide más que la chapa (2,44 m), se arma con tramos: automático (2,44 + lo que falta), partes iguales (con un tramo más o menos) o a mano (el último se ajusta solo). **Sin solape** entre tramos, como el ejemplo del área comercial (3 m = 2,44 + 0,56). En el 3D se ven las uniones en rojo y cada tramo se puede cambiar tocando su cota. La descripción agrega "empalme 2,44 + 0,56". **Confirmar el solape y cómo se escribe** | `src/logica/empalme.js`; `config.json` → `empalme` |
| 76 | **Más medidas ajustables:** sombreros (alto del caño, luz, ala, alto del techo, faldón, separación y alto de la H), curva articulada y codo rectangular (radio), ramal (largo del caño y del ramal). Son **opcionales**: los renglones guardados antes siguen con las proporciones de siempre | `catalogo.json` (`opcional: true`), `piezasEspeciales3d.js` |

## H. Gestión de producción (28/10/2026): decisiones tomadas sin poder consultar

Se eligió lo más recomendado en cada caso. Detalle en `docs/PRODUCCION.md` y `docs/AGRUPAMIENTO.md`.

| # | Decisión o supuesto | Dónde se cambia |
|---|---|---|
| 77 | **Cantidad = chapas** = piezas × largo ÷ 2,44 con 2 decimales. Los productos sin largo (boquetas sueltas, artículos) siguen en unidades, igual que las tapas y boquetas puestas. Las **notas emitidas antes** también muestran la cantidad de chapas (calculada con su foto, sin cambiar código ni descripción) y la columna Piezas conserva lo de antes. **Confirmar que facturación cobra por esa cantidad** | `logica/chapas.js`; `config.json` → `cantidadDeChapas` |
| 78 | La **estimación física** (tiras enteras sin reutilizar recortes y tiras por ancho de chapa) se muestra pero **no** cambia la nota. ¿Se reutilizan los recortes? **Respondido el 29/12/2026: sí** → el stock lleva los recortes (punto 149 en adelante); esta estimación sigue siendo solo informativa | `chapas.js` → `consumoFisico` |
| 79 | **3D por defecto apagado** en productos estándar y artículos de reventa; prendido en el resto. Se cambia por nota y por renglón | `config.json` → `vista3d` |
| 80 | **Modelo de tiempos** = planilla "Modelo MTM Zinguería" v1.0 tal cual (33 parámetros [A VALIDAR] y 30 [SUPUESTO]): plegadora hidráulica, 2 operarios desde 2,5 m, suplemento 20 %, setups de 60 a 600 s. **Cronometrar** (informe MTM, sección 13) | Producción → Parámetros de tiempos |
| 81 | **Lectura del dibujo** para el modelo: SIMPLE = 90° ± 1°; INVERSO = el pliegue gira al revés que el anterior; dobladillo = cierre 180°; ESTANDAR = producto estándar o perfil del catálogo sin cambios; con pendiente = ESPECIAL; tapa = 1 TAPA; boqueta = 1 corte + 1 soldadura; corte = 1 tijera (+1 soldadura con pared); empalme = 4 remaches + sellado por unión | parámetros `q_…` |
| 82 | **Productos sin perfil** (boquetas sueltas, caños por unidad, tapas, sombreros, artículos): tiempo propio por grupo (ej. sombrero 300 s de setup + 900 s por pieza; artículo 30 s) | Parámetros → "Productos sin perfil" |
| 83 | **Máquinas** (1 guillotina, 2 plegadoras, 1 cilindradora, 3 bancos, depósito) y **10 operarios genéricos** en dos turnos de 450 min, lunes a viernes. **Pasar la lista real** | `datos/produccion.json`; Producción → Operarios |
| 84 | Sin fecha de entrega cargada: emisión + **5 días hábiles**. Alerta "en riesgo" a 1 día hábil | `produccion.json` |
| 85 | **Agrupamiento**: perfil, desarrollo (± 5 mm), material, pliegues y herramental activos; similitud mínima 60 %; ventana de 3 días; urgentes solo con urgentes; hasta 240 min y 15 renglones por lote | Producción → Lotes → "Guardar criterios" |
| 86 | Un renglón se asigna **entero a un operario** (aunque el modelo diga 2 operarios para piezas largas: se avisa en la tarjeta del operario) | `produccionAsignacion.js` |
| 87 | **Roles sin seguridad real**: el jefe entra con la clave `jefe2026`; el operario elige su nombre. Con Google, los roles salen de la cuenta | `produccion.json` → `claveJefeProduccion` |
| 88 | Tiempo real **solo con la casilla HECHA** = desde la HECHA anterior del operario ese día o el inicio del turno (incluye esperas). Se recomienda Iniciar/Terminar | `logica/produccion.js` → `tiempoRealPorCasilla` |
| 89 | **Excel** = CSV con punto y coma y coma decimal (sin librerías); **PDF** = imprimir del navegador | `logica/exportar.js` |
| 90 | **Demo**: 500 notas con semilla fija 20261028, número `D-…`, sin usar los contadores; ritmo simulado por operario de 80 % a 115 % | `logica/demo.js` |
| 91 | La producción vive en el navegador como las notas: jefe y operarios en el mismo equipo hasta pasar a Google | `almacenamiento.js` |

## I. Grupo de empresas y catálogo unificado (13/11/2026): decisiones tomadas sin poder consultar

Se eligió lo más recomendado en cada caso. Detalle y fuentes en `docs/CATALOGO_GRUPO.md`; cambios en `docs/CAMBIOS.md`.
**[SUPUESTO]** = lo decidió el programador. **[A CONFIRMAR]** = dato de la empresa que no se pudo comprobar en fuentes públicas.

| # | Decisión o supuesto | Dónde se cambia |
|---|---|---|
| 92 | **[A CONFIRMAR] Vínculo entre las tres empresas.** Lo comprobado: Abasto vende productos marca Hiper Argentina (95 de 210). No se encontró en fuentes públicas la relación societaria ni el nombre del grupo. **[SUPUESTO]** rótulo "Grupo HIPER · Abasto · G-TEC" | `datos/empresas.json` → `grupo.nombre` |
| 93 | **[SUPUESTO] Prefijos del identificador:** AB, HI y GT. El número sigue correlativo **por sucursal** (regla 5.1 sin cambios); como cada sucursal es de una sola empresa, queda por empresa y sucursal. Identificador completo `AB-C-123`: se usa en producción y como nombre del PDF; la hoja impresa sigue mostrando el número como antes | `empresas.json` → `prefijo`; `logica/empresas.js` → `identificadorDeNota` |
| 94 | **[SUPUESTO] Sucursales de HIPER y G-TEC:** una cada una ("HIPER Av. Japón", letra H; "G-TEC Ferreyra", letra G), con 3 vendedores genéricos cada una. **Pasar sucursales, letras, vendedores y último número de talonario reales** | `sucursales.json`, `vendedores.json`; Configuración → Sucursales |
| 95 | **[SUPUESTO] Logos y colores de HIPER y G-TEC:** no hay archivo de logo, se muestra el nombre en un recuadro (pantalla e impresión) con colores neutros. Para poner el logo: copiar el archivo a `recursos/` y escribir su ruta | `empresas.json` → `logo`, `logoTexto`, `colorPrincipal`… |
| 96 | **[A CONFIRMAR] Razón social:** "Metalquímica Hiper S.A." es como figura en el sitio de HIPER; la de G-TEC ("G-TEC Desarrollos y Servicios S.A.") se vio solo en un listado de comercio exterior. Hoy no se imprimen (solo el nombre comercial) | `empresas.json` → `razonSocial` |
| 97 | **[A CONFIRMAR] Dónde se hacen los plegados a medida de Abasto.** Se supone un "Taller de plegado de Abasto" con las máquinas y operarios que ya estaban. Si los hace la planta de HIPER, alcanza con cambiar `fabricaEn` | `empresas.json` → `plantas`; `catalogo.json` → `fabricaEn` |
| 98 | **[A CONFIRMAR] Curva articulada, codo rectangular, ramal y sombrero H:** en las webs figuran con marca Hiper Argentina, pero el programa ya los trataba como armados en el taller (con su tiempo de banco). **No se cambió.** Si llegan hechos de HIPER: `"abastecimiento": "stock"` y `"fabricaEn": "planta_hiper"` | `herramientas/cargar-relevamiento.js` → `BASE` (y volver a correrla) |
| 99 | **[A CONFIRMAR] Productos marca Abasto sin medidas publicadas** (chapas sinusoidal y trapezoidal, espina perimetral, codo enlozado): se cargaron con un campo de texto "presentación o medida" y sin dónde se fabrican | `catalogo.json` (ids `ab_…`) |
| 100 | **[A CONFIRMAR] Canaletas de HIPER** (Americana, Moldura, Hiper, 1/2 caña, Rectangular): las tiendas publican los accesorios pero no las canaletas. **No se cargaron perfiles nuevos** (no se inventan medidas) | `catalogo.json` |
| 101 | **Códigos de facturación de los 178 productos relevados: no hay.** Salen con "código pendiente" (no se inventan ni se arma un genérico). Cuando estén: `"codigo"` en la plantilla o en cada modelo | `catalogo.json` → `codigo` |
| 102 | **[SUPUESTO] Regla de reparto entre plantas:** lo que se fabrica a pedido va a la planta que lo hace (aunque venda otra empresa del grupo); lo de stock y la reventa de otras marcas lo prepara el depósito de la empresa que emite la nota. **Confirmar** el circuito real entre empresas (¿pedido interno?, ¿quién factura?) | `logica/empresas.js` → `plantaDeRenglon` |
| 103 | **[SUPUESTO] Máquinas y operarios de HIPER y G-TEC:** una "línea de zinguería", una perfiladora y un depósito en HIPER (3 operarios); en G-TEC una máquina por cada servicio publicado (4 operarios). **Las cantidades reales no se publican** | `datos/produccion.json` |
| 104 | **[SUPUESTO] Tiempos de G-TEC:** no hay estudio. Servicio por hora = el tiempo vendido (1 h = 60 min, sin suplementos); servicios por pieza, metro o trabajo completo y piezas metalmecánicas: 15 min de preparación + 10 min por unidad como punto de partida. G-TEC usa Lantek: lo ideal es tomar de ahí los tiempos | Producción → Parámetros de tiempos → "Productos sin perfil" (`metalmecanica`, `servicios`) |
| 105 | **[SUPUESTO] Pieza metalmecánica con varios procesos:** se programa como **un** trabajo en la máquina del primer proceso elegido (no hay ruta por operaciones). Mejora posible: un trabajo por proceso | `logica/tiemposRenglon.js` → `maquinaDelProducto` |
| 106 | **[A CONFIRMAR] Plegado CNC de G-TEC:** el sitio dice "hasta 12,7 mm" en el título y "6,3 mm" en el texto. Hoy: aviso desde 6,3 mm y error pasando 12,7 mm | `docs/relevamiento/g-tec.json` → `limites` (y volver a correr la herramienta) |
| 107 | **[A CONFIRMAR] Materiales y espesores de G-TEC e HIPER:** solo se cargaron los que aparecen publicados (SAE 1010, inoxidable, aluminio, galvanizada, caño estructural; 0,5 a 6,3 mm). La lista completa no está publicada. El campo admite cualquier espesor y "otro" material | `datos/materiales.json` → `industriales` |
| 108 | **[SUPUESTO] Plano adjunto:** se guarda el **nombre o el enlace** del plano (PDF, DXF, Drive), no el archivo: el navegador da unos 5 MB para todo. Al pasar a Google, el archivo va a Drive | `catalogo.json` → parámetro `plano` |
| 109 | **CONFIRMADO (09/12/2026): el corte láser lo hace G-TEC**, con orden de producción para láser (ver punto 138) | `logica/empresas.js`; `corteLaser.js` |
| 110 | **[SUPUESTO] Palabras del mostrador para el buscador** ("durlock", "goteras", "bajada", "caballete"…): hay que validarlas con los vendedores | `herramientas/cargar-relevamiento.js` → `SINONIMOS` |
| 111 | **[SUPUESTO] Cada vendedor ve el catálogo de su empresa** y con "Ver todo el grupo" el de las tres (queda recordado). Un vendedor solo emite notas de las sucursales de su empresa | `logica/empresas.js` → `plantillasVisibles`; pantalla del asistente |
| 112 | **[SUPUESTO] El jefe de producción elige la planta** al ingresar (o "todas") y ve solo sus trabajos, máquinas y operarios. No se arman lotes con trabajos de dos plantas. La clave sigue siendo una sola para todas | Ingreso; Producción → "Planta" |
| 113 | **Demo:** ahora son 600 notas (50 por local: 10 de Abasto, HIPER y G-TEC). Las 500 de Abasto salen **idénticas** a antes; las de HIPER son pedidos mayoristas de catálogo y las de G-TEC piezas y servicios con textos de ejemplo | `logica/demo.js` |
| 114 | Se quitó `marca` de `config.json`: logo y colores ahora están **una sola vez**, en `empresas.json` (la de Abasto conserva los mismos valores) | `datos/empresas.json` |

## J. Rediseño para el comercial (14/11/2026): decisiones tomadas sin poder consultar

Detalle, fuentes y mediciones en `docs/CAMBIOS.md` (etapas D y E) y `docs/DIAGNOSTICO.md`.

| # | Decisión o supuesto | Dónde se cambia |
|---|---|---|
| 115 | **[SUPUESTO] La pieza se carga en una sola ficha** (medidas, material y cantidad juntos), en lugar de 3 pasos. Tapas y boquetas, cortes, pendiente, desarrollo a mano y observaciones quedan plegados con su resumen a la vista. **Validar con vendedores** si algo de lo plegado se usa tanto que conviene dejarlo abierto | `src/pantallas/asistente.js` → `dibujarPaso2`, `plegable` |
| 116 | **[SUPUESTO] Tabla de tramos en vista simple** (N°, medida y ángulo) para las piezas del catálogo; las demás columnas con un botón. Cargar un corte láser pide un toque más | `editorTramos.js` → `vistaSimple` |
| 117 | **[SUPUESTO] Material recordado:** una pieza nueva arranca con el material de la pieza anterior de la nota o, si no hay, el último del vendedor. Se avisa en la ficha. Riesgo: que se pase por alto un material equivocado; por eso está a la vista y en la descripción. Si en la práctica genera errores, se puede apagar | `logica/preferencias.js` → `materialPorDefecto` |
| 118 | **[SUPUESTO] Se puede agregar a la nota una pieza a la que le falta algo** (queda marcada "Falta: … Corregir"). Lo que NO se puede es **emitir** (regla de siempre). Antes preguntaba con un cartel | `asistente.js` → `siguiente`; `nota.js` → `emitir` |
| 119 | **La descripción repite las tapas y boquetas** que además tienen su fila con código ("c/ tapa izq. soldada y 1 boqueta" + "+ tapa izq. soldada… TS60N"). **No se cambió** porque la descripción es una regla confirmada y la foto de lo facturado. **¿Se puede acortar la descripción a "c/ accesorios" o quitarlo?** | `logica/descripcion.js` → `describirAccesorios` |
| 120 | **Hoja impresa:** se quitaron los textos que repetían lo del dibujo (tramos, desarrollo, lado de pintura, tapas, posición de boquetas, corte láser) y se agregó la **ficha de material** junto al 2D, la **entrega** y **URGENTE**. **Confirmar con producción** que la hoja nueva se lee bien en el taller (probarla una semana al lado de la de papel) | `logica/hojaImpresa.js`, `vistas2d/hojaSvg.js` |
| 121 | **[SUPUESTO] "Emitir e imprimir"** abre la ventana de impresión sola. La confirmación de emitir se mantiene (en la página, con el número que va a salir) | `nota.js` → `emitir`; `impresion.js` |
| 122 | **[SUPUESTO] El comercial ve solo el estado de SUS notas** en Producción (puede tildar "las de otros vendedores"). ¿Tiene que ver las de toda su sucursal por defecto? | `contextoProduccion.js` → `soloMias` |
| 123 | **[SUPUESTO] Clientes sugeridos:** todos los de notas anteriores de la empresa (no hay una lista de clientes). Cuando haya conexión con facturación, tomarlos de ahí | `logica/preferencias.js` → `clientesConocidos` |
| 124 | **Las mediciones de tiempo son de modelo (KLM), no cronometradas.** Primera vez: 8 a 11 % menos; segunda nota del día: 54 s contra 90; "Repetir": 20 s. **Cronometrar con 3 o 4 vendedores** antes de dar los números por buenos | `herramientas/medir-flujo.mjs` |
| 125 | **[SUPUESTO] El 3D del asistente arranca abierto en pantallas anchas y cerrado en el celular** (se recuerda lo que elija el vendedor) | `asistente.js` → `abierto3d` |
| 127 | **Agrupamiento en HIPER y G-TEC:** los criterios (perfil, desarrollo, material, pliegues, herramental) son de la plegadora de Abasto; con ellos los trabajos de HIPER (artículos de depósito) y de G-TEC (corte, plegado CNC, soldadura) casi no forman lotes. **Definir con cada planta** qué comparten dos trabajos para hacerse juntos (por ejemplo, en G-TEC: mismo material y espesor en el láser) | `produccion.json` → `agrupamiento` (hoy uno para todas) |
| 128 | **[SUPUESTO] Límites contra errores de tipeo:** tramo mínimo 0,5 cm; largo de 1 cm a 30 m por pieza; cantidad hasta 100.000 (aviso desde 1.000). **Confirmar** el largo máximo real que se vende en una pieza y el pedido más grande habitual de HIPER | `datos/config.json` |
| 129 | **Dos pestañas con la misma nota:** la que guarda segunda no pisa a la primera; avisa y ofrece abrir lo guardado. Con Google (varios equipos) hará falta lo mismo en el servidor | `almacenamiento.js` → `guardarBorrador` |
| 138 | **Láser:** **CONFIRMADO (09/12/2026): 5 días hábiles y lo hace G-TEC.** **CONFIRMADO (09/12/2026): el láser también pliega**: vuelve a producción solo si faltan tapas, boquetas, cortes o uniones. Siguen como supuesto: [SUPUESTO] producción agrega **2 días hábiles** cuando vuelve; [SUPUESTO] la etapa de láser cuenta 15 min + 5 min por pieza | `datos/config.json` → `laser`; `logica/laser.js` |
| 126 | En fin de semana la **demo** fecha las notas "de hoy" en el lunes siguiente (toma días hábiles). Ya pasaba antes; no afecta los cálculos | `logica/demo.js` |

## K. Notas de pedido reales (09/12/2026): lo que se vio en las fotos y falta confirmar

| # | Tema | Dónde se cambia |
|---|---|---|
| 130 | **RESUELTO (09/12/2026): bandas D10, D15, D20, D24, D30, D40, D50, D61, D70 y de 10 en 10 hasta D120**, confirmadas por el área comercial (las notas reales pueden tener errores). Se cambió la regla 5.3 y los casos obligatorios 2, 3, 5 y 6 (constancia en `docs/ESPECIFICACION.md` y `docs/CAMBIOS.md`, G1) | `datos/config.json` → `bandas.lista` |
| 131 | **Productos estándar con código propio por largo:** "med cumb D33 x 2 mt" → MC2, "canaleta Am x 2 mt" → CA2, con cantidad 30 = 30 **piezas** (no chapas). El programa hoy los cotiza por banda y en chapas. **Confirmar** y pasar la lista de esos códigos | `catalogo.json` (campo `codigo` por plantilla o modelo) |
| 132 | **[A CONFIRMAR] Siglas de sucursal:** JBJ, D.A., MONSE, O, CIRCU, C.PAZ y COLÓN salen de las notas; FERREYRA y ARTEAGA son provisorias. Se supuso que la "Sucursal 10" es **Circunvalación** (CIRCU). Falta el **teléfono** de cada sucursal (va debajo de la sigla) | `datos/sucursales.json` → `abreviatura`, `telefono` |
| 133 | **Último número de cada talonario** (JBJ 0011506, D.A. 0009667, MONSE 0010322, CIRCU 0018605…): cargarlo para seguir la numeración | Configuración → Sucursales |
| 134 | **Gabinete de gas:** su código en la nota real no se lee completo (G6150F…) → sale "código pendiente" | `catalogo.json` → `gabinete_gas` |
| 135 | **DECIDIDO: no se hace** la hoja de control (ENVIAR A, CONTROLÓ, BULTOS): es un control aparte y el talonario impreso forma parte de ese control (área comercial, 09/12/2026) | — |
| 139 | **Frente de la canaleta** (pedidos del 09/12/2026): define la punta izquierda y la derecha (mirando la canaleta de frente). **No viene elegido**: si la canaleta lleva **tapas o boquetas, el vendedor tiene que elegirlo** ("← Frente a la izquierda del dibujo" / "Frente a la derecha del dibujo →"); si no, **la pieza no se puede agregar** (pedido del 09/12/2026: es la única excepción a la regla de "se agrega igual y se completa antes de emitir"). Un borrador guardado antes con tapas o boquetas sin frente queda marcado "Falta" y la nota no se emite. Una vez elegido se marca **FRENTE** en el perfil 2D, en la vista desde arriba y en el 3D. Las notas ya emitidas no cambian; un borrador guardado antes con tapas o boquetas pide elegirlo | `logica/frente.js` → `validarFrente`; `pantallas/panelesPieza.js` → `filaDeFrente` |
| 140 | **[SUPUESTO] Vista cortada del 3D** (pedido del 09/12/2026): se corta un plegado cuando mide más de 8 veces el lado mayor de su perfil; se ve 1,5 veces el perfil (mínimo 15 cm) alrededor de cada punta, boqueta, corte y unión del empalme. Se apaga con el botón "Vista cortada" (Alt+V) | `logica/vistaCortada.js` → `VISTA_CORTADA_POR_DEFECTO` (o `config.json` → `vistaCortada`) |
| 137 | **Códigos PROVISORIOS** hasta que llegue la lista de la empresa: la tabla por material, espesor, terminación y banda (`CG05P40`…) es de ejemplo, y los productos sin código tienen uno `TMP-12345` fijo y distinto. La nota y la hoja lo avisan en una línea. **Pasar la lista real** | `datos/codigos.json`, `catalogo.json`, `config.json` → `codigosProvisorios` |
| 136 | Los **logos** de HIPER y G-TEC se tomaron de sus sitios web: si hay archivos en mejor calidad, reemplazar los de `recursos/` | `recursos/logo-hiper.png`, `recursos/logo-gtec.png` |
| 141 | **[SUPUESTO] Tablero de trabajos especiales:** cada cuadradito vale 5 cm al empezar (se cambia arriba del dibujo y vale para ese dibujo). Las medidas trazadas se miden a esa escala y se pueden escribir encima | `src/logica/tablero.js` → `ESCALA_POR_DEFECTO_CM` |
| 142 | **[A CONFIRMAR] Formas para empezar** (caja, bandeja, tapa, caño, embudo, de cuadrado a redondo, L, U, Z, codo): son figuras geométricas generales, no productos, y vienen con las medidas en "?". Decir **qué otras formas piden seguido** para sumarlas | `src/logica/tablero.js` → `FORMAS` |
| 143 | **[CONFIRMADO 29/12/2026] Medidas del dibujo obligatorias:** con una medida en "?" o en blanco la pieza no se agrega y la nota no se emite. **[SUPUESTO]** Lo que sale "según muestra" se escribe con la herramienta Texto, borrando la medida que no va | `src/logica/tablero.js` → `validarCroquis` |
| 144 | **[CONFIRMADO 29/12/2026] Pendiente de la base:** por la altura de los dos muros (lo más común), en porcentaje o por lo que sube en un metro. Con los muros, la distancia horizontal entre ellos es **obligatoria** (confirmado el mismo día): sin ella la pieza no se agrega. **[SUPUESTO]** Montada, el cogote queda **a plomo** con el corte de abajo siguiendo el techo | `src/logica/piezasEspeciales.js` → `conPendienteResuelta` |
| 145 | **[A CONFIRMAR] Base con pendiente:** qué medidas necesita el taller, si lleva pestaña o babeta, en qué planta se hace y su código. Las siglas **BP** son provisorias | `datos/catalogo.json` → `base_con_pendiente` |
| 146 | **[SUPUESTO] Retiro en cualquier local del grupo:** se ofrecen primero los de la empresa que toma el pedido y después los de las otras. Si un cliente de Abasto no puede retirar en HIPER o G-TEC, avisar | `src/pantallas/nota.js` → `selectorRetiro` |
| 147 | **[SUPUESTO] El número de la nota** sigue saliendo de la sucursal que **toma** el pedido, no de la que lo entrega | `src/datos/almacenamiento.js` → `emitirNota` |
| 148 | **[A CONFIRMAR] Código escrito a mano:** hoy lo puede cambiar cualquier vendedor y no se controla contra una lista. Cuando llegue la lista real, decidir si se avisa cuando el código no existe | `src/logica/calculoRenglon.js` |
| 149 | **[FALTA] Cantidades por pieza del depósito.** La planilla con lo que hay todavía no está armada (30/12/2026): la carga la empresa cuando la tenga. Mientras tanto todo arranca "sin contar" y se importan desde Stock → Cortes láser → Importar una planilla. **No subirlas al repositorio: es público** | pantalla Stock |
| 150 | **[A CONFIRMAR] Plazo del proveedor de chapa** (días hábiles). Sin él no se calcula el stock de seguridad de chapa | Stock → Parámetros, o `datos/stock.json` → `plazoChapaDiasHabiles` |
| 151 | **[SUPUESTO] Nivel de servicio** por clase: A 95 %, B 90 %, C 85 %. **[SUPUESTO] Un envío del láser** cada 1, 2 y 4 semanas. Las clases salen del informe del depósito (23/10/2026) | Stock → Parámetros, o `datos/stock.json` → `demanda` |
| 152 | **[SUPUESTO] Recorte aprovechable:** desde 10 × 30 cm. Se puede **girar** la pieza sobre el recorte; confirmar que en la chapa prepintada o con sentido de laminado no molesta | `datos/stock.json` → `recortes` |
| 153 | **[SUPUESTO] El recorte se da por usado y la chapa por abierta al EMITIR**, no al cortar. Si el recorte no estaba, el jefe toca "No está o no sirve" en la hoja de corte y se arma otro plan, mientras no haya empezado la producción | `src/logica/stock.js` → `rehacerPlan` |
| 154 | **[CONFIRMADO 30/12/2026] Solo las tapas estándar salen del depósito** (por ejemplo las americanas); las demás se fabrican. **[A CONFIRMAR]** cuáles son todas las estándar: hoy se reconocen la americana y la Hiper, cuando el perfil es igual al del catálogo (el de la americana es "de ejemplo": pasar las medidas reales). Las de moldura y rectangulares descuentan al venderlas como producto, porque el catálogo no tiene el perfil de su canaleta. El stock no separa tapas por color ni material | `datos/stock.json` → `tapasEstandar` |
| 155 | **[A CONFIRMAR] Familias del depósito y productos del catálogo:** se emparejaron por el nombre. Codos planos y verticales, adaptadores, tapitas y embudos rectos y americanos del informe no tienen un producto igual en el catálogo: entran con la planilla o con "Agregar una pieza que no está" | `datos/stock.json` → `familias` |
| 156 | **[SUPUESTO] Solo descuenta chapa lo que se fabrica en el taller de Abasto.** Lo de HIPER y G-TEC sale de sus plantas. La chapa que usa el láser para reponer tampoco se descuenta | `datos/stock.json` → `plantasConStock` |
| 157 | **[SUPUESTO] Demanda traída de una planilla** (sin su variación): se toma desvío = √demanda (pedidos al azar, Poisson) y se marca "Estimada" hasta juntar 4 semanas propias. Con 12 semanas pasa a "Firme" | `src/logica/demanda.js` |
| 158 | **No hay costos** de hacer un pedido ni de guardar stock: por eso cada cuánto mandar sale de la clase y no de la fórmula del lote económico | `src/logica/demanda.js` |
| 159 | **[LÍMITE] El stock queda en el navegador**, como las notas: cada equipo tiene el suyo. Para que las sucursales descuenten del mismo depósito hace falta pasar a la versión compartida (Google) | `src/datos/almacenamiento.js` |
| 160 | **[A CONFIRMAR] Chapa de las tapas que se fabrican:** ¿se cortan en el taller con la chapa de Abasto o las hace G-TEC con la suya? Hoy se listan "para fabricar" y **no** descuentan chapa | `src/logica/stock.js` → `consumoDeNota` |
| 161 | **[SUPUESTO] Las boquetas puestas en una canaleta** salen todas del depósito | `src/logica/stock.js` → `cortesDeRenglon` |
| 162 | **[SUPUESTO] La chapa abierta no descuenta el radio del pliegue:** suma los lados, como la regla del desarrollo. **[A CONFIRMAR]** si el láser necesita la medida con descuento para piezas de ajuste justo | `src/logica/taller.js` |
| 163 | **[LÍMITE] Taller:** los caños redondos y los conos no llevan agujeros ni cortes en diagonal, y no hay caras curvadas (rolado). Eso se dibuja a mano en el tablero o se arma con una chapa | `src/logica/taller.js` |
| 164 | **[SUPUESTO] No se cargan las aletas de unión** (soldadura, remache o engrafe) de cajas y caños: si van, se agregan con "Plegar un lado" | `src/logica/taller.js` |
| 165 | **[SUPUESTO] Una pieza de varias partes** no propone desarrollo: se lista la chapa de cada una y el vendedor carga lo que se factura | `src/pantallas/asistente.js` → `seccionTaller` |
| 166 | **[A CONFIRMAR] Archivo para la máquina de láser** (por ejemplo DXF): hoy sale solo la hoja impresa con la tabla de corte. Hay que saber qué formato recibe G-TEC | — |

## G. Para cuando se pase a Google (Apps Script)

- La numeración tiene que hacerse en el servidor con `LockService`, que es un candado para que dos vendedores no saquen el mismo número a la vez.
- Las notas emitidas no se modifican: en Sheets conviene una hoja de solo lectura.
- Producción: registros, lotes e incidencias a hojas de Sheets; el operario marca HECHA desde su celular con su cuenta; el jefe con permisos de su cuenta (no con clave fija).
