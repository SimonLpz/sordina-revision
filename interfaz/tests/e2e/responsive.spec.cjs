const { test, expect } = require('@playwright/test')
const a = require('./ayudas.cjs')
const { crearCorpusCanarios, servirCanarios } = require('./canarios.cjs')

// Dimensiones de la ventana del navegador, no resolución física del monitor.
const ventanas = [[1024, 600], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440]]

async function comprobarDistribucion(page, { visores = false, panel = false } = {}) {
  const { width, height } = page.viewportSize()
  const distribucion = await page.evaluate(() => {
    const caja = el => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, derecha: r.right, abajo: r.bottom, ancho: r.width, alto: r.height, clientWidth: el.clientWidth, scrollWidth: el.scrollWidth }
    }
    return {
      anchoPagina: document.documentElement.scrollWidth,
      altoPagina: document.documentElement.scrollHeight,
      controles: [...document.querySelectorAll('.cabecera .selector-modo, .formulario-inicio > .boton, .revision-cabecera > .boton, .revision > .acciones .boton, .pantalla-central > .acciones .boton')].map(caja),
      visores: [...document.querySelectorAll('.visor')].map(caja),
      panel: [...document.querySelectorAll('.panel-lateral:not(.panel-saliendo)')].map(caja)
    }
  })
  expect(distribucion.anchoPagina, 'Scroll horizontal de página').toBeLessThanOrEqual(width + 2)
  expect(distribucion.altoPagina, 'Scroll vertical de página en escritorio').toBeLessThanOrEqual(height + 2)
  for (const control of distribucion.controles) {
    expect(control.x).toBeGreaterThanOrEqual(-2)
    expect(control.y).toBeGreaterThanOrEqual(-2)
    expect(control.derecha).toBeLessThanOrEqual(width + 2)
    expect(control.abajo).toBeLessThanOrEqual(height + 2)
  }
  if (visores) {
    expect(distribucion.visores).toHaveLength(2)
    const [izq, der] = distribucion.visores
    expect(izq.derecha).toBeLessThanOrEqual(der.x + 2)
    for (const visor of distribucion.visores) {
      expect(visor.ancho).toBeGreaterThanOrEqual(150)
      expect(visor.alto).toBeGreaterThanOrEqual(100)
      expect(visor.x).toBeGreaterThanOrEqual(-2)
      expect(visor.y).toBeGreaterThanOrEqual(-2)
      expect(visor.derecha).toBeLessThanOrEqual(width + 2)
      expect(visor.abajo).toBeLessThanOrEqual(height + 2)
      expect(visor.scrollWidth).toBeLessThanOrEqual(visor.clientWidth + 2)
    }
  }
  if (panel) {
    expect(distribucion.panel).toHaveLength(1)
    const p = distribucion.panel[0]
    expect(p.ancho).toBeGreaterThanOrEqual(150)
    expect(p.alto).toBeGreaterThanOrEqual(100)
    expect(p.x).toBeGreaterThanOrEqual(-2)
    expect(p.y).toBeGreaterThanOrEqual(-2)
    expect(p.derecha).toBeLessThanOrEqual(width + 2)
    expect(p.abajo).toBeLessThanOrEqual(height + 2)
    expect(p.scrollWidth).toBeLessThanOrEqual(p.clientWidth + 2)
    expect(p.derecha).toBeLessThanOrEqual(distribucion.visores[0].x + 2)
  }
}

for (const [width, height] of ventanas) {
  test(`responsive: modo libre y edición en ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    // Comprobar la geometría estable y el camino de accesibilidad sin movimiento.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./')
    await expect(page.locator('#codigo')).toBeVisible()
    await comprobarDistribucion(page)
    await a.selectorModo(page).click()
    await expect(page.locator('#documento-libre')).toBeVisible()
    await comprobarDistribucion(page)
    await page.locator('#documento-libre').selectOption('v01')
    await a.boton(page, 'Abrir documento').click()
    await expect(a.titulo(page)).toHaveText('Modo libre · v01')
    await comprobarDistribucion(page, { visores: true })
    const id = await a.original(page).locator('[data-span-id]').first().getAttribute('data-span-id')
    await a.abrirEntidad(page, id)
    await comprobarDistribucion(page, { visores: true, panel: true })
    await a.boton(page, 'Editar identificador').click()
    await expect(a.panel(page).locator('select')).toBeVisible()
    await comprobarDistribucion(page, { visores: true, panel: true })
    await a.cerrarPanel(page)
    await comprobarDistribucion(page, { visores: true })
    await a.boton(page, 'Finalizar revisión').click()
    await expect(page.locator('#documento-libre')).toBeVisible()
  })
}

test('responsive: lectura, tiempo y finalización en 1024x600', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 1024, height: 600 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await servirCanarios(page, crearCorpusCanarios())
  await page.clock.install()
  await a.iniciar(page, 'SDN905')
  await comprobarDistribucion(page, { visores: true })
  await expect(a.aprobar(page)).toBeDisabled()
  await expect.poll(() => a.original(page).evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(2)
  await a.tiempo(page)
  await expect(a.aprobar(page)).toBeDisabled()
  await a.empezarEstudio(page)
  for (let i = 1; i <= 24; i++) {
    await expect(a.titulo(page)).toHaveText(`Documento ${i} de 24`)
    await comprobarDistribucion(page, { visores: true })
    await a.completarLectura(page)
  }
  await expect(a.titulo(page)).toHaveText('¡Muchas gracias por participar!')
  await comprobarDistribucion(page)
  const descargas = []
  page.on('download', d => descargas.push(d))
  await a.boton(page, 'Exportar registros').click()
  await expect.poll(() => descargas.length).toBe(2)
  for (const d of descargas) expect(await d.failure()).toBeNull()
  for (const nombre of ['Exportación de registros', 'Confirmar finalización']) {
    const dialogo = page.getByRole('dialog', { name: nombre, exact: true })
    if (nombre === 'Confirmar finalización') await a.boton(page, 'Acabar').click()
    await expect(dialogo).toBeVisible()
    const rect = await dialogo.boundingBox()
    expect(rect.x).toBeGreaterThanOrEqual(0)
    expect(rect.y).toBeGreaterThanOrEqual(0)
    expect(rect.x + rect.width).toBeLessThanOrEqual(1024)
    expect(rect.y + rect.height).toBeLessThanOrEqual(600)
    await dialogo.getByRole('button', { name: nombre === 'Exportación de registros' ? 'Cerrar' : 'Confirmar y acabar', exact: true }).click()
  }
  await expect(a.titulo(page)).toHaveText('Sesión finalizada')
})
