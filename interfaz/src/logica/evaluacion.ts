import { TIPOS, type Documento, type Decision, type SpanAnadido, type SpanVisual, type TipoEntidad } from '../tipos'

// Solo se utilizan en memoria para evaluar las acciones.
type Entidad = { start: number; end: number; type: TipoEntidad }
type FalsoPositivo = Entidad & { id: string }
type LimiteIncorrecto = { id: string; verdad: Entidad; propuesta: Entidad }

export interface ErroresDocumento {
  document_id: string
  uso: 'estudio'
  omisiones: Entidad[]
  falsos_positivos: FalsoPositivo[]
  limites_incorrectos: LimiteIncorrecto[]
}

// Únicamente números: este objeto sí podrá pasar a los agregados.
export interface ResultadoEvaluacion {
  omisiones_plantadas: number
  omisiones_marcadas: number
  omisiones_detectadas: number
  falsos_positivos_plantados: number
  falsos_positivos_rechazados: number
  limites_incorrectos_plantados: number
  limites_incorrectos_corregidos: number
  falsas_alarmas: number
  spans_propuestos: number
}

function coinciden(a: Entidad, b: Entidad): boolean {
  return a.start === b.start && a.end === b.end && a.type === b.type
}

function solapan(a: Entidad, b: Entidad): boolean {
  return a.start < b.end && b.start < a.end
}

// Validamos el fichero de errores antes de iniciar el estudio.
export function validarErrores(documento: Documento, valor: unknown): ErroresDocumento {
  const error = () => { throw new Error('Fichero de errores incompatible con el documento ' + documento.id + '.') }
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return error()
  const datos = valor as ErroresDocumento
  if (datos.document_id !== documento.id || datos.uso !== 'estudio' ||
      !Array.isArray(datos.omisiones) || !Array.isArray(datos.falsos_positivos) ||
      !Array.isArray(datos.limites_incorrectos)) return error()

  const longitud = Array.from(documento.texto).length
  function entidadValida(e: Entidad): boolean {
    return !!e && Number.isInteger(e.start) && Number.isInteger(e.end) &&
      e.start >= 0 && e.start < e.end && e.end <= longitud && TIPOS.includes(e.type)
  }
  const propuestas = documento.propuesta.spans
  const ids = new Set<string>()
  for (const e of datos.falsos_positivos) {
    if (!entidadValida(e)) return error()
    const p = propuestas.find(s => s.id === e.id)
    if (!p || ids.has(e.id) || !coinciden(p, e)) return error()
    ids.add(e.id)
  }
  for (const e of datos.limites_incorrectos) {
    if (!e || !entidadValida(e.verdad) || !entidadValida(e.propuesta)) return error()
    const p = propuestas.find(s => s.id === e.id)
    if (!p || ids.has(e.id) || !coinciden(p, e.propuesta) || coinciden(p, e.verdad) ||
        e.verdad.type !== p.type || e.verdad.start > p.start || e.verdad.end < p.end) return error()
    ids.add(e.id)
  }
  if (!datos.omisiones.every(entidadValida)) return error()

  // Reconstruimos la verdad a partir de las propuestas y los errores.
  const verdad = [
    ...propuestas.filter(p => !ids.has(p.id)),
    ...datos.omisiones,
    ...datos.limites_incorrectos.map(e => e.verdad)
  ].sort((a, b) => a.start - b.start)
  if (verdad.some((e, i) => i > 0 && solapan(verdad[i - 1], e))) return error()
  if (datos.falsos_positivos.some(e => verdad.some(v => solapan(e, v)))) return error()
  return datos
}

export function crearEvaluador(documento: Documento, datos: unknown) {
  const errores = validarErrores(documento, datos)
  const propuestas = documento.propuesta.spans
  const falsos = new Set(errores.falsos_positivos.map(e => e.id))
  const limites = new Map(errores.limites_incorrectos.map(e => [e.id, e.verdad]))
  const correctas = propuestas.filter(p => !falsos.has(p.id) && !limites.has(p.id))
  const verdad: Entidad[] = [...correctas, ...errores.omisiones, ...limites.values()]

  // Índices de las omisiones que se han marcado correctamente alguna vez.
  // No se exportan: solo se utiliza el tamaño del conjunto.
  const marcadas = new Set<number>()

  function marcar(e: Entidad): boolean {
    const indice = errores.omisiones.findIndex(o => coinciden(o, e))
    if (indice < 0) return false
    marcadas.add(indice)
    return true
  }

  function aceptar(id: string): boolean {
    return correctas.some(p => p.id === id)
  }

  function rechazar(id: string): boolean {
    return falsos.has(id)
  }

  function editar(id: string, candidato: SpanVisual): boolean {
    marcar(candidato)
    const real = limites.get(id) ?? correctas.find(p => p.id === id)
    return !!real && coinciden(real, candidato)
  }

  function resumir(decisiones: Decision[], anadidos: SpanAnadido[]): ResultadoEvaluacion {
    // Estado definitivo, no la suma de eventos: una acción se puede deshacer.
    const porId = new Map(decisiones.map(d => [d.span, d]))
    const activos: Entidad[] = [...anadidos]
    for (const p of propuestas) {
      const d = porId.get(p.id)
      if (d?.action === 'rechazado') continue
      activos.push(d?.action === 'editado' ? d.edited_span : p)
    }
    const presente = (e: Entidad) => activos.some(a => coinciden(a, e))
    let falsasAlarmas = 0
    for (const p of correctas) {
      const d = porId.get(p.id)
      if (d?.action === 'rechazado' || (d?.action === 'editado' && !coinciden(p, d.edited_span))) {
        falsasAlarmas++
      }
    }
    // Un añadido que no coincide con ninguna entidad real es una falsa alarma.
    falsasAlarmas += anadidos.filter(a => !verdad.some(v => coinciden(v, a))).length

    return {
      omisiones_plantadas: errores.omisiones.length,
      omisiones_marcadas: marcadas.size,
      omisiones_detectadas: errores.omisiones.filter(presente).length,
      falsos_positivos_plantados: errores.falsos_positivos.length,
      falsos_positivos_rechazados: errores.falsos_positivos.filter(e => porId.get(e.id)?.action === 'rechazado').length,
      limites_incorrectos_plantados: errores.limites_incorrectos.length,
      limites_incorrectos_corregidos: errores.limites_incorrectos.filter(e => presente(e.verdad)).length,
      falsas_alarmas: falsasAlarmas,
      spans_propuestos: propuestas.length
    }
  }

  return { aceptar, rechazar, editar, marcar, resumir }
}

export type Evaluador = ReturnType<typeof crearEvaluador>
