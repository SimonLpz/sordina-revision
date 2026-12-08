import { useRef, useState, useLayoutEffect, type UIEvent } from 'react'
import { extraer, fragmentar } from '../logica/adaptador'
import type { Documento } from '../tipos'

interface Props { documento: Documento; volver: () => void }
export default function VisorDocumentos({ documento, volver }: Props) {
  const izquierda = useRef<HTMLDivElement>(null)
  const derecha = useRef<HTMLDivElement>(null)
  const sincronizado = useRef<{ elemento: HTMLDivElement; posicion: number } | null>(null)
  const progreso = useRef(0)
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const span = documento.propuesta.spans.find(s => s.id === seleccion)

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
  }, [seleccion])

  function mostrar(desidentificado: boolean) {
    return fragmentar(documento.texto, documento.propuesta.spans, desidentificado).map((f, i) =>
      f.span ? <button type="button" key={f.span.id} className={`entidad tipo-${f.span.type} ${seleccion === f.span.id ? 'seleccionada' : ''}`}
        aria-label={`${f.texto}, ${f.span.type}, sin revisar`} aria-pressed={seleccion === f.span.id}
        onClick={e => { e.stopPropagation(); setSeleccion(f.span!.id) }}>{f.texto}</button> : <span key={`texto-${i}`}>{f.texto}</span>)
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
          <p className="ayuda">Campos bloqueados. Edición pendiente de implementar.</p>
        </section>
      </aside>}
      <section className="columna-texto"><h2>Propuesta desidentificada</h2><div className="visor" ref={izquierda} tabIndex={0} role="region" aria-label="Propuesta desidentificada" onScroll={e => desplazar(e, derecha.current)}>{mostrar(true)}</div></section>
      <section className="columna-texto"><h2>Texto original</h2><div className="visor" ref={derecha} tabIndex={0} role="region" aria-label="Texto original" onScroll={e => desplazar(e, izquierda.current)}>{mostrar(false)}</div></section>
    </div>
    <div className="acciones"><button className="boton secundario" onClick={volver}>Volver al inicio (desarrollo)</button><button className="boton" disabled>Aprobar y enviar</button></div>
  </main>
}
