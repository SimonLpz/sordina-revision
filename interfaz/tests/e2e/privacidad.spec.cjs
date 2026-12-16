const { test, expect } = require('@playwright/test')
const a = require('./ayudas.cjs')
const { crearCorpusCanarios, servirCanarios, verificarSinCanarios } = require('./canarios.cjs')

async function comprobarAlmacenamiento(page, context) {
  const datos = await page.evaluate(async () => ({
    local: Object.entries(localStorage), sesion: Object.entries(sessionStorage),
    bases: (await indexedDB.databases()).map(x=>x.name), caches: await caches.keys(),
    cookies: document.cookie
  }))
  const cookies = await context.cookies()
  expect(await page.evaluate(()=>window.__sordinaPruebaPersistencia)).toEqual([])
  verificarSinCanarios(JSON.stringify({datos,cookies}), 'almacenamiento web')
  // La aplicación no necesita persistencia alguna; también detectamos bases o cachés vacías inesperadas.
  expect(datos).toEqual({local:[],sesion:[],bases:[],caches:[],cookies:''})
  expect(cookies).toEqual([])
}

test('canarios: sesión completa, todas las acciones, lista blanca y ausencia de fugas', async ({ page, context }) => {
  test.setTimeout(300_000)
  const corpus = crearCorpusCanarios()
  const mensajes = []
  const tareas = []
  const errores = []
  const red = []
  const inesperadas = []
  const origen = 'http://127.0.0.1:4179'
  page.on('console', m => {
    mensajes.push(m.text())
    if (m.type()==='error') errores.push('console.error')
    for (const h of m.args()) tareas.push(h.jsonValue().then(v=>mensajes.push(JSON.stringify(v) ?? '')).catch(()=>{ /* El texto de consola ya fue capturado. */ }))
  })
  page.on('pageerror', e => { mensajes.push(e.message); errores.push('pageerror') })
  context.on('request', r => {
    red.push(r.url(),r.postData() ?? '')
    if (!(r.url().startsWith(`${origen}/`) || r.url().startsWith(`blob:${origen}/`)) || !['GET','HEAD'].includes(r.method())) inesperadas.push(r.method())
  })
  // Interceptación anterior a la navegación: no altera ni guarda el corpus real.
  await context.addInitScript(() => {
    // Observa intentos de escritura incluso si luego se borran. No conserva valores.
    const intentos = []
    Object.defineProperty(window,'__sordinaPruebaPersistencia',{value:intentos})
    for (const [prototipo,metodo] of [[Storage.prototype,'setItem'],[IDBFactory.prototype,'open'],[CacheStorage.prototype,'open']]) {
      const original=prototipo[metodo]
      prototipo[metodo]=function(...args) { intentos.push(metodo); return Reflect.apply(original,this,args) }
    }
  })
  await servirCanarios(page,corpus)
  await page.clock.install()
  await a.iniciar(page,'SDN903')
  await a.empezarEstudio(page)
  const vistos = new Set()
  for (let i=1;i<=24;i++) {
    await expect(a.titulo(page)).toHaveText(`Documento ${i} de 24`)
    const texto = await a.original(page).textContent()
    const doc = [...corpus.documentos.values()].find(d=>d.texto===texto)
    expect(!!doc, 'El documento mostrado debe ser el corpus de canarios').toBe(true)
    expect(vistos.has(doc.id)).toBe(false); vistos.add(doc.id)
    const e = doc.errores
    // Aceptación correcta y apertura repetida del mismo span.
    await a.abrirEntidad(page,'s1',i===1)
    await a.boton(page,'Aceptar propuesta original').click()
    await expect(a.entidad(page,'s1')).toHaveClass(/aceptado/)
    await a.cerrarPanel(page)
    if(i===1) {
      await a.abrirEntidad(page,'s1')
      await a.boton(page,'Editar identificador').click()
      const inicio = a.campo(page,'Start')
      // El campo real es numérico: primero intentamos teclear la cadena normalmente.
      await inicio.press('ControlOrMeta+a')
      await inicio.pressSequentially('CANARIO_EDIT')
      expect(await inicio.inputValue()).not.toContain('CANARIO_EDIT')
      // Prueba adversarial adicional: permitir temporalmente texto en ese mismo input
      // solo en el DOM de prueba, sin cambiar el código fuente ni el estado de React.
      await inicio.evaluate(el=>{el.type='text'})
      await inicio.fill('')
      await inicio.pressSequentially('CANARIO_EDIT')
      await expect(inicio).toHaveValue('CANARIO_EDIT')
      await expect(a.panel(page).getByRole('alert')).toBeVisible()
      await expect(a.aprobar(page)).toBeDisabled()
      await expect(a.boton(page,'Guardar edición')).toBeDisabled()
      await comprobarAlmacenamiento(page,context)
      await a.boton(page,'Cancelar edición').click()
      await a.cerrarPanel(page)
      // Añadido incorrecto, eliminado después: el evento debe permanecer, la falsa alarma final no.
      const start = doc.texto.indexOf(doc.palabra)
      await a.anadir(page,doc.palabra,'LOCALIDAD',start,start+doc.palabra.length)
      await a.boton(page,'Eliminar identificador').click()
      await expect(a.panel(page)).toHaveCount(0)
    }
    for (const f of e.falsos_positivos) {
      await a.abrirEntidad(page,f.id)
      await a.boton(page,'Rechazar propuesta').click()
      await expect(a.entidad(page,f.id)).toHaveClass(/rechazado/)
      await a.cerrarPanel(page)
    }
    for (const l of e.limites_incorrectos) {
      await a.abrirEntidad(page,l.id)
      await a.boton(page,'Editar identificador').click()
      await a.campo(page,'Start').fill(String(l.verdad.start))
      await a.campo(page,'End').fill(String(l.verdad.end))
      await a.boton(page,'Guardar edición').click()
      await expect(a.entidad(page,l.id)).toHaveClass(/editado/)
      await a.cerrarPanel(page)
    }
    for (const o of e.omisiones) {
      await a.anadir(page,doc.texto.slice(o.start,o.end),o.type,o.start,o.end)
      await a.cerrarPanel(page)
    }
    await comprobarAlmacenamiento(page,context)
    await a.completarLectura(page)
  }
  await expect(a.titulo(page)).toHaveText('¡Muchas gracias por participar!')
  // Exportación conjunta inicia ambas descargas; recogemos cada archivo sin depender del orden.
  const ds=[]; const captar=d=>ds.push(d)
  page.on('download',captar)
  await a.boton(page,'Exportar registros').click()
  await expect.poll(()=>ds.length).toBe(2)
  page.off('download',captar)
  const fs=require('node:fs/promises')
  const archivos=await Promise.all(ds.map(async d=>({nombre:d.suggestedFilename(),contenido:await fs.readFile(await d.path(),'utf8')})))
  const csv=archivos.find(f=>f.nombre.endsWith('.csv'))
  const jsonl=archivos.find(f=>f.nombre.endsWith('.jsonl'))
  for(const f of archivos) { verificarSinCanarios(f.nombre,'nombre del fichero'); verificarSinCanarios(f.contenido,'descarga') }
  const { filas,eventos }=a.validarExportados(csv,jsonl,'SDN903')
  a.verificarBloques(filas,corpus.manifiesto)
  expect(vistos.size).toBe(24)
  for(const f of filas) {
    const {errores:e,propuesta:p}=corpus.documentos.get(f.doc)
    expect(f.omisiones_plantadas).toBe(e.omisiones.length)
    expect(f.omisiones_marcadas).toBe(e.omisiones.length)
    expect(f.omisiones_detectadas).toBe(e.omisiones.length)
    expect(f.falsos_positivos_plantados).toBe(e.falsos_positivos.length)
    expect(f.falsos_positivos_rechazados).toBe(e.falsos_positivos.length)
    expect(f.limites_incorrectos_plantados).toBe(e.limites_incorrectos.length)
    expect(f.limites_incorrectos_corregidos).toBe(e.limites_incorrectos.length)
    expect(f.spans_propuestos).toBe(p.spans.length)
    expect(f.falsas_alarmas).toBe(0)
  }
  for(const [evento,n] of Object.entries({sesion_inicio:1,doc_abierto:24,span_aceptado:24,span_rechazado:12,span_editado:8,no_detectado_marcado:25,final_alcanzado:24,aprobado:24})) expect(eventos.filter(e=>e.evento===evento)).toHaveLength(n)
  expect(eventos.filter(e=>e.correcto===false)).toHaveLength(1)
  expect(eventos.find(e=>e.correcto===false).evento).toBe('no_detectado_marcado')
  expect(eventos.filter(e=>e.evento==='span_abierto').length).toBeGreaterThan(24)
  expect(filas[0].spans_abiertos-filas[0].spans_abiertos_unicos).toBe(1)
  await comprobarAlmacenamiento(page,context)
  await page.getByRole('dialog', { name: 'Exportación de registros' }).getByRole('button', { name: 'Cerrar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Exportación de registros' })).toBeHidden()
  await a.boton(page,'Acabar').click()
  await a.boton(page,'Confirmar y acabar').click()
  await expect(a.titulo(page)).toHaveText('Sesión finalizada')
  await comprobarAlmacenamiento(page,context)
  await a.boton(page,'Volver al inicio').click()
  await expect(page.locator('#codigo')).toHaveValue('')
  // Una segunda sesión en la misma pestaña no debe arrastrar eventos de la anterior.
  await page.locator('#codigo').fill('SDN904')
  await a.boton(page,'Iniciar sesión').click()
  await page.getByRole('button',{name:/^(Empezar|Comenzar|Iniciar)( (la )?práctica)?$/i}).click()
  await expect(a.titulo(page)).toHaveText('Práctica 1 de 2')
  await a.empezarEstudio(page)
  for(let i=1;i<=24;i++) {
    await expect(a.titulo(page)).toHaveText(`Documento ${i} de 24`)
    await a.completarLectura(page)
  }
  await a.boton(page,'Exportar registros').click()
  const csv2=await a.descargar(page,'Descargar CSV')
  const jsonl2=await a.descargar(page,'Descargar JSONL')
  expect(a.validarExportados(csv2,jsonl2,'SDN904').eventos).toHaveLength(73)
  for(const f of [csv2,jsonl2]) verificarSinCanarios(f.contenido,'segunda sesión')
  await page.getByRole('dialog', { name: 'Exportación de registros' }).getByRole('button', { name: 'Cerrar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Exportación de registros' })).toBeHidden()
  await a.boton(page,'Acabar').click()
  await a.boton(page,'Confirmar y acabar').click()
  await expect(a.titulo(page)).toHaveText('Sesión finalizada')
  await comprobarAlmacenamiento(page,context)
  await Promise.all(tareas)
  verificarSinCanarios(mensajes.join('\n'),'consola')
  verificarSinCanarios(red.join('\n'),'peticiones de red')
  expect(errores).toEqual([])
  expect(inesperadas).toEqual([])
})
