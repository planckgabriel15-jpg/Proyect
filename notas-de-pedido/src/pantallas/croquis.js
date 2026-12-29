// =============================================================
// croquis.js
// TABLERO DE DIBUJO para trabajos especiales (gabinete, tapa cielo, replegado, ramal, embudo, pieza
// metalmecánica…): reemplaza al dibujo que hoy se hace en el talonario. Con mouse, lápiz o dedo.
//
// - Formas para empezar (caja, bandeja, caño, embudo, L, U, Z…): se ponen con un toque, se estiran, y las
//   medidas que faltan ("?") se cargan de corrido con Enter.
// - Herramientas: elegir, lápiz, línea, plegado, rectángulo, círculo, curva, línea oculta, medida, flecha, texto.
// - Las medidas se miden solas a escala (cm por cuadradito) y se pueden escribir encima.
// - Todo se puede volver a elegir para mover, estirar, girar, espejar, duplicar o borrar.
// Lo dibujado se guarda en renglon.croquis (formato en vistas2d/croquisSvg.js) y se imprime debajo de la
// descripción. Las cuentas están en logica/tablero.js.
// =============================================================

import { h, selector, mostrarAviso, confirmar } from './util.js';
import { registrarAtajos, etiquetaAtajo } from './atajos.js';
import { svgDelCroquis, trazoSvg, limpiarCroquis, simplificarTrazo, puntosDelCroquis, LIENZO, MAXIMO_PUNTOS } from '../vistas2d/croquisSvg.js';
import {
  CUADRADITO, ESCALAS_CM, FORMAS, SIN_MEDIDA, escalaDe, textoDeCota, medidasSinCompletar, posicionDelNumero, medirEnCm,
  imanarEnTablero, cajaDe, trazoEnPunto, indicesDelGrupo, moverTrazos, estirarTrazos, girarTrazos, espejarTrazos,
  duplicarTrazos, desagrupar, ponerForma, ponerPlegado, proximaSinMedida,
  SE_MIDEN_SOLOS, cotasDeFigura, ponerConMedidas, figuraElegida, cambiarFigura, alternarMedidas,
} from '../logica/tablero.js';
import { formatearCorto } from '../logica/numeros.js';

/** Dibujitos de los botones (24 × 24). */
const HERRAMIENTAS = [
  { id: 'elegir', texto: 'Elegir', icono: 'M5 3l13 8-6 1.5L9 19z', ayuda: 'Tocá algo dibujado para moverlo, estirarlo o borrarlo. Tocá una medida para cambiarla.' },
  { id: 'lapiz', texto: 'Lápiz', icono: 'M4 17c3-9 5 3 8-5s4 2 8-6', ayuda: 'Dibujá a mano alzada.' },
  { id: 'linea', texto: 'Línea', icono: 'M4 19L20 5', ayuda: 'Arrastrá de un punto al otro: la medida sale sola. Tocala con Elegir para escribir otra.' },
  { id: 'plegado', texto: 'Plegado', icono: 'M4 6v12h9l7-8', grueso: true, ayuda: 'Tocá cada pliegue. Para terminar, tocá de nuevo el último punto: las medidas se ponen solas.' },
  { id: 'rect', texto: 'Rectángulo', icono: 'M4 6h16v12H4z', ayuda: 'Arrastrá de una esquina a la opuesta: ancho y alto salen solos. Tocalos con Elegir para escribir otros.' },
  { id: 'circulo', texto: 'Círculo', icono: 'M12 4a8 8 0 1 0 .01 0z', ayuda: 'Arrastrá del centro al borde: el diámetro sale solo. Tocalo con Elegir para escribir otro.' },
  { id: 'arco', texto: 'Curva', icono: 'M4 18Q12 0 20 18', ayuda: 'Arrastrá de punta a punta y después, con Elegir, tirá del punto del medio.' },
  { id: 'oculta', texto: 'Oculta', icono: 'M4 19L20 5', cortada: true, ayuda: 'Línea cortada: lo que queda atrás o por dónde se pliega.' },
  { id: 'cota', texto: 'Medida', icono: 'M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3', ayuda: 'Arrastrá entre los dos puntos: se mide sola y podés escribir otra medida.' },
  { id: 'flecha', texto: 'Flecha', icono: 'M4 19L19 6M12 6h7v7', ayuda: 'Señalá algo: la punta queda donde soltás.' },
  { id: 'texto', texto: 'Texto', icono: 'M5 6h14M12 6v13', ayuda: 'Tocá dónde va y escribilo.' },
];
/** Herramientas que se hacen arrastrando entre dos puntos. */
const DE_DOS_PUNTOS = ['linea', 'oculta', 'rect', 'circulo', 'cota', 'flecha', 'arco'];

