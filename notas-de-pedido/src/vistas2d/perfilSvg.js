// =============================================================
// perfilSvg.js
// Dibujo 2D ACOTADO del perfil (SVG = dibujo hecho con líneas que se
// imprime nítido a cualquier tamaño). Es la referencia oficial para fabricar.
//
// Devuelve el SVG como TEXTO, así se usa igual en pantalla, en la impresión
// y en las pruebas (no necesita el navegador).
//
// Muestra: la medida sobre cada tramo, el ángulo en cada pliegue si no es 90°,
// los dobladillos ("dobl." / "dobl. aplast."), el corte láser y una flecha en
// el lado pintado. Todo en negro: se entiende impreso en blanco y negro.
// =============================================================

import { calcularGeometria, calcularLimites, ladoPintadoDelPerfil } from '../logica/geometria.js';
import { leerNumero, formatearCorto } from '../logica/numeros.js';
import { textoCotaTramo } from '../logica/cotas.js';

/** Escapa texto para meterlo dentro del SVG sin romperlo. */
export function escaparTexto(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const r1 = (n) => Math.round(n * 10) / 10; // redondeo para que el SVG no tenga 15 decimales

/**
 * Cómo se acomoda el perfil en el dibujo: la escala y el lugar.
 * Sirve para dibujarlo y para saber qué punto (en cm) tocó el vendedor.
 * @returns {{escala: number, x0: number, y0: number}}  píxel = x0 + x·escala ; y0 − y·escala
 */
export function encuadrePerfil(perfil, { config, ancho = 640, alto = 420, miniatura = false, limites = null }) {
  const caja = limites || calcularLimites(calcularGeometria(perfil, config).puntos);
  const margen = miniatura ? 10 : 56;
  const anchoUtil = ancho - 2 * margen;
  const altoUtil = alto - 2 * margen - (miniatura ? 0 : 18); // 18 px abajo para la leyenda
  const escala = Math.min(
    anchoUtil / Math.max(caja.ancho, 0.001),
    altoUtil / Math.max(caja.alto, 0.001),
    miniatura ? 40 : 30, // tope: una pieza chica no se dibuja gigante
  );
  return {
    escala,
    x0: margen + (anchoUtil - caja.ancho * escala) / 2 - caja.minX * escala,
    // En SVG la Y crece hacia ABAJO; en nuestra geometría crece hacia ARRIBA: por eso se invierte.
    y0: margen + (altoUtil - caja.alto * escala) / 2 + caja.maxY * escala,
  };
}

/** Cuadrícula en centímetros (sigue más allá del dibujo, para llenar la hoja si es más ancha). Si 1 cm queda muy chico, solo se dibuja la de 5 cm. */
export function grillaEnCm(vista, ancho, alto) {
  const linea = (clase, x1, y1, x2, y2) => `<line class="${clase}" x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}"/>`;
  const partes = [];
  const paso = vista.escala >= 7 ? 1 : (vista.escala >= 1.6 ? 5 : 25);
  const mas = 400;
  for (let c = Math.ceil((-mas - vista.x0) / vista.escala / paso) * paso; vista.x0 + c * vista.escala <= ancho + mas; c += paso) {
    partes.push(linea(c % (paso * 5) === 0 ? 'grilla-fuerte' : 'grilla', vista.x0 + c * vista.escala, -mas, vista.x0 + c * vista.escala, alto + mas));
  }
  for (let c = Math.ceil((vista.y0 - alto - mas) / vista.escala / paso) * paso; vista.y0 - c * vista.escala >= -mas; c += paso) {
    partes.push(linea(c % (paso * 5) === 0 ? 'grilla-fuerte' : 'grilla', -mas, vista.y0 - c * vista.escala, ancho + mas, vista.y0 - c * vista.escala));
  }
  return `<g class="grilla-cm">${partes.join('')}</g>`;
}

/**
 * @param {{direccionInicial, tramos}} perfil
 * @param {object} opciones
 *   config         datos/config.json (obligatorio)
 *   ancho, alto    tamaño del dibujo en píxeles (por defecto 640 × 420)
 *   resaltado      índice del tramo a resaltar (o null)
 *   ladoPintura    'afuera' | 'adentro' | null (null = no es prepintada)
 *   sinLeyendaPintura  true = no escribe "Pintura AFUERA" al pie (la flecha sí)
 *   miniatura      true = sin cotas ni textos (para la galería)
 *   interactivo    true = cada tramo tiene data-tramo para hacer clic
 *   vista          encuadre fijo (el de encuadrePerfil): mientras se arrastra, la escala no salta
 *   grilla         true = cuadrícula en cm atrás del dibujo (1 cm; más marcada cada 5)
 *   separacionCota a cuánto del tramo va su medida (más lejos si la letra es más grande)
 *   frente         'izquierda' | 'derecha' | null: de qué lado del dibujo está el frente de la canaleta
 * @returns {string} el SVG
 */
export function svgDelPerfil(perfil, opciones) {
  const config = opciones.config;
  const ancho = opciones.ancho || 640;
  const alto = opciones.alto || 420;
  const miniatura = opciones.miniatura === true;
  const tramos = perfil?.tramos || [];

  if (tramos.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}" class="perfil-svg" role="img" aria-label="Perfil vacío">
      <text x="${ancho / 2}" y="${alto / 2}" text-anchor="middle" class="perfil-vacio">${miniatura ? '?' : 'Agregá tramos para ver el dibujo'}</text></svg>`;
  }

  const geometria = calcularGeometria(perfil, config);
  const vista = opciones.vista || encuadrePerfil(perfil, { config, ancho, alto, miniatura });
  const aPantalla = (p) => ({ x: r1(vista.x0 + p.x * vista.escala), y: r1(vista.y0 - p.y * vista.escala) });

  const partes = [];
  partes.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}" class="perfil-svg${miniatura ? ' perfil-mini' : ''}" role="img" aria-label="Dibujo del perfil">`);
  if (opciones.grilla) partes.push(grillaEnCm(vista, ancho, alto));

  // ---- Línea completa (incluye la luz de los dobladillos) ----
  const puntosPantalla = geometria.puntos.map(aPantalla);
  partes.push(`<polyline class="perfil-linea" fill="none" points="${puntosPantalla.map((p) => `${p.x},${p.y}`).join(' ')}"/>`);

  // ---- Cada tramo por separado (para resaltarlo y hacer clic) ----
  geometria.segmentos.forEach((segmento) => {
    const a = aPantalla(segmento.inicio);
    const b = aPantalla(segmento.fin);
    const clases = ['perfil-tramo'];
    if (opciones.resaltado === segmento.indice) clases.push('resaltado');
    if (segmento.tramo.tipo === 'dobladillo' || segmento.tramo.tipo === 'dobladillo_aplastado') clases.push('dobladillo');
    if (segmento.tramo.corteLaser) clases.push('con-laser');
    partes.push(`<line class="${clases.join(' ')}" data-tramo="${segmento.indice}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);
    // Línea ancha transparente encima: hace más fácil tocar el tramo con el dedo.
    if (opciones.interactivo) {
      partes.push(`<line class="perfil-toque" data-tramo="${segmento.indice}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);
    }
  });

  // Punto de arranque (para saber dónde empieza el tramo 1).
  const inicio = puntosPantalla[0];
  partes.push(`<circle class="perfil-inicio" cx="${inicio.x}" cy="${inicio.y}" r="${miniatura ? 2.5 : 4}"/>`);

  if (!miniatura) {
    partes.push(...cotasDeTramos(geometria, aPantalla, opciones));
    partes.push(...cotasDeAngulos(geometria, aPantalla));
    const ladoPintado = opciones.ladoPintura ? ladoPintadoDelPerfil(perfil, opciones.ladoPintura, config) : null;
    if (ladoPintado === 'ambos') {
      partes.push(...flechaDePintura(geometria, aPantalla, 'izquierda'), ...flechaDePintura(geometria, aPantalla, 'derecha'));
    } else if (ladoPintado) {
      partes.push(...caraPintadaMarcada(geometria, aPantalla, ladoPintado));
      partes.push(...flechaDePintura(geometria, aPantalla, ladoPintado));
    }
    if (opciones.frente) partes.push(...marcaDeFrente(opciones.frente, ancho, alto, puntosPantalla));
    // Leyenda abajo (texto: se lee en blanco y negro).
    const leyenda = [`Medidas EXTERIORES en cm`, `punto = inicio del tramo 1`];
    // En la hoja impresa el lado de la pintura va en la ficha de material (una sola vez): acá queda la flecha.
    if (opciones.ladoPintura && !opciones.sinLeyendaPintura) leyenda.push(opciones.ladoPintura === 'ambos' ? 'Pintura DE LOS DOS LADOS' : `Pintura ${opciones.ladoPintura.toUpperCase()}`);
    partes.push(`<text class="perfil-leyenda" x="8" y="${alto - 8}">${escaparTexto(leyenda.join('  ·  '))}</text>`);
  }

  partes.push('</svg>');
  return partes.join('\n');
}

