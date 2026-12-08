import type { Decision } from '../tipos'

// ==================================================
// ACTUALIZACIÓN DE LAS DECISIONES DEL REVISOR
// ==================================================

export function actualizarDecision(
  decisiones: Decision[],
  nueva: Decision
): Decision[] {

  // Eliminamos la decisión anterior de la misma propuesta.
  const restantes = decisiones.filter(d => d.span !== nueva.span)

  // Incorporamos la nueva decisión.
  return [...restantes, nueva]
}