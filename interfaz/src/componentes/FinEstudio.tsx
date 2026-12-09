interface Props {
  volver: () => void
}

export default function FinEstudio({ volver }: Props) {

  return (

    <main className="pantalla-central">

      <h1 className="titulo-pestana">
        ¡Muchas gracias!
      </h1>

      <section className="texto-instrucciones agradecimientos">

        <p>
          Has finalizado la revisión de todos los documentos.
        </p>

        <p>
          Muchas gracias por tu tiempo y por tu
          participación en el estudio.
        </p>

      </section>

      <div className="acciones">

        <button
          className="boton"
          disabled
          title="Pendiente de implementar"
        >
          Exportar registros
        </button>

        <button
          className="boton"
          onClick={volver}
        >
          Acabar (desarrollo)
        </button>

      </div>

    </main>
  )
}