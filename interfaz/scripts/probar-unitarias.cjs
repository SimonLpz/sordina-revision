// Mismos comandos que ya utilizamos, sin depender de PowerShell o Bash.
const { spawnSync } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const raiz = path.resolve(__dirname, '..')
const tsc = path.join(raiz, 'node_modules/typescript/bin/tsc')
const destino = 'node_modules/.cache/sordina-test'
if (!fs.existsSync(tsc)) { console.error('Instala las dependencias con npm ci.'); process.exit(1) }
function ejecutar(args) {
  const r = spawnSync(process.execPath, args, { cwd: raiz, stdio: 'inherit' })
  if (r.error) { console.error(r.error.message); process.exit(1) }
  if (r.status !== 0) process.exit(r.status ?? 1)
}
ejecutar([tsc, '--target','ES2020','--module','commonjs','--moduleResolution','node','--outDir',destino,'--rootDir','src','--strict','--skipLibCheck', ...['telemetria','evaluacion','metricas','exportacion','modoLibre','sesion'].map(n=>`src/logica/${n}.ts`)])
// Evita que una configuración ESM superior interprete los JS compilados como ESM.
fs.writeFileSync(path.join(raiz,destino,'package.json'), '{"type":"commonjs"}\n')
ejecutar(['--test', ...['telemetria','evaluacion','exportacion','modoLibre','canarios','sesion'].map(n=>`tests/${n}.test.cjs`)])
