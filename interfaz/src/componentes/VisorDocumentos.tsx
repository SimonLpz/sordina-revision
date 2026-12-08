import { useRef, useState, useLayoutEffect, type UIEvent } from 'react'
import { extraer, fragmentar } from '../logica/adaptador'
import type { Documento, Decision } from '../tipos'
import { actualizarDecision } from '../logica/revision'

interface Props { documento: Documento; volver: () => void }

export default function VisorDocumentos({ documento, volver }: Props) {
  const izquierda = useRef<HTMLDivElement>(null)
  const derecha = useRef<HTMLDivElement>(null)
  const sincronizado = useRef<{ elemento: HTMLDivElement; posicion: number } | null>(null)
  const progreso = useRef(0)
  const [seleccion, setSeleccion] = useState<string | null>(null)
  
  // Decisiones tomadas durante la revisión del documento.
  const [decisiones, setDecisiones] = useState<Decision[]>([])

  const span = documento.propuesta.spans.find(s => s.id === seleccion)
  const decisionActual = decisiones.find(d => d.span === seleccion)

// Aceptar y rechazar prpuestas
function decidir(accion: 'aceptado' | 'rechazado') {

  if (!span) return

  setDecisiones(anteriores =>
    actualizarDecision(anteriores, {
      span: span.id,
      action: accion
    })
  )
}

  function desplazar(evento: UIEvent<HTMLDivElement>, destino: HTMLDivElement | null) {
    const origen = evento.currentTarget
    if (sincronizado.current?.elemento === origen && Math.abs(origen.scrollTop - sincronizado.current.posicion) <= 1) {
      sincronizado.current = null
      return
    }
    if (!destino) return
    const recorrido = origen.scrollHeight - origen.clientHeight
    if (recorrido <= 0) return
    progreso.current = origen.scrollTop / recorrido
    const posicion = progreso.current * Math.max(0, destino.scrollHeight - destino.clientHeight)
    if (Math.abs(destino.scrollTop - posicion) > 1) {
      destino.scrollTop = posicion
      sincronizado.current = { elemento: destino, posicion: destino.scrollTop }
    }
  }
  // Al cambiar la anchura de las columnas, preservamos el avance aproximado.
  useLayoutEffect(() => {
    for (const panel of [izquierda.current, derecha.current]) {
      if (panel) panel.scrollTop = progreso.current * Math.max(0, panel.scrollHeight - panel.clientHeight)
    }
  }, [seleccion, decisiones])


// Representacion de los documentos
function mostrar(desidentificado: boolean) {

  return fragmentar(
    documento.texto,
    documento.propuesta.spans,
    desidentificado
  ).map((f, i) => {

    // Fragmentos sin identificadores.
    if (!f.span) {
      return <span key={`texto-${i}`}>{f.texto}</span>
    }

    const propuesta = f.span

    // Consultamos la última decisión del participante.
    const decision = decisiones.find(d => d.span === propuesta.id)
    const estado = decision?.action ?? 'sin-revisar'

    let textoVisible = f.texto

    // Si se rechaza una propuesta, recuperamos el texto original.
    if (desidentificado && estado === 'rechazado') {
      textoVisible = extraer(
        documento.texto,
        propuesta.start,
        propuesta.end
      )
    }

    return (
      <button
        type="button"
        key={propuesta.id}
        className={`entidad tipo-${propuesta.type} ${estado} ${seleccion === propuesta.id ? 'seleccionada' : ''}`}
        aria-label={`${textoVisible}, ${propuesta.type}, estado: ${estado}`}
        aria-pressed={seleccion === propuesta.id}
        onClick={e => {
          e.stopPropagation()
          setSeleccion(propuesta.id)
        }}
      >
        {textoVisible}
      </button>
    )
  })
}
  return <main className="revision" onClick={() => setSeleccion(null)}>
    <div className="revision-cabecera"><h1 className="titulo-pestana">Práctica 1 de 2</h1><button className="boton" disabled title="Pendiente de implementar">＋ Añadir</button></div>
    <div className={`revision-cuerpo ${span ? 'con-panel' : ''}`}>
      {span && <aside className="panel-lateral" onClick={e => e.stopPropagation()}>
        <section className="panel-tarjeta">
          <button type="button" className="cerrar-panel" aria-label="Cerrar panel" onClick={() => setSeleccion(null)}>×</button>
          <h2 className={`tipo-${span.type}`}>PROPUESTA</h2>
          <label>Fragmento original<input readOnly value={extraer(documento.texto, span.start, span.end)} /></label>
          <div className="limites"><label>Start<input readOnly value={span.start} /></label><label>End<input readOnly value={span.end} /></label></div>
          <label>Tipo<input readOnly value={span.type} /></label>
          <p className="estado-propuesta">
            Estado: {decisionActual?.action ?? 'Sin revisar'}
          </p>

          <div className="acciones-propuesta">

             <button
                type="button"
                className="boton-propuesta aceptar"
                aria-label="Aceptar propuesta"
                title="Aceptar propuesta"
                onClick={() => decidir('aceptado')}
              >
               ✓
              </button>
              <button
                type="button"
                className="boton-propuesta editar"
                aria-label="Editar propuesta"
                title="Editar propuesta"
                disabled
              >
                ✎
              </button>
              <button
                type="button"
                className="boton-propuesta rechazar"
                aria-label="Rechazar propuesta"
                title="Rechazar propuesta"
                onClick={() => decidir('rechazado')}
              >
                ×
              </button>
            </div>
        </section>
      </aside>}
      <section className="columna-texto"><h2>Propuesta desidentificada</h2><div className="visor" ref={izquierda} tabIndex={0} role="region" aria-label="Propuesta desidentificada" onScroll={e => desplazar(e, derecha.current)}>{mostrar(true)}</div></section>
      <section className="columna-texto"><h2>Texto original</h2><div className="visor" ref={derecha} tabIndex={0} role="region" aria-label="Texto original" onScroll={e => desplazar(e, izquierda.current)}>{mostrar(false)}</div></section>
    </div>
    <div className="acciones"><button className="boton secundario" onClick={volver}>Volver al inicio (desarrollo)</button><button className="boton" disabled>Aprobar y enviar</button></div>
  </main>
}
