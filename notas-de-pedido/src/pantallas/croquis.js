// =============================================================
// croquis.js
// Editor de CROQUIS a mano para trabajos especiales (gabinete, tapa cielo, replegado, ramal…),
// como el dibujo que hoy se hace en el talonario. Funciona con mouse, lápiz o dedo.
//
// Herramientas: lápiz (a mano alzada), línea, rectángulo, círculo, cota (línea con flechitas y
// su medida) y texto. Deshacer, borrar todo y Listo. Lo dibujado se guarda en renglon.croquis
// (ver vistas2d/croquisSvg.js) y se imprime debajo de la descripción.
// =============================================================

import { h, mostrarAviso, confirmar } from './util.js';
import { registrarAtajos, etiquetaAtajo } from './atajos.js';
import { svgDelCroquis, limpiarCroquis, simplificarTrazo, puntosDelCroquis, LIENZO, MAXIMO_PUNTOS } from '../vistas2d/croquisSvg.js';

const HERRAMIENTAS = [
  { id: 'lapiz', texto: '✎ Lápiz', ayuda: 'Dibujá a mano alzada' },
  { id: 'linea', texto: '╱ Línea', ayuda: 'Arrastrá de un punto al otro' },
  { id: 'rect', texto: '▭ Rectángulo', ayuda: 'Arrastrá de una esquina a la opuesta' },
  { id: 'circulo', texto: '◯ Círculo', ayuda: 'Arrastrá del centro al borde' },
  { id: 'cota', texto: '↔ Cota', ayuda: 'Escribí la medida y arrastrá entre los dos puntos' },
  { id: 'texto', texto: 'T Texto', ayuda: 'Escribí el texto y tocá donde va' },
];

/**
 * Abre el editor encima de todo.
 * @param {{croquis?: object, alGuardar: (croquis|null) => void}} opciones
 */
