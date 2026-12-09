export const TIPOS = ['NOMBRE', 'EDAD', 'FECHA', 'LOCALIDAD', 'CENTRO', 'PROFESION', 'CONTACTO', 'ID'] as const
export type TipoEntidad = typeof TIPOS[number]
export type Modo = 'estudio' | 'libre'


// Contrato v0: los índices son puntos de código Unicode, no unidades UTF-16.
export interface Span {
  id: string
  start: number
  end: number
  type: TipoEntidad
  confidence: number
  strategy: 'enmascarar'
  replacement: string
}

export interface Propuesta {
  schema_version: '0.1'
  engine_version: string
  document_id: string
  spans: Span[]
}

export interface Manifiesto {
  bloques: string[][]
  practica: string[]
  reserva: string[]
}

export interface Documento {
  id: string
  texto: string
  propuesta: Propuesta
}

export interface Fragmento {
  texto: string
  span?: SpanVisual
}

// Decisiones del revisor sobre las propuestas del simulador.
export type Decision =
  | { span: string; action: 'aceptado' | 'rechazado' }
  | { span: string; action: 'editado'; edited_span: Pick<Span, 'start' | 'end' | 'type' | 'replacement'> }
  // Fragmentos añadidos manualmente por el revisor.
export interface SpanAnadido {
  id: string
  start: number
  end: number
  type: TipoEntidad
  origin: 'revisor'
  replacement: string
}

// Campos necesarios para representar cualquier identificador.
export type SpanVisual = Pick<Span, 'id' | 'start' | 'end' | 'type' | 'replacement'>