import { TIPOS, type Documento, type Fragmento, type Propuesta, type SpanVisual } from '../tipos'

// Python cuenta puntos de código; JavaScript suele contar unidades UTF-16.
// Array.from permite utilizar aquí los mismos índices que el corpus de Python.
export function extraer(texto: string, start: number, end: number): string {
  return Array.from(texto).slice(start, end).join('')
}

export function adaptarPropuesta(id: string, texto: string, datos: unknown): Documento {
  if (!datos || typeof datos !== 'object') throw new Error('Propuesta no válida.')
  const p = datos as Propuesta
  if (p.schema_version !== '0.1' || p.document_id !== id || typeof p.engine_version !== 'string' || !Array.isArray(p.spans)) {
    throw new Error('La propuesta no cumple el contrato v0.')
  }
  const longitud = Array.from(texto).length
  const ids = new Set<string>()
  let anterior = 0
  if (p.spans.some(s => !s || typeof s !== 'object')) throw new Error('Span no válido.')
  const spans = [...p.spans].sort((a, b) => a.start - b.start)
  for (const s of spans) {
    if (typeof s.id !== 'string' || !s.id || ids.has(s.id) || !Number.isInteger(s.start) || !Number.isInteger(s.end)
      || s.start < anterior || s.end <= s.start || s.end > longitud || !TIPOS.includes(s.type)
      || typeof s.confidence !== 'number' || !(s.confidence >= 0 && s.confidence <= 1)
      || s.strategy !== 'enmascarar' || typeof s.replacement !== 'string' || !s.replacement.trim()
      || !extraer(texto, s.start, s.end).trim()) {
      throw new Error('La propuesta contiene un intervalo o un campo inválido.')
    }
    ids.add(s.id)
    anterior = s.end
  }
  return { id, texto, propuesta: { ...p, spans } }
}

// Cada vista comparte los mismos spans; cambia únicamente su representación.
export function fragmentar(texto: string, spans: SpanVisual[], desidentificado: boolean): Fragmento[] {
  const caracteres = Array.from(texto)
  const resultado: Fragmento[] = []
  let anterior = 0
  for (const span of spans) {
    if (span.start > anterior) resultado.push({ texto: caracteres.slice(anterior, span.start).join('') })
    resultado.push({ texto: desidentificado ? span.replacement : caracteres.slice(span.start, span.end).join(''), span })
    anterior = span.end
  }
  if (anterior < caracteres.length) resultado.push({ texto: caracteres.slice(anterior).join('') })
  return resultado
}
