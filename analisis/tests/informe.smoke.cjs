/*
 * Prueba real de navegador en el equipo de desarrollo.
 * Requiere el Chromium que ya utiliza Playwright en interfaz/.
 * Solo admite el informe de demostración, nunca el estudio.
 * Ejecutar: node analisis/tests/informe.smoke.cjs
 */
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const { chromium } = require('../../interfaz/node_modules/playwright')

async function main() {
  const resultados = path.resolve(__dirname, '../resultados/demo')
  const candidatos = fs.readdirSync(resultados)
    .map(x => path.join(resultados, x, 'informe.html'))
    .filter(x => fs.existsSync(x)).sort()
  assert(candidatos.length, 'Genera antes una demostración: python analisis/analizar.py --demo')
  const archivo = candidatos.at(-1)
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    const errores = [], externos = []
    page.on('pageerror', e => errores.push(e.message))
    page.on('request', r => { if (/^https?:/i.test(r.url())) externos.push(r.url()) })
    await page.route(/^https?:\/\//i, r => r.abort())
    await page.goto(pathToFileURL(archivo).href)
    assert.equal(await page.title(), 'SORDINA · Análisis')
    assert.match(await page.locator('#aviso').innerText(), /DEMOSTRACIÓN/)
    assert.equal(await page.locator('canvas').count(), 1)
    await page.getByRole('tab', { name: 'Participantes', exact: true }).click()
    await page.locator('#participante').selectOption('DEMO002')
    assert.equal(await page.locator('#participante').inputValue(), 'DEMO002')
    await page.locator('canvas').hover({ position: { x: 90, y: 120 } })
    assert.match(await page.locator('.tooltip').innerText(), /Posición \d+ · B\d · v\d{2}/)
    for (const [tab, titulo] of [
      ['Bloques', 'Bloques'], ['Estadística','Estadística'],
      ['Validación', 'Validación'], ['General', 'Resumen del estudio']
    ]) {
      await page.getByRole('tab', { name: tab, exact: true }).click()
      assert.equal(await page.locator('h1').innerText(), titulo)
    }
    const imagen = page.locator('img').first()
    await imagen.scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelector('img')?.naturalWidth > 0)
    const downloads = page.locator('a[download]')
    assert(await downloads.count() > 0)
    for (const href of await downloads.evaluateAll(as => as.map(a => a.getAttribute('href')))) {
      assert(fs.existsSync(path.resolve(path.dirname(archivo), href)), 'No existe un recurso descargable')
    }
    await page.getByRole('tab', {name:'General',exact:true}).focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('h1').innerText(), 'Participantes')
    await page.setViewportSize({width:1024,height:600})
    assert(await page.locator('canvas').isVisible())
    assert.deepEqual(errores, [])
    assert.deepEqual(externos, [], 'El informe intenta contactar con una dirección externa')
    console.log('Informe de demostración: pestañas, selector, tooltip, teclado, gráficos, descargas y ausencia de peticiones externas OK.')
  } finally { await browser.close() }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
