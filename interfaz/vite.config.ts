import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Las rutas relativas permiten publicar dist/ en GitHub Pages.
export default defineConfig({
  plugins: [react()],
  base: '/sordina-revision/',
})
