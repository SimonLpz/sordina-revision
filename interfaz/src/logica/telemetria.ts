import { TIPOS, type TipoEntidad } from '../tipos'

// ==================================================
// TIPOS DE EVENTOS
// ==================================================

type ContextoDocumento = {
  doc: string
  posicion: number
  bloque: number
}

// Evento de inicio de sesión.
type InicioSesion = {
  evento: 'sesion_inicio'
  version_interfaz: string
  version_corpus: string
}

// Acciones realizadas durante la revisión.
export type AccionDocumento = (
  | {
      evento: 'doc_abierto' | 'final_alcanzado' | 'aprobado'
    }
  | {
      evento: 'span_abierto'
      span: string
      tipo: TipoEntidad
    }
  | {
      evento: 'span_aceptado' | 'span_rechazado' | 'span_editado'
      span: string
      tipo: TipoEntidad
      correcto: boolean
    }
  | {
      evento: 'no_detectado_marcado'
      tipo: TipoEntidad
      correcto: boolean
    }
)

// Evento asociado a un documento y su contexto.
export type EventoDocumento = ContextoDocumento & AccionDocumento

type EntradaEvento = InicioSesion | EventoDocumento

export type Evento = EntradaEvento & {
  sesion: string
  t_ms: number
}

// ==================================================
// LISTA BLANCA DE CAMPOS
// ==================================================

const CAMPOS_COMUNES = [
  'sesion',
  'evento',
  't_ms'
]

const CAMPOS_DOCUMENTO = [
  ...CAMPOS_COMUNES,
  'doc',
  'posicion',
  'bloque'
]

const CAMPOS_PERMITIDOS: Record<Evento['evento'], string[]> = {

  sesion_inicio: [
    ...CAMPOS_COMUNES,
    'version_interfaz',
    'version_corpus'
  ],

  doc_abierto: [
    ...CAMPOS_DOCUMENTO
  ],

  span_abierto: [
    ...CAMPOS_DOCUMENTO,
    'span',
    'tipo'
  ],

  span_aceptado: [
    ...CAMPOS_DOCUMENTO,
    'span',
    'tipo',
    'correcto'
  ],

  span_rechazado: [
    ...CAMPOS_DOCUMENTO,
    'span',
    'tipo',
    'correcto'
  ],

  span_editado: [
    ...CAMPOS_DOCUMENTO,
    'span',
    'tipo',
    'correcto'
  ],

  no_detectado_marcado: [
    ...CAMPOS_DOCUMENTO,
    'tipo',
    'correcto'
  ],

  final_alcanzado: [
    ...CAMPOS_DOCUMENTO
  ],

  aprobado: [
    ...CAMPOS_DOCUMENTO
  ]
}

// ==================================================
// VALIDACIÓN DE EVENTOS
// ==================================================

export function validarEvento(valor: unknown): boolean {

  if (
    typeof valor !== 'object' ||
    valor === null ||
    Array.isArray(valor)
  ) {
    return false
  }

  const evento = valor as Record<string, unknown>

  // Comprobamos que el evento existe.
  if (
    typeof evento.evento !== 'string' ||
    !Object.prototype.hasOwnProperty.call(
      CAMPOS_PERMITIDOS,
      evento.evento
    )
  ) {
    return false
  }

  const permitidos =
    CAMPOS_PERMITIDOS[evento.evento as Evento['evento']]

  const campos = Object.keys(evento)

  // Rechazamos cualquier campo no autorizado.
  if (campos.some(campo => !permitidos.includes(campo))) {
    return false
  }

  // Comprobamos que están todos los campos obligatorios.
  if (
    permitidos.some(campo =>
      !Object.prototype.hasOwnProperty.call(evento, campo)
    )
  ) {
    return false
  }

  // Validamos el formato del código de sesión.
  if (
    typeof evento.sesion !== 'string' ||
    !/^[A-Za-z0-9]{4,16}$/.test(evento.sesion)
  ) {
    return false
  }

  // Validamos el tiempo transcurrido.
  if (
    typeof evento.t_ms !== 'number' ||
    !Number.isSafeInteger(evento.t_ms) ||
    evento.t_ms < 0
  ) {
    return false
  }

  // Validación del inicio de sesión.
  if (evento.evento === 'sesion_inicio') {

    return (
      typeof evento.version_interfaz === 'string' &&
      /^\d+\.\d+\.\d+$/.test(evento.version_interfaz) &&
      typeof evento.version_corpus === 'string' &&
      /^\d+\.\d+\.\d+$/.test(evento.version_corpus)
    )
  }

  // Solo admitimos los 24 documentos del estudio.
  if (
    typeof evento.doc !== 'string' ||
    !/^v(0[1-9]|1[0-9]|2[0-4])$/.test(evento.doc)
  ) {
    return false
  }

  // Comprobamos la posición en la secuencia.
  if (
    typeof evento.posicion !== 'number' ||
    !Number.isInteger(evento.posicion) ||
    evento.posicion < 1 ||
    evento.posicion > 24
  ) {
    return false
  }

  // El bloque representa el tramo de la sesión.
  if (
    typeof evento.bloque !== 'number' ||
    evento.bloque !== Math.ceil(evento.posicion / 6)
  ) {
    return false
  }

  // Validamos el identificador de la propuesta.
  if (
    permitidos.includes('span') &&
    (
      typeof evento.span !== 'string' ||
      !/^s[1-9]\d*$/.test(evento.span)
    )
  ) {
    return false
  }

  // Solo admitimos categorías conocidas.
  if (
    permitidos.includes('tipo') &&
    !TIPOS.some(tipo => tipo === evento.tipo)
  ) {
    return false
  }

  // La corrección debe ser un valor booleano.
  if (
    permitidos.includes('correcto') &&
    typeof evento.correcto !== 'boolean'
  ) {
    return false
  }

  return true
}

// ==================================================
// SISTEMA DE TELEMETRÍA
// ==================================================

export function crearTelemetria(
  codigo: string,
  versionInterfaz: string,
  versionCorpus: string
) {

  // Los eventos solo se almacenan en memoria.
  const eventos: Evento[] = []

  const inicio = performance.now()

  // Registra un evento después de validarlo.
  function guardar(entrada: EntradaEvento): void {

    // La sesión y el tiempo los asigna este módulo.
    if (
      Object.prototype.hasOwnProperty.call(entrada, 'sesion') ||
      Object.prototype.hasOwnProperty.call(entrada, 't_ms')
    ) {
      throw new Error('Campos de telemetría no permitidos.')
    }

    const evento: Evento = {
      ...entrada,
      sesion: codigo,
      t_ms: Math.round(performance.now() - inicio)
    }

    // Nunca almacenamos un evento que no sea válido.
    if (!validarEvento(evento)) {
      throw new Error('Evento de telemetría no válido.')
    }

    eventos.push(evento)
  }

  // Registra las acciones de revisión.
  function registrar(entrada: EventoDocumento): void {

    guardar(entrada)
  }

  // Devuelve una copia de los eventos registrados.
  function obtenerEventos(): Evento[] {

    return eventos.map(evento => ({ ...evento }))
  }

  // Elimina todos los registros de la sesión.
  function limpiar(): void {

    eventos.length = 0
  }

  // Registramos automáticamente el inicio de sesión.
  guardar({
    evento: 'sesion_inicio',
    version_interfaz: versionInterfaz,
    version_corpus: versionCorpus
  })

  return {
    registrar,
    obtenerEventos,
    limpiar
  }
}

// Tipo del sistema de telemetría.
export type Telemetria = ReturnType<typeof crearTelemetria>