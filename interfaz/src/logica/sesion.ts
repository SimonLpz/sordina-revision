import type { Manifiesto } from '../tipos'

export function validarManifiesto(datos: unknown): Manifiesto {
  const m = datos as Manifiesto
  if (!m || !Array.isArray(m.bloques) || m.bloques.length !== 4 || !Array.isArray(m.practica) || !Array.isArray(m.reserva)
    || m.bloques.some(b => !Array.isArray(b) || b.length !== 6)) throw new Error('Distribución de bloques no válida.')
  const ids = m.bloques.flat()
  const esperados = Array.from({ length: 24 }, (_, i) => `v${String(i + 1).padStart(2, '0')}`)
  if (new Set(ids).size !== 24 || esperados.some(id => !ids.includes(id))
    || m.practica.join(',') !== 'v25,v26' || m.reserva.join(',') !== 'v27,v28,v29,v30') throw new Error('Documentos de estudio, práctica o reserva incorrectos.')
  for (const bloque of m.bloques) {
    if (new Set(bloque.map(id => Math.floor((Number(id.slice(1)) - 1) / 4))).size !== 6) throw new Error('Bloque sin equilibrio de profesionales.')
  }
  return m
}

// Semilla determinista a partir del código de sesión (no es un mecanismo de seguridad).
function crearRng(codigo: string) {
  let estado = 2166136261
  for (const c of codigo) estado = Math.imul(estado ^ c.codePointAt(0)!, 16777619) >>> 0
  return () => {
    estado = (Math.imul(1664525, estado) + 1013904223) >>> 0
    return estado / 4294967296
  }
}
function mezclar<T>(lista: readonly T[], rng: () => number): T[] {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

// Nunca mezcla documentos entre grupos: se conserva el equilibrio de errores.
export function ordenarEstudio(manifiesto: Manifiesto, codigo: string): string[][] {
  const rng = crearRng(codigo)
  return mezclar(manifiesto.bloques, rng).map(b => mezclar(b, rng))
}
