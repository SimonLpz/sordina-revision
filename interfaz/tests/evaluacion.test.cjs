const { test } = require('node:test')
const assert = require('node:assert/strict')
const { crearEvaluador, validarErrores } = require('../node_modules/.cache/sordina-test/logica/evaluacion.js')
const { calcularMetricas } = require('../node_modules/.cache/sordina-test/logica/metricas.js')
const { crearTelemetria } = require('../node_modules/.cache/sordina-test/logica/telemetria.js')

const entidad = (start, end, type = 'NOMBRE') => ({ start, end, type })
const span = (id, start, end, type = 'NOMBRE') => ({ id, ...entidad(start, end, type), replacement: `[${type}]`, confidence: 0.9, strategy: 'enmascarar' })
const documento = {
  id: 'v01', texto: 'x'.repeat(100),
  propuesta: { document_id: 'v01', schema_version: '0.1', engine_version: 'simulador-0.1',
    spans: [span('s1', 0, 5), span('s2', 10, 15, 'EDAD'), span('s3', 21, 25, 'CENTRO')] }
}
const errores = {
  document_id: 'v01', uso: 'estudio',
  omisiones: [entidad(30, 40, 'CONTACTO')],
  falsos_positivos: [{ id: 's2', ...entidad(10, 15, 'EDAD') }],
  limites_incorrectos: [{ id: 's3', propuesta: entidad(21, 25, 'CENTRO'), verdad: entidad(20, 26, 'CENTRO') }]
}
const nuevo = (start, end, type = 'CONTACTO') => ({ ...span('r1', start, end, type), origin: 'revisor' })
const editar = (id, start, end, type) => ({ span: id, action: 'editado', edited_span: { ...entidad(start, end, type), replacement: `[${type}]` } })
const evaluar = () => crearEvaluador(documento, errores)

test('La aceptación y el rechazo se evalúan frente al error original', () => {
  const e = evaluar()
  assert.equal(e.aceptar('s1'), true)
  assert.equal(e.aceptar('s2'), false)
  assert.equal(e.aceptar('s3'), false)
  assert.equal(e.rechazar('s1'), false)
  assert.equal(e.rechazar('s2'), true)
  assert.equal(e.rechazar('s3'), false)
})

test('Una edición debe coincidir exactamente en límites y categoría', () => {
  const e = evaluar()
  assert.equal(e.editar('s3', span('s3', 20, 26, 'CENTRO')), true)
  assert.equal(e.editar('s3', span('s3', 20, 25, 'CENTRO')), false)
  assert.equal(e.editar('s3', span('s3', 20, 26, 'NOMBRE')), false)
  assert.equal(e.editar('s2', span('s2', 10, 15, 'EDAD')), false)
  assert.equal(e.editar('s1', span('s1', 0, 5)), true)
})

test('Una omisión marcada varias veces solo cuenta una vez', () => {
  const e = evaluar()
  assert.equal(e.marcar(nuevo(30, 39)), false)
  assert.equal(e.marcar(nuevo(30, 40, 'NOMBRE')), false)
  assert.equal(e.marcar(nuevo(30, 40)), true)
  assert.equal(e.marcar(nuevo(30, 40)), true)
  assert.equal(e.resumir([], [nuevo(30, 40)]).omisiones_marcadas, 1)
})

test('Aprobar sin tocar nada conserva todos los errores plantados', () => {
  const r = evaluar().resumir([], [])
  assert.equal(r.omisiones_plantadas, 1)
  assert.equal(r.omisiones_detectadas, 0)
  assert.equal(r.falsos_positivos_plantados, 1)
  assert.equal(r.falsos_positivos_rechazados, 0)
  assert.equal(r.limites_incorrectos_plantados, 1)
  assert.equal(r.limites_incorrectos_corregidos, 0)
  assert.equal(r.falsas_alarmas, 0)
})

test('Una revisión correcta corrige todos los errores', () => {
  const e = evaluar()
  const añadido = nuevo(30, 40)
  e.marcar(añadido)
  const r = e.resumir([{ span: 's2', action: 'rechazado' }, editar('s3', 20, 26, 'CENTRO')], [añadido])
  assert.equal(r.omisiones_detectadas, 1)
  assert.equal(r.falsos_positivos_rechazados, 1)
  assert.equal(r.limites_incorrectos_corregidos, 1)
  assert.equal(r.falsas_alarmas, 0)
})

test('Deshacer una corrección no infla los resultados finales', () => {
  const e = evaluar()
  e.marcar(nuevo(30, 40))
  const r = e.resumir([{ span: 's2', action: 'aceptado' }], [])
  assert.equal(r.omisiones_marcadas, 1)
  assert.equal(r.omisiones_detectadas, 0)
  assert.equal(r.falsos_positivos_rechazados, 0)
})

