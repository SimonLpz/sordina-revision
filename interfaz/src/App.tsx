import { useEffect, useRef, useState } from 'react'
import Cabecera from './componentes/Cabecera'
import InicioSesion from './componentes/InicioSesion'
import Instrucciones from './componentes/Instrucciones'
import VisorDocumentos from './componentes/VisorDocumentos'
import { cargarDocumento, cargarManifiesto } from './logica/cargarDatos'
import { ordenarEstudio } from './logica/sesion'
import type { Documento, Modo } from './tipos'

type Pantalla = 'inicio' | 'instrucciones' | 'practica'

export default function App() {
  const [modo, setModo] = useState<Modo>('estudio')
  const [pantalla, setPantalla] = useState<Pantalla>('inicio')
  const [codigo, setCodigo] = useState('')
  const [documento, setDocumento] = useState<Documento | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const peticion = useRef<AbortController | null>(null)
  // El plan se conserva únicamente en memoria. No modifica las propuestas.
  const plan = useRef<string[][]>([])
  useEffect(() => () => peticion.current?.abort(), [])

  function volver() {
    peticion.current?.abort()
    peticion.current = null
    setCodigo(''); setDocumento(null); plan.current = []
    setCargando(false); setError(''); setPantalla('inicio')
  }

  async function empezar() {
    if (peticion.current) return
    const controlador = new AbortController()
    peticion.current = controlador
    setCargando(true); setError('')
    try {
      const manifiesto = await cargarManifiesto(controlador.signal)
      const primerDocumento = await cargarDocumento(manifiesto.practica[0], controlador.signal)
      if (controlador.signal.aborted) return
      plan.current = ordenarEstudio(manifiesto, codigo)
      setDocumento(primerDocumento); setPantalla('practica')
    } catch (e) {
      if (!controlador.signal.aborted) setError(e instanceof Error ? e.message : 'Error al cargar los datos.')
    } finally {
      if (peticion.current === controlador) { peticion.current = null; setCargando(false) }
    }
  }

  return <>
    <Cabecera modo={modo} bloqueado={pantalla !== 'inicio'} cambiarModo={() => setModo(m => m === 'estudio' ? 'libre' : 'estudio')} />
    {pantalla === 'inicio' && <InicioSesion key={modo} modo={modo} iniciar={valor => { setCodigo(valor); setPantalla('instrucciones') }} />}
    {pantalla === 'instrucciones' && <Instrucciones empezar={empezar} volver={volver} cargando={cargando} error={error} />}
    {pantalla === 'practica' && documento && <VisorDocumentos key={documento.id} documento={documento} volver={volver} />}
  </>
}
