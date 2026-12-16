import { useEffect, useRef, useState } from 'react'
import Cabecera from './componentes/Cabecera'
import ModoLibre from './componentes/ModoLibre'
import InicioSesion from './componentes/InicioSesion'
import Instrucciones from './componentes/Instrucciones'
import VisorDocumentos from './componentes/VisorDocumentos'
import FinPractica from './componentes/FinPractica'
import FinEstudio, { FinSesion } from './componentes/FinEstudio'
import { cargarDocumento, cargarManifiesto, cargarErrores } from './logica/cargarDatos'
import { ordenarEstudio } from './logica/sesion'
import { crearTelemetria, type Telemetria, type AccionDocumento } from './logica/telemetria'
import { VERSION_INTERFAZ, VERSION_CORPUS } from './logica/configuracion'
import { crearEvaluador, type Evaluador, type ResultadoEvaluacion } from './logica/evaluacion'
import { calcularMetricas, type MetricasDocumento } from './logica/metricas'
import { exportarRegistros, limpiarDescargas, type TipoExportacion } from './logica/exportacion'
import type { Documento, Modo } from './tipos'

type Pantalla = 'inicio' | 'instrucciones' | 'practica' | 'estudio' | 'fin'

export default function App() {
  const [modo, setModo] = useState<Modo>('estudio')
  const animarInterruptor = useRef(false)
  const [pantalla, setPantalla] = useState<Pantalla>('inicio')
  const [codigo, setCodigo] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [documentosPractica, setDocumentosPractica] = useState<Documento[]>([])
  const [indicePractica, setIndicePractica] = useState(0)
  const [documentosEstudio, setDocumentosEstudio] = useState<Documento[]>([])
  const [indiceEstudio, setIndiceEstudio] = useState(0)

  const peticion = useRef<AbortController | null>(null)
  const plan = useRef<string[][]>([])
  const telemetria = useRef<Telemetria | null>(null)

  // Evaluadores y agregados exclusivos de la sesión actual.
  const evaluadores = useRef(new Map<string, Evaluador>())
  const metricas = useRef<MetricasDocumento[]>([])

  useEffect(() => () => peticion.current?.abort(), [])

  // Protege los registros desde el inicio del estudio hasta acabar.
  // El navegador decide si muestra la advertencia y su texto.
  useEffect(() => {
    if (pantalla !== 'estudio') return

    function advertirSalida(evento: BeforeUnloadEvent) {
      evento.preventDefault()
      evento.returnValue = ''
    }

    window.addEventListener('beforeunload', advertirSalida)
    return () => window.removeEventListener('beforeunload', advertirSalida)
  }, [pantalla])

  // ==================================================
  // INICIO Y LIMPIEZA DE SESIÓN
  // ==================================================

  function limpiarSesion() {
    limpiarDescargas()
    peticion.current?.abort()
    peticion.current = null
    setCodigo('')
    setDocumentosPractica([])
    setIndicePractica(0)
    setDocumentosEstudio([])
    setIndiceEstudio(0)
    plan.current = []
    telemetria.current?.limpiar()
    telemetria.current = null
    evaluadores.current.clear()
    metricas.current = []
    setCargando(false)
    setError('')
  }

  function volver() {
    limpiarSesion()
    setPantalla('inicio')
  }

  function acabarEstudio() {
    limpiarSesion()
    setPantalla('fin')
  }

  function iniciarSesion(valor: string) {
    if (modo === 'estudio') {
      // Conservamos el formato provisional ya utilizado en la fase 5.2.
      if (!/^[A-Za-z0-9]{4,16}$/.test(valor)) {
        window.alert('Introduce un código de sesión válido.')
        return
      }
      telemetria.current = crearTelemetria(valor, VERSION_INTERFAZ, VERSION_CORPUS)
      metricas.current = []
      evaluadores.current.clear()
    }
    setCodigo(valor)
    setPantalla('instrucciones')
  }

  // ==================================================
  // PRÁCTICA
  // ==================================================

  async function empezar() {
    if (peticion.current) return
    const controlador = new AbortController()
    peticion.current = controlador
    setCargando(true)
    setError('')
    try {
      const manifiesto = await cargarManifiesto(controlador.signal)
      const documentos = await Promise.all(manifiesto.practica.map(id => cargarDocumento(id, controlador.signal)))
      if (controlador.signal.aborted) return
      plan.current = ordenarEstudio(manifiesto, codigo)
      setDocumentosPractica(documentos)
      setIndicePractica(0)
      setPantalla('practica')
    } catch (e) {
      if (!controlador.signal.aborted) setError(e instanceof Error ? e.message : 'Error al cargar los datos.')
    } finally {
      if (peticion.current === controlador) {
        peticion.current = null
        setCargando(false)
      }
    }
  }

  function avanzarPractica() {
    setIndicePractica(actual => actual !== indicePractica || actual >= documentosPractica.length ? actual : actual + 1)
  }

  // ==================================================
  // CARGA DEL ESTUDIO Y DE SUS ERRORES
  // ==================================================

  async function comenzarEstudio() {
    if (peticion.current) return
    if (plan.current.length !== 4 || plan.current.some(bloque => bloque.length !== 6)) {
      setError('La distribución de los bloques no es válida.')
      return
    }
    const orden = plan.current.flat()
    if (new Set(orden).size !== 24) {
      setError('Existen documentos repetidos en el estudio.')
      return
    }
    if (orden.some(id => documentosPractica.some(d => d.id === id))) {
      setError('El estudio contiene documentos de práctica.')
      return
    }
    if (!telemetria.current) {
      setError('No se ha iniciado correctamente la sesión.')
      return
    }

    const controlador = new AbortController()
    peticion.current = controlador
    setCargando(true)
    setError('')
    try {
      // Cargamos y validamos todo antes del primer documento, sin pausas entre documentos.
      const datos = await Promise.all(orden.map(async id => {
        const [documento, errores] = await Promise.all([
          cargarDocumento(id, controlador.signal),
          cargarErrores(id, controlador.signal)
        ])
        return { documento, evaluador: crearEvaluador(documento, errores) }
      }))
      if (controlador.signal.aborted) return
      evaluadores.current = new Map(datos.map(d => [d.documento.id, d.evaluador]))
      setDocumentosEstudio(datos.map(d => d.documento))
      setIndiceEstudio(0)
      setPantalla('estudio')
    } catch (e) {
      if (!controlador.signal.aborted) setError(e instanceof Error ? e.message : 'Error al cargar los documentos del estudio.')
    } finally {
      if (peticion.current === controlador) {
        peticion.current = null
        setCargando(false)
      }
    }
  }

  // ==================================================
  // REGISTRO Y AGREGADOS POR DOCUMENTO
  // ==================================================

  const documentoPractica = documentosPractica[indicePractica]
  const documentoEstudio = documentosEstudio[indiceEstudio]
  const practicaFinalizada = documentosPractica.length > 0 && indicePractica >= documentosPractica.length
  const estudioFinalizado = documentosEstudio.length > 0 && indiceEstudio >= documentosEstudio.length

  function registrarEventoEstudio(accion: AccionDocumento) {
    if (modo !== 'estudio' || !telemetria.current || !documentoEstudio) return
    const posicion = indiceEstudio + 1
    telemetria.current.registrar({ ...accion, doc: documentoEstudio.id, posicion, bloque: Math.ceil(posicion / 6) })
  }

  function avanzarEstudio(resultado?: ResultadoEvaluacion) {
    if (!resultado || !telemetria.current || !documentoEstudio) {
      throw new Error('No se ha obtenido la evaluación del documento.')
    }
    const posicion = indiceEstudio + 1
    // Una sola fila por documento y posición.
    if (metricas.current.some(m => m.posicion === posicion)) return
    const fila = calcularMetricas(
      telemetria.current.obtenerEventos(), codigo, documentoEstudio.id,
      posicion, Math.ceil(posicion / 6), resultado
    )
    metricas.current.push(fila)
    // Descartamos el evaluador utilizado. No guardamos las decisiones ni los textos revisados.
    evaluadores.current.delete(documentoEstudio.id)
    setIndiceEstudio(actual => actual !== indiceEstudio || actual >= documentosEstudio.length ? actual : actual + 1)
  }

  // ==================================================
  // EXPORTACIÓN LOCAL
  // ==================================================

  function exportarEstudio(tipo: TipoExportacion) {
    if (!estudioFinalizado || !telemetria.current) {
      throw new Error('La sesión no está completa.')
    }
    exportarRegistros(codigo, telemetria.current.obtenerEventos(), metricas.current, tipo)
  }

  // ==================================================
  // INTERFAZ
  // ==================================================

  // El modo libre tiene su propio estado y no comparte la sesión experimental.
  if (modo === 'libre') {
    return <ModoLibre volverEstudio={() => { animarInterruptor.current = true; setModo('estudio') }} />
  }

  return <>
    <Cabecera modo={modo} animar={animarInterruptor.current} bloqueado={pantalla !== 'inicio'} cambiarModo={() => setModo(m => m === 'estudio' ? 'libre' : 'estudio')} />
    {pantalla === 'inicio' && <InicioSesion key={modo} modo={modo} iniciar={iniciarSesion} />}
    {pantalla === 'instrucciones' && <Instrucciones empezar={empezar} volver={volver} cargando={cargando} error={error} />}
    {pantalla === 'practica' && documentoPractica && <VisorDocumentos
      key={documentoPractica.id} documento={documentoPractica}
      titulo={`Práctica ${indicePractica + 1} de ${documentosPractica.length}`} aprobar={avanzarPractica}
    />}
    {pantalla === 'practica' && practicaFinalizada && <FinPractica comenzar={comenzarEstudio} volver={volver} cargando={cargando} error={error} />}
    {pantalla === 'estudio' && documentoEstudio && <VisorDocumentos
      key={documentoEstudio.id} documento={documentoEstudio}
      titulo={`Documento ${indiceEstudio + 1} de ${documentosEstudio.length}`} aprobar={avanzarEstudio}
      registrarEvento={registrarEventoEstudio} evaluador={evaluadores.current.get(documentoEstudio.id)}
    />}
    {pantalla === 'estudio' && estudioFinalizado && <FinEstudio exportar={exportarEstudio} acabar={acabarEstudio} />}
    {pantalla === 'fin' && <FinSesion volver={volver} />}
  </>
}
