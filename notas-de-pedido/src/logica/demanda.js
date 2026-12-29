// =============================================================
// demanda.js
// De lo que se consumió por semana a: demanda media, stock de seguridad, punto de pedido,
// cada cuánto reponer y cuánto tiene que mandar el láser.
//
// Revisión periódica (se arma un envío cada R semanas y tarda L en llegar):
//   stock de seguridad  SS = z · √( (R + L)·σd² + d²·σL² )
//   nivel objetivo      S  = d · (R + L) + SS
//   envío               Q  = S − (lo que hay + lo que está en camino)      (en promedio, d · R)
//   punto de pedido     PP = d · L + SS   (si se baja de acá, no esperar al próximo envío)
// d y σd = media y desvío por semana; z = la normal inversa del nivel de servicio; σL = 0 hasta
// medir cuánto varía el plazo. Fuentes: docs/REFERENCIAS.md → sección 6.
// Con poca historia NO se inventa: se dice que faltan semanas.
// =============================================================

import { redondear } from './numeros.js';
import { fechaLocal } from './dias.js';

const DIA_MS = 86400000;

/** Días entre dos fechas 'aaaa-mm-dd'. */
export const diasEntre = (desde, hasta) => Math.round((fechaLocal(hasta) - fechaLocal(desde)) / DIA_MS);

/** Inversa de la normal estándar (aproximación de Acklam, error relativo < 1,15e-9). zDe(0,95) = 1,645. */
export function zDe(p) {
  if (!(p > 0 && p < 1)) return NaN;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const cola = (q) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < 0.02425) return cola(Math.sqrt(-2 * Math.log(p)));
  if (p > 1 - 0.02425) return -cola(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/**
 * Consumo por semana, de la más vieja a la más nueva. Solo semanas completas contadas hacia atrás desde
 * hoy; las semanas sin consumo valen 0 (también son demanda).
 * @param {Array<{fecha: string, cantidad: number}>} salidas  fecha 'aaaa-mm-dd'
 * @param {string|null} desde  primer día con registro (de cualquier artículo)
 */
export function consumoPorSemana(salidas, desde, hoy, maximo = 26) {
  if (!desde) return [];
  const semanas = Math.min(maximo, Math.floor((diasEntre(desde, hoy) + 1) / 7));
  const serie = Array(Math.max(0, semanas)).fill(0);
  for (const s of salidas) {
    const atras = Math.floor(diasEntre(s.fecha, hoy) / 7);
    if (atras >= 0 && atras < serie.length) serie[serie.length - 1 - atras] += s.cantidad;
  }
  return serie.map((v) => redondear(v, 4));
}

/** Media, desvío (de la muestra) y tipo de demanda de una serie semanal. */
export function describirDemanda(serie) {
  const n = serie.length;
  const total = serie.reduce((s, v) => s + v, 0);
  const media = n ? total / n : 0;
  const desvio = n > 1 ? Math.sqrt(serie.reduce((s, v) => s + (v - media) ** 2, 0) / (n - 1)) : 0;
  const conVenta = serie.filter((v) => v > 0);
  let tipo = null;
  if (conVenta.length) {
    // Clasificación de Syntetos, Boylan y Croston (2005): cada cuánto se pide y cuánto varía lo pedido.
    const adi = n / conVenta.length;
    const m = total / conVenta.length;
    const cv2 = conVenta.length > 1 ? conVenta.reduce((s, v) => s + (v - m) ** 2, 0) / (conVenta.length - 1) / (m * m) : 0;
    tipo = adi < 1.32 ? (cv2 < 0.49 ? 'regular' : 'errática') : (cv2 < 0.49 ? 'intermitente' : 'irregular');
  }
  return { semanas: n, total: redondear(total, 4), media: redondear(media, 4), desvio: redondear(desvio, 4), tipo };
}

/**
 * Política de reposición de un artículo.
 * @param {{serie: number[], estimadaSemanal?: number|null, clase: 'A'|'B'|'C', plazoDiasHabiles: number|null,
 *   desvioPlazoSemanas?: number, semanasEntreEnvios?: number|null, nivelServicio?: number|null, lote?: number|null, diasPorSemana?: number}} datos
 * @param {object} reglas  datos/stock.json → demanda (con los cambios de la pantalla)
 * @returns {{estado: 'faltan_semanas'|'sin_consumo'|'falta_plazo'|'estimada'|'provisoria'|'firme', …}}
 */
export function politicaDeReposicion(datos, reglas) {
  const demanda = describirDemanda(datos.serie);
  const base = { ...demanda, faltanSemanas: Math.max(0, reglas.semanasMinimo - demanda.semanas) };
  let { media, desvio } = demanda;
  let estado = demanda.semanas >= reglas.semanasFirme ? 'firme' : 'provisoria';
  if (demanda.semanas < reglas.semanasMinimo) {
    if (!(datos.estimadaSemanal > 0)) return { ...base, estado: 'faltan_semanas' };
    // Demanda cargada de afuera, sin su variación: se supone que los pedidos llegan al azar (Poisson, σ² = media).
    media = datos.estimadaSemanal;
    desvio = Math.sqrt(media);
    estado = 'estimada';
  } else if (!(media > 0)) return { ...base, estado: 'sin_consumo' };
  if (!(datos.plazoDiasHabiles >= 0) || datos.plazoDiasHabiles === null) return { ...base, media, desvio, estado: 'falta_plazo' };

  const L = datos.plazoDiasHabiles / (datos.diasPorSemana || 5);
  const nivel = datos.nivelServicio || reglas.nivelServicio[datos.clase] || reglas.nivelServicio.C;
  const lote = datos.lote > 0 ? datos.lote : 1;
  // Cada cuánto: lo de la clase, pero nunca más seguido que lo que tarda en gastarse un lote.
  const R = Math.max(datos.semanasEntreEnvios || reglas.semanasEntreEnvios[datos.clase] || reglas.semanasEntreEnvios.C, datos.lote > 0 ? Math.floor(lote / media) : 0);
  const z = zDe(nivel);
  const seguridad = z * Math.sqrt((R + L) * desvio ** 2 + media ** 2 * (datos.desvioPlazoSemanas || 0) ** 2);
  return {
    ...base, estado, media, desvio, z, nivel, plazoSemanas: L, cadaSemanas: R, lote,
    stockSeguridad: Math.ceil(seguridad - 1e-9),
    puntoPedido: Math.ceil(media * L + seguridad - 1e-9),
    nivelObjetivo: Math.ceil(media * (R + L) + seguridad - 1e-9),
    envioPromedio: aLotes(media * R, lote),
  };
}

const aLotes = (cantidad, lote) => (cantidad > 0 ? Math.ceil(cantidad / lote - 1e-9) * lote : 0);

/** Cuánto pedir hoy: hasta el nivel objetivo, descontando lo que hay y lo que ya viene. */
export function cantidadAPedir(politica, existencia, enCamino = 0) {
  if (!politica?.nivelObjetivo || existencia === null || existencia === undefined) return null;
  return aLotes(politica.nivelObjetivo - existencia - enCamino, politica.lote);
}
