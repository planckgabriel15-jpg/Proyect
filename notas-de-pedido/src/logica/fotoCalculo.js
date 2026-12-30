// =============================================================
// fotoCalculo.js
// UNA sola fuente para lo que se muestra de cada renglón (pantalla, impresión, PDF,
// producción):
//
// - Mientras la nota es borrador se usa el cálculo en vivo (calcularRenglon).
// - Al EMITIR se guarda una "foto" (renglon.calculado) con lo que se factura:
//   descripción, código, códigos extra, desarrollo, banda y CANTIDAD DE CHAPAS.
//   Así la nota impresa no cambia si mañana cambia la tabla de códigos o la configuración.
// - Antes, la impresión mezclaba la foto con datos en vivo (empalme, pendiente) y la
//   foto se armaba en dos lugares distintos. Ahora la arma SOLO fotoDelCalculo().
//
// Y la regla del 3D opcional (por nota y por renglón): mostrar3d().
// =============================================================

import { calcularRenglon } from './calculoRenglon.js';
import { cantidadDeLaNota } from './chapas.js';
import { esTrabajoEspecifico, llevaDibujo, tieneDibujoPropio } from './dibujo.js';

/** Versión de la foto. 2 = agrega cantidad (chapas), empalme y pendiente. */
export const VERSION_FOTO = 2;

/** Arma la foto de lo calculado (se guarda al emitir). */
export function fotoDelCalculo(renglon, resultado, config) {
  return {
    version: VERSION_FOTO,
    descripcion: resultado.descripcion,
    codigo: resultado.codigo.encontrado ? resultado.codigo.codigo : null,
    codigoGenerico: Boolean(resultado.codigo.generico),
    codigoManual: Boolean(resultado.codigo.manual), // lo escribió el vendedor (el automático era codigoAutomatico)
    codigoAutomatico: resultado.codigoAutomatico,
    codigosAdicionales: resultado.codigosAdicionales,
    desarrolloCm: resultado.desarrolloCm,
    desarrolloEsManual: resultado.desarrolloEsManual,
    banda: resultado.banda,
    porUnidad: resultado.porUnidad,
    avisos: resultado.avisos,
    cantidad: cantidadDeLaNota(renglon, resultado, config),
    empalmeTexto: resultado.empalme?.texto || null,
    pendienteTexto: resultado.pendiente?.texto || null,
  };
}

/**
 * Completa una foto vieja (notas emitidas antes de la versión 2): le agrega la cantidad de
 * chapas calculada con los datos de la PROPIA foto (desarrollo, banda, por unidad).
 * No toca lo facturado (código, descripción).
 */
export function completarFotoVieja(renglon, foto, config, vivo = null) {
  if (foto.version >= VERSION_FOTO) return foto;
  const base = { porUnidad: foto.porUnidad, desarrolloCm: foto.desarrolloCm, banda: foto.banda };
  return {
    ...foto,
    version: VERSION_FOTO,
    codigoGenerico: Boolean(foto.codigoGenerico),
    cantidad: cantidadDeLaNota(renglon, base, config),
    empalmeTexto: foto.empalmeTexto ?? vivo?.empalme?.texto ?? null,
    pendienteTexto: foto.pendienteTexto ?? vivo?.pendiente?.texto ?? null,
    completadaDesdeVersion: foto.version || 1,
  };
}

/**
 * Lo que se muestra del renglón.
 * @returns {{vivo: object, foto: object}} vivo = calcularRenglon (para dibujos y errores);
 *   foto = lo que se factura (la guardada si la nota está emitida, si no la del cálculo en vivo).
 */
export function datosDelRenglon(renglon, datos) {
  const vivo = calcularRenglon(renglon, datos);
  const foto = renglon.calculado
    ? completarFotoVieja(renglon, renglon.calculado, datos.config, vivo)
    : fotoDelCalculo(renglon, vivo, datos.config);
  return { vivo, foto };
}

// ---------- 3D opcional ----------

export const OPCIONES_3D_NOTA = [
  { valor: 'auto', texto: '3D automático (no en productos estándar)' },
  { valor: 'si', texto: '3D en todos los renglones' },
  { valor: 'no', texto: 'Sin 3D (solo dibujo 2D)' },
];

/**
 * ¿Se puede armar el 3D de este renglón? No, si a un plegado le faltan los tramos o si alguna medida
 * no es un número válido (el 3D quedaría con puntos "NaN"). El 2D y el error al lado del campo lo muestran.
 */
export function medidasDibujables(renglon, resultado) {
  if ((renglon.tipoPieza === 'plegada' || renglon.usaPerfil) && !(renglon.perfil?.tramos?.length)) return false;
  return !(resultado?.problemas || []).some((p) => p.nivel === 'error' && /^(largoCm|tramo\d+)$|Cm$|Mm$|Grados$/.test(p.campo || ''));
}

/** Lo que haría la regla automática para este renglón (sin elección del renglón ni de la nota). */
export function mostrar3dPorDefecto(renglon, datos) {
  // Solo los trabajos específicos (ver logica/dibujo.js): lo estándar no lleva ni 2D ni 3D.
  return esTrabajoEspecifico(renglon, datos.catalogo) && !tieneDibujoPropio(renglon);
}

/**
 * ¿Este renglón lleva imagen 3D? Manda, en orden: lo elegido en el renglón (true/false),
 * lo elegido en la nota ('si'/'no') y la regla automática.
 */
export function mostrar3d(renglon, nota, datos) {
  // Sin dibujo no hay 3D (un renglón estándar no lleva ninguno de los dos).
  if (!llevaDibujo(renglon, datos.catalogo) || renglon.sinDibujo) return false;
  if (renglon.mostrar3d === true || renglon.mostrar3d === false) return renglon.mostrar3d;
  if (nota?.mostrar3d === 'si') return true;
  if (nota?.mostrar3d === 'no') return false;
  return mostrar3dPorDefecto(renglon, datos);
}
