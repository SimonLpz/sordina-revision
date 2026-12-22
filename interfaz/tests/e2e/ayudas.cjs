const { expect } = require('@playwright/test')
const fs = require('node:fs/promises')

const boton = (page, name) => page.getByRole('button', { name, exact: true })
const original = page => page.getByRole('region', { name: 'Texto original', exact: true })
const propuesta = page => page.getByRole('region', { name: 'Propuesta desidentificada', exact: true })
const aprobar = page => boton(page, 'Aprobar y enviar')
const titulo = page => page.locator('h1.titulo-pestana')
const selectorModo = page => page.locator('button.selector-modo')
const panel = page => page.locator('.panel-tarjeta')
const entidad = (page, id) => original(page).locator(`[data-span-id="${id}"]`).first()
const campo = (page, label) => panel(page).getByLabel(label, { exact: true })
const TIEMPO = 15000 // requisito provisional; no se cambia el código de producción.

async function leerInstrucciones(page) {
  const instrucciones = page.getByRole('region', {
    name: 'Instrucciones del estudio',
    exact: true
  })

  const empezar = boton(page, 'Empezar')

  await expect(instrucciones).toBeVisible()

  const distanciaRestante = await instrucciones.evaluate(
    el => el.scrollHeight - el.clientHeight - el.scrollTop
  )

  // Si las instrucciones no caben, no se puede continuar todavía.
  if (distanciaRestante > 2) {
    await expect(empezar).toBeDisabled()
  }

  // Reproduce el desplazamiento del usuario.
  await instrucciones.evaluate(el => {
    el.scrollTop = el.scrollHeight
  })

  await expect.poll(() =>
    instrucciones.evaluate(
      el => el.scrollHeight - el.clientHeight - el.scrollTop
    )
  ).toBeLessThanOrEqual(2)

  await expect(empezar).toBeEnabled()
  await empezar.click()
}

async function iniciar(page, codigo) {
  await page.goto('./')
  await page.locator('#codigo').fill(codigo)
  await boton(page, 'Iniciar sesión').click()

  await expect(titulo(page)).toHaveText('Instrucciones')

  await leerInstrucciones(page)

  await expect(titulo(page)).toHaveText('Práctica 1 de 2')
}
async function llegarFinal(page) {
  // Usa el evento de scroll real y comprueba la sincronización de ambos visores.
  await original(page).evaluate(el => { el.scrollTop = el.scrollHeight })
  for (const visor of [original(page), propuesta(page)]) {
    await expect.poll(() => visor.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2)
  }
}
async function tiempo(page) {
  await page.clock.fastForward(TIEMPO + 1000)
}
async function completarLectura(page) {
  await llegarFinal(page)
  await tiempo(page)
  await expect(aprobar(page)).toBeEnabled()
  await aprobar(page).click()
}
async function empezarEstudio(page) {
  await completarLectura(page)
  await expect(titulo(page)).toHaveText('Práctica 2 de 2')
  await completarLectura(page)
  await page.getByRole('button', { name: /^(Comenzar|Empezar|Iniciar)( (el )?estudio)?$/i }).click()
  await expect(titulo(page)).toHaveText('Documento 1 de 24')
}
async function abrirEntidad(page, id, teclado = false) {
  const el = entidad(page, id)
  if (teclado) { await el.focus(); await el.press('Enter') }
  else await el.click()
  await expect(panel(page)).toBeVisible()
}
async function cerrarPanel(page) {
  await boton(page, 'Cerrar panel').click()
  await expect(panel(page)).toHaveCount(0)
}
async function seleccionarTexto(page, texto) {
  // Reproduce una selección de texto real del DOM y el mouseup del visor.
  // No llama a funciones privadas de React ni modifica el estado de la aplicación.
  await original(page).evaluate((el, valor) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let nodo
    while ((nodo = walker.nextNode())) {
      const i = nodo.textContent.indexOf(valor)
      if (i < 0) continue
      const rango = document.createRange()
      rango.setStart(nodo, i)
      rango.setEnd(nodo, i + valor.length)
      const sel = window.getSelection()
      sel.removeAllRanges(); sel.addRange(rango)
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
      return
    }
    throw new Error('No se encuentra el fragmento de prueba')
  }, texto)
}
async function anadir(page, texto, tipo, start, end) {
  await page.locator('.revision-cabecera button').click()
  await expect(page.getByText('Selecciona un fragmento del texto.', { exact: true })).toBeVisible()
  await seleccionarTexto(page, texto)
  await expect(panel(page)).toBeVisible()
  await expect(campo(page, 'Start')).toHaveValue(String(start))
  await expect(campo(page, 'End')).toHaveValue(String(end))
  await panel(page).locator('select').selectOption(tipo)
  await boton(page, 'Confirmar nuevo identificador').click()
  await expect(panel(page).locator('.estado-propuesta')).toContainText('Añadido')
}
async function descargar(page, nombreBoton) {
  const [descarga] = await Promise.all([page.waitForEvent('download'), boton(page, nombreBoton).click()])
  expect(await descarga.failure()).toBeNull()
  const contenido = await fs.readFile(await descarga.path(), 'utf8')
  return { nombre: descarga.suggestedFilename(), contenido }
}

