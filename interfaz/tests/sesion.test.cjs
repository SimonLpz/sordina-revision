const { test } = require('node:test')
const assert = require('node:assert/strict')
const { ordenarEstudio } = require('../node_modules/.cache/sordina-test/logica/sesion.js')
const { crearCorpusCanarios } = require('./e2e/canarios.cjs')
const manifiesto = crearCorpusCanarios().manifiesto
const canonico = bs => bs.map(b=>[...b].sort().join(',')).sort()

test('el mismo código produce exactamente el mismo orden experimental',()=>{
  assert.deepEqual(ordenarEstudio(manifiesto,'SDN901'),ordenarEstudio(manifiesto,'SDN901'))
})
test('el orden experimental conserva los cuatro bloques y no incluye práctica ni reserva',()=>{
  const copia=JSON.stringify(manifiesto)
  for(const codigo of ['SDN901','SDN902','SDN903']) {
    const orden=ordenarEstudio(manifiesto,codigo)
    assert.equal(orden.length,4)
    assert(orden.every(b=>b.length===6))
    assert.equal(new Set(orden.flat()).size,24)
    assert.deepEqual(canonico(orden),canonico(manifiesto.bloques))
    assert.equal(JSON.stringify(manifiesto),copia)
  }
})
test('distintos códigos pueden producir órdenes diferentes',()=>{
  const ordenes=new Set(Array.from({length:10},(_,i)=>JSON.stringify(ordenarEstudio(manifiesto,`SDN90${i}`))))
  assert(ordenes.size>1)
})
