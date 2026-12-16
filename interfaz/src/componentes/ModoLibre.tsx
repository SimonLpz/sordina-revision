import { useEffect, useRef, useState, type FormEvent } from 'react'
import Cabecera from './Cabecera'
import VisorDocumentos from './VisorDocumentos'
import { cargarDocumento } from '../logica/cargarDatos'
import { DOCUMENTOS_LIBRES, obtenerAdyacente } from '../logica/modoLibre'
import type { Documento } from '../tipos'
import '../estilos/modoLibre.css'

interface Props {
  volverEstudio: () => void
}

// Estado independiente del estudio: no recibe código, evaluador ni telemetría.
export default function ModoLibre({ volverEstudio }: Props) {
  const [seleccion, setSeleccion] = useState(DOCUMENTOS_LIBRES[0])
  const [documento, setDocumento] = useState<Documento | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const peticion = useRef<AbortController | null>(null)

  useEffect(() => () => peticion.current?.abort(), [])

  async function abrir(id: string) {
    if (peticion.current || !DOCUMENTOS_LIBRES.includes(id)) return
    const controlador = new AbortController()
    peticion.current = controlador
    setSeleccion(id)
    setCargando(true)
    setError('')
    setAviso('')
    try {
      const datos = await cargarDocumento(id, controlador.signal)
      if (!controlador.signal.aborted) setDocumento(datos)
    } catch (e) {
      if (!controlador.signal.aborted) {
        setDocumento(null)
        setError(e instanceof Error ? e.message : 'No se ha podido cargar el documento.')
      }
    } finally {
      if (peticion.current === controlador) {
        peticion.current = null
        if (!controlador.signal.aborted) setCargando(false)
      }
    }
  }

  function volverSelector() {
    setDocumento(null)
    setError('')
    setAviso('')
  }

  function finalizarRevision() {
    if (!documento) return
    setAviso(`Revisión de ${documento.id} finalizada. No se han generado registros del estudio.`)
    setDocumento(null)
    setError('')
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void abrir(seleccion)
  }

  const anterior = documento ? obtenerAdyacente(documento.id, -1) : undefined
  const siguiente = documento ? obtenerAdyacente(documento.id, 1) : undefined

  return <>
    <Cabecera modo="libre" bloqueado={!!documento || cargando} cambiarModo={volverEstudio} />
    {cargando && documento ? (
    <main className="pantalla-central">
      <p className="carga-navegacion" role="status">
        Cargando documento…
      </p>
    </main>
  ) : !documento ? (
      <main className="pantalla-central pantalla-libre">
      <form className="formulario-inicio" onSubmit={enviar} aria-busy={cargando}>

        <section className="tarjeta-inicio">

          <img
            className="logo-sordina"
            src={`${import.meta.env.BASE_URL}imagenes/sordina.png`}
            alt="Símbolo de SORDINA"
          />

          <div className="grupo-codigo">

            <label htmlFor="documento-libre">Documento:</label>

            <select
              id="documento-libre"
              value={seleccion}
              disabled={cargando}
              onChange={e => {
                setSeleccion(e.target.value)
                setError('')
                setAviso('')
              }}
            >
              <optgroup label="Estudio">
                {DOCUMENTOS_LIBRES.slice(0, 24).map(id =>
                  <option key={id} value={id}>{id}</option>
                )}
              </optgroup>

              <optgroup label="Práctica">
                {DOCUMENTOS_LIBRES.slice(24, 26).map(id =>
                  <option key={id} value={id}>{id}</option>
                )}
              </optgroup>

              <optgroup label="Reserva">
                {DOCUMENTOS_LIBRES.slice(26).map(id =>
                  <option key={id} value={id}>{id}</option>
                )}
              </optgroup>
            </select>

          </div>

        </section>

        {error && <p className="mensaje-error" role="alert">{error}</p>}

        <button aria-busy={cargando} type="submit" className="boton" disabled={cargando}>
          {cargando ? 'Cargando…' : 'Abrir documento'}
        </button>

      </form>
    </main>
    ) : (
      <VisorDocumentos key={documento.id} documento={documento}
        titulo={`Modo libre · ${documento.id}`} aprobar={finalizarRevision}
        navegacionLibre={{
          anterior: anterior ? () => { void abrir(anterior) } : undefined,
          siguiente: siguiente ? () => { void abrir(siguiente) } : undefined,
          volver: volverSelector
        }} />
    )}
  </>
}
