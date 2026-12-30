// =============================================================
// tallerSvg.js
// Dibujos de una pieza del Taller de chapa (logica/taller.js), en SVG puro: andan sin internet y
// salen nítidos en el papel.
//   svgDesplegado  la chapa abierta, con contorno, pliegues, agujeros y medidas (para cortar)
//   svgIsometrico  la pieza terminada, para entenderla de un vistazo
//   svgDelTaller   las dos juntas con la tabla de corte, para la nota, la hoja impresa y la tarjeta
// Las medidas son números: no hay texto del usuario salvo el nombre de la parte, que se escapa.
// =============================================================

import { formatearCorto } from '../logica/numeros.js';
import { desplegar, abanicoDe, contornoDeHueco, marcosDeCaras, alEspacio, arosDeTubo, ladoDe, esCurvo, hijasDe, modeloSano, cajaDePuntos } from '../logica/taller.js';

const cm = (n) => formatearCorto(n, 1);
const n1 = (v) => Math.round(v * 100) / 100;
const camino = (puntos) => `M${puntos.map((p) => `${n1(p[0])} ${n1(-p[1])}`).join('L')}Z`;
const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * Pone las partes abiertas una al lado de la otra. Lo usan el dibujo y el editor (para saber qué se tocó).
 * @returns {{partes: Array<{pieza, dx, dy, caja, caras, contorno}>, caja}}
 */
export function acomodarDesplegado(modelo) {
  let x = 0;
  const partes = modelo.piezas.map((pieza) => {
    const d = desplegar(pieza);
    const ancho = d.caja.x2 - d.caja.x1;
    const parte = { pieza, dx: x - d.caja.x1, dy: -d.caja.y1, caja: d.caja, caras: d.caras, contorno: d.contorno };
    x += ancho + Math.max(8, ancho * 0.25);
    return parte;
  });
  const alto = Math.max(1, ...partes.map((p) => p.caja.y2 - p.caja.y1));
  const ultimo = partes.at(-1);
  return { partes, caja: { x1: 0, y1: 0, x2: ultimo ? ultimo.dx + ultimo.caja.x2 : 1, y2: alto } };
}

/** De un punto del dibujo desplegado al plano de una cara. */
export function aLaCara({ marco }, parte, [x, y]) {
  const dx = x - parte.dx - marco.o[0];
  const dy = y - parte.dy - marco.o[1];
  return [dx * marco.x[0] + dy * marco.x[1], dx * marco.y[0] + dy * marco.y[1]];
}

/**
 * @param {object} modelo
 * @param {{ancho?: number, alto?: number, cotas?: boolean, elegido?: {pieza, cara, hueco, borde}, interactivo?: boolean}} opciones
 */
