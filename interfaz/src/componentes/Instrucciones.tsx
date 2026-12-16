import { useRef, useState, useLayoutEffect } from 'react'

interface Props {
  empezar: () => void
  volver: () => void
  cargando: boolean
  error: string
}

export default function Instrucciones({ empezar, volver, cargando, error }: Props) {

  const recuadro = useRef<HTMLElement>(null)
  const [leido, setLeido] = useState(false)

  // ==================================================
  // COMPROBAR SI SE HA LLEGADO AL FINAL
  // ==================================================

  function comprobarFinal() {

    const elemento = recuadro.current

    if (!elemento || elemento.clientHeight === 0) return

    const distanciaRestante =
      elemento.scrollHeight -
      elemento.clientHeight -
      elemento.scrollTop

    if (distanciaRestante <= 2) {
      setLeido(true)
    }
  }

  // Comprobamos también si el texto cabe completamente
  // y si cambia el tamaño de la ventana.
  useLayoutEffect(() => {

    comprobarFinal()

    const elemento = recuadro.current

    if (!elemento) return

    const observador = new ResizeObserver(comprobarFinal)

    observador.observe(elemento)

    window.addEventListener('resize', comprobarFinal)

    return () => {
      observador.disconnect()
      window.removeEventListener('resize', comprobarFinal)
    }

  }, [])

  // ==================================================
  // INTERFAZ VISUAL
  // ==================================================

  return (

    <main className="pantalla-central">

      <h1 className="titulo-pestana">Instrucciones</h1>

      <section
        className="texto-instrucciones"
        ref={recuadro}
        onScroll={comprobarFinal}
        tabIndex={0}
        role="region"
        aria-label="Instrucciones del estudio"
      >

        <p>
          Revisa cada documento y apruébalo cuando consideres
          que es seguro enviarlo.
        </p>

        <p>
          Compara el texto original con la propuesta de
          desidentificación. Podrás aceptar, editar o rechazar
          los fragmentos detectados y añadir aquellos que
          consideres que no han sido identificados.
        </p>

        <p>
          Primero revisarás dos documentos de práctica.
          A continuación, revisarás los 24 documentos del estudio.
        </p>

        <p>
          Para aprobar un documento deberás llegar al final
          del texto y cumplir el tiempo mínimo de lectura.
        </p>

        <p>
          <strong>
            Una vez aprobado un documento, no podrás volver
            atrás ni modificar las decisiones anteriores.
          </strong>
        </p>

      </section>

      <p className="aviso-lectura" role="status">

        {!leido
          ? 'Desplázate hasta el final de las instrucciones para continuar.'
          : 'Ya puedes comenzar la práctica.'
        }

      </p>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}

      <div className="acciones">

        <button
          className="boton secundario"
          onClick={volver}
        >
          Volver
        </button>

        <button aria-busy={cargando}
          className="boton"
          onClick={empezar}
          disabled={!leido || cargando}
        >
          {cargando ? 'Cargando…' : 'Empezar'}
        </button>

      </div>

    </main>
  )
}