/**
 * "FRENTE" con una flecha del lado del frente de la canaleta (a la altura del medio del dibujo).
 * Con el frente se sabe cuál es la punta izquierda y cuál la derecha (mirando la canaleta de frente).
 */
function marcaDeFrente(lado, ancho, alto, puntosPantalla) {
  const ys = puntosPantalla.map((p) => p.y);
  const y = r1((Math.min(...ys) + Math.max(...ys)) / 2);
  const izquierda = lado === 'izquierda';
  const x = izquierda ? 6 : ancho - 6;
  const cola = izquierda ? x + 34 : x - 34;
  return [
    `<g class="marca-frente" data-frente="${izquierda ? 'izquierda' : 'derecha'}">`,
    `<text class="texto-frente" x="${x}" y="${y}" text-anchor="${izquierda ? 'start' : 'end'}">FRENTE</text>`,
    `<line class="flecha-frente" x1="${cola}" y1="${y + 14}" x2="${x}" y2="${y + 14}"/>`,
    `<polyline class="flecha-frente" fill="none" points="${izquierda ? `${x + 7},${y + 8} ${x},${y + 14} ${x + 7},${y + 20}` : `${x - 7},${y + 8} ${x},${y + 14} ${x - 7},${y + 20}`}"/>`,
    '</g>',
  ];
}

