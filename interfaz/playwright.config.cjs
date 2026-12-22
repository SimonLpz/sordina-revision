const { defineConfig } = require('@playwright/test')

// Se prueba el build de producción, nunca el sitio publicado ni sesiones reales.
module.exports = defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.cjs',
  timeout: 180_000,
  expect: { timeout: 8_000 },
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  outputDir: './node_modules/.cache/sordina-playwright',
  use: {
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:4179/sordina-revision/',
    viewport: { width: 1366, height: 768 },
    acceptDownloads: true,
    serviceWorkers: 'block',
    actionTimeout: 15_000,
    trace: 'off', screenshot: 'off', video: 'off'
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4179 --strictPort',
    url: 'http://127.0.0.1:4179/sordina-revision/',
    reuseExistingServer: false,
    timeout: 30_000
  }
})
