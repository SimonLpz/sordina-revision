import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './estilos/estilos.css'
import './estilos/animaciones.css'
import './estilos/responsive.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
)
