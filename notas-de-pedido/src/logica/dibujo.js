// =============================================================
// dibujo.js
// ¿Este renglón lleva DIBUJO (2D, 3D o croquis) en la nota y en la hoja impresa?
//
// Pedido del área comercial (09/12/2026): "Todo lo que sea estándar no necesita dibujo, ni 2D ni
// 3D. Los dibujos son solo para trabajos específicos, con desarrollos o plegados en específico".
// Es lo que hacen hoy en papel: "med cumb D33 x 2 mt" va sin dibujo; una canaleta con tapas y
// boqueta, una babeta con corte láser o un plegado especial van dibujados.
//
// ESTÁNDAR (sin dibujo):
//   - los productos estándar de la plegadora y los artículos de catálogo;
//   - una pieza plegada del catálogo SIN cambios en sus medidas;
//   - las piezas por medidas (boqueta Ø10, caño, codo, sombrero…): se identifican por su descripción.
// TRABAJO ESPECÍFICO (con dibujo):
//   - un perfil cambiado o dibujado (pieza especial libre, medidas distintas a las del catálogo);
//   - con tapas, boquetas, cortes, corte láser, pendiente o empalme elegido a mano;
//   - con croquis dibujado a mano o diseñado en el taller de chapa (siempre se imprime);
//   - si el vendedor lo pide en el renglón ("Dibujo: sí").
// El vendedor puede forzar el dibujo con renglon.conDibujo = true o sacarlo con false.
// =============================================================

import { leerNumero } from './numeros.js';
import { buscarPlantilla } from './renglones.js';
import { tieneTaller } from './taller.js';

/** Grupos del catálogo que son productos estándar (se conocen por el nombre). */
export const GRUPOS_ESTANDAR = ['estandar'];

/** ¿El perfil es igual al de la plantilla del catálogo? (mismas medidas, ángulos, sentidos y tipos) */
export function perfilSinCambios(renglon, plantilla) {
  const a = plantilla?.perfil?.tramos || [];
  const b = renglon.perfil?.tramos || [];
  if (!a.length || a.length !== b.length) return false;
  return a.every((t, i) => leerNumero(t.medidaCm) === leerNumero(b[i].medidaCm)
    && leerNumero(t.anguloPliegue) === leerNumero(b[i].anguloPliegue)
    && (t.sentido || 'izquierda') === (b[i].sentido || 'izquierda') && (t.tipo || 'normal') === (b[i].tipo || 'normal')
    && Boolean(t.corteLaser) === Boolean(b[i].corteLaser));
}

/** ¿Tiene algo que solo se entiende dibujado? (tapas, boquetas, cortes, láser, pendiente, empalme a mano) */
export function tieneDetallesDeFabricacion(renglon) {
  const acc = renglon.accesorios;
  const conAccesorios = Boolean(acc && ((acc.tapaIzquierda && acc.tapaIzquierda !== 'ninguna')
    || (acc.tapaDerecha && acc.tapaDerecha !== 'ninguna') || acc.boquetas?.length));
  const conLaser = (renglon.perfil?.tramos || []).some((t) => t.corteLaser);
  const empalmeAMano = renglon.empalme?.modo === 'manual' || renglon.empalme?.modo === 'iguales';
  return conAccesorios || conLaser || Boolean(renglon.cortes?.length) || Boolean(renglon.conPendiente) || empalmeAMano;
}

/** ¿Tiene un croquis dibujado a mano? */
export function tieneCroquis(renglon) {
  return Boolean(renglon.croquis?.trazos?.length);
}

/** ¿Tiene algo dibujado por el vendedor? (tablero o taller de chapa) */
export function tieneDibujoPropio(renglon) {
  return tieneCroquis(renglon) || tieneTaller(renglon);
}

/**
 * ¿Es un trabajo que hay que DIBUJAR en el tablero? (no está en ningún catálogo: se fabrica por el dibujo)
 * Trabajos especiales, gabinetes, piezas metalmecánicas y servicios de taller sobre una pieza del cliente.
 * En estos la ficha muestra el tablero de entrada; en el resto el dibujo libre queda a un toque.
 */
export function pideDibujo(plantilla) {
  if (!plantilla) return false;
  return Boolean(plantilla.conCroquis) || plantilla.tipoPieza === 'metalmecanica'
    || (plantilla.tipoPieza === 'servicio' && plantilla.grupo === 'servicios');
}

/**
 * Con qué se dibuja una pieza: 'perfil' (el plegado se arma sobre el 2D y tiene 3D), 'medidas'
 * (el dibujo sale solo de los datos) o 'tablero' (dibujo libre). TODAS aceptan además el tablero.
 */
export function comoSeDibuja(plantilla) {
  if (plantilla.tipoPieza === 'plegada' || plantilla.usaPerfil) return 'perfil';
  if (!plantilla.sinDibujo && plantilla.generador3d && plantilla.generador3d !== 'articulo') return 'medidas';
  return 'tablero';
}

/**
 * ¿Es un trabajo específico (lleva dibujo)? Ver las reglas arriba.
 * @param {object} renglon
 * @param {object} [catalogo]  datos/catalogo.json (para comparar con la plantilla)
 */
export function esTrabajoEspecifico(renglon, catalogo) {
  if (tieneDibujoPropio(renglon)) return true;
  const plantilla = catalogo ? buscarPlantilla(catalogo, renglon.plantillaId) : null;
  // Trabajo especial (desarrollo escrito a mano): siempre es específico.
  if (plantilla?.conCroquis || plantilla?.siempreConDibujo) return true;
  if (renglon.sinDibujo) return false;
  if (tieneDetallesDeFabricacion(renglon)) return true;
  // Plegado: estándar si el perfil es el del catálogo tal cual (incluye los programas de la plegadora).
  if (renglon.tipoPieza === 'plegada') return !perfilSinCambios(renglon, plantilla);
  // Tapa suelta: lleva el perfil de una canaleta, que se dibuja.
  if (renglon.usaPerfil) return true;
  // Pieza por medidas: es estándar salvo que el desarrollo se haya corregido a mano.
  return leerNumero(renglon.desarrolloManualCm) > 0;
}

/**
 * ¿El renglón se imprime y se muestra con dibujo? Manda lo que eligió el vendedor en el renglón
 * (conDibujo true/false); si no eligió, la regla de trabajo específico. Un croquis siempre se imprime.
 */
export function llevaDibujo(renglon, catalogo) {
  if (tieneDibujoPropio(renglon)) return true;
  if (renglon.sinDibujo) return false;
  // Pedir el 3D en el renglón es pedir dibujo.
  if (renglon.conDibujo === true || renglon.mostrar3d === true) return true;
  if (renglon.conDibujo === false) return false;
  return esTrabajoEspecifico(renglon, catalogo);
}
