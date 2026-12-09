import { useEffect, useRef, useState } from 'react'

import Cabecera from './componentes/Cabecera'
import InicioSesion from './componentes/InicioSesion'
import Instrucciones from './componentes/Instrucciones'
import VisorDocumentos from './componentes/VisorDocumentos'
import FinPractica from './componentes/FinPractica'
import FinEstudio from './componentes/FinEstudio'

import { cargarDocumento, cargarManifiesto } from './logica/cargarDatos'
import { ordenarEstudio } from './logica/sesion'

import type { Documento, Modo } from './tipos'


// ==================================================
// PANTALLAS DE LA APLICACIÓN
// ==================================================

type Pantalla = 'inicio' | 'instrucciones' | 'practica' | 'estudio'


// ==================================================
// COMPONENTE PRINCIPAL
// ==================================================

export default function App() {

  // Estados generales.
  const [modo, setModo] = useState<Modo>('estudio')
  const [pantalla, setPantalla] = useState<Pantalla>('inicio')
  const [codigo, setCodigo] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  // Documentos de práctica.
  const [documentosPractica, setDocumentosPractica] = useState<Documento[]>([])
  const [indicePractica, setIndicePractica] = useState(0)

  // Documentos del estudio.
  const [documentosEstudio, setDocumentosEstudio] = useState<Documento[]>([])
  const [indiceEstudio, setIndiceEstudio] = useState(0)

  // Control de las peticiones de carga.
  const peticion = useRef<AbortController | null>(null)

  // Orden de los bloques del estudio.
  const plan = useRef<string[][]>([])

  useEffect(() => () => peticion.current?.abort(), [])


  // ==================================================
  // VOLVER AL INICIO
  // ==================================================

  function volver() {

    peticion.current?.abort()
    peticion.current = null

    // Reiniciamos los datos de sesión.
    setCodigo('')

    // Reiniciamos la práctica.
    setDocumentosPractica([])
    setIndicePractica(0)

    // Reiniciamos el estudio.
    setDocumentosEstudio([])
    setIndiceEstudio(0)

    plan.current = []

    setCargando(false)
    setError('')
    setPantalla('inicio')
  }


  // ==================================================
  // INICIAR LA PRÁCTICA
  // ==================================================

  async function empezar() {

    if (peticion.current) return

    const controlador = new AbortController()

    peticion.current = controlador

    setCargando(true)
    setError('')

    try {

      // Cargamos la distribución de los documentos.
      const manifiesto = await cargarManifiesto(
        controlador.signal
      )

      // Cargamos los dos documentos de práctica.
      const documentos = await Promise.all(

        manifiesto.practica.map(id =>
          cargarDocumento(id, controlador.signal)
        )

      )

      if (controlador.signal.aborted) return

      // Calculamos el orden del estudio mediante el código.
      plan.current = ordenarEstudio(manifiesto, codigo)

      // Iniciamos la práctica.
      setDocumentosPractica(documentos)
      setIndicePractica(0)
      setPantalla('practica')

    } catch (e) {

      if (!controlador.signal.aborted) {

        setError(
          e instanceof Error
            ? e.message
            : 'Error al cargar los datos.'
        )

      }

    } finally {

      if (peticion.current === controlador) {

        peticion.current = null
        setCargando(false)

      }

    }
  }


  // ==================================================
  // APROBAR UN DOCUMENTO DE PRÁCTICA
  // ==================================================

  function avanzarPractica() {

    setIndicePractica(actual => {

      if (
        actual !== indicePractica ||
        actual >= documentosPractica.length
      ) {
        return actual
      }

      return actual + 1

    })
  }


  // ==================================================
  // COMENZAR EL ESTUDIO
  // ==================================================

  async function comenzarEstudio() {

    if (peticion.current) return

    // Comprobamos la estructura de los bloques.
    if (
      plan.current.length !== 4 ||
      plan.current.some(bloque => bloque.length !== 6)
    ) {

      setError('La distribución de los bloques no es válida.')
      return

    }

    // Convertimos los cuatro bloques en una lista ordenada.
    const orden = plan.current.flat()

    // Comprobamos que no existan documentos repetidos.
    if (new Set(orden).size !== 24) {

      setError('Existen documentos repetidos en el estudio.')
      return

    }

    // Comprobamos que no se incluyan documentos de práctica.
    if (orden.some(id => documentosPractica.some(d => d.id === id))) {

      setError('El estudio contiene documentos de práctica.')
      return

    }

    // Preparamos la carga de los documentos.
    const controlador = new AbortController()

    peticion.current = controlador

    setCargando(true)
    setError('')

    try {

      // Cargamos los 24 documentos antes de comenzar.
      const documentos = await Promise.all(

        orden.map(id =>
          cargarDocumento(id, controlador.signal)
        )

      )

      if (controlador.signal.aborted) return

      // Iniciamos el estudio desde el primer documento.
      setDocumentosEstudio(documentos)
      setIndiceEstudio(0)
      setPantalla('estudio')

    } catch (e) {

      if (!controlador.signal.aborted) {

        setError(
          e instanceof Error
            ? e.message
            : 'Error al cargar los documentos del estudio.'
        )

      }

    } finally {

      if (peticion.current === controlador) {

        peticion.current = null
        setCargando(false)

      }

    }
  }


  // ==================================================
  // APROBAR UN DOCUMENTO DEL ESTUDIO
  // ==================================================

  function avanzarEstudio() {

    setIndiceEstudio(actual => {

      // Evitamos procesar dos veces la misma aprobación.
      if (
        actual !== indiceEstudio ||
        actual >= documentosEstudio.length
      ) {
        return actual
      }

      return actual + 1

    })
  }


  // ==================================================
  // DOCUMENTOS ACTUALES
  // ==================================================

  const documentoPractica = documentosPractica[indicePractica]

  const documentoEstudio = documentosEstudio[indiceEstudio]

  const practicaFinalizada =
    documentosPractica.length > 0 &&
    indicePractica >= documentosPractica.length

  const estudioFinalizado =
    documentosEstudio.length > 0 &&
    indiceEstudio >= documentosEstudio.length


  // ==================================================
  // INTERFAZ VISUAL
  // ==================================================

  return (

    <>

      {/* CABECERA GENERAL */}

      <Cabecera
        modo={modo}
        bloqueado={pantalla !== 'inicio'}
        cambiarModo={() => setModo(m =>
          m === 'estudio' ? 'libre' : 'estudio'
        )}
      />


      {/* PANTALLA DE INICIO */}

      {pantalla === 'inicio' && (

        <InicioSesion
          key={modo}
          modo={modo}
          iniciar={valor => {
            setCodigo(valor)
            setPantalla('instrucciones')
          }}
        />

      )}


      {/* PANTALLA DE INSTRUCCIONES */}

      {pantalla === 'instrucciones' && (

        <Instrucciones
          empezar={empezar}
          volver={volver}
          cargando={cargando}
          error={error}
        />

      )}


      {/* DOCUMENTOS DE PRÁCTICA */}

      {pantalla === 'practica' && documentoPractica && (

        <VisorDocumentos
          key={documentoPractica.id}
          documento={documentoPractica}
          titulo={`Práctica ${indicePractica + 1} de ${documentosPractica.length}`}
          aprobar={avanzarPractica}
        />

      )}


      {/* PRÁCTICA FINALIZADA */}

      {pantalla === 'practica' && practicaFinalizada && (

        <FinPractica
          comenzar={comenzarEstudio}
          volver={volver}
          cargando={cargando}
          error={error}
        />

      )}


      {/* DOCUMENTOS DEL ESTUDIO */}

      {pantalla === 'estudio' && documentoEstudio && (

        <VisorDocumentos
          key={documentoEstudio.id}
          documento={documentoEstudio}
          titulo={`Documento ${indiceEstudio + 1} de ${documentosEstudio.length}`}
          aprobar={avanzarEstudio}
        />

      )}


      {/* ESTUDIO FINALIZADO */}

      {pantalla === 'estudio' && estudioFinalizado && (

        <FinEstudio volver={volver} />

      )}

    </>

  )
}