// Esquemas INDEPENDIENTES de los validadores de producción: un campo nuevo falla.
const COLUMNAS = 'sesion,doc,posicion,bloque,tiempo_documento_s,tiempo_hasta_aprobar_s,omisiones_plantadas,omisiones_marcadas,omisiones_detectadas,falsos_positivos_plantados,falsos_positivos_rechazados,limites_incorrectos_plantados,limites_incorrectos_corregidos,falsas_alarmas,spans_propuestos,spans_abiertos,spans_abiertos_unicos,spans_aceptados,spans_rechazados,spans_editados,no_detectados_marcados'.split(',')
const CAMPOS = {
  sesion_inicio: ['version_interfaz','version_corpus'], doc_abierto: [],
  span_abierto: ['span','tipo'], span_aceptado: ['span','tipo','correcto'],
  span_rechazado: ['span','tipo','correcto'], span_editado: ['span','tipo','correcto'],
  no_detectado_marcado: ['tipo','correcto'], final_alcanzado: [], aprobado: []
}
const TIPOS = ['NOMBRE','EDAD','FECHA','LOCALIDAD','CENTRO','PROFESION','CONTACTO','ID']
function verificarBloques(filas, manifiesto) {
  const canonico = bs => bs.map(b=>[...b].sort().join(',')).sort()
  const bloques = Array.from({length:4},(_,i)=>filas.filter(f=>f.bloque===i+1).map(f=>f.doc))
  expect(canonico(bloques)).toEqual(canonico(manifiesto.bloques))
}
function validarExportados(csv, jsonl, codigo) {
  expect(csv.nombre).toBe(`sordina_${codigo}_metricas.csv`)
  expect(jsonl.nombre).toBe(`sordina_${codigo}_eventos.jsonl`)
  const lineas = csv.contenido.trim().split(/\r?\n/)
  expect(lineas.shift().split(',')).toEqual(COLUMNAS)
  expect(lineas).toHaveLength(24)
  const filas = lineas.map(l => {
    const valores = l.split(',')
    expect(valores).toHaveLength(COLUMNAS.length)
    return Object.fromEntries(COLUMNAS.map((c,i) => [c, i < 2 ? valores[i] : Number(valores[i])]))
  })
  const eventos = jsonl.contenido.trim().split(/\r?\n/).map(JSON.parse)
  expect(eventos[0].evento).toBe('sesion_inicio')
  expect(eventos.filter(e => e.evento === 'sesion_inicio')).toHaveLength(1)
  let anterior = -1
  for (const e of eventos) {
    expect(Object.hasOwn(CAMPOS,e.evento)).toBe(true)
    const comunes = ['evento','sesion','t_ms', ...(e.evento === 'sesion_inicio' ? [] : ['doc','posicion','bloque'])]
    expect(Object.keys(e).sort()).toEqual([...comunes,...CAMPOS[e.evento]].sort())
    expect(e.sesion).toBe(codigo)
    expect(Number.isFinite(e.t_ms) && e.t_ms >= anterior).toBe(true)
    anterior = e.t_ms
    if ('doc' in e) {
      expect(e.doc).toMatch(/^v(0[1-9]|1\d|2[0-4])$/)
      expect(Number.isInteger(e.posicion) && e.posicion >= 1 && e.posicion <= 24).toBe(true)
      expect(e.bloque).toBe(Math.ceil(e.posicion/6))
    }
    if ('span' in e) expect(e.span).toMatch(/^s[1-9]\d*$/)
    if ('tipo' in e) expect(TIPOS).toContain(e.tipo)
    if ('correcto' in e) expect(typeof e.correcto).toBe('boolean')
  }
  expect(new Set(filas.map(f => f.doc)).size).toBe(24)
  let cursor = 1
  for (const [i,f] of filas.entries()) {
    expect(f.sesion).toBe(codigo)
    expect(f.posicion).toBe(i+1)
    expect(f.bloque).toBe(Math.ceil((i+1)/6))
    const es = eventos.filter(e => e.posicion === f.posicion)
    expect(eventos.slice(cursor,cursor+es.length)).toEqual(es)
    cursor += es.length
    expect(es.every(e => e.doc === f.doc && e.bloque === f.bloque)).toBe(true)
    expect(es[0].evento).toBe('doc_abierto')
    expect(es.at(-1).evento).toBe('aprobado')
    for (const nombre of ['doc_abierto','final_alcanzado','aprobado']) expect(es.filter(e=>e.evento===nombre)).toHaveLength(1)
    const duracion = (es.at(-1).t_ms-es[0].t_ms)/1000
    expect(f.tiempo_documento_s).toBeCloseTo(duracion, 6)
    expect(f.tiempo_hasta_aprobar_s).toBeCloseTo(duracion, 6)
    expect(duracion).toBeGreaterThanOrEqual(TIEMPO/1000)
    for (const [c,ev] of Object.entries({ spans_abiertos:'span_abierto',spans_aceptados:'span_aceptado',spans_rechazados:'span_rechazado',spans_editados:'span_editado',no_detectados_marcados:'no_detectado_marcado' })) expect(f[c]).toBe(es.filter(e=>e.evento===ev).length)
    expect(f.spans_abiertos_unicos).toBe(new Set(es.filter(e=>e.evento==='span_abierto').map(e=>e.span)).size)
    for (const c of COLUMNAS.slice(2)) expect(Number.isFinite(f[c]) && f[c]>=0).toBe(true)
  }
  expect(cursor).toBe(eventos.length)
  return { filas, eventos }
}
module.exports = {
  boton,
  original,
  propuesta,
  aprobar,
  titulo,
  selectorModo,
  panel,
  entidad,
  campo,
  iniciar,
  leerInstrucciones,
  llegarFinal,
  tiempo,
  completarLectura,
  empezarEstudio,
  abrirEntidad,
  cerrarPanel,
  seleccionarTexto,
  anadir,
  descargar,
  validarExportados,
  verificarBloques
}