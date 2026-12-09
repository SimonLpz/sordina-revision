interface Props {
  comenzar: () => void
  volver: () => void
  cargando: boolean
  error: string
}

export default function FinPractica({
  comenzar,
  volver,
  cargando,
  error
}: Props) {

  return (

    <main className="pantalla-central">

      <h1 className="titulo-pestana">
        Práctica finalizada
      </h1>

      <section className="texto-instrucciones">

        <p>
          Has completado los dos documentos de práctica.
        </p>

        <p>
          A continuación, revisarás los 24 documentos
          correspondientes al estudio.
        </p>

        <p>
          Si tienes alguna duda sobre el funcionamiento
          de la aplicación, puedes resolverla antes de comenzar.
        </p>

        <p>
          Una vez iniciado el estudio, deberás revisar
          todos los documentos de forma consecutiva.
        </p>

        <p>
          <strong>
            Recuerda que, una vez aprobado un documento,
            no podrás volver atrás.
          </strong>
        </p>

      </section>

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
          Volver al inicio (desarrollo)
        </button>

        <button
          className="boton"
          onClick={comenzar}
          disabled={cargando}
        >
          {cargando ? 'Cargando…' : 'Comenzar estudio'}
        </button>

      </div>

    </main>
  )
}