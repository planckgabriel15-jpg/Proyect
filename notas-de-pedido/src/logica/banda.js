// =============================================================
// banda.js
// Banda de cotización: con qué ancho de tira de la chapa (1,22 × 2,44 m) se cotiza la pieza
// según su desarrollo (sección 5.3, corregida por el área comercial el 09/12/2026).
//
//   Bandas: D10, D15, D20, D24, D30, D40, D50, D61, D70, D80, D90, D100, D110, D120
//   El desarrollo va a la PRIMERA banda que lo contiene:
//     D 8 → 10    D 14 → 15    D 20 → 20    D 20,1 → 24    D 36,5 → 40    D 47 → 50    D 60 → 61
//   D > 120 → no entra en la chapa → sin código + "Requiere soldar piezas"
//
// Si el desarrollo pasa una banda aunque sea por 0,1 cm, sube a la siguiente.
// La lista está en datos/config.json → bandas.lista (se cambia sin programar).
// =============================================================

import { redondear } from './numeros.js';

export const AVISO_REQUIERE_SOLDAR = 'Requiere soldar piezas';

/** Lista de bandas (de menor a mayor) de datos/config.json. */
export function listaDeBandas(config) {
  return [...(config.bandas?.lista || [])].map(Number).filter((n) => n > 0).sort((a, b) => a - b);
}

/**
 * @param {number} desarrolloCm
 * @param {object} config  contenido de datos/config.json
 * @returns {{numero: number|null, nombre: string, requiereSoldar: boolean, aviso: string|null}}
 */
export function calcularBanda(desarrolloCm, config) {
  // Redondeamos a 2 decimales para que 30,000000001 (error de la compu) no suba de banda.
  const desarrollo = redondear(Number(desarrolloCm), 2);
  if (!Number.isFinite(desarrollo) || desarrollo <= 0) {
    return { numero: null, nombre: 'sin desarrollo', requiereSoldar: false, aviso: 'Cargá al menos un tramo con medida' };
  }
  const banda = listaDeBandas(config).find((n) => desarrollo <= n);
  if (banda) return { numero: banda, nombre: `banda D${banda}`, requiereSoldar: false, aviso: null };
  return { numero: null, nombre: 'no entra en la chapa', requiereSoldar: true, aviso: AVISO_REQUIERE_SOLDAR };
}
