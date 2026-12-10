import type { Evento } from './telemetria'
import type { ResultadoEvaluacion } from './evaluacion'

export interface MetricasDocumento extends ResultadoEvaluacion {
  sesion: string
  doc: string
  posicion: number
  bloque: number
  tiempo_documento_s: number
  tiempo_hasta_aprobar_s: number
  spans_abiertos: number
  spans_abiertos_unicos: number
  spans_aceptados: number
  spans_rechazados: number
  spans_editados: number
  no_detectados_marcados: number
}

// Una fila por documento aprobado. Solo recibe eventos y resultados numéricos.
export function calcularMetricas(
  eventos: Evento[],
  sesion: string,
  doc: string,
  posicion: number,
  bloque: number,
  resultado: ResultadoEvaluacion
): MetricasDocumento {
  const registros = eventos.filter(e => e.sesion === sesion && 'doc' in e &&
    e.doc === doc && e.posicion === posicion && e.bloque === bloque)
  const aperturas = registros.filter(e => e.evento === 'doc_abierto')
  const aprobaciones = registros.filter(e => e.evento === 'aprobado')
  if (aperturas.length !== 1 || aprobaciones.length !== 1 ||
      registros[0]?.evento !== 'doc_abierto' || registros[registros.length - 1]?.evento !== 'aprobado' ||
      aprobaciones[0].t_ms < aperturas[0].t_ms || registros.filter(e => e.evento === 'final_alcanzado').length !== 1) {
    throw new Error('Secuencia de eventos del documento no válida.')
  }
  const duracion = (aprobaciones[0].t_ms - aperturas[0].t_ms) / 1000
  const contar = (nombre: Evento['evento']) => registros.filter(e => e.evento === nombre).length
  const abiertos = new Set<string>()
  for (const e of registros) {
    if (e.evento === 'span_abierto') abiertos.add(e.span)
  }

  // Lista explícita de campos: no copiar objetos de revisión ni datos de entrada.
  const fila: MetricasDocumento = {
    sesion, doc, posicion, bloque,
    tiempo_documento_s: duracion,
    tiempo_hasta_aprobar_s: duracion,
    omisiones_plantadas: resultado.omisiones_plantadas,
    omisiones_marcadas: resultado.omisiones_marcadas,
    omisiones_detectadas: resultado.omisiones_detectadas,
    falsos_positivos_plantados: resultado.falsos_positivos_plantados,
    falsos_positivos_rechazados: resultado.falsos_positivos_rechazados,
    limites_incorrectos_plantados: resultado.limites_incorrectos_plantados,
    limites_incorrectos_corregidos: resultado.limites_incorrectos_corregidos,
    falsas_alarmas: resultado.falsas_alarmas,
    spans_propuestos: resultado.spans_propuestos,
    spans_abiertos: contar('span_abierto'),
    spans_abiertos_unicos: abiertos.size,
    spans_aceptados: contar('span_aceptado'),
    spans_rechazados: contar('span_rechazado'),
    spans_editados: contar('span_editado'),
    no_detectados_marcados: contar('no_detectado_marcado')
  }
  // Validamos también los valores de la fila antes de almacenarla.
  for (const [campo, valor] of Object.entries(fila)) {
    if (campo === 'sesion' || campo === 'doc') continue
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 ||
        (!campo.startsWith('tiempo_') && !Number.isSafeInteger(valor))) {
      throw new Error('Valor de métrica no válido.')
    }
  }
  if (fila.omisiones_marcadas > fila.omisiones_plantadas ||
      fila.omisiones_detectadas > fila.omisiones_marcadas ||
      fila.falsos_positivos_rechazados > fila.falsos_positivos_plantados ||
      fila.limites_incorrectos_corregidos > fila.limites_incorrectos_plantados ||
      fila.spans_abiertos_unicos > fila.spans_propuestos) {
    throw new Error('Recuentos de evaluación no válidos.')
  }
  return fila
}