export function abrirCroquis({ croquis, alGuardar }) {
  let dibujo = limpiarCroquis(croquis);
  let herramienta = 'lapiz';
  let enCurso = null;  // trazo que se está dibujando

  const lienzo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lienzo.setAttribute('viewBox', `0 0 ${LIENZO.ancho} ${LIENZO.alto}`);
  lienzo.setAttribute('class', 'croquis-lienzo');
  lienzo.setAttribute('role', 'img');
  lienzo.setAttribute('aria-label', 'Lienzo del croquis');

  const campoTexto = h('input', { type: 'text', class: 'croquis-campo-texto', maxlength: 40, placeholder: 'Medida o texto (ej.: 40, Ø125, espalda abierta)', 'aria-label': 'Medida o texto' });
  const ayudaHerramienta = h('span', { class: 'texto-chico' });
  const botonesHerramienta = HERRAMIENTAS.map((x) => h('button', {
    type: 'button', class: 'boton chico', 'data-herramienta': x.id, title: x.ayuda,
    onclick: () => elegir(x.id),
  }, x.texto));

  function elegir(id) {
    herramienta = id;
    botonesHerramienta.forEach((b) => b.classList.toggle('elegido', b.dataset.herramienta === id));
    const info = HERRAMIENTAS.find((x) => x.id === id);
    ayudaHerramienta.textContent = info.ayuda;
    campoTexto.hidden = id !== 'cota' && id !== 'texto';
    if (!campoTexto.hidden) campoTexto.focus();
  }

  function dibujar() {
    const conCurso = enCurso ? { ...dibujo, trazos: dibujo.trazos.concat(enCurso) } : dibujo;
    const svg = svgDelCroquis(conCurso, { ancho: LIENZO.ancho });
    // Se reemplaza solo el contenido (el lienzo conserva sus eventos).
    lienzo.innerHTML = `<rect x="0" y="0" width="${LIENZO.ancho}" height="${LIENZO.alto}" fill="#fff"/>`
      + cuadricula() + (svg ? svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') : '');
  }

  function cuadricula() {
    const lineas = [];
    for (let x = 50; x < LIENZO.ancho; x += 50) lineas.push(`<line x1="${x}" y1="0" x2="${x}" y2="${LIENZO.alto}" stroke="#e8edf2"/>`);
    for (let y = 50; y < LIENZO.alto; y += 50) lineas.push(`<line x1="0" y1="${y}" x2="${LIENZO.ancho}" y2="${y}" stroke="#e8edf2"/>`);
    return lineas.join('');
  }

  /** Punto del lienzo (en sus coordenadas) donde está el puntero. */
  function punto(evento) {
    const caja = lienzo.getBoundingClientRect();
    const x = ((evento.clientX - caja.left) / caja.width) * LIENZO.ancho;
    const y = ((evento.clientY - caja.top) / caja.height) * LIENZO.alto;
    return [Math.round(Math.max(0, Math.min(LIENZO.ancho, x)) * 10) / 10, Math.round(Math.max(0, Math.min(LIENZO.alto, y)) * 10) / 10];
  }

  lienzo.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const p = punto(e);
    if (puntosDelCroquis(dibujo) >= MAXIMO_PUNTOS) { mostrarAviso('El croquis ya es muy grande: borrá algo o simplificalo.', 'error'); return; }
    if (herramienta === 'texto') {
      const texto = campoTexto.value.trim();
      if (!texto) { mostrarAviso('Escribí primero el texto (arriba) y después tocá dónde va.', 'info'); campoTexto.focus(); return; }
      dibujo.trazos.push({ tipo: 'texto', puntos: [p], texto });
      campoTexto.value = '';
      dibujar();
      return;
    }
    if (herramienta === 'cota' && !campoTexto.value.trim()) {
      mostrarAviso('Escribí primero la medida (arriba) y después arrastrá la cota.', 'info');
      campoTexto.focus();
      return;
    }
    lienzo.setPointerCapture(e.pointerId);
    enCurso = { tipo: herramienta, puntos: [p, p], ...(herramienta === 'cota' ? { texto: campoTexto.value.trim() } : {}) };
    if (herramienta === 'lapiz') enCurso.puntos = [p];
    dibujar();
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!enCurso) return;
    const p = punto(e);
    if (enCurso.tipo === 'lapiz') enCurso.puntos.push(p);
    else enCurso.puntos[1] = p;
    dibujar();
  });
  const terminarTrazo = () => {
    if (!enCurso) return;
    const t = enCurso;
    enCurso = null;
    if (t.tipo === 'lapiz') t.puntos = simplificarTrazo(t.puntos);
    const [a, b] = t.puntos;
    const largo = b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
    // Un toque sin arrastrar no deja una línea de largo 0 (salvo un punto a mano alzada).
    if (t.tipo === 'lapiz' ? t.puntos.length >= 2 : largo >= 4) {
      dibujo.trazos.push(t);
      if (t.tipo === 'cota') campoTexto.value = '';
    }
    dibujar();
  };
  lienzo.addEventListener('pointerup', terminarTrazo);
  lienzo.addEventListener('pointercancel', terminarTrazo);

  function deshacer() {
    dibujo.trazos.pop();
    dibujar();
  }

  function borrarTodo() {
    if (dibujo.trazos.length && !confirmar('¿Borrar todo el croquis?')) return;
    dibujo = limpiarCroquis(null);
    dibujar();
  }

  function listo() {
    const limpio = limpiarCroquis(dibujo);
    cerrar();
    alGuardar(limpio.trazos.length ? limpio : null);
  }

  function cancelar() {
    if (dibujo.trazos.length !== limpiarCroquis(croquis).trazos.length && !confirmar('¿Salir sin guardar el croquis?')) return;
    cerrar();
  }

  const raiz = h('div', { class: 'croquis-ventana', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Croquis a mano' },
    h('div', { class: 'croquis-contenido' },
      h('header', { class: 'croquis-encabezado' },
        h('h2', {}, 'Croquis del trabajo'),
        h('span', { class: 'texto-chico' }, 'Dibujalo como en el talonario: forma, medidas y lo que haga falta aclarar.')),
      h('div', { class: 'croquis-herramientas barra-botones' }, botonesHerramienta,
        h('button', { type: 'button', class: 'boton chico', onclick: deshacer }, 'Deshacer', etiquetaAtajo('Ctrl+Z')),
        h('button', { type: 'button', class: 'boton chico peligro', onclick: borrarTodo }, 'Borrar todo')),
      h('div', { class: 'croquis-texto-fila' }, campoTexto, ayudaHerramienta),
      h('div', { class: 'croquis-marco' }, lienzo),
      h('footer', { class: 'barra-botones' },
        h('button', { type: 'button', class: 'boton', onclick: cancelar }, 'Cancelar', etiquetaAtajo('Escape')),
        h('button', { type: 'button', class: 'boton grande principal', onclick: listo }, 'Listo: guardar el croquis'))));
  document.body.append(raiz);
  const quitarAtajos = registrarAtajos('Croquis', [
    { teclas: 'Ctrl+Z', descripcion: 'Deshacer el último trazo', accion: deshacer },
    { teclas: 'Escape', descripcion: 'Cerrar sin guardar', accion: cancelar },
  ]);
  function cerrar() { quitarAtajos(); raiz.remove(); }

  elegir('lapiz');
  dibujar();
  return { cerrar };
}
