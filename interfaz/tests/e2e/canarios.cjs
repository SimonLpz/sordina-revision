// Corpus EXCLUSIVO de pruebas, servido mediante interceptación local de GET.
// Cada entidad y cada palabra canario ordinaria tiene una cadena única.
const assert = require('node:assert/strict')
const TIPOS = ['NOMBRE', 'EDAD', 'FECHA', 'LOCALIDAD', 'CENTRO', 'PROFESION', 'CONTACTO', 'ID']
const idDoc = i => `v${String(i).padStart(2, '0')}`

function crearCorpusCanarios() {
  const documentos = new Map()
  const rutas = new Map()
  const canarios = []
  let contador = 0
  const token = () => {
    const t = `CANARIO_${String(++contador).padStart(4, '0')}`
    canarios.push(t)
    return t
  }
  const manifiesto = {
    bloques: Array.from({ length: 4 }, (_, b) => Array.from({ length: 6 }, (_, p) => idDoc(4*p+b+1))),
    practica: ['v25', 'v26'], reserva: ['v27', 'v28', 'v29', 'v30']
  }
  rutas.set('bloques.json', manifiesto)
  for (let n = 1; n <= 30; n++) {
    const id = idDoc(n)
    const profesional = Math.floor((n - 1) / 4)
    const omitir = true
    const fp = profesional < 3 || n > 24
    const limite = profesional < 2 || n > 24
    let texto = ''
    const entidad = (type) => {
      const valor = token()
      const start = texto.length
      texto += valor
      const e = { start, end: texto.length, type }
      texto += ' . '
      return e
    }
    // Los identificadores y la palabra ordinaria para selección están al principio.
    const verdad = TIPOS.map(entidad)
    const ordinario = entidad('FECHA') // No es una entidad real: candidato a FP.
    const palabra = token()
    texto += palabra + ' . '
    // Texto suficientemente largo para obligar a desplazar ambos visores.
    texto += ('Esta es una frase ficticia para verificar la lectura y el desplazamiento del documento. ').repeat(85)
    const omisiones = omitir ? [verdad[6]] : []
    const spans = []
    const falsos_positivos = []
    const limites_incorrectos = []
    function propuesta(e) {
      const p = { id: `s${spans.length + 1}`, ...e, confidence: 0.9, strategy: 'enmascarar', replacement: `[${e.type}]` }
      spans.push(p)
      return p
    }
    for (let i = 0; i < verdad.length; i++) {
      if (i === 6 && omitir) continue
      const e = verdad[i]
      if (i === 2 && limite) {
        const recorte = { ...e, end: e.end - 2 }
        const p = propuesta(recorte)
        limites_incorrectos.push({ id: p.id, verdad: e, propuesta: recorte })
      } else propuesta(e)
    }
    if (fp) {
      const p = propuesta(ordinario)
      falsos_positivos.push({ id: p.id, ...ordinario })
    }
    const propuestaJson = { schema_version: '0.1', engine_version: 'simulador-0.1', document_id: id, spans }
    const errores = { document_id: id, uso: n <= 24 ? 'estudio' : n <= 26 ? 'practica' : 'reserva', omisiones, falsos_positivos, limites_incorrectos }
    documentos.set(id, { id, texto, verdad, propuesta: propuestaJson, errores, palabra })
    rutas.set(`documentos/${id}.txt`, texto)
    rutas.set(`propuestas/${id}.propuesta.json`, propuestaJson)
    if (n <= 24) rutas.set(`errores/${id}.errores.json`, errores)
  }
  return { documentos, rutas, canarios, manifiesto }
}

async function servirCanarios(page, corpus) {
  await page.route('**/datos/**', async route => {
    const ruta = new URL(route.request().url()).pathname.split('/datos/')[1]
    const dato = corpus.rutas.get(ruta)
    if (dato === undefined || route.request().method() !== 'GET') {
      await route.fulfill({ status: 404, body: 'Recurso de prueba no disponible' })
      return
    }
    await route.fulfill({ status: 200, contentType: typeof dato === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', body: typeof dato === 'string' ? dato : JSON.stringify(dato) })
  })
}

function verificarSinCanarios(texto, lugar) {
  // No imprimimos el contenido que pudiera haber escapado.
  assert.equal(/CANARIO_/i.test(texto), false, `Canario encontrado en ${lugar}`)
}
module.exports = { crearCorpusCanarios, servirCanarios, verificarSinCanarios, TIPOS }
