const { test, expect } = require('@playwright/test')
const { AxeBuilder } = require('@axe-core/playwright')
const a = require('./ayudas.cjs')
const { crearCorpusCanarios, servirCanarios } = require('./canarios.cjs')

// Comprobación automática parcial, no certificación WCAG. No desactivamos reglas.
async function comprobar(page, pantalla) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'])
    .analyze()
  // Diagnóstico reducido: no incluye HTML ni fragmentos de texto.
  const resumen = r.violations.map(v=>({ regla:v.id, impacto:v.impact, elementos:v.nodes.map(n=>n.target) }))
  expect.soft(resumen, `Accesibilidad: ${pantalla}`).toEqual([])
}

test('accesibilidad automática de inicio, selector, visor y panel de edición', async ({ page }) => {
  const corpus = crearCorpusCanarios()
  await servirCanarios(page,corpus)
  await page.goto('./')
  await comprobar(page,'inicio estudio')
  await page.locator('#codigo').focus()
  await page.keyboard.type('SDN905')
  await page.keyboard.press('Tab')
  await expect(a.boton(page,'Iniciar sesión')).toBeFocused()
  // Volvemos a modo libre sin iniciar una sesión experimental.
  await a.selectorModo(page).click()
  await expect(page.locator('#documento-libre')).toBeVisible()
  await comprobar(page,'selector libre')
  await a.boton(page,'Abrir documento').click()
  await expect(a.titulo(page)).toHaveText('Modo libre · v01')
  await comprobar(page,'visor')
  await a.abrirEntidad(page,'s1',true)
  await comprobar(page,'panel de propuesta')
  await a.boton(page,'Editar identificador').click()
  await comprobar(page,'panel de edición')
})
