import { adaptarPropuesta } from './adaptador'
import { validarManifiesto } from './sesion'

async function leer(ruta: string, json: boolean, signal?: AbortSignal): Promise<unknown> {
  const respuesta = await fetch(`${import.meta.env.BASE_URL}datos/${ruta}`, { signal })
  if (!respuesta.ok || respuesta.headers.get('content-type')?.includes('text/html')) {
    throw new Error('No se han encontrado los datos. Ejecuta python preparar_datos.py en la carpeta interfaz.')
  }
  return json ? respuesta.json() : respuesta.text()
}
export async function cargarManifiesto(signal?: AbortSignal) {
  return validarManifiesto(await leer('bloques.json', true, signal))
}
export async function cargarDocumento(id: string, signal?: AbortSignal) {
  if (!/^v(0[1-9]|[12][0-9]|30)$/.test(id)) throw new Error('Identificador de documento no válido.')
  const [texto, propuesta] = await Promise.all([
    leer(`documentos/${id}.txt`, false, signal),
    leer(`propuestas/${id}.propuesta.json`, true, signal),
  ])
  return adaptarPropuesta(id, texto as string, propuesta)
}

// Cargamos solo los errores de los documentos experimentales.
export async function cargarErrores(id: string, signal?: AbortSignal): Promise<unknown> {
  if (!/^v(0[1-9]|1[0-9]|2[0-4])$/.test(id)) throw new Error('Documento de estudio no válido.')
  return leer(`errores/${id}.errores.json`, true, signal)
}