/** Vector unitario de una dirección en grados (en pantalla, con la Y invertida). */
function vectorPantalla(grados) {
  const radianes = (grados * Math.PI) / 180;
  return { x: Math.cos(radianes), y: -Math.sin(radianes) };
}

/** Texto con la medida de cada tramo, al costado del tramo. */
function cotasDeTramos(geometria, aPantalla, opciones) {
  const partes = [];
  geometria.segmentos.forEach((segmento) => {
    const a = aPantalla(segmento.inicio);
    const b = aPantalla(segmento.fin);
    const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const direccion = vectorPantalla(segmento.direccion);
    // Normal a la izquierda del recorrido (en pantalla).
    const normal = { x: direccion.y, y: -direccion.x };
    const separacion = opciones.separacionCota || 16;
    const y = r1(medio.y + normal.y * separacion + 5);

    const texto = textoCotaTramo(segmento.tramo);
    // Un rótulo largo ("1 dobl. aplast.") al costado de un tramo vertical arranca al lado, no encima.
    const alCostado = texto.length > 6 && Math.abs(normal.x) > 0.7;
    // Si de ese lado no entra en la hoja, va del otro lado del tramo.
    const largoTexto = texto.length * (separacion > 20 ? 13 : 9);
    let lado = 1;
    if (alCostado) {
      const punta = medio.x + normal.x * separacion + Math.sign(normal.x) * largoTexto;
      if (punta < 2 || punta > (opciones.ancho || 640) - 2) lado = -1;
    }
    const ancla = !alCostado ? 'middle' : normal.x * lado > 0 ? 'start' : 'end';
    const x = r1(medio.x + normal.x * separacion * lado);

    const clase = opciones.resaltado === segmento.indice ? 'perfil-cota resaltado' : 'perfil-cota';
    partes.push(`<text class="${clase}" data-tramo="${segmento.indice}" data-cota="${segmento.indice}" x="${x}" y="${y}" text-anchor="${ancla}">${escaparTexto(texto)}</text>`);

    // Marca del corte láser: una línea ondulada paralela al tramo, del lado de afuera de la cota.
    if (segmento.tramo.corteLaser) {
      partes.push(lineaOndulada(a, b, normal, -7));
    }
  });
  return partes;
}

