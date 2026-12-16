const { test } = require('node:test')
const assert = require('node:assert/strict')
const { crearCorpusCanarios, verificarSinCanarios } = require('./e2e/canarios.cjs')

test('corpus de privacidad reproducible: 30 documentos, 85 rutas y canarios únicos', () => {
  const a = crearCorpusCanarios(), b = crearCorpusCanarios()
  assert.deepEqual(a,b)
  assert.equal(a.documentos.size,30)
  assert.equal(a.rutas.size,85)
  assert.equal(a.canarios.length,300)
  assert.equal(new Set(a.canarios).size,300)
  const vistos = [...a.documentos.values()].flatMap(d=>d.texto.match(/CANARIO_\d+/g))
  assert.deepEqual(vistos,a.canarios)
  for(const d of a.documentos.values()) for(const e of d.verdad) assert.match(d.texto.slice(e.start,e.end),/^CANARIO_\d+$/)
})
test('canarios: errores consistentes con verdad y reparto 6/3/2 por bloque', () => {
  const a=crearCorpusCanarios()
  const clave=e=>`${e.start}:${e.end}:${e.type}`
  for(const bloque of a.manifiesto.bloques) {
    assert.equal(bloque.length,6)
    const es=bloque.map(id=>a.documentos.get(id).errores)
    assert.deepEqual(['omisiones','falsos_positivos','limites_incorrectos'].map(k=>es.reduce((s,e)=>s+e[k].length,0)),[6,3,2])
  }
  for(const d of a.documentos.values()) {
    const verdad = new Set(d.verdad.map(clave))
    const p = new Map(d.propuesta.spans.map(s=>[s.id,s]))
    const e = d.errores
    for(const o of e.omisiones) { assert(verdad.has(clave(o))); assert(![...p.values()].some(s=>clave(s)===clave(o))) }
    for(const f of e.falsos_positivos) { assert(!verdad.has(clave(f))); assert.equal(clave(p.get(f.id)),clave(f)) }
    for(const l of e.limites_incorrectos) { assert(verdad.has(clave(l.verdad))); assert.equal(clave(p.get(l.id)),clave(l.propuesta)); assert.notEqual(clave(l.verdad),clave(l.propuesta)) }
    assert(!d.propuesta.spans.some((s,i,ps)=>i>0&&ps[i-1].end>s.start))
  }
})
test('el detector de fugas falla ante identificadores, palabras ordinarias y texto de edición',()=>{
  const c=crearCorpusCanarios()
  for(const t of [c.canarios[0],c.documentos.get('v01').palabra,'CANARIO_EDIT','CANARIO_00']) assert.throws(()=>verificarSinCanarios(`dato: ${t}`,'control positivo'))
  assert.doesNotThrow(()=>verificarSinCanarios('SDN903,v01,s1,NOMBRE,true','control negativo'))
})