export function svgDesplegado(modelo, { ancho = 520, alto = 340, cotas = true, elegido = null, extra = '', caja: forzada = null } = {}) {
  if (!modelo?.piezas?.length && !forzada) return '';
  const { partes, caja } = acomodarDesplegado(modelo);
  const c = forzada || caja;
  // Tamaño de letra y márgenes en cm, para que siempre se lean igual.
  const escala = Math.min((ancho - 90) / (c.x2 - c.x1 || 1), (alto - 80) / (c.y2 - c.y1 || 1));
  const u = 1 / escala;
  const letra = 12 * u;
  const vb = { x: c.x1 - (ancho * u - (c.x2 - c.x1)) / 2, y: -c.y2 - (alto * u - (c.y2 - c.y1)) / 2, w: ancho * u, h: alto * u };
  const texto = (x, y, t, giro = 0, clase = 'taller-cota') => `<text class="${clase}" x="${n1(x)}" y="${n1(-y)}" font-size="${n1(letra)}" text-anchor="middle" dominant-baseline="central"${giro ? ` transform="rotate(${n1(giro)} ${n1(x)} ${n1(-y)})"` : ''}>${escapar(t)}</text>`;
  const dibujos = partes.map((parte) => {
    const en = ([x, y]) => [x + parte.dx, y + parte.dy];
    let fondo = '';
    let encima = '';
    const numeroDe = new Map((parte.pieza.caras || []).flatMap((c) => c.huecos).map((h, i) => [h.id, i + 1]));
    if (parte.contorno) {
      fondo += `<path class="taller-cara${elegido?.pieza === parte.pieza.id ? ' elegida' : ''}" data-pieza="${parte.pieza.id}" d="${camino(parte.contorno.map(en))}"/>`;
    }
    for (const item of parte.caras) {
      const { cara, marco } = item;
      const m = { ...marco, o: [marco.o[0] + parte.dx, marco.o[1] + parte.dy, 0] };
      const plano = (p) => alEspacio(m, p).slice(0, 2);
      const esta = elegido?.pieza === parte.pieza.id && elegido?.cara === cara.id;
      fondo += `<path class="taller-cara${esta ? ' elegida' : ''}" fill-rule="evenodd" d="${camino(cara.puntos.map(plano))}${cara.huecos.map((h) => camino(contornoDeHueco(h).map(plano))).join('')}"/>`;
      for (const h of cara.huecos) if (esta && elegido.hueco === h.id) encima += `<path class="taller-marca" d="${camino(contornoDeHueco(h).map(plano))}"/>`;
      if (cara.union) {
        const l = ladoDe(cara, cara.bisagra);
        const [a, b] = [plano(l.p), plano(l.q)];
        encima += `<line class="taller-pliegue" x1="${n1(a[0])}" y1="${n1(-a[1])}" x2="${n1(b[0])}" y2="${n1(-b[1])}"/>`;
        const angulo = cara.union.angulo;
        if (cotas && l.largo > letra * 5) encima += texto((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, `${cm(Math.abs(angulo))}° ${angulo < 0 ? 'abajo' : 'arriba'}`, derecho(a, b), 'taller-cota taller-angulo');
      }
      if (cotas) {
        for (const borde of cara.bordes) {
          if (esCurvo(borde) || borde === cara.bisagra) continue;
          const l = ladoDe(cara, borde);
          const plegadoEntero = hijasDe(parte.pieza, cara.id, borde).some((x) => x.union.largo > l.largo * 0.6);
          if (l.largo < letra * 0.8 && !esta) continue;
          // Si la cara plegada ya muestra esa misma medida en su lado de afuera, no se repite.
          const repetida = hijasDe(parte.pieza, cara.id, borde).some((x) => Math.abs(x.union.largo - l.largo) < 0.01 && x.puntos.length === 4 && Math.abs(ladoDe(x, x.bordes[2]).largo - l.largo) < 0.01);
          if (repetida && !esta) continue;
          const [a, b] = [plano(l.p), plano(l.q)];
          const largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const afuera = [(b[1] - a[1]) / largo, -(b[0] - a[0]) / largo];
          // Donde hay un pliegue la medida va para adentro, para no taparlo.
          const k = (plegadoEntero ? -1.5 : 1) * letra * 0.9;
          encima += texto((a[0] + b[0]) / 2 + afuera[0] * k, (a[1] + b[1]) / 2 + afuera[1] * k, cm(l.largo), derecho(a, b));
        }
        for (const arco of arcosDe(cara)) {
          const q = plano(arco.medio);
          const c = plano(arco.centro);
          const d = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1;
          encima += texto(q[0] + ((q[0] - c[0]) / d) * letra * 1.3, q[1] + ((q[1] - c[1]) / d) * letra * 1.1, arco.texto);
        }
        // Los agujeros van numerados: medida y posición salen en la tabla de corte (y acá, las del elegido).
        for (const h of cara.huecos) {
          const p = plano([h.x, h.y]);
          const c = cajaDePuntos(contornoDeHueco(h).map(plano));
          encima += `<circle class="taller-centro" cx="${n1(p[0])}" cy="${n1(-p[1])}" r="${n1(letra * 0.12)}"/>`;
          encima += texto(c.x2 + letra * 0.6, c.y2 + letra * 0.3, numeroDe.get(h.id), 0, 'taller-cota taller-hueco');
          if (esta && elegido.hueco === h.id) encima += texto(p[0], c.y1 - letra * 0.8, textoDeHueco(h), 0, 'taller-cota taller-hueco');
        }
        if (esta) {
          // De dónde salen "a lo ancho" y "a lo alto" en esta cara (girada, en el plano no siempre es abajo a la izquierda).
          const c = cajaDePuntos(cara.puntos);
          const [o, x, y] = [[c.x1, c.y1], [c.x1 + letra * 2.2, c.y1], [c.x1, c.y1 + letra * 2.2]].map(plano);
          encima += `<path class="taller-ejes" d="M${n1(x[0])} ${n1(-x[1])}L${n1(o[0])} ${n1(-o[1])}L${n1(y[0])} ${n1(-y[1])}"/><circle class="taller-origen" cx="${n1(o[0])}" cy="${n1(-o[1])}" r="${n1(letra * 0.3)}"/>`;
        }
      }
    }
    if (cotas && parte.contorno) {
      const p = parte.pieza;
      const [x1, x2, y1] = [parte.dx + parte.caja.x1, parte.dx + parte.caja.x2, parte.dy + parte.caja.y1];
      encima += texto((x1 + x2) / 2, y1 - letra, `${cm(parte.caja.x2 - parte.caja.x1)} × ${cm(parte.caja.y2 - parte.caja.y1)}`);
      encima += texto((x1 + x2) / 2, y1 - letra * 2.2, p.d1 === p.d2 ? `Ø ${cm(p.d1)}, largo ${cm(p.alto)}` : `Ø ${cm(p.d1)} a Ø ${cm(p.d2)}, alto ${cm(p.alto)}`, 0, 'taller-cota taller-hueco');
    }
    if (cotas && partes.length > 1) encima += texto(parte.dx + (parte.caja.x1 + parte.caja.x2) / 2, parte.dy + parte.caja.y2 + letra * 2, parte.pieza.nombre, 0, 'taller-cota taller-nombre');
    return fondo + encima;
  }).join('');
  return `<svg class="taller-svg" xmlns="http://www.w3.org/2000/svg" viewBox="${n1(vb.x)} ${n1(vb.y)} ${n1(vb.w)} ${n1(vb.h)}" width="${ancho}" height="${alto}" role="img" aria-label="Chapa desplegada con sus medidas" data-u="${u}">${dibujos}${extra}</svg>`;
}

const textoDeHueco = (h) => (h.forma === 'redondo' ? `Ø ${cm(h.d)}` : h.forma === 'libre' ? 'corte libre' : `${cm(h.a)} × ${cm(h.b)}${h.forma === 'ranura' ? ' ranura' : ''}`);
/** Tramos redondos del contorno: { texto: 'R 5' o 'Ø 20', centro, medio }. */
function arcosDe(cara) {
  const n = cara.puntos.length;
  const curvo = cara.bordes.map(esCurvo);
  if (curvo.every(Boolean)) {
    const c = cajaDePuntos(cara.puntos);
    return [{ texto: `Ø ${cm(c.x2 - c.x1)}`, centro: [(c.x1 + c.x2) / 2, (c.y1 + c.y2) / 2], medio: cara.puntos[Math.round(n / 8)] }];
  }
  const arcos = [];
  for (let i = 0; i < n; i++) {
    if (!curvo[i] || curvo[(i + n - 1) % n]) continue;
    let k = 0;
    while (curvo[(i + k) % n]) k += 1;
    const [a, m, b] = [i, i + Math.floor(k / 2), i + k].map((x) => cara.puntos[x % n]);
    const [bx, by, cx, cy] = [m[0] - a[0], m[1] - a[1], b[0] - a[0], b[1] - a[1]];
    const d = 2 * (bx * cy - by * cx);
    if (Math.abs(d) < 1e-6) continue;
    const u = [(cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d, (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d];
    arcos.push({ texto: `R ${cm(Math.hypot(...u))}`, centro: [a[0] + u[0], a[1] + u[1]], medio: m });
  }
  return arcos;
}

/** Posiciones iguales y parejas en filas y columnas: se dicen en una frase, no una por una. */
function comoRejilla(centros) {
  const distintos = (k) => [...new Set(centros.map((c) => Math.round(c[k] * 100) / 100))].sort((a, b) => a - b);
  const [xs, ys] = [distintos(0), distintos(1)];
  const parejo = (l) => l.every((v, i) => i < 2 || Math.abs(v - l[i - 1] - (l[1] - l[0])) < 0.02);
  if (centros.length < 4 || xs.length * ys.length !== centros.length || !parejo(xs) || !parejo(ys)) return null;
  return [`desde ${cm(xs[0])} × ${cm(ys[0])}`, xs.length > 1 ? `${xs.length} a lo ancho cada ${cm(xs[1] - xs[0])}` : '', ys.length > 1 ? `${ys.length} a lo alto cada ${cm(ys[1] - ys[0])}` : ''].filter(Boolean).join(', ');
}

/**
 * Lo que el dibujo no alcanza a decir, para cortar la chapa ABIERTA. Todas las posiciones salen de la
 * punta de abajo a la izquierda de la chapa abierta. @returns {Array<{parte, medida, filas: Array<[rotulo, dato]>}>}
 */
export function tablaDeCorte(modelo) {
  return modelo.piezas.map((pieza) => {
    const d = desplegar(pieza);
    const filas = [];
    const abanico = pieza.tipo === 'tubo' && abanicoDe(pieza);
    if (abanico) filas.push(['Abanico', `radio de afuera ${cm(abanico.R)}, radio de adentro ${cm(abanico.r)}, abre ${cm(abanico.abre)}°`]);
    const pos = ([x, y]) => [x - d.caja.x1, y - d.caja.y1];
    const decir = (p) => `${cm(p[0])} × ${cm(p[1])}`;
    let numero = 0;
    const grupos = new Map();
    for (const { cara, marco, puntos } of d.caras) {
      const enChapa = (p) => pos(alEspacio(marco, p));
      for (const h of cara.huecos) {
        numero += 1;
        const giro = h.forma === 'rect' || h.forma === 'ranura' ? Math.round(((Math.atan2(marco.x[1], marco.x[0]) * 180) / Math.PI + (h.giro || 0) + 360) % 180) : 0;
        const que = h.forma === 'libre' ? `Calado, puntas en ${contornoDeHueco(h).map((p) => decir(enChapa(p))).join('; ')}` : textoDeHueco(h) + (giro ? ` girado ${giro}°` : '');
        const g = grupos.get(que) || { numeros: [], centros: [], libre: h.forma === 'libre' };
        g.numeros.push(numero);
        g.centros.push(enChapa([h.x, h.y]));
        grupos.set(que, g);
      }
      // Un contorno con lados inclinados no sale solo con el largo de los lados: van las puntas.
      const n = puntos.length;
      const lisos = cara.bordes.map((b) => !esCurvo(b));
      const inclinado = puntos.some((p, i) => { const q = puntos[(i + 1) % n]; return lisos[i] && Math.abs(q[0] - p[0]) > 0.02 && Math.abs(q[1] - p[1]) > 0.02; });
      if (inclinado) filas.push(['Puntas', puntos.filter((_, i) => lisos[i] || lisos[(i + n - 1) % n]).map((p) => decir(pos(p))).join('; ')]);
    }
    const agujeros = [...grupos].map(([que, g]) => {
      const seguidos = g.numeros.length > 2 && g.numeros.at(-1) - g.numeros[0] === g.numeros.length - 1;
      return [seguidos ? `${g.numeros[0]} a ${g.numeros.at(-1)}` : g.numeros.join(', '), g.libre ? que : `${que}, centro ${comoRejilla(g.centros) || g.centros.map(decir).join('; ')}`];
    });
    return { parte: pieza.nombre, medida: `${cm(d.caja.x2 - d.caja.x1)} × ${cm(d.caja.y2 - d.caja.y1)}`, filas: agujeros.concat(filas) };
  });
}

function htmlTablaDeCorte(modelo) {
  const partes = tablaDeCorte(modelo);
  const conPosiciones = partes.some((p) => p.filas.some(([a]) => a !== 'Abanico'));
  return `<div class="taller-tabla">${partes.map((p) => `<p><strong>${escapar(p.parte)}, chapa abierta ${p.medida} cm</strong></p>${p.filas.length ? `<table>${p.filas.map(([a, b]) => `<tr><th>${escapar(a)}</th><td>${escapar(b)}</td></tr>`).join('')}</table>` : ''}`).join('')}${conPosiciones ? '<p class="texto-chico">Ancho × alto en cm, desde la punta de abajo a la izquierda de la chapa abierta.</p>' : ''}</div>`;
}

/** Giro del texto para que nunca quede cabeza abajo. */
function derecho(a, b) {
  let g = (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (g > 90.01) g -= 180;
  if (g < -89.99) g += 180;
  return g;
}

/** La pieza terminada, vista de arriba y de costado. Se pintan primero las caras de más atrás. */
export function svgIsometrico(modelo, { ancho = 320, alto = 260, plegado = 1 } = {}) {
  if (!modelo?.piezas?.length) return '';
  const [a, e] = [Math.PI / 5, Math.PI / 6.5];
  const ver = ([x, y, z]) => { const px = x * Math.cos(a) + y * Math.sin(a); const fondo = -x * Math.sin(a) + y * Math.cos(a); return [px, z * Math.cos(e) + fondo * Math.sin(e), fondo * Math.cos(e) - z * Math.sin(e)]; };
  const caras = modelo.piezas.flatMap((p) => {
    if (p.tipo === 'tubo') {
      const { abajo, arriba } = arosDeTubo(p, 28);
      return abajo.map((q, i) => { const j = (i + 1) % 28; return { puntos: [q, abajo[j], arriba[j], arriba[i]], huecos: [], liso: true }; });
    }
    const marcos = marcosDeCaras(p, plegado);
    return p.caras.map((c) => ({ puntos: c.puntos.map((q) => alEspacio(marcos.get(c.id), q)), huecos: c.huecos.map((h) => contornoDeHueco(h).map((q) => alEspacio(marcos.get(c.id), q))), z: marcos.get(c.id).z }));
  }).map((c) => {
    const vistos = c.puntos.map(ver);
    const [p, q, r] = c.puntos;
    const n = c.z || cruzDe(p, q, r);
    const luz = Math.abs(n[0] * 0.35 + n[1] * -0.45 + n[2] * 0.82) / (Math.hypot(...n) || 1);
    return { ...c, vistos, huecosVistos: c.huecos.map((h) => h.map(ver)), fondo: vistos.reduce((s, v) => s + v[2], 0) / vistos.length, tono: Math.round(150 + 90 * luz) };
  }).sort((x, y) => y.fondo - x.fondo);
  const caja = cajaDePuntos(caras.flatMap((c) => c.vistos));
  const k = Math.min((ancho - 16) / (caja.x2 - caja.x1 || 1), (alto - 16) / (caja.y2 - caja.y1 || 1));
  const en = ([x, y]) => [(x - (caja.x1 + caja.x2) / 2) * k, (y - (caja.y1 + caja.y2) / 2) * k];
  const dibujo = caras.map((c) => `<path fill-rule="evenodd" fill="rgb(${c.tono},${c.tono + 3},${c.tono + 8})" stroke="${c.liso ? `rgb(${c.tono - 12},${c.tono - 9},${c.tono - 4})` : '#222'}" stroke-width="${c.liso ? 0.6 : 1.1}" stroke-linejoin="round" d="${camino(c.vistos.map(en))}${c.huecosVistos.map((h) => camino(h.map(en))).join('')}"/>`).join('');
  return `<svg class="taller-iso" xmlns="http://www.w3.org/2000/svg" viewBox="${-ancho / 2} ${-alto / 2} ${ancho} ${alto}" width="${ancho}" height="${alto}" role="img" aria-label="Pieza terminada">${dibujo}</svg>`;
}
const cruzDe = (p, q, r) => { const [a, b] = [q, r].map((v) => v.map((c, i) => c - p[i])); return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };

/** Las dos vistas juntas. chico = tarjeta de la nota (solo la pieza terminada). */
export function svgDelTaller(modelo, { chico = false, ancho = 520 } = {}) {
  if (!modelo?.piezas?.length || !modeloSano(modelo)) return '';
  if (chico) return svgIsometrico(modelo, { ancho: 200, alto: 140 });
  return `<div class="taller-dibujos">${svgIsometrico(modelo, { ancho: Math.round(ancho * 0.42), alto: 260 })}${svgDesplegado(modelo, { ancho, alto: 330 })}</div>${htmlTablaDeCorte(modelo)}`;
}
