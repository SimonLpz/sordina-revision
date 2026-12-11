const { test } = require('node:test')
const assert = require('node:assert/strict')
const { generarExportacion, COLUMNAS_CSV } = require('../node_modules/.cache/sordina-test/logica/exportacion.js')
const { calcularMetricas } = require('../node_modules/.cache/sordina-test/logica/metricas.js')
const { validarEvento } = require('../node_modules/.cache/sordina-test/logica/telemetria.js')

// Sesión ficticia completa. No necesita cargar los documentos reales.
function sesionCompleta() {
  const codigo = 'TEST01'
  const eventos = [{ evento: 'sesion_inicio', sesion: codigo, t_ms: 0,
    version_interfaz: '0.1.0', version_corpus: '0.1.0' }]
  const metricas = []
  for (let posicion = 1; posicion <= 24; posicion++) {
    // Orden distinto al de los identificadores, como en el estudio.
    const doc = `v${String(25 - posicion).padStart(2, '0')}`
    const bloque = Math.ceil(posicion / 6)
    const contexto = { sesion: codigo, doc, posicion, bloque }
    const inicio = posicion * 20000
    const registros = [
      { ...contexto, evento: 'doc_abierto', t_ms: inicio },
      { ...contexto, evento: 'span_abierto', span: 's1', tipo: 'NOMBRE', t_ms: inicio + 1000 },
      { ...contexto, evento: 'span_aceptado', span: 's1', tipo: 'NOMBRE', correcto: true, t_ms: inicio + 2000 },
      { ...contexto, evento: 'final_alcanzado', t_ms: inicio + 10000 },
      { ...contexto, evento: 'aprobado', t_ms: inicio + 15425 }
    ]
    eventos.push(...registros)
    metricas.push(calcularMetricas(registros, codigo, doc, posicion, bloque, {
      omisiones_plantadas: 1, omisiones_marcadas: 0, omisiones_detectadas: 0,
      falsos_positivos_plantados: 0, falsos_positivos_rechazados: 0,
      limites_incorrectos_plantados: 0, limites_incorrectos_corregidos: 0,
      falsas_alarmas: 0, spans_propuestos: 1
    }))
  }
  return { codigo, eventos, metricas }
}

function generar(datos = sesionCompleta()) {
  return generarExportacion(datos.codigo, datos.eventos, datos.metricas)
}

test('El CSV contiene la cabecera exacta y 24 filas en orden experimental', () => {
  const { csv } = generar()
  const lineas = csv.contenido.trimEnd().split('\r\n')
  assert.equal(lineas.length, 25)
  assert.deepEqual(lineas[0].split(','), COLUMNAS_CSV)
  assert.equal(COLUMNAS_CSV.length, 21)
  for (let i = 1; i <= 24; i++) {
    const celdas = lineas[i].split(',')
    assert.equal(celdas.length, COLUMNAS_CSV.length)
    assert.equal(celdas[0], 'TEST01')
    assert.equal(celdas[2], String(i))
    assert.equal(celdas[3], String(Math.ceil(i / 6)))
    assert.equal(celdas[4], '15.425')
  }
  assert.equal(lineas[1].split(',')[1], 'v24')
})

test('El JSONL conserva exactamente los eventos autorizados', () => {
  const datos = sesionCompleta()
  const { jsonl } = generar(datos)
  const eventos = jsonl.contenido.trimEnd().split('\n').map(JSON.parse)
  assert.equal(eventos.length, 121)
  assert.deepEqual(eventos, datos.eventos)
  assert.ok(eventos.every(validarEvento))
})

test('Los nombres de archivo contienen solo el código de sesión y el formato', () => {
  const { csv, jsonl } = generar()
  assert.equal(csv.nombre, 'sordina_TEST01_metricas.csv')
  assert.equal(jsonl.nombre, 'sordina_TEST01_eventos.jsonl')
  assert.equal(csv.mime, 'text/csv;charset=utf-8')
  assert.equal(jsonl.mime, 'application/x-ndjson;charset=utf-8')
})

test('Se puede exportar varias veces sin alterar ni borrar los registros', () => {
  const datos = sesionCompleta()
  datos.metricas.reverse()
  const copia = JSON.stringify(datos)
  assert.deepEqual(generar(datos), generar(datos))
  assert.equal(JSON.stringify(datos), copia)
})

test('No se exporta una sesión incompleta', () => {
  const datos = sesionCompleta()
  datos.metricas.pop()
  assert.throws(() => generar(datos))
})

test('No se exportan códigos inválidos ni registros de otra sesión', () => {
  const datos = sesionCompleta()
  datos.codigo = '=CANARIO_EDIT'
  assert.throws(() => generar(datos))
  const otros = sesionCompleta()
  otros.eventos[1].sesion = 'OTRA01'
  assert.throws(() => generar(otros))
})

test('No se exportan campos extra de eventos ni canarios', () => {
  const datos = sesionCompleta()
  datos.eventos[1].texto = 'CANARIO_0001'
  assert.throws(() => generar(datos))
  delete datos.eventos[1].texto
  datos.eventos[2].tipo = 'CANARIO_EDIT'
  assert.throws(() => generar(datos))
})

test('No se exportan campos extra o ausentes en las métricas', () => {
  const datos = sesionCompleta()
  datos.metricas[0].replacement = 'CANARIO_EDIT'
  assert.throws(() => generar(datos))
  delete datos.metricas[0].replacement
  delete datos.metricas[0].spans_propuestos
  assert.throws(() => generar(datos))
})

test('No se exportan valores de métricas inválidos', () => {
  for (const valor of ['CANARIO_EDIT', -1, NaN, Infinity, 1.5]) {
    const datos = sesionCompleta()
    datos.metricas[0].falsas_alarmas = valor
    assert.throws(() => generar(datos))
  }
})

test('Los recuentos y tiempos deben coincidir con el registro de eventos', () => {
  const datos = sesionCompleta()
  datos.metricas[0].spans_aceptados = 2
  assert.throws(() => generar(datos))
  datos.metricas[0].spans_aceptados = 1
  datos.metricas[0].tiempo_documento_s = 5
  assert.throws(() => generar(datos))
})

test('No se exportan documentos duplicados ni bloques incorrectos', () => {
  const datos = sesionCompleta()
  datos.metricas[1].doc = datos.metricas[0].doc
  assert.throws(() => generar(datos))
  const otros = sesionCompleta()
  otros.metricas[6].bloque = 1
  assert.throws(() => generar(otros))
})

test('No se exportan secuencias sin aprobación, con duplicados o desordenadas', () => {
  const datos = sesionCompleta()
  datos.eventos.splice(5, 1)
  assert.throws(() => generar(datos))
  const otros = sesionCompleta()
  otros.eventos.splice(5, 0, { ...otros.eventos[5] })
  assert.throws(() => generar(otros))
  const terceros = sesionCompleta()
  terceros.eventos[2].t_ms = 1
  assert.throws(() => generar(terceros))
})

test('Los archivos válidos no contienen campos de revisión ni canarios', () => {
  const { csv, jsonl } = generar()
  for (const contenido of [csv.contenido, jsonl.contenido]) {
    for (const prohibido of ['CANARIO_0001', 'CANARIO_EDIT', 'replacement', 'edited_span', 'fragmento', '"start"', '"end"', '"texto"']) {
      assert.ok(!contenido.includes(prohibido))
    }
  }
})
