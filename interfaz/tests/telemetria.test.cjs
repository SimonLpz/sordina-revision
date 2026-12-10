const { test } = require('node:test')
const assert = require('node:assert/strict')

const {
  crearTelemetria,
  validarEvento
} = require('../node_modules/.cache/sordina-test/logica/telemetria.js')

// ==================================================
// DATOS DE PRUEBA
// ==================================================

const contexto = {
  doc: 'v01',
  posicion: 1,
  bloque: 1
}

function nuevaSesion() {

  return crearTelemetria('TEST01', '0.1.0', '0.1.0')
}

// ==================================================
// PRUEBAS
// ==================================================

test('Se registra automáticamente el inicio de sesión', () => {

  const telemetria = nuevaSesion()
  const eventos = telemetria.obtenerEventos()

  assert.equal(eventos.length, 1)
  assert.equal(eventos[0].evento, 'sesion_inicio')
  assert.equal(eventos[0].sesion, 'TEST01')
})

test('Se registran los eventos permitidos', () => {

  const telemetria = nuevaSesion()

  const entradas = [
    { evento: 'doc_abierto' },
    { evento: 'span_abierto', span: 's1', tipo: 'NOMBRE' },
    { evento: 'span_aceptado', span: 's1', tipo: 'NOMBRE', correcto: true },
    { evento: 'span_rechazado', span: 's2', tipo: 'EDAD', correcto: true },
    { evento: 'span_editado', span: 's3', tipo: 'CENTRO', correcto: false },
    { evento: 'no_detectado_marcado', tipo: 'LOCALIDAD', correcto: true },
    { evento: 'final_alcanzado' },
    { evento: 'aprobado' }
  ]

  for (const entrada of entradas) {

    telemetria.registrar({
      ...contexto,
      ...entrada
    })
  }

  const eventos = telemetria.obtenerEventos()

  assert.equal(eventos.length, 9)
  assert.ok(eventos.every(validarEvento))
})

test('No se permiten campos de texto ni posiciones', () => {

  const telemetria = nuevaSesion()

  const prohibidos = [
    { texto: 'CANARIO_0001' },
    { replacement: 'CANARIO_EDIT' },
    { fragmento: 'CANARIO_0002' },
    { start: 10 },
    { end: 20 },
    { nombre: 'CANARIO_0003' }
  ]

  for (const campo of prohibidos) {

    assert.throws(() => {

      telemetria.registrar({
        ...contexto,
        evento: 'doc_abierto',
        ...campo
      })
    })
  }

  assert.equal(telemetria.obtenerEventos().length, 1)
})

test('No se permiten categorías desconocidas', () => {

  const telemetria = nuevaSesion()

  assert.throws(() => {

    telemetria.registrar({
      ...contexto,
      evento: 'span_abierto',
      span: 's1',
      tipo: 'CANARIO_EDIT'
    })
  })
})

test('No se registran decisiones sin corrección', () => {

  const telemetria = nuevaSesion()

  assert.throws(() => {

    telemetria.registrar({
      ...contexto,
      evento: 'span_editado',
      span: 's1',
      tipo: 'NOMBRE'
    })
  })
})

test('No se registran documentos de práctica', () => {

  const telemetria = nuevaSesion()

  assert.throws(() => {

    telemetria.registrar({
      ...contexto,
      doc: 'v25',
      evento: 'doc_abierto'
    })
  })
})

test('La posición y el bloque deben ser coherentes', () => {

  const telemetria = nuevaSesion()

  assert.throws(() => {

    telemetria.registrar({
      ...contexto,
      posicion: 7,
      bloque: 1,
      evento: 'doc_abierto'
    })
  })
})

test('Las marcas temporales son válidas y no decrecientes', () => {

  const telemetria = nuevaSesion()

  telemetria.registrar({
    ...contexto,
    evento: 'doc_abierto'
  })

  telemetria.registrar({
    ...contexto,
    evento: 'aprobado'
  })

  const eventos = telemetria.obtenerEventos()

  for (let i = 1; i < eventos.length; i++) {

    assert.ok(eventos[i].t_ms >= eventos[i - 1].t_ms)
  }
})

test('Los eventos obtenidos no modifican el registro original', () => {

  const telemetria = nuevaSesion()

  const copia = telemetria.obtenerEventos()

  copia[0].sesion = 'MODIFICADO'

  assert.equal(
    telemetria.obtenerEventos()[0].sesion,
    'TEST01'
  )
})

test('Se pueden eliminar los registros de la sesión', () => {

  const telemetria = nuevaSesion()

  telemetria.limpiar()

  assert.equal(telemetria.obtenerEventos().length, 0)
})

test('El registro no contiene los canarios rechazados', () => {

  const telemetria = nuevaSesion()

  assert.throws(() => {

    telemetria.registrar({
      ...contexto,
      evento: 'doc_abierto',
      texto: 'CANARIO_0001',
      replacement: 'CANARIO_EDIT'
    })
  })

  const resultado = JSON.stringify(
    telemetria.obtenerEventos()
  )

  assert.ok(!resultado.includes('CANARIO_0001'))
  assert.ok(!resultado.includes('CANARIO_EDIT'))
})