const copiar = (x) => JSON.parse(JSON.stringify(x));

function icono(x) {
  return `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${x.icono}" fill="none" stroke="currentColor" stroke-width="${x.grueso ? 3.2 : 2}" stroke-linecap="round" stroke-linejoin="round"${x.cortada ? ' stroke-dasharray="4 4"' : ''}/></svg>`;
}

function miniaturaDeForma(forma) {
  const c = cajaDe(forma.trazos.filter((t) => t.tipo !== 'cota'));
  const m = 14;
  const partes = forma.trazos.filter((t) => t.tipo !== 'cota').map((t) => (t.tipo === 'linea' && t.puntos.length > 2
    ? trazoSvg({ ...t, tipo: 'lapiz' }) : trazoSvg(t)));
  return `<svg viewBox="${c.x1 - m} ${c.y1 - m} ${c.x2 - c.x1 + 2 * m} ${c.y2 - c.y1 + 2 * m}" class="forma-mini" aria-hidden="true">${partes.join('')}</svg>`;
}

/**
 * Abre el tablero encima de todo.
 * @param {{croquis?: object, titulo?: string, alGuardar: (croquis|null) => void, exigirMedidas?: boolean, completar?: boolean}} opciones
 *   exigirMedidas = no guarda con medidas sin completar (la pieza ya está en la nota); completar = arranca en la primera que falta
 */
