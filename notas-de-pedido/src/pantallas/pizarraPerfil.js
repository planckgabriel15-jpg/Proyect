// =============================================================
// pizarraPerfil.js
// El dibujo 2D acotado como HERRAMIENTA: el plegado se arma y se corrige sobre el dibujo.
//   - arrastrar un punto: estira o gira ese tramo (el resto acompaña sin deformarse);
//   - arrastrar un "+" de las puntas: sale un tramo nuevo;
//   - tocar una medida o un ángulo: se escribe ahí mismo, en la barra de abajo;
//   - "Dibujar de cero" / "Seguir dibujando": tocar punto por punto, como sobre papel cuadriculado.
// Todo lo que se hace acá pasa por la tabla de tramos: Deshacer y Rehacer son los mismos, y la
// tabla queda como alternativa sin arrastrar (WCAG 2.2, criterio 2.5.7).
// Las cuentas están en logica/pizarra.js.
// =============================================================

import { h, selector } from './util.js';
import { registrarAtajos } from './atajos.js';
import { svgDelPerfil, encuadrePerfil, grillaEnCm } from '../vistas2d/perfilSvg.js';
import { calcularGeometria, calcularLimites, giroEnTramo } from '../logica/geometria.js';
import { moverVertice, trazarTramo, invertirPliegue, puntaLibre, PASOS_IMAN } from '../logica/pizarra.js';
import { cambiarTramo, borrarTramo, insertarTramoDespues, copiarPerfil } from '../logica/perfil.js';
import { crearCorteLaser } from '../logica/corteLaser.js';
import { leerNumero, formatearCorto } from '../logica/numeros.js';
import { NOMBRES_TIPO } from './editorTramos.js';

const ANCHO = 640;
const ALTO = 420;
/** Hoja en blanco: cuánto se ve al empezar a dibujar de cero (cm). */
const HOJA_CM = { ancho: 44, alto: 28 };
const ANGULOS_COMUNES = [45, 90, 135];

/**
 * @param {{
 *   config: object,
 *   editor: () => object,             // la tabla de tramos (editorTramos.js): dueña del perfil y del historial
 *   opcionesSvg: () => object,        // resaltado, pintura y frente con los que se dibuja
 *   alElegir: (indice) => void,       // tramo elegido en el dibujo
 *   pasoCm?: number, alCambiarPaso?: (cm) => void,   // imán recordado del vendedor
 * }} opciones
 */
