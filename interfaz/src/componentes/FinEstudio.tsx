import { useRef, useState } from 'react'
import type { TipoExportacion } from '../logica/exportacion'
import '../estilos/exportacion.css'

interface Props {
  exportar: (tipo: TipoExportacion) => void
  acabar: () => void
}

export default function FinEstudio({ exportar, acabar }: Props) {
  const [csvSolicitado, setCsvSolicitado] = useState(false)
  const [jsonlSolicitado, setJsonlSolicitado] = useState(false)
  const [error, setError] = useState('')
  const dialogoDescargas = useRef<HTMLDialogElement>(null)
  const botonVolver = useRef<HTMLButtonElement>(null)
  const dialogoConfirmacion = useRef<HTMLDialogElement>(null)
  const finalizando = useRef(false)

  const ambosSolicitados = csvSolicitado && jsonlSolicitado

  function solicitarDescarga(tipo: TipoExportacion) {
    setError('')
    try {
      exportar(tipo)
      if (tipo === 'ambos' || tipo === 'csv') setCsvSolicitado(true)
      if (tipo === 'ambos' || tipo === 'jsonl') setJsonlSolicitado(true)
    } catch {
      // No mostramos datos internos ni escribimos en la consola.
      setError('No se ha podido solicitar la exportación completa. Vuelve a intentarlo o pide ayuda al responsable del estudio.')
    }
    const dialogo = dialogoDescargas.current
    if (dialogo && !dialogo.open) dialogo.showModal()
  }

  function abrirConfirmacion() {
    const dialogo = dialogoConfirmacion.current
    if (dialogo && !dialogo.open) {
      dialogo.showModal()
      botonVolver.current?.focus()
    }
  }

  function confirmarFin() {
    if (finalizando.current) return
    finalizando.current = true
    dialogoConfirmacion.current?.close()
    acabar()
  }

  return (
    <main className="pantalla-central">
      <h1 className="titulo-pestana">¡Muchas gracias por participar!</h1>

      <section className="texto-instrucciones">
        <p>Has completado todos los documentos del estudio.</p>
        <p>Exporta los registros y comprueba que se han guardado los dos archivos antes de acabar.</p>
        <p>No cierres ni recargues la página hasta haberlos guardado.</p>
      </section>

      <div className="acciones">
        <button type="button" className="boton" onClick={() => solicitarDescarga('ambos')}>
          Exportar registros
        </button>
        <button type="button" className="boton secundario" onClick={abrirConfirmacion}>
          Acabar
        </button>
      </div>

      <dialog ref={dialogoDescargas} className="dialogo-exportacion" aria-labelledby="titulo-exportacion">
        <h2 id="titulo-exportacion">Exportación de registros</h2>
        {error && <p className="mensaje-error" role="alert">{error}</p>}
        <p role="status">{ambosSolicitados
          ? 'Se han solicitado las dos descargas. Comprueba que ambos archivos están guardados.'
          : 'Comprueba las descargas. Puedes solicitar cada archivo por separado.'}</p>
        <p>Si el navegador ha bloqueado alguna descarga, utiliza estos botones:</p>
        <div className="acciones dialogo-descargas">
          <button type="button" className="boton secundario" onClick={() => solicitarDescarga('csv')}>Descargar CSV</button>
          <button type="button" className="boton secundario" onClick={() => solicitarDescarga('jsonl')}>Descargar JSONL</button>
        </div>
        <div className="acciones">
          <button type="button" className="boton" onClick={() => dialogoDescargas.current?.close()}>Cerrar</button>
        </div>
      </dialog>

      <dialog ref={dialogoConfirmacion} className="dialogo-exportacion" aria-labelledby="confirmar-fin" aria-describedby="aviso-fin consecuencia-fin">
        <h2 id="confirmar-fin">Confirmar finalización</h2>
        <p id="aviso-fin">{ambosSolicitados
          ? '¿Has comprobado que los dos archivos se han guardado correctamente?'
          : 'No se ha solicitado la descarga de los dos archivos. Si acabas ahora, perderás los registros que no hayas guardado.'}</p>
        <p id="consecuencia-fin">Al acabar se eliminarán los datos de esta sesión de la aplicación. No podrás recuperarlos.</p>
        <div className="acciones">
          <button type="button" className="boton" ref={botonVolver} onClick={() => dialogoConfirmacion.current?.close()}>Volver</button>
          <button type="button" className="boton secundario" onClick={confirmarFin}>
            {ambosSolicitados ? 'Confirmar y acabar' : 'Acabar sin exportar'}
          </button>
        </div>
      </dialog>
    </main>
  )
}

// Esta pantalla ya no recibe ni conserva información de la sesión.
export function FinSesion({ volver }: { volver: () => void }) {
  return (
    <main className="pantalla-central">
      <h1 className="titulo-pestana">Sesión finalizada</h1>
      <section className="texto-instrucciones">
        <p>Los registros de la sesión se han eliminado de la aplicación.</p>
        <p>Los archivos que hayas descargado permanecen en tu dispositivo.</p>
      </section>
      <div className="acciones">
        <button type="button" className="boton" onClick={volver}>Volver al inicio</button>
      </div>
    </main>
  )
}