export function abrirCroquis({ croquis, titulo = 'Trabajo especial', alGuardar, exigirMedidas = false, completar = false }) {
  const inicial = limpiarCroquis(croquis);
  let dibujo = { ...copiar(inicial), escalaCm: escalaDe(inicial) };
  let herramienta = dibujo.trazos.length ? 'elegir' : 'linea';
  let conIman = true;
  let elegidos = [];       // índices de los trazos elegidos
  let enCurso = null;      // lo que se está dibujando
  let gesto = null;        // arrastre en curso { tipo, desde, … }
  const pasos = [copiar(dibujo)];
  let paso = 0;

  // ---------- historial ----------

  function anotar() {
    if (JSON.stringify(dibujo) === JSON.stringify(pasos[paso])) return;
    pasos.splice(paso + 1);
    pasos.push(copiar(dibujo));
    if (pasos.length > 80) pasos.shift();
    paso = pasos.length - 1;
  }
  function irAlPaso(n) {
    if (n < 0 || n >= pasos.length) return;
    cerrarEscritura(false);
    enCurso = null;
    paso = n;
    dibujo = copiar(pasos[n]);
    elegidos = [];
    dibujar();
  }
  const deshacer = () => {
    // A mitad de un plegado, deshacer saca el último punto.
    if (enCurso?.tipo === 'plegado') { enCurso.puntos.pop(); if (!enCurso.puntos.length) enCurso = null; dibujar(); return; }
    irAlPaso(paso - 1);
  };
  const rehacer = () => irAlPaso(paso + 1);

  // ---------- lienzo ----------

  const lienzo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lienzo.setAttribute('viewBox', `0 0 ${LIENZO.ancho} ${LIENZO.alto}`);
  lienzo.setAttribute('class', 'croquis-lienzo');
  lienzo.setAttribute('role', 'img');
  lienzo.setAttribute('aria-label', 'Lienzo del dibujo');
  const marco = h('div', { class: 'croquis-marco' }, lienzo);
  const pista = h('p', { class: 'croquis-pista', 'aria-live': 'polite' });
  const barraElegido = h('div', { class: 'barra-botones croquis-elegido' });

  const cuadricula = (() => {
    const l = [];
    for (let x = CUADRADITO; x < LIENZO.ancho; x += CUADRADITO) l.push(`<line x1="${x}" y1="0" x2="${x}" y2="${LIENZO.alto}" class="${x % (CUADRADITO * 4) ? 'grilla' : 'grilla-fuerte'}"/>`);
    for (let y = CUADRADITO; y < LIENZO.alto; y += CUADRADITO) l.push(`<line x1="0" y1="${y}" x2="${LIENZO.ancho}" y2="${y}" class="${y % (CUADRADITO * 4) ? 'grilla' : 'grilla-fuerte'}"/>`);
    return l.join('');
  })();

  /** Puntos que se pueden agarrar de lo elegido: las puntas de una línea o la esquina de una forma. */
  function agarres() {
    if (!elegidos.length) return [];
    // Una figura con sus medidas se corrige tirando de sus puntos: las medidas la siguen.
    const figura = figuraElegida(dibujo.trazos, elegidos);
    if (figura >= 0) {
      return dibujo.trazos[figura].puntos.map((p, k) => ({ tipo: 'punto', trazo: figura, k, x: p[0], y: p[1] }))
        .filter((a) => dibujo.trazos[figura].tipo !== 'circulo' || a.k === 1);
    }
    const [i] = elegidos;
    const t = dibujo.trazos[i];
    if (elegidos.length === 1 && ['linea', 'oculta', 'cota', 'flecha', 'arco', 'plegado', 'circulo'].includes(t.tipo)) {
      return t.puntos.map((p, k) => ({ tipo: 'punto', trazo: i, k, x: p[0], y: p[1] }));
    }
    if (elegidos.length === 1 && t.tipo === 'texto') return [];
    const c = cajaDe(elegidos.map((k) => dibujo.trazos[k]).filter((x) => x.tipo !== 'texto')) || cajaDe([t]);
    return [{ tipo: 'esquina', x: c.x2, y: c.y2 }];
  }

  function dibujar() {
    const vista = enCurso ? { ...dibujo, trazos: dibujo.trazos.concat(vistaPrevia()) } : dibujo;
    const svg = svgDelCroquis(vista, { ancho: LIENZO.ancho });
    let encima = '';
    if (elegidos.length) {
      const c = cajaDe(elegidos.map((i) => dibujo.trazos[i]));
      encima += `<rect class="croquis-seleccion" x="${c.x1 - 8}" y="${c.y1 - 8}" width="${c.x2 - c.x1 + 16}" height="${c.y2 - c.y1 + 16}"/>`;
      encima += agarres().map((a) => (a.tipo === 'esquina'
        ? `<rect class="croquis-agarre" x="${a.x - 8}" y="${a.y - 8}" width="16" height="16"/>`
        : `<circle class="croquis-agarre" cx="${a.x}" cy="${a.y}" r="8"/>`)).join('');
    }
    if (enCurso?.tipo === 'plegado') encima += enCurso.puntos.map(([x, y]) => `<circle class="croquis-agarre" cx="${x}" cy="${y}" r="6"/>`).join('');
    // Mientras se arrastra una línea se ve cuánto mide.
    if (enCurso && ['linea', 'oculta', 'plegado'].includes(enCurso.tipo) && gesto) {
      const ps = enCurso.tipo === 'plegado' ? [enCurso.puntos[enCurso.puntos.length - 1], enCurso.hasta] : enCurso.puntos;
      if (ps[0] && ps[1]) encima += `<text class="croquis-medida-viva" x="${ps[1][0]}" y="${ps[1][1] - 16}" text-anchor="middle">${formatearCorto(medirEnCm(ps[0], ps[1], escalaDe(dibujo)), 1)} cm</text>`;
    }
    const vacio = !vista.trazos.length && !enCurso ? `<text class="croquis-invitacion" x="${LIENZO.ancho / 2}" y="${LIENZO.alto / 2}" text-anchor="middle">Elegí una forma para empezar, o dibujá directamente acá</text>` : '';
    // Se reemplaza solo el contenido (el lienzo conserva sus eventos).
    lienzo.innerHTML = `<rect x="0" y="0" width="${LIENZO.ancho}" height="${LIENZO.alto}" fill="#fff"/><g class="grilla-cm">${cuadricula}</g>`
      + (svg ? svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') : '') + vacio + encima;
    lienzo.dataset.herramienta = herramienta;
    dibujarBarras();
  }

  function vistaPrevia() {
    const conMedidas = (t) => [t, ...cotasDeFigura(t, dibujo.trazos)];
    if (enCurso.tipo !== 'plegado') return SE_MIDEN_SOLOS.includes(enCurso.tipo) ? conMedidas(enCurso) : [enCurso];
    const puntos = enCurso.hasta ? enCurso.puntos.concat([enCurso.hasta]) : enCurso.puntos;
    return puntos.length > 1 ? conMedidas({ tipo: 'plegado', puntos }) : [];
  }

  /** Punto del lienzo (en sus coordenadas) donde está el puntero. */
  function punto(e) {
    const caja = lienzo.getBoundingClientRect();
    const x = ((e.clientX - caja.left) / caja.width) * LIENZO.ancho;
    const y = ((e.clientY - caja.top) / caja.height) * LIENZO.alto;
    const r = (n, max) => Math.round(Math.max(0, Math.min(max, n)) * 10) / 10;
    return [r(x, LIENZO.ancho), r(y, LIENZO.alto)];
  }
  /** Cuánto se puede errar con el dedo, en puntos del lienzo. */
  const alcance = (e) => (e.pointerType === 'mouse' ? 10 : 20) * Math.max(1, Math.min(2, LIENZO.ancho / Math.max(1, lienzo.getBoundingClientRect().width)));
  const acomodar = (p, desde, e, salvo = []) => (conIman && !e.shiftKey ? imanarEnTablero(p, { trazos: dibujo.trazos.filter((_, i) => !salvo.includes(i)), desde }) : p);

  // ---------- herramientas ----------

  const botonesHerramienta = HERRAMIENTAS.map((x) => h('button', {
    type: 'button', class: 'croquis-herramienta', 'data-herramienta': x.id, title: x.ayuda, 'aria-pressed': 'false', onclick: () => usar(x.id),
  }, h('span', { html: icono(x) }), x.texto));

  function usar(id) {
    cerrarEscritura(true);
    if (enCurso?.tipo === 'plegado') terminarPlegado();
    herramienta = id;
    if (id !== 'elegir') elegidos = [];
    dibujar();
  }

  function dibujarBarras() {
    botonesHerramienta.forEach((b) => {
      const activa = b.dataset.herramienta === herramienta;
      b.classList.toggle('elegida', activa);
      b.setAttribute('aria-pressed', String(activa));
    });
    const faltan = medidasSinCompletar(dibujo);
    pista.textContent = HERRAMIENTAS.find((x) => x.id === herramienta).ayuda;
    botonFaltan.hidden = faltan === 0;
    botonFaltan.textContent = faltan === 1 ? 'Falta 1 medida: cargarla' : `Faltan ${faltan} medidas: cargarlas`;
    botonDeshacer.disabled = paso === 0 && !enCurso;
    botonRehacer.disabled = paso >= pasos.length - 1;
    const boton = (texto, accion, clase = '') => h('button', { type: 'button', class: `boton chico ${clase}`, onclick: accion }, texto);
    const aplicar = (f) => () => { dibujo.trazos = f(dibujo.trazos, elegidos); anotar(); dibujar(); };
    if (enCurso?.tipo === 'plegado') {
      barraElegido.replaceChildren(boton('Terminar el plegado', () => { terminarPlegado(); dibujar(); }, 'principal'));
    } else if (elegidos.length) {
      const t = dibujo.trazos[elegidos[0]];
      barraElegido.replaceChildren(...[
        elegidos.length === 1 && (t.tipo === 'cota' || t.tipo === 'texto') ? boton(t.tipo === 'cota' ? 'Cambiar la medida' : 'Cambiar el texto', () => escribir(elegidos[0]), 'principal') : null,
        boton('Duplicar', () => { const r = duplicarTrazos(dibujo.trazos, elegidos); dibujo.trazos = r.trazos; elegidos = r.indices; anotar(); dibujar(); }),
        boton('Girar 90°', aplicar(girarTrazos)),
        boton('Espejar', aplicar(espejarTrazos)),
        figuraElegida(dibujo.trazos, elegidos) >= 0 ? boton(elegidos.length > 1 ? 'Quitar medidas' : 'Poner medidas', () => { const r = alternarMedidas(dibujo.trazos, elegidos); dibujo.trazos = r.trazos; elegidos = r.indices; anotar(); dibujar(); }) : null,
        elegidos.length > 1 ? boton('Separar en líneas', () => { dibujo.trazos = desagrupar(dibujo.trazos, elegidos); elegidos = []; anotar(); dibujar(); mostrarAviso('Listo: ahora cada línea se elige por separado.', 'ok'); }) : null,
        boton('Borrar', borrarElegidos, 'peligro')].filter(Boolean));
    } else barraElegido.replaceChildren();
  }

  function borrarElegidos() {
    if (!elegidos.length) return;
    dibujo.trazos = dibujo.trazos.filter((_, i) => !elegidos.includes(i));
    elegidos = [];
    anotar();
    dibujar();
  }

  function agregarForma(id) {
    cerrarEscritura(true);
    enCurso = null;
    // Al lado de lo que ya hay, si entra; si no, en el medio.
    const c = cajaDe(dibujo.trazos);
    const centro = c && LIENZO.ancho - c.x2 > 340 ? [c.x2 + 190, LIENZO.alto / 2] : [LIENZO.ancho / 2, LIENZO.alto / 2];
    const r = ponerForma(dibujo.trazos, id, centro);
    dibujo.trazos = r.trazos;
    elegidos = r.indices;
    herramienta = 'elegir';
    anotar();
    dibujar();
  }

  function terminarPlegado() {
    const puntos = enCurso.puntos;
    enCurso = null;
    if (puntos.length < 2) return;
    const r = ponerPlegado(dibujo.trazos, puntos);
    dibujo.trazos = r.trazos;
    elegidos = r.indices;
    herramienta = 'elegir';
    anotar();
  }

  // ---------- escribir una medida o un texto sobre el dibujo ----------

  let escritura = null; // { campo, indice, nuevo }
  function escribir(indice, nuevo = false) {
    cerrarEscritura(true);
    const t = dibujo.trazos[indice];
    if (!t) return;
    const [x, y] = t.tipo === 'cota' ? posicionDelNumero(t) : t.puntos[0];
    const actual = t.tipo === 'cota' ? textoDeCota(t, dibujo) : t.texto;
    const campo = h('input', {
      type: 'text', class: `croquis-escribir${t.tipo === 'texto' ? ' de-texto' : ''}`, maxlength: 60, autocomplete: 'off', value: actual === SIN_MEDIDA ? '' : actual,
      inputmode: t.tipo === 'cota' ? 'decimal' : 'text',
      placeholder: t.tipo === 'cota' ? 'cm' : 'Escribí acá', 'aria-label': t.tipo === 'cota' ? 'Medida en cm' : 'Texto',
      style: `left:${Math.min(90, Math.max(t.tipo === 'texto' ? 1 : 8, (x / LIENZO.ancho) * 100))}%;top:${Math.min(95, Math.max(5, (y / LIENZO.alto) * 100))}%`,
      onkeydown: (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          const { indice: i } = escritura;
          cerrarEscritura(true);
          // Enter = la próxima medida que falta: una forma se completa de corrido.
          const sigue = t.tipo === 'cota' ? proximaSinMedida(dibujo.trazos, i) : -1;
          if (sigue >= 0) escribir(sigue);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cerrarEscritura(false);
        }
      },
      onblur: () => cerrarEscritura(true),
    });
    escritura = { campo, indice, nuevo, actual };
    marco.append(campo);
    campo.focus();
    campo.select();
  }

  function cerrarEscritura(guardar) {
    if (!escritura) return;
    const { campo, indice, nuevo, actual } = escritura;
    escritura = null; // antes de sacar el campo: sacarlo dispara "blur"
    const texto = campo.value.trim();
    campo.remove();
    const t = dibujo.trazos[indice];
    if (t?.tipo === 'texto' && (!texto || (!guardar && nuevo))) {
      dibujo.trazos = dibujo.trazos.filter((_, i) => i !== indice); // un texto vacío no queda
      elegidos = [];
    } else if (t && guardar && texto !== actual) {
      if (t.tipo === 'texto') t.texto = texto;
      else if (texto) { t.texto = texto; delete t.auto; }
      else if (t.auto || actual !== SIN_MEDIDA) { t.auto = true; delete t.texto; } // borrarla = que se mida sola
    }
    anotar();
    dibujar();
  }

  // ---------- mouse, lápiz o dedo ----------

  lienzo.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || gesto) return;
    e.preventDefault();
    cerrarEscritura(true);
    const p = punto(e);
    if (herramienta !== 'elegir' && puntosDelCroquis(dibujo) >= MAXIMO_PUNTOS) { mostrarAviso('El dibujo ya es muy grande: borrá algo o simplificalo.', 'error'); return; }
    lienzo.setPointerCapture(e.pointerId);
    gesto = { id: e.pointerId, desde: p, movio: false };

    if (herramienta === 'elegir') {
      const cerca = agarres().map((a) => ({ ...a, d: Math.hypot(a.x - p[0], a.y - p[1]) })).filter((a) => a.d <= alcance(e) + 6).sort((a, b) => a.d - b.d)[0];
      gesto.original = copiar(dibujo.trazos);
      if (cerca) { Object.assign(gesto, { tipo: cerca.tipo, agarre: cerca }); return; }
      const i = trazoEnPunto(dibujo.trazos, p, alcance(e) + 4);
      const c = elegidos.length ? cajaDe(elegidos.map((k) => dibujo.trazos[k])) : null;
      if (i >= 0) { gesto.tocado = i; if (!elegidos.includes(i)) elegidos = indicesDelGrupo(dibujo.trazos, i); gesto.tipo = 'mover'; }
      else if (c && p[0] >= c.x1 && p[0] <= c.x2 && p[1] >= c.y1 && p[1] <= c.y2) gesto.tipo = 'mover'; // adentro de lo elegido
      else elegidos = [];
      dibujar();
      return;
    }
    if (herramienta === 'texto') { gesto.tipo = 'texto'; return; }
    if (herramienta === 'plegado') {
      gesto.tipo = 'plegado';
      if (!enCurso) { enCurso = { tipo: 'plegado', puntos: [acomodar(p, null, e)] }; gesto.recien = true; }
      else enCurso.hasta = acomodar(p, enCurso.puntos[enCurso.puntos.length - 1], e);
      dibujar();
      return;
    }
    gesto.tipo = 'dibujar';
    const q = herramienta === 'lapiz' ? p : acomodar(p, null, e);
    enCurso = { tipo: herramienta, puntos: herramienta === 'lapiz' ? [q] : [q, q], ...(herramienta === 'cota' ? { auto: true } : {}) };
    if (herramienta === 'arco') enCurso.puntos = [q, q, q];
    dibujar();
  });

  lienzo.addEventListener('pointermove', (e) => {
    const p = punto(e);
    if (!gesto) {
      // Con el mouse, el plegado muestra hacia dónde va antes de tocar.
      if (enCurso?.tipo === 'plegado') { enCurso.hasta = acomodar(p, enCurso.puntos[enCurso.puntos.length - 1], e); dibujar(); }
      return;
    }
    if (gesto.id !== e.pointerId) return;
    if (!gesto.movio && Math.hypot(p[0] - gesto.desde[0], p[1] - gesto.desde[1]) < 5) return;
    gesto.movio = true;
    if (gesto.tipo === 'dibujar') {
      const [a] = enCurso.puntos;
      if (enCurso.tipo === 'lapiz') enCurso.puntos.push(p);
      else {
        const b = acomodar(p, enCurso.tipo === 'rect' ? null : a, e);
        enCurso.puntos = enCurso.tipo === 'arco' ? [a, [(a[0] + b[0]) / 2 + (b[1] - a[1]) / 4, (a[1] + b[1]) / 2 - (b[0] - a[0]) / 4], b] : [a, b];
      }
    } else if (gesto.tipo === 'plegado') {
      enCurso.hasta = acomodar(p, enCurso.puntos[enCurso.puntos.length - 1], e);
    } else if (gesto.tipo === 'mover') {
      const suelto = !conIman || e.shiftKey;
      const redondo = (n) => (suelto ? n : Math.round(n / (CUADRADITO / 2)) * (CUADRADITO / 2));
      const c = cajaDe(elegidos.map((i) => gesto.original[i]));
      // No se pierde nada fuera de la hoja.
      const dx = Math.max(-c.x1, Math.min(LIENZO.ancho - c.x2, redondo(p[0] - gesto.desde[0])));
      const dy = Math.max(-c.y1, Math.min(LIENZO.alto - c.y2, redondo(p[1] - gesto.desde[1])));
      dibujo.trazos = moverTrazos(gesto.original, elegidos, dx, dy);
    } else if (gesto.tipo === 'esquina') {
      const c = cajaDe(elegidos.map((i) => gesto.original[i]).filter((t) => t.tipo !== 'texto'));
      const q = conIman && !e.shiftKey ? [Math.round(p[0] / 12.5) * 12.5, Math.round(p[1] / 12.5) * 12.5] : p;
      dibujo.trazos = estirarTrazos(gesto.original, elegidos, q[0] - c.x1, q[1] - c.y1);
    } else if (gesto.tipo === 'punto') {
      const { trazo, k } = gesto.agarre;
      const t = gesto.original[trazo];
      const otro = t.puntos[k === 0 ? 1 : k - 1];
      const puntos = t.puntos.map((y, j) => (j === k ? acomodar(p, t.tipo === 'rect' ? null : otro, e, elegidos) : y));
      if (puntos.some((y, j) => j && Math.hypot(y[0] - puntos[j - 1][0], y[1] - puntos[j - 1][1]) < 4)) return; // no se aplasta
      dibujo.trazos = figuraElegida(gesto.original, elegidos) === trazo
        ? cambiarFigura(gesto.original, elegidos, trazo, puntos)
        : gesto.original.map((x, i) => (i === trazo ? { ...x, puntos } : x));
    }
    dibujar();
  });

  function soltar(e) {
    if (!gesto || gesto.id !== e.pointerId) return;
    const g = gesto;
    gesto = null;
    const p = punto(e);
    if (g.tipo === 'dibujar') {
      const t = enCurso;
      enCurso = null;
      if (t.tipo === 'lapiz') t.puntos = simplificarTrazo(t.puntos);
      const a = t.puntos[0];
      const b = t.puntos[t.puntos.length - 1];
      const largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // Un toque sin arrastrar no deja una línea de largo 0.
      if (t.tipo === 'lapiz' ? t.puntos.length >= 2 : largo >= 4) {
        if (SE_MIDEN_SOLOS.includes(t.tipo)) dibujo.trazos = ponerConMedidas(dibujo.trazos, t).trazos;
        else dibujo.trazos.push(t);
        anotar();
        dibujar();
        if (t.tipo === 'cota') escribir(dibujo.trazos.length - 1);
        return;
      }
      if (DE_DOS_PUNTOS.includes(t.tipo)) mostrarAviso('Apoyá, arrastrá y soltá.', 'info', 3);
    } else if (g.tipo === 'plegado') {
      const ultimo = enCurso.puntos[enCurso.puntos.length - 1];
      const nuevo = enCurso.hasta || ultimo;
      if (Math.hypot(nuevo[0] - ultimo[0], nuevo[1] - ultimo[1]) >= 4) { enCurso.puntos.push(nuevo); enCurso.hasta = null; }
      else if (!g.recien) terminarPlegado();   // tocó el último punto: terminó
    } else if (g.tipo === 'texto') {
      dibujo.trazos.push({ tipo: 'texto', puntos: [p], texto: '' });
      dibujar();
      escribir(dibujo.trazos.length - 1, true);
      return;
    } else if (g.tipo) {
      if (g.movio) anotar();
      else if (g.tocado !== undefined && ['cota', 'texto'].includes(dibujo.trazos[g.tocado]?.tipo)) { dibujar(); escribir(g.tocado); return; }
    }
    dibujar();
  }
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', (e) => {
    if (!gesto || gesto.id !== e.pointerId) return;
    if (gesto.original) dibujo.trazos = gesto.original;
    if (enCurso?.tipo !== 'plegado') enCurso = null;
    gesto = null;
    dibujar();
  });

  // ---------- salir ----------

  function listo() {
    cerrarEscritura(true);
    if (enCurso?.tipo === 'plegado') terminarPlegado();
    const faltan = medidasSinCompletar(dibujo);
    const quedan = faltan === 1 ? 'Queda 1 medida' : `Quedan ${faltan} medidas`;
    if (faltan && exigirMedidas) mostrarAviso(`${quedan} sin completar: hacen falta para guardar el dibujo.`, 'error', 6);
    if (faltan && (exigirMedidas || !confirmar(`${quedan} sin completar. Podés guardar el dibujo, pero no agregar la pieza a la nota hasta completarlas. ¿Guardar igual?`))) {
      dibujar();
      escribir(proximaSinMedida(dibujo.trazos));
      return;
    }
    const limpio = limpiarCroquis(dibujo);
    cerrar();
    alGuardar(limpio.trazos.length ? limpio : null);
  }

  function cancelar() {
    if (JSON.stringify(limpiarCroquis(dibujo).trazos) !== JSON.stringify(inicial.trazos) && !confirmar('¿Salir sin guardar el dibujo?')) return;
    cerrar();
  }

  /** Escape va de a uno: suelta el plegado, suelta lo elegido y recién después sale. */
  function escape() {
    if (enCurso) { enCurso = null; gesto = null; dibujar(); return; }
    if (elegidos.length) { elegidos = []; dibujar(); return; }
    cancelar();
  }

  const empujar = (dx, dy) => () => { if (elegidos.length) { dibujo.trazos = moverTrazos(dibujo.trazos, elegidos, dx, dy); anotar(); dibujar(); } };

  // ---------- armado ----------

  const botonDeshacer = h('button', { type: 'button', class: 'boton chico', onclick: deshacer }, 'Deshacer', etiquetaAtajo('Ctrl+Z'));
  const botonRehacer = h('button', { type: 'button', class: 'boton chico', onclick: rehacer }, 'Rehacer', etiquetaAtajo('Ctrl+Y'));
  const botonFaltan = h('button', { type: 'button', class: 'boton chico croquis-faltan', hidden: true, onclick: () => escribir(proximaSinMedida(dibujo.trazos)) });
  const raiz = h('div', { class: 'croquis-ventana', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tablero de dibujo' },
    h('div', { class: 'croquis-contenido' },
      h('header', { class: 'croquis-encabezado' },
        h('h2', {}, `Dibujar: ${titulo}`),
        h('div', { class: 'barra-botones' },
          h('label', { class: 'croquis-escala' }, 'Cada cuadradito es ', selector(ESCALAS_CM.map((n) => ({ valor: n, texto: `${formatearCorto(n)} cm` })), dibujo.escalaCm, {
            'aria-label': 'Escala: cuántos centímetros vale un cuadradito',
            onchange: (e) => { dibujo.escalaCm = Number(e.target.value); anotar(); dibujar(); },
          })),
          h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { conIman = e.target.checked; } }), ' Imán'),
          botonDeshacer, botonRehacer,
          h('button', { type: 'button', class: 'boton chico peligro', onclick: () => {
            if (!dibujo.trazos.length || !confirmar('¿Borrar todo el dibujo?')) return;
            dibujo.trazos = []; elegidos = []; enCurso = null; anotar(); dibujar();
          } }, 'Borrar todo'))),
      h('div', { class: 'croquis-cuerpo' },
        h('div', { class: 'croquis-herramientas', role: 'toolbar', 'aria-label': 'Herramientas' }, botonesHerramienta),
        h('div', { class: 'croquis-centro' }, marco),
        h('div', { class: 'croquis-formas' },
          h('h3', {}, 'Formas para empezar'),
          h('div', { class: 'croquis-lista-formas' }, FORMAS.map((f) => h('button', { type: 'button', class: 'croquis-forma', 'data-forma': f.id, onclick: () => agregarForma(f.id) },
            h('span', { html: miniaturaDeForma(f) }), f.nombre))))),
      h('footer', { class: 'croquis-pie' },
        h('div', { class: 'croquis-ayuda' }, barraElegido, botonFaltan, pista),
        h('div', { class: 'barra-botones' },
          h('button', { type: 'button', class: 'boton', onclick: cancelar }, 'Cancelar'),
          h('button', { type: 'button', class: 'boton principal', 'data-accion': 'guardar-croquis', onclick: listo }, 'Guardar el dibujo', etiquetaAtajo('Ctrl+Enter'))))));
  document.body.append(raiz);
  const fuera = { soloFueraDeCampos: true };
  const quitarAtajos = registrarAtajos('Tablero de dibujo', [
    { teclas: 'Ctrl+Z', descripcion: 'Deshacer', accion: deshacer, ...fuera },
    { teclas: 'Ctrl+Y', descripcion: 'Rehacer', accion: rehacer, ...fuera },
    { teclas: 'Ctrl+Enter', descripcion: 'Guardar el dibujo', accion: listo },
    { teclas: 'Delete', descripcion: 'Borrar lo elegido', accion: borrarElegidos, ...fuera },
    { teclas: 'ArrowLeft', descripcion: 'Correr lo elegido', accion: empujar(-5, 0), ...fuera },
    { teclas: 'ArrowRight', descripcion: 'Correr lo elegido', accion: empujar(5, 0), ...fuera },
    { teclas: 'ArrowUp', descripcion: 'Correr lo elegido', accion: empujar(0, -5), ...fuera },
    { teclas: 'ArrowDown', descripcion: 'Correr lo elegido', accion: empujar(0, 5), ...fuera },
    { teclas: 'Escape', descripcion: 'Soltar lo elegido o cerrar sin guardar', accion: escape },
  ]);
  function cerrar() { quitarAtajos(); escritura = null; raiz.remove(); }

  usar(herramienta);
  if (completar && medidasSinCompletar(dibujo)) escribir(proximaSinMedida(dibujo.trazos));
  return { cerrar };
}