test('Las falsas alarmas cuentan cambios en propuestas correctas y añadidos incorrectos', () => {
  const r = evaluar().resumir([{ span: 's1', action: 'rechazado' }], [nuevo(50, 55)])
  assert.equal(r.falsas_alarmas, 2)
})

test('Se reconoce una corrección de límites mediante rechazo y adición exacta', () => {
  const r = evaluar().resumir([{ span: 's3', action: 'rechazado' }], [nuevo(20, 26, 'CENTRO')])
  assert.equal(r.limites_incorrectos_corregidos, 1)
  assert.equal(r.falsas_alarmas, 0)
})

test('Un fichero incorrecto se rechaza antes del estudio', () => {
  assert.throws(() => validarErrores(documento, { ...errores, document_id: 'v02' }))
  assert.throws(() => validarErrores(documento, { ...errores, omisiones: [entidad(1, 4)] }))
  assert.throws(() => validarErrores(documento, { ...errores, falsos_positivos: [{ ...errores.falsos_positivos[0], id: 's99' }] }))
})

// Tiempos conocidos: 12 segundos de revisión, independiente de la práctica.
function eventosDePrueba() {
  const telemetria = crearTelemetria('TEST01', '0.1.0', '0.1.0')
  const c = { doc: 'v01', posicion: 1, bloque: 1 }
  telemetria.registrar({ ...c, evento: 'doc_abierto' })
  telemetria.registrar({ ...c, evento: 'span_abierto', span: 's1', tipo: 'NOMBRE' })
  telemetria.registrar({ ...c, evento: 'span_abierto', span: 's1', tipo: 'NOMBRE' })
  telemetria.registrar({ ...c, evento: 'span_aceptado', span: 's1', tipo: 'NOMBRE', correcto: true })
  telemetria.registrar({ ...c, evento: 'final_alcanzado' })
  telemetria.registrar({ ...c, evento: 'aprobado' })
  const eventos = telemetria.obtenerEventos()
  const tiempos = [0, 50000, 51000, 52000, 53000, 59000, 62000]
  return eventos.map((e, i) => ({ ...e, t_ms: tiempos[i] }))
}

test('Los agregados calculan tiempos, acciones y aperturas únicas', () => {
  const fila = calcularMetricas(eventosDePrueba(), 'TEST01', 'v01', 1, 1, evaluar().resumir([], []))
  assert.equal(fila.tiempo_documento_s, 12)
  assert.equal(fila.tiempo_hasta_aprobar_s, 12)
  assert.equal(fila.spans_abiertos, 2)
  assert.equal(fila.spans_abiertos_unicos, 1)
  assert.equal(fila.spans_propuestos, 3)
  assert.equal(fila.spans_aceptados, 1)
  assert.equal(fila.no_detectados_marcados, 0)
})

test('No se generan agregados sin una aprobación única', () => {
  const eventos = eventosDePrueba().filter(e => e.evento !== 'aprobado')
  assert.throws(() => calcularMetricas(eventos, 'TEST01', 'v01', 1, 1, evaluar().resumir([], [])))
})

test('Los agregados no incluyen campos de revisión ni canarios', () => {
  const resultado = { ...evaluar().resumir([], []), texto: 'CANARIO_0001', replacement: 'CANARIO_EDIT', start: 5, end: 9 }
  const fila = calcularMetricas(eventosDePrueba(), 'TEST01', 'v01', 1, 1, resultado)
  assert.deepEqual(Object.keys(fila).sort(), [
    'sesion', 'doc', 'posicion', 'bloque', 'tiempo_documento_s', 'tiempo_hasta_aprobar_s',
    'omisiones_plantadas', 'omisiones_marcadas', 'omisiones_detectadas', 'falsos_positivos_plantados',
    'falsos_positivos_rechazados', 'limites_incorrectos_plantados', 'limites_incorrectos_corregidos',
    'falsas_alarmas', 'spans_propuestos', 'spans_abiertos', 'spans_abiertos_unicos', 'spans_aceptados',
    'spans_rechazados', 'spans_editados', 'no_detectados_marcados'
  ].sort())
  assert.ok(!JSON.stringify(fila).includes('CANARIO'))
})


test('Los valores numéricos de los agregados también se validan', () => {
  const r = evaluar().resumir([], [])
  assert.throws(() => calcularMetricas(eventosDePrueba(), 'TEST01', 'v01', 1, 1, { ...r, falsas_alarmas: 'CANARIO_EDIT' }))
  assert.throws(() => calcularMetricas(eventosDePrueba(), 'TEST01', 'v01', 1, 1, { ...r, omisiones_detectadas: 2 }))
})
