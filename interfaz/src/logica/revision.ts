import type {
  Decision,
  Documento,
  Span,
  SpanAnadido,
  SpanVisual
} from '../tipos'

// ==================================================
// ACTUALIZACIÓN DE DECISIONES
// ==================================================

export function actualizarDecision(
  decisiones: Decision[],
  nueva: Decision
): Decision[] {

  const restantes = decisiones.filter(d => d.span !== nueva.span)

  return [...restantes, nueva]
}

// ==================================================
// OBTENER UNA PROPUESTA MODIFICADA
// ==================================================

export function obtenerSpan(
  propuesta: Span,
  decisiones: Decision[]
): Span {

  const decision = decisiones.find(d => d.span === propuesta.id)

  if (decision?.action === 'editado') {
    return { ...propuesta, ...decision.edited_span }
  }

  return propuesta
}

// ==================================================
// VALIDACIÓN DE LOS LÍMITES
// ==================================================

export function limitesValidos(
  texto: string,
  start: number,
  end: number
): boolean {

  const longitud = Array.from(texto).length

  return Number.isInteger(start)
    && Number.isInteger(end)
    && start >= 0
    && end <= longitud
    && start < end
}

// ==================================================
// VALIDACIÓN DE IDENTIFICADORES
// ==================================================

export function validarEdicion(
  documento: Documento,
  decisiones: Decision[],
  propuesta: SpanVisual,
  anadidos: SpanAnadido[] = []
): string | null {

  if (!limitesValidos(documento.texto, propuesta.start, propuesta.end)) {
    return 'Los límites introducidos no son válidos.'
  }

  const fragmento = Array.from(documento.texto)
    .slice(propuesta.start, propuesta.end)
    .join('')

  if (!fragmento.trim()) {
    return 'El fragmento no puede estar vacío.'
  }

  // Obtenemos las propuestas que permanecen activas.
  const activos: SpanVisual[] = documento.propuesta.spans
    .filter(original =>
      !decisiones.some(d =>
        d.span === original.id && d.action === 'rechazado'
      )
    )
    .map(original => obtenerSpan(original, decisiones))

  // Incorporamos los identificadores añadidos manualmente.
  activos.push(...anadidos)

  for (const otro of activos) {

    // Evitamos comprobar un identificador contra sí mismo.
    if (otro.id === propuesta.id) continue

    if (propuesta.start < otro.end && propuesta.end > otro.start) {
      return 'El fragmento coincide con otro identificador activo.'
    }
  }

  return null
}

// ==================================================
// IDENTIFICADORES VISIBLES
// ==================================================

export function obtenerSpansVisibles(
  documento: Documento,
  decisiones: Decision[],
  anadidos: SpanAnadido[] = []
): SpanVisual[] {

  const activos: SpanVisual[] = [...anadidos]
  const rechazados: Span[] = []

  for (const original of documento.propuesta.spans) {

    const decision = decisiones.find(d => d.span === original.id)

    if (decision?.action === 'rechazado') {
      rechazados.push(original)
    } else {
      activos.push(obtenerSpan(original, decisiones))
    }
  }

  const visibles = [...activos]
  const caracteres = Array.from(documento.texto)

  // Conservamos los fragmentos rechazados que no estén
  // cubiertos por identificadores activos.
  for (const rechazado of rechazados) {

    let partes = [{ start: rechazado.start, end: rechazado.end }]

    for (const activo of activos) {

      partes = partes.flatMap(parte => {

        if (activo.end <= parte.start || activo.start >= parte.end) {
          return [parte]
        }

        const restantes: { start: number; end: number }[] = []

        if (parte.start < activo.start) {
          restantes.push({ start: parte.start, end: activo.start })
        }

        if (activo.end < parte.end) {
          restantes.push({ start: activo.end, end: parte.end })
        }

        return restantes
      })
    }

    for (const parte of partes) {

      visibles.push({
        ...rechazado,
        ...parte,
        replacement: caracteres.slice(parte.start, parte.end).join('')
      })
    }
  }

  return visibles.sort((a, b) => a.start - b.start)
}

// ==================================================
// ACTUALIZAR IDENTIFICADORES AÑADIDOS
// ==================================================

export function actualizarAnadido(
  anadidos: SpanAnadido[],
  modificado: SpanVisual
): SpanAnadido[] {

  return anadidos.map(anadido =>
    anadido.id === modificado.id
      ? { ...anadido, ...modificado }
      : anadido
  )
}