export function crearPizarra(opciones) {
  const { config } = opciones;
  let pasoCm = PASOS_IMAN.includes(opciones.pasoCm) ? opciones.pasoCm : config.dibujo.imanCuadriculaCm;
  let trazando = false;         // modo "dibujar punto por punto"
  let arranque = null;          // hoja vacía: ya se marcó el primer punto
  let vistaFija = null;         // encuadre mientras se arrastra o se traza (la escala no salta)
  let arrastre = null;
  let fantasma = null;          // tramo que todavía no se soltó (línea cortada)
  let quitarAtajos = null;

  const editor = () => opciones.editor();
  const perfil = () => editor().perfilActual();

  const zona = h('div', { class: 'zona-svg pizarra', 'data-pizarra': 'si' });
  const barraTramo = h('div', { class: 'pizarra-tramo' });
  const barra = h('div', { class: 'barra-botones pizarra-barra' });
  const elemento = h('div', { class: 'pizarra-caja' }, barra, zona, barraTramo);

  // ---------- encuadre ----------

  function vistaActual() {
    if (vistaFija) return vistaFija;
    const p = perfil();
    if (!p.tramos.length || trazando) return vistaDeHoja(p);
    return encuadrePerfil(p, { config, ancho: ANCHO, alto: ALTO });
  }

  /** Encuadre para trazar: la pieza con lugar alrededor para seguir. */
  function vistaDeHoja(p) {
    const caja = calcularLimites(calcularGeometria(p, config).puntos);
    const ancho = Math.max(HOJA_CM.ancho, caja.ancho + 16);
    const alto = Math.max(HOJA_CM.alto, caja.alto + 12);
    const cx = (caja.minX + caja.maxX) / 2;
    const cy = (caja.minY + caja.maxY) / 2;
    return encuadrePerfil(p, { config, ancho: ANCHO, alto: ALTO, limites: { minX: cx - ancho / 2, maxX: cx + ancho / 2, minY: cy - alto / 2, maxY: cy + alto / 2, ancho, alto } });
  }

  const aPx = (p, v = vistaActual()) => ({ x: v.x0 + p.x * v.escala, y: v.y0 - p.y * v.escala });
  const aCm = (p, v = vistaActual()) => ({ x: (p.x - v.x0) / v.escala, y: (v.y0 - p.y) / v.escala });
  /** La vista corrida para que el punto `despues` del perfil nuevo quede donde estaba `antes`. */
  const correrVista = (v, antes, despues) => ({ ...v, x0: v.x0 + (antes.x - despues.x) * v.escala, y0: v.y0 - (antes.y - despues.y) * v.escala });

  /** Dónde está el puntero, en las unidades del dibujo (el SVG puede estar achicado o con márgenes). */
  function puntoSvg(e) {
    const svg = zona.querySelector('svg');
    const m = svg?.getScreenCTM();
    if (!m) return { x: 0, y: 0, porPx: 1 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y, porPx: 1 / m.a };
  }

  // ---------- dibujo ----------

  function manijas(p, v) {
    if (!p.tramos.length) return [];
    const { segmentos } = calcularGeometria(p, config);
    const lista = segmentos.map((s, i) => ({ tipo: 'vertice', vertice: i + 1, ...aPx(s.fin, v) }));
    lista.unshift({ tipo: 'vertice', vertice: 0, ...aPx(segmentos[0].inicio, v) });
    const afuera = (s, signo) => {
      const r = (s.direccion * Math.PI) / 180;
      return { dx: Math.cos(r) * 30 * signo, dy: -Math.sin(r) * 30 * signo };
    };
    for (const [extremo, s, punto, signo] of [['inicio', segmentos[0], segmentos[0].inicio, -1], ['fin', segmentos[segmentos.length - 1], segmentos[segmentos.length - 1].fin, 1]]) {
      if (!puntaLibre(p, extremo)) continue;
      const o = aPx(punto, v);
      const d = afuera(s, signo);
      lista.push({ tipo: 'mas', extremo, x: o.x + d.dx, y: o.y + d.dy });
    }
    return lista;
  }

  function dibujar() {
    const p = perfil();
    const v = vistaActual();
    const svg = svgDelPerfil(p, { config, ancho: ANCHO, alto: ALTO, interactivo: true, grilla: true, vista: v,
      separacionCota: zona.clientWidth && zona.clientWidth < 500 ? 28 : 18, ...opciones.opcionesSvg() });
    const r = (n) => Math.round(n * 10) / 10;
    const capa = [];
    if (!p.tramos.length) {
      // svgDelPerfil vacío no trae cuadrícula: se arma la hoja en blanco acá.
      zona.innerHTML = hojaVacia(v, r);
    } else {
      if (!trazando) {
        for (const m of manijas(p, v)) {
          if (m.tipo === 'vertice') capa.push(`<circle class="manija${arrastre?.vertice === m.vertice ? ' agarrada' : ''}" data-vertice="${m.vertice}" cx="${r(m.x)}" cy="${r(m.y)}" r="6"/>`);
          else if (!arrastre) capa.push(`<g class="manija-mas" data-mas="${m.extremo}"><circle cx="${r(m.x)}" cy="${r(m.y)}" r="11"/><path d="M${r(m.x - 5)},${r(m.y)}h10M${r(m.x)},${r(m.y - 5)}v10"/></g>`);
        }
      } else {
        const { segmentos } = calcularGeometria(p, config);
        const fin = aPx(segmentos[segmentos.length - 1].fin, v);
        capa.push(`<circle class="manija agarrada" cx="${r(fin.x)}" cy="${r(fin.y)}" r="7"/>`);
        if (fantasma) {
          const { segmentos: nuevos } = calcularGeometria(fantasma.perfil, config);
          const s = nuevos[fantasma.indice];
          capa.push(lineaFantasma(aPx(s.inicio, v), aPx(s.fin, v), s.tramo, fantasma.indice, r));
        }
      }
      zona.innerHTML = svg.replace(/<\/svg>\s*$/, `${capa.join('')}</svg>`);
    }
    zona.classList.toggle('trazando', trazando);
    dibujarBarra(p);
    dibujarBarraTramo(p);
  }

  function hojaVacia(v, r) {
    const partes = [grillaEnCm(v, ANCHO, ALTO)];
    if (arranque) {
      const o = aPx({ x: 0, y: 0 }, v);
      partes.push(`<circle class="manija agarrada" cx="${r(o.x)}" cy="${r(o.y)}" r="7"/>`);
      if (fantasma) {
        const s = calcularGeometria(fantasma.perfil, config).segmentos[0];
        partes.push(lineaFantasma(aPx(s.inicio, v), aPx(s.fin, v), s.tramo, 0, r));
      }
    } else {
      partes.push(`<text class="pizarra-invitacion" x="${ANCHO / 2}" y="${ALTO / 2 - 8}" text-anchor="middle">Dibujá acá el perfil</text>`
        + `<text class="pizarra-invitacion chica" x="${ANCHO / 2}" y="${ALTO / 2 + 20}" text-anchor="middle">Apoyá, arrastrá hasta el primer pliegue y soltá. Cada cuadradito es 1 cm.</text>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ANCHO} ${ALTO}" class="perfil-svg" role="img" aria-label="Hoja cuadriculada para dibujar el perfil">${partes.join('')}</svg>`;
  }

  function lineaFantasma(a, b, tramo, indice, r) {
    const texto = `${formatearCorto(tramo.medidaCm)} cm${indice > 0 ? ` · ${formatearCorto(tramo.anguloPliegue, 0)}°` : ''}`;
    return `<line class="linea-previa" x1="${r(a.x)}" y1="${r(a.y)}" x2="${r(b.x)}" y2="${r(b.y)}"/>`
      + `<text class="texto-previo" x="${r(b.x)}" y="${r(b.y - 14)}" text-anchor="middle">${texto}</text>`;
  }

  // ---------- barras ----------

  let barraDibujada = '';
  function dibujarBarra(p) {
    const hist = editor().historial();
    // Solo se rehace si cambió algo: si no, el botón que se está tocando desaparecería abajo del dedo.
    const firma = JSON.stringify([trazando, p.tramos.length > 1, p.tramos.length > 0 && puntaLibre(p, 'fin'), hist, pasoCm]);
    if (firma === barraDibujada) return;
    barraDibujada = firma;
    const boton = (texto, accion, extra = {}) => h('button', { type: 'button', class: 'boton chico', onclick: accion, ...extra }, texto);
    const iman = h('label', { class: 'pizarra-iman' }, 'Imán ', selector(PASOS_IMAN.map((n) => ({ valor: n, texto: n === 1 ? '1 cm' : `${n * 10} mm` })), pasoCm, {
      'aria-label': 'Imán: de a cuánto se acomodan las medidas al arrastrar', title: 'Con Mayúsculas apretada se arrastra fino: 1 mm y 1°',
      onchange: (e) => { pasoCm = Number(e.target.value); opciones.alCambiarPaso?.(pasoCm); },
    }));
    barra.replaceChildren(...(trazando
      ? [boton('Listo, terminé de dibujar', () => terminarTrazo(), { class: 'boton chico principal', 'data-accion': 'terminar-trazo' })]
      : [
        p.tramos.length && puntaLibre(p, 'fin') ? boton('Seguir dibujando', () => empezarTrazo(), { 'data-accion': 'seguir-trazo' }) : null,
        !p.tramos.length ? null : boton('Dibujar de cero', () => dibujarDeCero(), { 'data-accion': 'dibujar-de-cero', title: 'Borra el perfil y lo dibujás punto por punto (se puede deshacer). Alt+M' }),
        p.tramos.length > 1 ? boton('Espejar', () => editor().acciones.espejar()) : null,
      ]).filter(Boolean),
    boton('Deshacer', () => { arranque = null; editor().acciones.deshacer(); }, { disabled: !hist.puedeDeshacer }),
    boton('Rehacer', () => editor().acciones.rehacer(), { disabled: !hist.puedeRehacer }),
    iman);
  }

  let tramoEnBarra = null;
  /** El tramo elegido, con todo lo que se le puede cambiar. Es la edición "sin arrastrar". */
  function dibujarBarraTramo(p) {
    const escribiendo = barraTramo.contains(document.activeElement) && ['INPUT', 'SELECT'].includes(document.activeElement.tagName);
    if (trazando || !p.tramos.length) {
      tramoEnBarra = null;
      barraTramo.replaceChildren(h('p', { class: 'texto-chico' }, !p.tramos.length && !arranque
        ? 'También podés tocar punto por punto, o cargar las medidas en la tabla.'
        : 'Tocá dónde termina cada tramo (o arrastrá hasta ahí). Para terminar, tocá de nuevo el último punto.'));
      return;
    }
    const i = Math.min(editor().obtenerSeleccionado() ?? 0, p.tramos.length - 1);
    if (escribiendo && tramoEnBarra === i) return; // no sacarle el campo de abajo a quien escribe
    tramoEnBarra = i;
    const tramo = p.tramos[i];
    const giro = giroEnTramo(p.tramos, i, config);
    const numero = (texto) => { const n = leerNumero(texto); return Number.isFinite(n) ? n : texto; };
    const campo = (texto, clase, valor, alEscribir) => h('label', {}, texto, h('input', {
      type: 'text', inputmode: 'decimal', class: clase, value: String(valor ?? '').replace('.', ','),
      onfocus: (e) => e.target.select(),
      oninput: (e) => editor().previsualizar(cambiarTramo(perfil(), i, alEscribir(numero(e.target.value))), i),
      onchange: () => editor().guardarPaso(),
      onkeydown: (e) => {
        if (e.key !== 'Enter' || e.ctrlKey) return;
        e.preventDefault();
        editor().guardarPaso();
        // Enter = la misma medida del tramo que sigue: se cargan todas de corrido.
        if (i + 1 < p.tramos.length) { e.target.blur(); elegir(i + 1); enfocar(clase === 'pizarra-angulo' ? 'angulo' : 'medida'); } else e.target.blur();
      },
    }));
    const cambiar = (nuevo, elegido = i) => editor().modificarPerfil(() => nuevo, elegido);
    const conAngulo = i > 0 && !giro.esVuelta;
    barraTramo.replaceChildren(
      h('strong', { class: 'pizarra-titulo' }, `Tramo ${i + 1} de ${p.tramos.length}`),
      campo('Medida (cm) ', 'pizarra-medida', tramo.medidaCm, (n) => ({ medidaCm: n })),
      conAngulo ? campo('Ángulo ', 'pizarra-angulo', tramo.anguloPliegue, (n) => ({ anguloPliegue: n })) : '',
      conAngulo ? h('span', { class: 'pizarra-angulos' }, ANGULOS_COMUNES.map((a) => h('button', {
        type: 'button', class: `boton chico${leerNumero(tramo.anguloPliegue) === a ? ' elegido' : ''}`, 'aria-pressed': String(leerNumero(tramo.anguloPliegue) === a),
        onclick: () => cambiar(cambiarTramo(perfil(), i, { anguloPliegue: a })),
      }, `${a}°`))) : '',
      i > 0 ? h('button', { type: 'button', class: 'boton chico', onclick: () => cambiar(invertirPliegue(perfil(), i)) }, 'Doblar para el otro lado') : '',
      h('label', {}, 'Tipo ', selector(NOMBRES_TIPO, tramo.tipo, { 'aria-label': `Tipo del tramo ${i + 1}`, onchange: (e) => { e.target.blur(); cambiar(cambiarTramo(perfil(), i, { tipo: e.target.value })); } })),
      h('label', {}, 'Láser ', selector([{ valor: '', texto: 'no' }, { valor: 'sinusoidal', texto: 'sinusoidal' }, { valor: 'trapezoidal', texto: 'trapezoidal' }], tramo.corteLaser?.tipo || '', {
        'aria-label': `Corte láser del tramo ${i + 1}`,
        onchange: (e) => { const tipo = e.target.value; e.target.blur(); cambiar(cambiarTramo(perfil(), i, { corteLaser: tipo ? crearCorteLaser(tipo, config) : null })); },
      })),
      h('button', { type: 'button', class: 'boton chico', title: 'Agrega un tramo después de este', onclick: () => { cambiar(insertarTramoDespues(perfil(), i, { medidaCm: 5, anguloPliegue: config.anguloPorDefecto }), i + 1); enfocar('medida'); } }, 'Insertar tramo'),
      h('button', { type: 'button', class: 'boton chico peligro', onclick: () => cambiar(borrarTramo(perfil(), i, config), Math.max(0, i - 1)) }, 'Borrar tramo'));
  }

  function elegir(indice) {
    opciones.alElegir(indice);
    dibujar();
  }

  function enfocar(que) {
    const campo = barraTramo.querySelector(`.pizarra-${que}`) || barraTramo.querySelector('.pizarra-medida');
    campo?.focus();
  }

  // ---------- trazar punto por punto ----------

  function empezarTrazo() {
    trazando = true;
    arranque = null;
    fantasma = null;
    vistaFija = vistaDeHoja(perfil());
    quitarAtajos ||= registrarAtajos('Dibujar el perfil', [
      { teclas: 'Escape', descripcion: 'Terminar de dibujar', accion: () => terminarTrazo() },
      { teclas: 'Enter', descripcion: 'Terminar de dibujar', accion: () => terminarTrazo(), soloFueraDeCampos: true },
    ]);
    dibujar();
  }

  function terminarTrazo() {
    trazando = false;
    arranque = null;
    fantasma = null;
    vistaFija = null;
    quitarAtajos?.();
    quitarAtajos = null;
    dibujar();
  }

  function dibujarDeCero() {
    if (perfil().tramos.length) {
      const vacio = copiarPerfil(perfil());
      vacio.tramos = [];
      vacio.direccionInicial = 'arriba';
      editor().modificarPerfil(() => vacio, 0);
    }
    empezarTrazo();
  }

  /** El tramo que quedaría si se suelta ahora. */
  function proponer(p, e) {
    return trazarTramo(perfil(), 'fin', aCm(p, vistaFija), config, { pasoCm, fino: e.shiftKey });
  }

  /** Si lo último que se dibujó quedó cerca del borde, se aleja la hoja para poder seguir. */
  function acomodarHoja() {
    const { puntos } = calcularGeometria(perfil(), config);
    const afuera = puntos.some((c) => { const q = aPx(c, vistaFija); return q.x < 36 || q.x > ANCHO - 36 || q.y < 36 || q.y > ALTO - 36; });
    if (afuera) vistaFija = vistaDeHoja(perfil());
  }

  // ---------- mouse, lápiz o dedo ----------

  /** Qué hay debajo del puntero (el punto más cercano gana: con el dedo no hace falta apuntar fino). */
  function queToco(e, p) {
    const lista = manijas(perfil(), vistaActual());
    const alcance = (e.pointerType === 'mouse' ? 14 : 26) * Math.max(1, Math.min(p.porPx, 1.8));
    let mejor = null;
    for (const m of lista) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d <= alcance && (!mejor || d < mejor.d)) mejor = { ...m, d };
    }
    const cota = e.target.closest?.('[data-cota]');
    const angulo = e.target.closest?.('[data-angulo]');
    if ((cota || angulo) && (!mejor || mejor.d > 8)) return cota ? { tipo: 'cota', indice: Number(cota.dataset.cota) } : { tipo: 'angulo', indice: Number(angulo.dataset.angulo) };
    if (mejor) return mejor;
    const tramo = e.target.closest?.('[data-tramo]');
    return tramo ? { tipo: 'tramo', indice: Number(tramo.dataset.tramo) } : null;
  }

  zona.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || arrastre) return;
    const p = puntoSvg(e);
    const actual = perfil();
    if (!actual.tramos.length && !trazando) empezarTrazo();
    if (trazando) {
      e.preventDefault();
      zona.setPointerCapture(e.pointerId);
      let recien = false;
      if (!perfil().tramos.length && !arranque) {
        // Primer punto: queda en la cuadrícula y pasa a ser el (0, 0) de la pieza.
        const c = aCm(p, vistaFija);
        arranque = { x: Math.round(c.x), y: Math.round(c.y) };
        vistaFija = { ...vistaFija, x0: vistaFija.x0 + arranque.x * vistaFija.escala, y0: vistaFija.y0 - arranque.y * vistaFija.escala };
        recien = true;
      }
      arrastre = { tipo: 'trazo', id: e.pointerId, desde: p, recien };
      dibujar();
      return;
    }
    const tocado = queToco(e, p);
    if (!tocado) return;
    if (tocado.tipo === 'vertice' || tocado.tipo === 'mas') {
      e.preventDefault();
      document.activeElement?.blur?.(); // lo que se estaba escribiendo queda guardado
      zona.setPointerCapture(e.pointerId);
      vistaFija = vistaActual();
      arrastre = { ...tocado, id: e.pointerId, desde: p, inicial: actual, vista: vistaFija, movio: false };
      return;
    }
    elegir(tocado.indice);
    if (tocado.tipo !== 'tramo') { e.preventDefault(); enfocar(tocado.tipo === 'angulo' ? 'angulo' : 'medida'); }
  });

  let pendiente = null;
  zona.addEventListener('pointermove', (e) => {
    const p = puntoSvg(e);
    if (trazando) {
      if (arrastre && arrastre.id !== e.pointerId) return;
      if (!perfil().tramos.length && !arranque) return;
      fantasma = proponer(p, e);
      dibujar();
      return;
    }
    if (!arrastre || arrastre.id !== e.pointerId) return;
    if (!arrastre.movio && Math.hypot(p.x - arrastre.desde.x, p.y - arrastre.desde.y) < 4) return;
    arrastre.movio = true;
    // Un solo cálculo por cuadro de pantalla, aunque lleguen muchos movimientos.
    const fino = e.shiftKey;
    if (pendiente) cancelAnimationFrame(pendiente);
    pendiente = requestAnimationFrame(() => { pendiente = null; if (arrastre) arrastrarHasta(p, fino); });
  });

  function arrastrarHasta(p, fino) {
    const { inicial, vista } = arrastre;
    const destino = aCm(p, vista);
    const iman = { pasoCm, fino };
    const res = arrastre.tipo === 'vertice'
      ? moverVertice(inicial, arrastre.vertice, destino, config, iman)
      : (trazarTramo(inicial, arrastre.extremo, destino, config, iman) || { perfil: inicial, indice: arrastre.extremo === 'inicio' ? 0 : inicial.tramos.length - 1 });
    // Si se mueve la punta del principio, lo que queda quieto es el resto de la pieza.
    const antes = calcularGeometria(inicial, config);
    const despues = calcularGeometria(res.perfil, config);
    vistaFija = vista;
    if (arrastre.tipo === 'vertice' && arrastre.vertice === 0) vistaFija = correrVista(vista, antes.segmentos[0].fin, despues.segmentos[0].fin);
    if (arrastre.tipo === 'mas' && arrastre.extremo === 'inicio' && res.perfil.tramos.length > inicial.tramos.length) vistaFija = correrVista(vista, antes.segmentos[0].inicio, despues.segmentos[0].fin);
    arrastre.indice = res.indice;
    editor().previsualizar(res.perfil, res.indice);
    opciones.alElegir(res.indice);
  }

  function soltar(e) {
    if (!arrastre || arrastre.id !== e.pointerId) return;
    const a = arrastre;
    const p = puntoSvg(e);
    if (a.tipo === 'trazo') {
      arrastre = null;
      const quieto = Math.hypot(p.x - a.desde.x, p.y - a.desde.y) < 8;
      if (a.recien && quieto) { dibujar(); return; }   // solo se marcó el primer punto
      const nuevo = proponer(p, e);
      fantasma = null;
      if (!nuevo) { if (perfil().tramos.length) terminarTrazo(); else dibujar(); return; } // tocó el último punto: terminó
      arranque = null;
      editor().previsualizar(nuevo.perfil, nuevo.indice);
      editor().guardarPaso();
      opciones.alElegir(nuevo.indice);
      acomodarHoja();
      dibujar();
      return;
    }
    if (pendiente) { cancelAnimationFrame(pendiente); pendiente = null; }
    if (a.movio) arrastrarHasta(p, e.shiftKey);
    arrastre = null;
    vistaFija = null;
    if (a.movio) {
      editor().guardarPaso();
      dibujar();
      return;
    }
    if (a.tipo === 'mas') {
      // Toque sin arrastrar: un tramo de 5 cm a escuadra, listo para escribirle la medida.
      const indice = a.extremo === 'inicio' ? 0 : a.inicial.tramos.length;
      const { segmentos } = calcularGeometria(a.inicial, config);
      const s = a.extremo === 'inicio' ? segmentos[0] : segmentos[segmentos.length - 1];
      const r = ((s.direccion + 90) * Math.PI) / 180;
      const punta = a.extremo === 'inicio' ? s.inicio : s.fin;
      const nuevo = trazarTramo(a.inicial, a.extremo, { x: punta.x + 5 * Math.cos(r), y: punta.y + 5 * Math.sin(r) }, config, { pasoCm: 1 });
      if (nuevo) editor().modificarPerfil(() => nuevo.perfil, indice);
      elegir(indice);
      enfocar('medida');
      return;
    }
    elegir(Math.max(0, a.vertice - 1));
  }
  zona.addEventListener('pointerup', soltar);
  zona.addEventListener('pointercancel', (e) => {
    if (!arrastre || arrastre.id !== e.pointerId) return;
    const a = arrastre;
    arrastre = null;
    if (a.tipo !== 'trazo') { vistaFija = null; if (a.movio) editor().previsualizar(a.inicial); }
    dibujar();
  });

  return {
    elemento,
    dibujar,
    dibujarDeCero,
    /** Saca los atajos si se cierra la ficha a mitad del dibujo. */
    cerrar() { quitarAtajos?.(); quitarAtajos = null; trazando = false; },
  };
}
