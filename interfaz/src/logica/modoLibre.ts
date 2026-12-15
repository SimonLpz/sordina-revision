// Catálogo fijo del corpus v0. No modifica el manifiesto ni el orden del estudio.
export const DOCUMENTOS_LIBRES: readonly string[] = Object.freeze(
  Array.from({ length: 30 }, (_, i) => `v${String(i + 1).padStart(2, '0')}`)
)

export function obtenerAdyacente(id: string, direccion: -1 | 1): string | undefined {
  const indice = DOCUMENTOS_LIBRES.indexOf(id)
  if (indice < 0 || (direccion !== -1 && direccion !== 1)) return undefined
  return DOCUMENTOS_LIBRES[indice + direccion]
}

// El modo libre no exige tiempo ni final de lectura. El estudio y la práctica
// conservan exactamente las dos condiciones que ya tenían.
export function cumpleCriterioLectura(libre: boolean, finalAlcanzado: boolean, tiempoCumplido: boolean): boolean {
  return libre || (finalAlcanzado && tiempoCumplido)
}
