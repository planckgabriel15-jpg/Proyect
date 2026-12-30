// =============================================================
// taller.js (pantalla)
// TALLER DE CHAPA: se diseña una pieza especial con pliegues, cortes y agujeros, en 3D y en 2D a la
// vez. Se elige una herramienta, se toca la pieza (en cualquiera de las dos vistas) y se escriben las
// medidas: lo que va a quedar se ve en naranja antes de aplicarlo.
// Las cuentas están en logica/taller.js; acá solo se junta lo que se toca con lo que se escribe.
// =============================================================

import { h, selector, mostrarAviso, confirmar } from './util.js';
import { registrarAtajos, etiquetaAtajo } from './atajos.js';
import { formatearCorto, leerNumero, redondear } from '../logica/numeros.js';
import { puntoEnPoligono } from '../logica/poligonos.js';
import * as T from '../logica/taller.js';
import { svgDesplegado, svgIsometrico, acomodarDesplegado, aLaCara } from '../vistas2d/tallerSvg.js';
import { cargarTaller3d } from '../vistas3d/cargar3d.js';

const cm = (n) => formatearCorto(n, 1);
const texto = (n) => String(redondear(n, 2)).replace('.', ',');
const SIN_MOVIMIENTO = window.matchMedia('(prefers-reduced-motion: reduce)');

