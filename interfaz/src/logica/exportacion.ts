import { validarEvento, type Evento } from './telemetria'
import { calcularMetricas, type MetricasDocumento } from './metricas'

// Orden fijo y lista blanca del CSV. No se exportan datos de revisión.
export const COLUMNAS_CSV = [
  'sesion', 'doc', 'posicion', 'bloque',
  'tiempo_documento_s', 'tiempo_hasta_aprobar_s',
  'omisiones_plantadas', 'omisiones_marcadas', 'omisiones_detectadas',
  'falsos_positivos_plantados', 'falsos_positivos_rechazados',
  'limites_incorrectos_plantados', 'limites_incorrectos_corregidos',
  'falsas_alarmas', 'spans_propuestos', 'spans_abiertos',
  'spans_abiertos_unicos', 'spans_aceptados', 'spans_rechazados',
  'spans_editados', 'no_detectados_marcados'
] as const satisfies readonly (keyof MetricasDocumento)[]

export type TipoExportacion = 'ambos' | 'csv' | 'jsonl'

interface ArchivoExportado {
  nombre: string
  contenido: string
  mime: string
}

// Verifica de nuevo todos los datos antes de crear cualquiera de los ficheros.
// Esta función no accede al DOM, por lo que podemos probarla con Node.js.
export function generarExportacion(
  codigo: string,
  eventos: Evento[],
  metricas: MetricasDocumento[]
): { csv: ArchivoExportado; jsonl: ArchivoExportado } {

  if (!/^[A-Za-z0-9]{4,16}$/.test(codigo)) {
    throw new Error('Código de sesión no válido.')
  }
  if (metricas.length !== 24) {
    throw new Error('La sesión debe contener 24 documentos aprobados.')
  }
  if (!eventos.length || !eventos.every(validarEvento) ||
      eventos.some(e => e.sesion !== codigo) ||
      eventos[0].evento !== 'sesion_inicio' ||
      eventos.filter(e => e.evento === 'sesion_inicio').length !== 1) {
    throw new Error('Registro de eventos no válido.')
  }
  if (eventos.some((e, i) => i > 0 && e.t_ms < eventos[i - 1].t_ms)) {
    throw new Error('Las marcas de tiempo no están ordenadas.')
  }

  // Primero comprobamos los campos; no basta con que TypeScript los declare.
  for (const fila of metricas) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila) ||
        Object.keys(fila).length !== COLUMNAS_CSV.length ||
        !COLUMNAS_CSV.every(c => Object.prototype.hasOwnProperty.call(fila, c))) {
      throw new Error('Campos de métricas no permitidos.')
    }
  }

  const filas = [...metricas].sort((a, b) => a.posicion - b.posicion)
  const documentos = new Set<string>()
  let cursor = 1 // El primer evento es sesion_inicio.

  for (let i = 0; i < filas.length; i++) {
    const fila = filas[i]
    const posicion = i + 1
    const bloque = Math.ceil(posicion / 6)
    if (fila.sesion !== codigo || fila.posicion !== posicion ||
        fila.bloque !== bloque || typeof fila.doc !== 'string' ||
        !/^v(0[1-9]|1[0-9]|2[0-4])$/.test(fila.doc) || documentos.has(fila.doc)) {
      throw new Error('Contexto de métricas no válido.')
    }
    documentos.add(fila.doc)

    // Cada documento debe tener una secuencia continua, sin eventos ajenos.
    const registros: Evento[] = []
    while (cursor < eventos.length) {
      const e = eventos[cursor]
      if (!('doc' in e) || e.doc !== fila.doc ||
          e.posicion !== posicion || e.bloque !== bloque) break
      registros.push(e)
      cursor++
    }

    // Reutilizamos las comprobaciones y los cálculos de la fase 5.
    // La evaluación final ya se obtuvo al aprobar; no se necesita el texto.
    const calculada = calcularMetricas(registros, codigo, fila.doc, posicion, bloque, fila)
    if (!COLUMNAS_CSV.every(c => calculada[c] === fila[c])) {
      throw new Error('Las métricas no coinciden con el registro de eventos.')
    }
  }
  if (cursor !== eventos.length) {
    throw new Error('Existen eventos fuera de la secuencia del estudio.')
  }

  // Los únicos valores de texto admitidos son código y documento (alfanuméricos).
  // Coma como separador, punto decimal y UTF-8 para Python y hojas de cálculo.
  const csv = [COLUMNAS_CSV.join(','), ...filas.map(f =>
    COLUMNAS_CSV.map(c => String(f[c])).join(',')
  )].join('\r\n') + '\r\n'

  // Un objeto JSON por línea. Solo campos propios enumerables ya validados.
  const jsonl = eventos.map(e => JSON.stringify({ ...e })).join('\n') + '\n'

  return {
    csv: { nombre: `sordina_${codigo}_metricas.csv`, contenido: csv, mime: 'text/csv;charset=utf-8' },
    jsonl: { nombre: `sordina_${codigo}_eventos.jsonl`, contenido: jsonl, mime: 'application/x-ndjson;charset=utf-8' }
  }
}

// Las URLs temporales se liberan tras la descarga o al terminar la sesión.
const descargasPendientes = new Map<string, number>()

function liberarDescarga(url: string): void {
  const temporizador = descargasPendientes.get(url)
  if (temporizador !== undefined) window.clearTimeout(temporizador)
  URL.revokeObjectURL(url)
  descargasPendientes.delete(url)
}

export function limpiarDescargas(): void {
  for (const url of descargasPendientes.keys()) liberarDescarga(url)
}

// Descarga local: no utiliza fetch, servidores ni almacenamiento web.
function descargar(archivo: ArchivoExportado): void {
  const blob = new Blob([archivo.contenido], { type: archivo.mime })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = archivo.nombre
  enlace.hidden = true
  try {
    document.body.appendChild(enlace)
    enlace.click()
  } finally {
    enlace.remove()
    // Damos al navegador margen para iniciar la descarga antes de liberar la URL.
    const temporizador = window.setTimeout(() => liberarDescarga(url), 30000)
    descargasPendientes.set(url, temporizador)
  }
}

export function exportarRegistros(
  codigo: string,
  eventos: Evento[],
  metricas: MetricasDocumento[],
  tipo: TipoExportacion = 'ambos'
): void {
  // Validamos los dos archivos antes de solicitar ninguna descarga.
  const archivos = generarExportacion(codigo, eventos, metricas)
  if (tipo === 'ambos' || tipo === 'csv') descargar(archivos.csv)
  if (tipo === 'ambos' || tipo === 'jsonl') descargar(archivos.jsonl)
}
