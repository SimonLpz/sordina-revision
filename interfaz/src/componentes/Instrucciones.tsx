interface Props { empezar: () => void; volver: () => void; cargando: boolean; error: string }
export default function Instrucciones({ empezar, volver, cargando, error }: Props) {
  return <main className="pantalla-central">
    <h1 className="titulo-pestana">Instrucciones</h1>
    <section className="texto-instrucciones">
      <p className="nota-borrador">Borrador de instrucciones · versión de desarrollo</p>
      <p>Revisa cada documento y apruébalo cuando consideres que es seguro enviarlo.</p>
      <p>Compara el texto original con la propuesta de desidentificación. Podrás aceptar, editar o rechazar los fragmentos detectados y añadir aquellos que consideres que no han sido identificados.</p>
      <p>Primero revisarás dos documentos de práctica. A continuación, revisarás los 24 documentos del estudio.</p>
      <p>Para aprobar un documento deberás llegar al final del texto y cumplir el tiempo mínimo de lectura.</p>
      <p><strong>Una vez aprobado un documento, no podrás volver atrás ni modificar las decisiones anteriores.</strong></p>
      <p>En esta primera versión únicamente está habilitada la visualización inicial de la práctica.</p>
    </section>
    {error && <p className="mensaje-error" role="alert">{error}</p>}
    <div className="acciones"><button className="boton secundario" onClick={volver}>Volver</button><button className="boton" onClick={empezar} disabled={cargando}>{cargando ? 'Cargando…' : 'Empezar'}</button></div>
  </main>
}