const icono = (d) => `<svg viewBox="0 0 40 30" width="34" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const HERRAMIENTAS = [
  { id: 'elegir', texto: 'Elegir', pista: 'Tocá una cara o un agujero para ver y cambiar sus medidas. En el 2D los agujeros se arrastran.', icono: '<path d="M13 5v18l5-5 4 8 3-2-4-7h7z"/>' },
  { id: 'parte', texto: 'Agregar parte', pista: 'Elegí con qué empezar y cargale las medidas.', icono: '<path d="M20 6v18M11 15h18"/>' },
  { id: 'plegar', texto: 'Plegar un lado', pista: 'Tocá el lado de donde nace el pliegue.', icono: '<path d="M6 24h20V8"/><path d="M26 24h8" stroke-dasharray="3 3"/>' },
  { id: 'doblar', texto: 'Doblar por línea', pista: 'Tocá dos puntos: por ahí se dobla la cara.', icono: '<path d="M5 22l12-14 18 4-12 14z"/><path d="M11 15l18 4" stroke-dasharray="3 3"/>' },
  { id: 'cortar', texto: 'Cortar', pista: 'Tocá dos puntos: se corta derecho y se saca un pedazo.', icono: '<circle cx="11" cy="8" r="4"/><circle cx="11" cy="22" r="4"/><path d="M14 11l18 12M14 19L32 7"/>' },
  { id: 'agujero', texto: 'Agujero', pista: 'Tocá dónde va el centro.', icono: '<path d="M5 5h30v20H5z"/><circle cx="20" cy="15" r="5"/>' },
  { id: 'calado', texto: 'Calado libre', pista: 'Tocá los puntos del contorno que se saca y cerralo tocando el primero.', icono: '<path d="M5 5h30v20H5z"/><path d="M13 19l3-9 8 2 3 7z"/>' },
  { id: 'esquina', texto: 'Esquina', pista: 'Tocá la punta que querés trabajar.', icono: '<path d="M6 26V6h16l12 10v10z"/>' },
  { id: 'muesca', texto: 'Muesca', pista: 'Tocá el lado donde va la muesca.', icono: '<path d="M5 25V7h10v8h9V7h11v18z"/>' },
];
const DE_LADO = ['plegar', 'muesca'];
const DE_LINEA = ['doblar', 'cortar'];
const FORMAS_DE_HUECO = [{ valor: 'redondo', texto: 'Redondo' }, { valor: 'rect', texto: 'Rectangular' }, { valor: 'ranura', texto: 'Ranura' }];
// Solo para la figurita de cada botón: no se cargan en ningún lado.
const PROPORCIONES = { chapa: { a: 30, b: 20 }, disco: { d: 24 }, bandeja: { a: 26, b: 20, h: 7 }, ele: { a: 12, b: 12, l: 26 }, u: { a: 12, b: 9, c: 9, l: 26 }, zeta: { a: 9, b: 8, c: 8, l: 24 }, cuadrado: { a: 10, b: 10, l: 28 }, cano: { d: 11, l: 24 }, cono: { d: 20, e: 9, l: 18 } };
const PAPELES = [50, 100, 200, 300];

/**
 * @param {{taller?: object, titulo?: string, alGuardar: (modelo|null) => void}} opciones
 */
export function abrirTaller({ taller, titulo = 'Trabajo especial', alGuardar }) {
  const inicial = taller && T.modeloSano(taller) ? JSON.parse(JSON.stringify(taller)) : T.modeloVacio();
  let modelo = inicial;
  const pasos = [inicial];
  let paso = 0;
  let herramienta = inicial.piezas.length ? 'elegir' : 'parte';
  let sel = null;               // lo elegido: { pieza, cara, hueco }
  let lugar = null;             // dónde se aplica la herramienta: { pieza, cara, borde } o { pieza, cara, puntos }
  let valores = {};             // lo escrito en el panel, por herramienta
  let parteTipo = null;
  let papel = 100;
  let plegado = 1;
  let vista = window.innerWidth >= 1100 ? 'dos' : '3d';
  let visor = null;
  let animacion = 0;
  let cajaFija = null;          // mientras se arrastra, el 2D no cambia de escala

  // ---------- historial ----------

  function guardarPaso(nuevo) {
    pasos.splice(paso + 1);
    pasos.push(nuevo);
    if (pasos.length > 80) pasos.shift();
    paso = pasos.length - 1;
    modelo = nuevo;
  }
  function irAlPaso(n) {
    if (n < 0 || n >= pasos.length) return;
    paso = n;
    modelo = pasos[n];
    soltar();
    if (!modelo.piezas.length) { herramienta = 'parte'; parteTipo = null; }
    todo();
  }
  function soltar() { sel = null; lugar = null; }
  function deshacer() {
    if (lugar?.puntos?.length) { lugar.puntos.pop(); if (!lugar.puntos.length) lugar = null; todo(); return; }
    irAlPaso(paso - 1);
  }

  // ---------- qué operación piden la herramienta, lo tocado y lo escrito ----------

  const v = () => (valores[herramienta] ||= valoresIniciales(herramienta));
  function valoresIniciales(id) {
    if (id === 'plegar' || id === 'doblar') return { alto: '', angulo: '90', sentido: 'arriba', desde: '', largo: '', sesgo: '' };
    if (id === 'cortar') return { sacar: 'chico' };
    if (id === 'agujero') return { forma: 'redondo', d: '', a: '', b: '', giro: '', columnas: '', pasoX: '', filas: '', pasoY: '' };
    if (id === 'esquina') return { trabajo: 'chaflan', a: '', b: '' };
    if (id === 'muesca') return { desde: '', ancho: '', hondo: '', forma: 'recta' };
    return {};
  }
  const conSigno = (x) => { const n = leerNumero(x.angulo); return x.angulo === '' || !Number.isFinite(n) ? '' : (x.sentido === 'abajo' ? -1 : 1) * Math.abs(n); };

  /** Esquina de abajo a la izquierda de la cara: las posiciones que se leen y se escriben salen de ahí, igual que en el plano. */
  const origenDe = (donde) => { const c = T.cajaDePuntos(T.buscarCara(T.buscarPieza(modelo, donde.pieza), donde.cara).puntos); return [c.x1, c.y1]; };
  /** Posición escrita por el vendedor → posición en la cara (vacía o mal escrita pasa igual: la revisa la lógica). */
  const desdeOrigen = (escrito, o) => { const n = leerNumero(escrito); return escrito === '' || !Number.isFinite(n) ? escrito : redondear(n + o, 4); };

  /** El modelo como quedaría. Tira Error si falta algo o no se puede. */
  function resultado() {
    const x = v();
    if (herramienta === 'parte') {
      if (!parteTipo) throw new Error('Elegí una forma');
      if (parteTipo === 'libre') return T.agregarParte(modelo, 'libre', { puntos: lugar?.puntos || [] });
      return T.agregarParte(modelo, parteTipo, x);
    }
    if (!lugar) throw new Error(HERRAMIENTAS.find((t) => t.id === herramienta).pista);
    const { pieza, cara, borde, puntos } = lugar;
    if (herramienta === 'plegar') return T.agregarPliegue(modelo, { pieza, cara, borde, alto: x.alto, angulo: conSigno(x), desde: x.desde, largo: x.largo, sesgo: x.sesgo });
    if (herramienta === 'muesca') return T.agregarMuesca(modelo, { pieza, cara, borde, desde: x.desde, ancho: x.ancho, hondo: x.hondo, forma: x.forma });
    if (herramienta === 'esquina') return T.trabajarEsquina(modelo, { pieza, cara, borde, trabajo: x.trabajo, a: x.a, b: x.b });
    if (herramienta === 'agujero') { const o = origenDe(lugar); return T.agregarHueco(modelo, { pieza, cara, ...x, x: desdeOrigen(x.x, o[0]), y: desdeOrigen(x.y, o[1]) }); }
    if (herramienta === 'calado') {
      if (puntos.length < 3) throw new Error('Marcá por lo menos 3 puntos');
      const c = T.cajaDePuntos(puntos);
      const [cx, cy] = [(c.x1 + c.x2) / 2, (c.y1 + c.y2) / 2];
      return T.agregarHueco(modelo, { pieza, cara, forma: 'libre', x: cx, y: cy, puntos: puntos.map((p) => [p[0] - cx, p[1] - cy]) });
    }
    if (puntos.length < 2) throw new Error('Falta tocar el segundo punto');
    const linea = { pieza, cara, a: puntos[0], b: puntos[1] };
    return herramienta === 'doblar' ? T.doblarPorLinea(modelo, { ...linea, angulo: conSigno(x) }) : T.cortarPorLinea(modelo, { ...linea, sacar: x.sacar });
  }

  function previa() {
    if (herramienta === 'elegir') return null;
    try { return { modelo: resultado() }; } catch (error) { return { error: error.message }; }
  }

  function aplicar() {
    const p = previa();
    if (!p) return;
    if (p.error) { mensaje.textContent = p.error; mensaje.classList.add('mal'); return; }
    const era = herramienta;
    guardarPaso(p.modelo);
    lugar = null;
    if (era === 'parte') { parteTipo = null; valores.parte = {}; herramienta = 'elegir'; plegado = 1; }
    todo();
    visor?.acomodar();
    zona3d.classList.remove('taller-hecho');
    void zona3d.offsetWidth; // reinicia la animación de "hecho"
    zona3d.classList.add('taller-hecho');
  }

  /** Cambio directo desde el panel de lo elegido (medida de un lado, ángulo, posición…). */
  function cambiar(operacion) {
    try {
      const nuevo = operacion();
      if (JSON.stringify(nuevo) === JSON.stringify(modelo)) return true;
      guardarPaso(nuevo);
      const p = sel && nuevo.piezas.find((q) => q.id === sel.pieza);
      if (sel && (!p || (sel.cara && !p.caras?.some((c) => c.id === sel.cara)))) sel = null;
      todo();
      visor?.acomodar();
      return true;
    } catch (error) { mostrarAviso(error.message, 'error', 5); return false; }
  }

  function borrarElegido() {
    if (!sel) return;
    const pieza = T.buscarPieza(modelo, sel.pieza);
    const cara = sel.cara && T.buscarCara(pieza, sel.cara);
    const que = sel.hueco ? { ...sel } : (cara?.union ? { pieza: sel.pieza, cara: sel.cara } : { pieza: sel.pieza });
    const queda = sel.hueco ? { pieza: sel.pieza, cara: sel.cara } : null;
    if (cambiar(() => T.borrar(modelo, que))) { sel = queda; if (!modelo.piezas.length) usar('parte'); else todo(); }
  }

  // ---------- tocar ----------

  /** @param {{pieza, cara, punto, aSegmento}} t  igual desde el 2D y desde el 3D */
  function tocar(t) {
    const existe = t.cara && modelo.piezas.some((p) => p.id === t.pieza && p.caras?.some((c) => c.id === t.cara));
    if (herramienta === 'elegir' || herramienta === 'parte') {
      if (herramienta === 'parte' && parteTipo) return;
      if (herramienta === 'parte' && t.pieza) herramienta = 'elegir';
      if (!t.pieza) { sel = null; todo(); return; }
      const hueco = existe && huecoEn(t);
      sel = { pieza: t.pieza, cara: t.cara, hueco: hueco?.id || null };
      todo();
      return;
    }
    if (DE_LADO.includes(herramienta) || herramienta === 'esquina') {
      const cerca = ladoTocado(t);
      if (!cerca) { avisarToque(herramienta === 'esquina' ? 'Tocá más cerca de una punta' : 'Tocá más cerca de un lado que esté libre'); return; }
      lugar = cerca;
      todo({ foco: true });
      return;
    }
    if (!existe) {
      // La vista previa mostraba la pieza ya doblada o cortada: se vuelve a empezar la línea.
      if (lugar?.puntos) { lugar = null; todo(); } else if (t.pieza) avisarToque('Eso todavía es la vista previa, o es un caño: tocá una cara de chapa');
      return;
    }
    const cara = T.buscarCara(T.buscarPieza(modelo, t.pieza), t.cara);
    const punto = T.imanar(cara, t.punto, t.alcance ?? alcance3d(cara));
    if (herramienta === 'agujero') {
      lugar = { pieza: t.pieza, cara: t.cara };
      const o = origenDe(lugar);
      Object.assign(v(), { x: texto(punto[0] - o[0]), y: texto(punto[1] - o[1]) });
      todo({ foco: true });
      return;
    }
    const sigue = lugar?.cara === t.cara && lugar.pieza === t.pieza;
    if (herramienta === 'calado') {
      if (sigue && lugar.puntos.length > 2 && Math.hypot(lugar.puntos[0][0] - punto[0], lugar.puntos[0][1] - punto[1]) < 1) { aplicar(); return; }
      if (sigue) lugar.puntos.push(punto); else lugar = { pieza: t.pieza, cara: t.cara, puntos: [punto] };
    } else if (sigue && lugar.puntos.length === 1) lugar.puntos.push(punto);
    else lugar = { pieza: t.pieza, cara: t.cara, puntos: [punto] };
    todo({ foco: lugar.puntos.length === 2 });
  }
  const alcance3d = (cara) => { const c = T.cajaDePuntos(cara.puntos); return Math.min(1.5, Math.max(c.x2 - c.x1, c.y2 - c.y1) / 20); };
  let avisoHasta = 0;
  function avisarToque(que) { mensaje.textContent = que; mensaje.classList.add('mal'); avisoHasta = Date.now(); }

  function huecoEn(t) {
    const cara = T.buscarCara(T.buscarPieza(modelo, t.pieza), t.cara);
    const p = { x: t.punto[0], y: t.punto[1] };
    // En el 3D por el agujero se pasa de largo: alcanza con tocar cerca del borde.
    return cara.huecos.find((q) => puntoEnPoligono(p, T.contornoDeHueco(q).map(([x, y]) => ({ x, y })), t.alcance ?? alcance3d(cara)));
  }

  /** El lado (o la punta) más cerca del toque, entre los que la herramienta puede usar. */
  function ladoTocado(t) {
    let mejor = null;
    for (const p of modelo.piezas) {
      for (const c of p.caras || []) {
        for (const borde of c.bordes) {
          if (T.esCurvo(borde)) continue;
          const l = T.ladoDe(c, borde);
          if (herramienta !== 'esquina' && (borde === c.bisagra || T.tramoLibre(p, c, borde).largo < 0.05)) continue;
          if (herramienta === 'muesca' && T.hijasDe(p, c.id, borde).length) continue;
          const d = herramienta === 'esquina' ? t.aSegmento(p.id, c.id, l.p, l.p) : t.aSegmento(p.id, c.id, l.p, l.q);
          if (d < 26 && (!mejor || d < mejor.d - 0.001)) mejor = { d, pieza: p.id, cara: c.id, borde };
        }
      }
    }
    return mejor && { pieza: mejor.pieza, cara: mejor.cara, borde: mejor.borde };
  }

  // ---------- vista 2D ----------

  const zona2d = h('div', { class: 'taller-2d' });
  const enSvg = (e) => {
    const svg = zona2d.querySelector('svg');
    const m = svg?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: -p.y, porPixel: 1 / m.a };
  };
  function tocado2d(e) {
    const p = enSvg(e);
    if (!p) return null;
    const { partes } = acomodarDesplegado(modelo2d);
    const marcos = new Map();
    let pieza = null;
    let cara = null;
    let punto = null;
    for (const parte of partes) {
      if (parte.contorno && puntoEnPoligono({ x: p.x - parte.dx, y: p.y - parte.dy }, parte.contorno.map(([x, y]) => ({ x, y })), 0)) pieza = parte.pieza.id;
      for (const item of parte.caras) {
        const local = aLaCara(item, parte, [p.x, p.y]);
        marcos.set(`${parte.pieza.id} ${item.cara.id}`, local);
        if (!cara && puntoEnPoligono({ x: local[0], y: local[1] }, item.cara.puntos.map(([x, y]) => ({ x, y })), 6 * p.porPixel)) { pieza = parte.pieza.id; cara = item.cara.id; punto = local; }
      }
    }
    return {
      pieza, cara, punto, alcance: 12 * p.porPixel,
      aSegmento(piezaId, caraId, a, b) {
        const q = marcos.get(`${piezaId} ${caraId}`);
        if (!q) return Infinity;
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy) / p.porPixel;
      },
    };
  }

  let modelo2d = modelo;
  let arrastre = null;
  zona2d.addEventListener('pointerdown', (e) => {
    if (dibujandoContorno()) return;
    const t = tocado2d(e);
    if (herramienta !== 'elegir' || !t?.cara) return;
    const hueco = huecoEn(t);
    if (!hueco) return;
    arrastre = { hueco, pieza: t.pieza, cara: t.cara, de: t.punto, antes: modelo, caja: acomodarDesplegado(modelo).caja, movio: false };
    zona2d.setPointerCapture(e.pointerId);
  });
  zona2d.addEventListener('pointermove', (e) => {
    if (dibujandoContorno() && lugar?.puntos.length) { const p = enSvg(e); if (p) { fantasma = enGrilla(p); dibujar2d(null); } return; }
    if (!arrastre) return;
    const t = tocado2d(e);
    const local = t && puntoEnCara(e, arrastre.pieza, arrastre.cara);
    if (!local) return;
    const medio = (n) => Math.round(n * 2) / 2;
    const x = medio(arrastre.hueco.x + local[0] - arrastre.de[0]);
    const y = medio(arrastre.hueco.y + local[1] - arrastre.de[1]);
    if (Math.hypot(local[0] - arrastre.de[0], local[1] - arrastre.de[1]) > 4 * enSvg(e).porPixel) arrastre.movio = true;
    if (!arrastre.movio) return;
    try { modelo = T.cambiarHueco(arrastre.antes, { pieza: arrastre.pieza, cara: arrastre.cara, hueco: arrastre.hueco.id, x, y }); } catch { return; }
    sel = { pieza: arrastre.pieza, cara: arrastre.cara, hueco: arrastre.hueco.id };
    cajaFija = arrastre.caja;
    dibujar();
  });
  const soltarArrastre = () => {
    const a = arrastre;
    arrastre = null;
    cajaFija = null;
    if (!a?.movio) return false;
    const nuevo = modelo;
    modelo = a.antes;
    if (nuevo !== modelo) guardarPaso(nuevo);
    todo();
    return true;
  };
  zona2d.addEventListener('pointercancel', soltarArrastre);
  zona2d.addEventListener('pointerup', (e) => {
    if (soltarArrastre()) return;
    if (dibujandoContorno()) { const p = enSvg(e); if (p) puntoDeContorno(enGrilla(p), 12 * p.porPixel); return; }
    const t = tocado2d(e);
    if (t) tocar(t);
  });
  function puntoEnCara(e, piezaId, caraId) {
    const p = enSvg(e);
    const parte = acomodarDesplegado(modelo).partes.find((q) => q.pieza.id === piezaId);
    const item = parte?.caras.find((c) => c.cara.id === caraId);
    return p && item ? aLaCara(item, parte, [p.x, p.y]) : null;
  }

  // ---- contorno de una chapa nueva, sobre un papel cuadriculado ----

  let fantasma = null;
  const dibujandoContorno = () => herramienta === 'parte' && parteTipo === 'libre';
  const cuadro = () => papel / 50;
  const enGrilla = ({ x, y }) => { const c = Math.max(0.5, cuadro() / 2); return [Math.round(x / c) * c, Math.round(y / c) * c]; };
  function puntoDeContorno(p, alcance) {
    lugar ||= { puntos: [] };
    const [primero] = lugar.puntos;
    fantasma = null;
    if (primero && lugar.puntos.length > 2 && Math.hypot(primero[0] - p[0], primero[1] - p[1]) < Math.max(alcance, 0.3)) { aplicar(); return; }
    const ultimo = lugar.puntos.at(-1);
    if (ultimo && Math.hypot(ultimo[0] - p[0], ultimo[1] - p[1]) < 0.05) return;
    lugar.puntos.push(p);
    todo();
  }
  /** Próximo lado escrito: largo y para dónde. */
  function ladoEscrito(dx, dy) {
    let largo;
    try { largo = T.medida(v().lado, 'Largo del lado', { maximo: 1000 }); } catch (error) { avisarToque(error.message); return; }
    const de = lugar?.puntos.at(-1) || [papel * 0.2, papel * 0.15];
    if (!lugar) lugar = { puntos: [de] };
    lugar.puntos.push([redondear(de[0] + dx * largo, 3), redondear(de[1] + dy * largo, 3)]);
    v().lado = '';
    todo({ foco: true });
  }

  function dibujar2d(vistaPrevia) {
    if (dibujandoContorno()) {
      const puntos = lugar?.puntos || [];
      const c = puntos.length ? T.cajaDePuntos(puntos) : { x1: 0, y1: 0, x2: 0, y2: 0 };
      const alto = papel * 0.7;
      const caja = { x1: Math.min(0, c.x1), y1: Math.min(0, c.y1), x2: Math.max(papel, c.x2), y2: Math.max(alto, c.y2) };
      let extra = '';
      const paso = papel / 20;
      for (let x = Math.floor(caja.x1 / paso) * paso; x <= caja.x2 + 0.01; x += paso) extra += `<line class="taller-grilla" x1="${x}" x2="${x}" y1="${-caja.y1}" y2="${-caja.y2}"/>`;
      for (let y = Math.floor(caja.y1 / paso) * paso; y <= caja.y2 + 0.01; y += paso) extra += `<line class="taller-grilla" y1="${-y}" y2="${-y}" x1="${caja.x1}" x2="${caja.x2}"/>`;
      extra += marcas2d(puntos.map((p) => p), puntos.length && fantasma ? fantasma : null, enPixeles(caja, 11), puntos.length > 2);
      zona2d.innerHTML = svgDesplegado(T.modeloVacio(), { ...tamano2d(), extra, caja });
      return;
    }
    // Al doblar o cortar, el 2D sigue mostrando la chapa como está, con la línea marcada.
    modelo2d = vistaPrevia && !DE_LINEA.includes(herramienta) ? vistaPrevia : modelo;
    if (!modelo2d.piezas.length) { zona2d.replaceChildren(h('p', { class: 'taller-vacio' }, 'Acá se ve la chapa abierta, con las medidas para cortarla.')); return; }
    const { partes, caja } = acomodarDesplegado(modelo2d);
    let extra = '';
    const parte = lugar && partes.find((p) => p.pieza.id === lugar.pieza);
    const item = parte?.caras.find((c) => c.cara.id === lugar.cara);
    const u = enPixeles(cajaFija || caja, 11);
    if (item) {
      const plano = (p) => { const q = T.alEspacio(item.marco, p); return [q[0] + parte.dx, q[1] + parte.dy]; };
      if (lugar.borde && item.cara.bordes.includes(lugar.borde)) {
        const l = T.ladoDe(item.cara, lugar.borde);
        const [a, b] = [plano(l.p), plano(l.q)];
        extra = herramienta === 'esquina' ? marcas2d([a], null, u) : `<line class="taller-lado" x1="${a[0]}" y1="${-a[1]}" x2="${b[0]}" y2="${-b[1]}"/>`;
      }
      if (lugar.puntos) extra = marcas2d(lugar.puntos.map(plano), null, u, herramienta === 'calado' && lugar.puntos.length > 2);
    }
    zona2d.innerHTML = svgDesplegado(modelo2d, { ...tamano2d(), elegido: sel || (herramienta === 'agujero' && lugar) || null, extra, caja: cajaFija });
  }
  function marcas2d(puntos, siguiente, u, cierra = false) {
    const lista = siguiente ? puntos.concat([siguiente]) : puntos;
    let s = lista.length > 1 ? `<polyline class="taller-linea" points="${lista.map((p) => `${p[0]},${-p[1]}`).join(' ')}"/>` : '';
    for (let i = 1; i < lista.length; i++) {
      const [a, b] = [lista[i - 1], lista[i]];
      s += `<text class="taller-cota taller-viva" x="${(a[0] + b[0]) / 2}" y="${-(a[1] + b[1]) / 2 - u * 0.7}" font-size="${u * 1.1}" text-anchor="middle">${cm(Math.hypot(b[0] - a[0], b[1] - a[1]))}</text>`;
    }
    return s + puntos.map((p, i) => `<circle class="taller-punto${i === 0 && cierra ? ' cierra' : ''}" cx="${p[0]}" cy="${-p[1]}" r="${u * (i === 0 && cierra ? 0.75 : 0.42)}"/>`).join('');
  }
  /** Cuántos cm del dibujo son n píxeles (la misma cuenta de svgDesplegado). */
  function enPixeles(c, n) { const t = tamano2d(); return n / Math.min((t.ancho - 90) / (c.x2 - c.x1 || 1), (t.alto - 80) / (c.y2 - c.y1 || 1)); }
  const tamano2d = () => ({ ancho: Math.max(260, zona2d.clientWidth || 500), alto: Math.max(180, zona2d.clientHeight || 360) });

  // ---------- vista 3D ----------

  const invitacion = h('p', { class: 'taller-invitacion' }, 'Elegí con qué empezar. Después la plegás, la cortás y la agujereás.');
  const zona3d = h('div', { class: 'taller-3d' }, h('p', { class: 'taller-vacio' }, 'Cargando el 3D…'));
  cargarTaller3d().then((crear) => {
    if (cerrado) return;
    zona3d.replaceChildren();
    if (crear) { try { visor = crear(zona3d, { alTocar: tocar }); } catch (error) { console.warn('Sin 3D:', error); zona3d.replaceChildren(); } }
    if (!visor) zona3d.classList.add('sin-3d');
    dibujar();
    visor?.vista('iso');
  });

  function dibujar3d(vistaPrevia) {
    const m = vistaPrevia || modelo;
    if (!visor) {
      // Sin internet: la pieza en perspectiva, fija. Se trabaja en el 2D.
      if (zona3d.classList.contains('sin-3d')) zona3d.innerHTML = m.piezas.length ? svgIsometrico(m, { ancho: Math.max(220, zona3d.clientWidth), alto: Math.max(160, zona3d.clientHeight), plegado }) : '';
      return;
    }
    const conocidos = vistaPrevia ? new Set(modelo.piezas.flatMap((p) => [p.id, ...(p.caras || []).flatMap((c) => [c.id, ...c.huecos.map((q) => q.id)])])) : null;
    visor.mostrar(m, { plegado, elegido: sel, conocidos, marca: lugar?.pieza && marcaPara(lugar) });
    if (vistaPrevia && herramienta === 'parte') visor.acomodar();
  }
  function marcaPara(l) {
    if (herramienta !== 'esquina') return l;
    const cara = T.buscarCara(T.buscarPieza(modelo, l.pieza), l.cara);
    return { pieza: l.pieza, cara: l.cara, puntos: [T.ladoDe(cara, l.borde).p] };
  }

  function plegarHasta(meta) {
    cancelAnimationFrame(animacion);
    if (SIN_MOVIMIENTO.matches) { plegado = meta; mostrarPlegado(); return; }
    const desde = plegado;
    const empieza = performance.now();
    const cuadroDe = (ahora) => {
      const t = Math.min(1, (ahora - empieza) / 1100);
      plegado = desde + (meta - desde) * (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
      mostrarPlegado();
      if (t < 1) animacion = requestAnimationFrame(cuadroDe);
    };
    animacion = requestAnimationFrame(cuadroDe);
  }
  function mostrarPlegado() { deslizador.value = Math.round(plegado * 100); botonPlegar.textContent = plegado > 0.5 ? 'Abrir la chapa' : 'Plegarla'; dibujar3d(previa()?.modelo); visor?.acomodar(); }

  // ---------- panel ----------

  const panel = h('div', { class: 'taller-panel' });
  const mensaje = h('p', { class: 'taller-mensaje', 'aria-live': 'polite' });
  const pista = h('p', { class: 'croquis-pista', 'aria-live': 'polite' });

  function campo(id, rotulo, unidad = 'cm', extra = {}) {
    const x = v();
    return h('label', { class: 'taller-campo' }, h('span', {}, rotulo), h('span', { class: 'taller-entrada' },
      h('input', { type: 'text', inputmode: 'decimal', value: x[id] ?? '', 'data-campo': id, ...extra, oninput: (e) => { x[id] = e.target.value; dibujar(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); aplicar(); } } }),
      unidad ? h('span', { class: 'unidad' }, unidad) : null));
  }
  /** Campo de algo que ya existe: se aplica al salir o con Enter. */
  function directo(rotulo, valor, operacion, unidad = 'cm') {
    const poner = (e) => { if (e.target.value.trim() !== texto(valor) && !cambiar(() => operacion(e.target.value))) e.target.value = texto(valor); };
    return h('label', { class: 'taller-campo' }, h('span', {}, rotulo), h('span', { class: 'taller-entrada' },
      h('input', { type: 'text', inputmode: 'decimal', value: texto(valor), 'data-directo': rotulo, onchange: poner, onkeydown: (e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); e.target.blur(); } } }), h('span', { class: 'unidad' }, unidad)));
  }
  const opciones = (id, lista, valor, alElegir) => h('div', { class: 'taller-opciones', role: 'group' }, lista.map((o) => h('button', {
    type: 'button', class: `boton chico${String(valor) === String(o.valor) ? ' elegido' : ''}`, 'aria-pressed': String(String(valor) === String(o.valor)), 'data-opcion': `${id}:${o.valor}`, onclick: () => alElegir(o.valor),
  }, o.texto)));
  const elegirValor = (id, lista) => opciones(id, lista, v()[id], (valor) => { v()[id] = valor; todo(); });
  const ANGULOS = [{ valor: '90', texto: '90°' }, { valor: '135', texto: '135°' }, { valor: '45', texto: '45°' }, { valor: '0', texto: 'Dobladillo' }];
  const SENTIDOS = [{ valor: 'arriba', texto: 'Hacia arriba' }, { valor: 'abajo', texto: 'Hacia abajo' }];
  const bloqueAngulo = () => [campo('angulo', 'Ángulo entre las caras', '°'), elegirValor('angulo', ANGULOS), elegirValor('sentido', SENTIDOS)];
  const mas = (rotulo, abierto, ...hijos) => h('details', { class: 'taller-mas', open: abierto }, h('summary', {}, rotulo), hijos);

  function panelDeHerramienta() {
    const x = v();
    const t = HERRAMIENTAS.find((q) => q.id === herramienta);
    if (herramienta === 'parte') return panelDeParte();
    const cuerpo = [];
    if (herramienta === 'plegar') {
      cuerpo.push(campo('alto', 'Alto de la cara nueva'), ...bloqueAngulo(),
        mas('No va en todo el largo, o con puntas cortadas', Boolean(x.desde || x.largo || x.sesgo), campo('desde', 'Empieza a'), campo('largo', 'Largo del pliegue'), campo('sesgo', 'Achique en cada punta')));
    }
    if (herramienta === 'doblar') cuerpo.push(...bloqueAngulo(), ...puntosEscritos());
    if (herramienta === 'cortar') cuerpo.push(elegirValor('sacar', [{ valor: 'chico', texto: 'Sacar el pedazo chico' }, { valor: 'grande', texto: 'Sacar el grande' }]), ...puntosEscritos());
    if (herramienta === 'agujero') {
      cuerpo.push(elegirValor('forma', FORMAS_DE_HUECO));
      if (x.forma === 'redondo') cuerpo.push(campo('d', 'Diámetro')); else cuerpo.push(campo('a', x.forma === 'ranura' ? 'Largo' : 'Ancho'), campo('b', x.forma === 'ranura' ? 'Ancho' : 'Alto'), campo('giro', 'Giro', '°'));
      if (lugar) cuerpo.push(campo('x', 'Centro, a lo ancho'), campo('y', 'Centro, a lo alto'));
      cuerpo.push(mas('Repetir en filas y columnas', Boolean(x.columnas || x.filas), campo('columnas', 'Columnas', ''), campo('pasoX', 'Entre columnas'), campo('filas', 'Filas', ''), campo('pasoY', 'Entre filas')));
    }
    if (herramienta === 'calado') cuerpo.push(...puntosEscritos());
    if (herramienta === 'esquina') {
      cuerpo.push(elegirValor('trabajo', T.TRABAJOS_DE_ESQUINA));
      if (x.trabajo === 'redondeo') cuerpo.push(campo('a', 'Radio')); else cuerpo.push(campo('a', 'Sobre un lado'), campo('b', 'Sobre el otro'));
    }
    if (herramienta === 'muesca') cuerpo.push(elegirValor('forma', [{ valor: 'recta', texto: 'Recta' }, { valor: 'v', texto: 'En V' }]), campo('desde', 'Empieza a'), campo('ancho', 'Ancho'), campo('hondo', 'Hondo'));
    return [h('h3', {}, t.texto), cuerpo, mensaje, h('button', { type: 'button', class: 'boton principal taller-aplicar', 'data-accion': 'aplicar', onclick: aplicar }, 'Aplicar', etiquetaAtajo('Enter'))];
  }

  /** Los puntos marcados se pueden corregir escribiendo. */
  function puntosEscritos() {
    if (!lugar?.puntos?.length) return [];
    const o = lugar.cara ? origenDe(lugar) : [0, 0];
    return [h('p', { class: 'texto-chico' }, 'Puntos marcados (a lo ancho y a lo alto):'), lugar.puntos.map((p, i) => h('div', { class: 'taller-punto-escrito' }, `${i + 1}`, [0, 1].map((k) => h('input', {
      type: 'text', inputmode: 'decimal', value: texto(p[k] - o[k]), 'aria-label': `Punto ${i + 1}, ${k ? 'a lo alto' : 'a lo ancho'}`,
      oninput: (e) => { const n = leerNumero(e.target.value); if (Number.isFinite(n) && e.target.value !== '') { p[k] = n + o[k]; dibujar(); } },
      onkeydown: (e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); aplicar(); } },
    }))))];
  }

  function panelDeParte() {
    const parte = T.PARTES.find((p) => p.id === parteTipo);
    if (!parte) {
      return [h('h3', {}, modelo.piezas.length ? 'Agregar otra parte' : '¿Con qué empezás?'), h('div', { class: 'croquis-lista-formas' }, T.PARTES.map((p) => h('button', {
        type: 'button', class: 'croquis-forma', 'data-parte': p.id,
        onclick: () => { parteTipo = p.id; valores.parte = {}; lugar = null; if (p.id === 'libre' && vista === '3d') ponerVista('2d'); todo({ foco: true }); },
      }, h('span', { html: p.id === 'libre' ? icono('<path d="M6 25l3-18 12 5 13-7-2 20z"/><circle cx="6" cy="25" r="2"/><circle cx="21" cy="12" r="2"/>') : svgIsometrico(T.agregarParte(T.modeloVacio(), p.id, PROPORCIONES[p.id]), { ancho: 62, alto: 46 }) }), p.texto)))];
    }
    const volver = h('button', { type: 'button', class: 'boton chico', onclick: () => { parteTipo = null; lugar = null; todo(); } }, 'Otra forma');
    if (parte.id !== 'libre') return [h('h3', {}, parte.texto), parte.campos.map(([id, nombre]) => campo(id, nombre)), mensaje, h('div', { class: 'barra-botones' }, h('button', { type: 'button', class: 'boton principal', 'data-accion': 'aplicar', onclick: aplicar }, 'Agregar', etiquetaAtajo('Enter')), volver)];
    const flecha = (nombre, dx, dy, d) => h('button', { type: 'button', class: 'boton chico', 'aria-label': `Lado hacia ${nombre}`, title: `Lado hacia ${nombre}`, 'data-hacia': nombre, onclick: () => ladoEscrito(dx, dy), html: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>` });
    return [h('h3', {}, parte.texto),
      h('p', { class: 'texto-chico' }, 'Tocá las puntas en el papel, o escribí cuánto mide el próximo lado y para dónde va.'),
      h('label', { class: 'taller-campo' }, h('span', {}, 'Ancho del papel'), selector(PAPELES.map((n) => ({ valor: n, texto: `${n} cm` })), papel, { onchange: (e) => { papel = Number(e.target.value); todo(); } })),
      campo('lado', 'Próximo lado', 'cm', { onkeydown: null }),
      h('div', { class: 'taller-opciones' }, flecha('la izquierda', -1, 0, 'M20 12H4M10 6l-6 6 6 6'), flecha('arriba', 0, 1, 'M12 20V4M6 10l6-6 6 6'), flecha('abajo', 0, -1, 'M12 4v16M6 14l6 6 6-6'), flecha('la derecha', 1, 0, 'M4 12h16M14 6l6 6-6 6')),
      puntosEscritos(), mensaje,
      h('div', { class: 'barra-botones' }, h('button', { type: 'button', class: 'boton principal', 'data-accion': 'aplicar', onclick: aplicar }, 'Cerrar el contorno'), volver)];
  }

  function panelDeLoElegido() {
    if (!sel) return panelResumen();
    const pieza = T.buscarPieza(modelo, sel.pieza);
    const cara = sel.cara ? T.buscarCara(pieza, sel.cara) : null;
    const hueco = sel.hueco && cara?.huecos.find((q) => q.id === sel.hueco);
    const donde = { pieza: pieza.id, cara: cara?.id };
    const botonBorrar = (rotulo) => h('button', { type: 'button', class: 'boton chico peligro', 'data-accion': 'borrar', onclick: borrarElegido }, rotulo, etiquetaAtajo('Delete'));
    if (hueco) {
      const cambio = (id) => (valor) => T.cambiarHueco(modelo, { ...donde, hueco: hueco.id, [id]: valor });
      return [h('h3', {}, hueco.forma === 'redondo' ? 'Agujero redondo' : hueco.forma === 'ranura' ? 'Ranura' : hueco.forma === 'libre' ? 'Calado libre' : 'Agujero rectangular'),
        hueco.forma === 'redondo' ? directo('Diámetro', hueco.d, cambio('d')) : null,
        hueco.forma === 'rect' || hueco.forma === 'ranura' ? [directo(hueco.forma === 'ranura' ? 'Largo' : 'Ancho', hueco.a, cambio('a')), directo(hueco.forma === 'ranura' ? 'Ancho' : 'Alto', hueco.b, cambio('b')), directo('Giro', hueco.giro || 0, cambio('giro'), '°')] : null,
        directo('Centro, a lo ancho', hueco.x - origenDe(donde)[0], (x) => cambio('x')(desdeOrigen(x, origenDe(donde)[0]))), directo('Centro, a lo alto', hueco.y - origenDe(donde)[1], (y) => cambio('y')(desdeOrigen(y, origenDe(donde)[1]))), botonBorrar('Borrar el agujero')];
    }
    const partes = [];
    if (cara) {
      partes.push(h('h3', {}, cara.union ? 'Cara plegada' : 'Cara base'));
      if (cara.union) {
        const { angulo } = cara.union;
        const poner = (n, abajo) => T.cambiarAngulo(modelo, { ...donde, angulo: abajo ? -Math.abs(n) : Math.abs(n) });
        partes.push(directo('Ángulo entre las caras', Math.abs(angulo), (t2) => poner(T.medida(t2, 'Ángulo', { maximo: 180, incluyeMinimo: true }), angulo < 0), '°'),
          opciones('sentido', SENTIDOS, angulo < 0 ? 'abajo' : 'arriba', (valor) => cambiar(() => poner(Math.abs(angulo), valor === 'abajo'))));
      }
      const lados = cara.bordes.filter((b) => !T.esCurvo(b) && b !== cara.bisagra);
      partes.push(h('p', { class: 'texto-chico' }, 'Lados:'), lados.slice(0, 16).map((b, i) => directo(`Lado ${i + 1}`, T.ladoDe(cara, b).largo, (valor) => T.cambiarLargoDeLado(modelo, { ...donde, borde: b, largo: valor }))));
      if (cara.union) partes.push(botonBorrar('Borrar esta cara'));
    }
    const tubo = pieza.tipo === 'tubo';
    const cambioParte = (que) => T.cambiarParte(modelo, { pieza: pieza.id, ...que });
    const eje = (lista, k, valor) => lista.map((n, i) => (i === k ? valor : n));
    partes.push(tubo ? [h('h3', {}, pieza.nombre), directo('Diámetro de abajo', pieza.d1, (x) => cambioParte({ d1: x })), directo('Diámetro de arriba', pieza.d2, (x) => cambioParte({ d2: x })), directo('Largo', pieza.alto, (x) => cambioParte({ alto: x }))] : null,
      mas('Ubicar esta parte', tubo || modelo.piezas.length > 1,
        h('label', { class: 'taller-campo' }, h('span', {}, 'Nombre'), h('input', { type: 'text', value: pieza.nombre, maxlength: 40, onchange: (e) => cambiar(() => cambioParte({ nombre: e.target.value })) })),
        ['A la derecha', 'Al fondo', 'Hacia arriba'].map((rotulo, k) => directo(rotulo, pieza.pos[k], (x) => cambioParte({ pos: eje(pieza.pos, k, x) }))),
        ['Girar sobre el ancho', 'Girar sobre el fondo', 'Girar sobre la vertical'].map((rotulo, k) => directo(rotulo, pieza.giro[k], (x) => cambioParte({ giro: eje(pieza.giro, k, x) }), '°')),
        h('div', { class: 'barra-botones' }, h('button', { type: 'button', class: 'boton chico', onclick: () => { if (cambiar(() => T.duplicarParte(modelo, pieza.id))) { sel = { pieza: modelo.piezas.at(-1).id, cara: null, hueco: null }; todo(); } } }, 'Duplicar la parte'),
          h('button', { type: 'button', class: 'boton chico peligro', onclick: () => { sel = { pieza: pieza.id, cara: null, hueco: null }; borrarElegido(); } }, 'Borrar la parte'))));
    return partes;
  }

  function panelResumen() {
    const avisos = T.validarTaller(modelo);
    return [h('h3', {}, 'La chapa que lleva'),
      h('ul', { class: 'taller-resumen' }, T.resumenDelTaller(modelo).map((r) => h('li', {}, h('button', { type: 'button', class: 'taller-parte', onclick: () => { sel = { pieza: r.id, cara: T.buscarPieza(modelo, r.id).caras?.[0].id ?? null, hueco: null }; todo(); } },
        h('strong', {}, r.nombre), h('span', {}, `Abierta: ${cm(r.desarrolloCm)} × ${cm(r.largoCm)} cm`), h('span', {}, [r.pliegues ? `${r.pliegues} ${r.pliegues === 1 ? 'pliegue' : 'pliegues'}` : null, r.agujeros ? `${r.agujeros} ${r.agujeros === 1 ? 'agujero' : 'agujeros'}` : null, `${formatearCorto(r.m2, 3)} m²`].filter(Boolean).join(' · ')))))),
      avisos.map((a) => h('p', { class: 'aviso-caja' }, a.mensaje)),
      h('p', { class: 'texto-chico' }, 'Tocá una cara o un agujero para cambiarle las medidas.')];
  }

  // ---------- armar todo ----------

  const botones = HERRAMIENTAS.map((t) => h('button', { type: 'button', class: 'croquis-herramienta', 'data-herramienta': t.id, onclick: () => usar(t.id) }, h('span', { html: icono(t.icono) }), t.texto));
  function usar(id) {
    herramienta = id;
    lugar = null;
    fantasma = null;
    if (id === 'parte') parteTipo = null;
    if (id !== 'elegir') sel = null;
    todo();
  }

  function dibujar() {
    const p = previa();
    mensaje.classList.remove('mal');
    if (Date.now() - avisoHasta > 50) mensaje.textContent = p?.error || (p ? 'En naranja, cómo queda. Si está bien, aplicalo.' : '');
    dibujar2d(p?.modelo);
    dibujar3d(p?.modelo);
  }

  function todo({ foco = false } = {}) {
    botones.forEach((b) => { const es = b.dataset.herramienta === herramienta; b.classList.toggle('elegida', es); b.setAttribute('aria-pressed', String(es)); b.disabled = !modelo.piezas.length && b.dataset.herramienta !== 'parte'; });
    panel.replaceChildren(h('div', { class: 'taller-panel-contenido' }, herramienta === 'elegir' ? panelDeLoElegido() : panelDeHerramienta()));
    pista.textContent = HERRAMIENTAS.find((t) => t.id === herramienta).pista;
    botonDeshacer.disabled = paso === 0 && !lugar?.puntos;
    botonRehacer.disabled = paso === pasos.length - 1;
    invitacion.hidden = modelo.piezas.length > 0 || Boolean(parteTipo);
    botonGuardar.disabled = !modelo.piezas.length && !tieneInicial;
    dibujar();
    if (foco && window.innerWidth > 860) [...panel.querySelectorAll('input[data-campo]')].find((i) => !i.value)?.focus();
  }

  function ponerVista(cual) {
    vista = cual;
    centro.dataset.vista = cual;
    botonesVista.forEach((b) => { b.classList.toggle('elegido', b.dataset.vista === cual); b.setAttribute('aria-pressed', String(b.dataset.vista === cual)); });
    dibujar();
  }

  const tieneInicial = inicial.piezas.length > 0;
  const botonDeshacer = h('button', { type: 'button', class: 'boton chico', onclick: deshacer }, 'Deshacer', etiquetaAtajo('Ctrl+Z'));
  const botonRehacer = h('button', { type: 'button', class: 'boton chico', onclick: () => irAlPaso(paso + 1) }, 'Rehacer', etiquetaAtajo('Ctrl+Y'));
  const botonGuardar = h('button', { type: 'button', class: 'boton principal', 'data-accion': 'guardar-taller', onclick: listo }, 'Guardar el diseño', etiquetaAtajo('Ctrl+Enter'));
  const botonesVista = [['3d', 'Armada (3D)'], ['2d', 'Abierta (2D)'], ['dos', 'Las dos']].map(([id, t]) => h('button', { type: 'button', class: 'boton chico', 'data-vista': id, onclick: () => ponerVista(id) }, t));
  const deslizador = h('input', { type: 'range', min: 0, max: 100, value: 100, 'aria-label': 'Cuánto está plegada', oninput: (e) => { cancelAnimationFrame(animacion); plegado = Number(e.target.value) / 100; mostrarPlegado(); } });
  const botonPlegar = h('button', { type: 'button', class: 'boton chico', 'data-accion': 'ver-plegado', onclick: () => plegarHasta(plegado > 0.5 ? 0 : 1) }, 'Abrir la chapa');
  const centro = h('div', { class: 'taller-centro-vistas', 'data-vista': vista },
    h('div', { class: 'taller-lado3d' }, invitacion, zona3d, h('div', { class: 'taller-barra3d' }, botonPlegar, deslizador,
      [['iso', 'En ángulo'], ['arriba', 'De arriba'], ['frente', 'De frente'], ['costado', 'De costado']].map(([id, t]) => h('button', { type: 'button', class: 'boton chico', onclick: () => visor?.vista(id) }, t)))),
    zona2d);
  const raiz = h('div', { class: 'croquis-ventana taller-ventana', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Taller de chapa' },
    h('div', { class: 'croquis-contenido' },
      h('header', { class: 'croquis-encabezado' }, h('h2', {}, `Diseñar: ${titulo}`), h('div', { class: 'barra-botones' }, botonesVista, botonDeshacer, botonRehacer)),
      h('div', { class: 'croquis-cuerpo taller-cuerpo' }, h('div', { class: 'croquis-herramientas', role: 'toolbar', 'aria-label': 'Herramientas' }, botones), centro, panel),
      h('footer', { class: 'croquis-pie' }, h('div', { class: 'croquis-ayuda' }, pista), h('div', { class: 'barra-botones' }, h('button', { type: 'button', class: 'boton', onclick: cancelar }, 'Cancelar'), botonGuardar))));
  document.body.append(raiz);
  const observador = new ResizeObserver(() => dibujar());
  observador.observe(zona2d);

  // ---------- salir ----------

  let cerrado = false;
  function listo() {
    if (previa()?.modelo && !confirmar('Hay algo en naranja sin aplicar. ¿Guardar sin eso?')) return;
    cerrar();
    alGuardar(modelo.piezas.length ? modelo : null);
  }
  function cancelar() {
    if (JSON.stringify(modelo) !== JSON.stringify(inicial) && !confirmar('¿Salir sin guardar el diseño?')) return;
    cerrar();
  }
  function escape() {
    if (lugar) { lugar = null; fantasma = null; todo(); return; }
    if (parteTipo) { parteTipo = null; todo(); return; }
    if (sel) { sel = null; todo(); return; }
    if (herramienta !== 'elegir' && modelo.piezas.length) { usar('elegir'); return; }
    cancelar();
  }
  const fuera = { soloFueraDeCampos: true };
  const quitarAtajos = registrarAtajos('Taller de chapa', [
    { teclas: 'Ctrl+Z', descripcion: 'Deshacer', accion: deshacer, ...fuera },
    { teclas: 'Ctrl+Y', descripcion: 'Rehacer', accion: () => irAlPaso(paso + 1), ...fuera },
    { teclas: 'Ctrl+Enter', descripcion: 'Guardar el diseño', accion: listo },
    { teclas: 'Delete', descripcion: 'Borrar lo elegido', accion: borrarElegido, ...fuera },
    { teclas: 'Escape', descripcion: 'Soltar lo elegido o cerrar sin guardar', accion: escape },
  ]);
  function cerrar() { cerrado = true; cancelAnimationFrame(animacion); observador.disconnect(); visor?.destruir(); quitarAtajos(); raiz.remove(); }

  ponerVista(vista);
  todo();
  return { cerrar };
}