/** Línea ondulada chiquita paralela a un tramo (marca de corte láser). */
function lineaOndulada(a, b, normal, separacion) {
  const largo = Math.hypot(b.x - a.x, b.y - a.y);
  const ondas = Math.max(2, Math.round(largo / 10));
  const puntos = [];
  for (let i = 0; i <= ondas * 4; i++) {
    const t = i / (ondas * 4);
    const ola = Math.sin((t * ondas * 2 * Math.PI)) * 3;
    puntos.push(`${r1(a.x + (b.x - a.x) * t + normal.x * (separacion + ola))},${r1(a.y + (b.y - a.y) * t + normal.y * (separacion + ola))}`);
  }
  return `<polyline class="perfil-laser" fill="none" points="${puntos.join(' ')}"/>`;
}

/** Ángulo escrito en cada pliegue que NO es de 90° (y "180°" no se escribe: es dobladillo). */
function cotasDeAngulos(geometria, aPantalla) {
  const partes = [];
  for (const pliegue of geometria.pliegues) {
    if (pliegue.esVuelta || pliegue.anguloInterior === null || Math.abs(pliegue.anguloInterior - 90) < 0.01) {
      continue;
    }
    const vertice = aPantalla(pliegue.punto);
    // Bisectriz del ángulo interior: suma de "hacia atrás" y "hacia adelante".
    const atras = vectorPantalla(pliegue.direccionAntes + 180);
    const adelante = vectorPantalla(pliegue.direccionDespues);
    let bx = atras.x + adelante.x;
    let by = atras.y + adelante.y;
    const largo = Math.hypot(bx, by) || 1;
    bx /= largo;
    by /= largo;
    const x = r1(vertice.x + bx * 24);
    const y = r1(vertice.y + by * 24 + 4);
    partes.push(`<text class="perfil-angulo" data-angulo="${pliegue.indice}" x="${x}" y="${y}" text-anchor="middle">${formatearCorto(pliegue.anguloInterior, 1)}°</text>`);
  }
  return partes;
}

/** Flecha que apunta al lado pintado, sobre el tramo más largo. */
/**
 * La CARA PINTADA marcada a lo largo de toda la pieza: una línea gruesa cortada, pegada a esa cara.
 * Así se ve de un vistazo qué cara se pinta, sin depender de las palabras "afuera" o "adentro"
 * (que en una limahoya o una babeta se prestan a confusión).
 */
function caraPintadaMarcada(geometria, aPantalla, ladoPintado) {
  return geometria.segmentos.map((s) => {
    const a = aPantalla(s.inicio);
    const b = aPantalla(s.fin);
    const d = vectorPantalla(s.direccion);
    let normal = { x: d.y, y: -d.x };
    if (ladoPintado === 'derecha') normal = { x: -normal.x, y: -normal.y };
    const corrida = 5;
    return `<line class="perfil-cara-pintada" x1="${r1(a.x + normal.x * corrida)}" y1="${r1(a.y + normal.y * corrida)}" x2="${r1(b.x + normal.x * corrida)}" y2="${r1(b.y + normal.y * corrida)}"/>`;
  });
}

function flechaDePintura(geometria, aPantalla, ladoPintado) {
  const masLargo = [...geometria.segmentos].sort((s1, s2) => leerNumero(s2.tramo.medidaCm) - leerNumero(s1.tramo.medidaCm))[0];
  const a = aPantalla(masLargo.inicio);
  const b = aPantalla(masLargo.fin);
  const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const direccion = vectorPantalla(masLargo.direccion);
  // Normal izquierda en pantalla (mismo cálculo que en las cotas).
  let normal = { x: direccion.y, y: -direccion.x };
  if (ladoPintado === 'derecha') normal = { x: -normal.x, y: -normal.y };
  // Corremos la flecha un poco a lo largo del tramo para que no tape la cota.
  const base = { x: medio.x + direccion.x * 22, y: medio.y + direccion.y * 22 };
  const punta = { x: r1(base.x + normal.x * 4), y: r1(base.y + normal.y * 4) };
  const cola = { x: r1(base.x + normal.x * 34), y: r1(base.y + normal.y * 34) };
  const texto = { x: r1(base.x + normal.x * 44), y: r1(base.y + normal.y * 44 + 4) };
  return [
    `<line class="perfil-pintura" x1="${cola.x}" y1="${cola.y}" x2="${punta.x}" y2="${punta.y}" marker-end="url(#punta-flecha)"/>`,
    `<defs><marker id="punta-flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="perfil-punta"/></marker></defs>`,
    `<text class="perfil-pintura-texto" x="${texto.x}" y="${texto.y}" text-anchor="middle">pintura</text>`,
  ];
}
