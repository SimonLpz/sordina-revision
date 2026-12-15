const { test } = require('node:test')
const assert = require('node:assert/strict')
const { DOCUMENTOS_LIBRES, obtenerAdyacente, cumpleCriterioLectura } = require('../node_modules/.cache/sordina-test/logica/modoLibre.js')

test('El modo libre ofrece los 30 documentos en orden y sin duplicados', () => {
  assert.deepEqual(DOCUMENTOS_LIBRES, Array.from({ length: 30 }, (_, i) => `v${String(i + 1).padStart(2, '0')}`))
  assert.equal(new Set(DOCUMENTOS_LIBRES).size, 30)
})
test('Se mantienen 24 documentos de estudio, 2 de práctica y 4 de reserva', () => {
  assert.equal(DOCUMENTOS_LIBRES.slice(0, 24).length, 24)
  assert.deepEqual(DOCUMENTOS_LIBRES.slice(24, 26), ['v25', 'v26'])
  assert.deepEqual(DOCUMENTOS_LIBRES.slice(26), ['v27', 'v28', 'v29', 'v30'])
})
test('Es posible avanzar y retroceder entre todos los documentos', () => {
  for (let i = 1; i < DOCUMENTOS_LIBRES.length; i++) {
    assert.equal(obtenerAdyacente(DOCUMENTOS_LIBRES[i - 1], 1), DOCUMENTOS_LIBRES[i])
    assert.equal(obtenerAdyacente(DOCUMENTOS_LIBRES[i], -1), DOCUMENTOS_LIBRES[i - 1])
  }
})
test('Los extremos no generan documentos inexistentes', () => {
  assert.equal(obtenerAdyacente('v01', -1), undefined)
  assert.equal(obtenerAdyacente('v30', 1), undefined)
})
test('La navegación rechaza identificadores y direcciones inválidos', () => {
  for (const id of ['v00', 'v31', '', '../v01']) assert.equal(obtenerAdyacente(id, 1), undefined)
  assert.equal(obtenerAdyacente('v01', 2), undefined)
})
test('El modo libre permite finalizar independientemente de las dos condiciones de lectura', () => {
  for (const final of [false, true]) for (const tiempo of [false, true]) {
    assert.equal(cumpleCriterioLectura(true, final, tiempo), true)
  }
})
test('El modo estudio y la práctica siguen exigiendo final y tiempo de lectura', () => {
  for (const final of [false, true]) for (const tiempo of [false, true]) {
    assert.equal(cumpleCriterioLectura(false, final, tiempo), final && tiempo)
  }
})
