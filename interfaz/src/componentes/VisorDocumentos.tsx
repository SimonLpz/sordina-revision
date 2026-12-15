import {
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type UIEvent,
  type MouseEvent
} from 'react'

import { extraer, fragmentar } from '../logica/adaptador'

import type { AccionDocumento } from '../logica/telemetria'
import type { Evaluador, ResultadoEvaluacion } from '../logica/evaluacion'
import { cumpleCriterioLectura } from '../logica/modoLibre'

import {
  TIEMPO_MINIMO_LECTURA_MS,
  TOLERANCIA_SCROLL_PX
} from '../logica/configuracion'

import {
  TIPOS,
  type Documento,
  type Decision,
  type TipoEntidad,
  type SpanAnadido,
  type SpanVisual
} from '../tipos'

import {
  actualizarDecision,
  obtenerSpan,
  obtenerSpansVisibles,
  validarEdicion,
  limitesValidos,
  actualizarAnadido
} from '../logica/revision'

// ==================================================
// TIPOS Y PROPIEDADES
// ==================================================

interface Props {
  documento: Documento
  titulo: string
  aprobar: (resultado?: ResultadoEvaluacion) => void
  evaluador?: Evaluador
  registrarEvento?: (accion: AccionDocumento) => void
  // Solo se proporciona en el modo libre. No se modifican las llamadas del estudio.
  navegacionLibre?: {
    anterior?: () => void
    siguiente?: () => void
    volver: () => void
  }
}

interface Borrador {
  start: string
  end: string
  tipo: TipoEntidad | ''
}

interface RangoSeleccionado {
  start: number
  end: number
  x: number
  y: number
}

// ==================================================
// COMPONENTE PRINCIPAL
// ==================================================

export default function VisorDocumentos({
  documento,
  titulo,
  aprobar,
  evaluador,
  registrarEvento,
  navegacionLibre
}: Props) {

  const esLibre = navegacionLibre !== undefined

  // Referencias para sincronizar los documentos.
  const izquierda = useRef<HTMLDivElement>(null)
  const derecha = useRef<HTMLDivElement>(null)

  const sincronizado = useRef(
    new WeakMap<HTMLDivElement, number>()
  )

  const progreso = useRef(0)
  const anclaApertura = useRef<{
    id: string
    inicio?: number
    desidentificado: boolean
  } | null>(null)
  const arrastre = useRef(false)
  const contadorAnadidos = useRef(0)
  // Control del tiempo y de la aprobación.
  const inicioLectura = useRef<number | null>(null)
  const aprobacionEnCurso = useRef(false)
  // Evitamos registrar varias veces un mismo evento.
  const aperturaRegistrada = useRef(false)
  const finalRegistrado = useRef(false)

  // Condiciones de lectura del documento.
  const [finalAlcanzado, setFinalAlcanzado] = useState(false)
  const [tiempoCumplido, setTiempoCumplido] = useState(false)

  // Estados de revisión.
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [decisiones, setDecisiones] = useState<Decision[]>([])
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [errorAccion, setErrorAccion] = useState('')

  // Estados de los nuevos identificadores.
  const [anadidos, setAnadidos] = useState<SpanAnadido[]>([])
  const [creando, setCreando] = useState(false)
  const [esperandoSeleccion, setEsperandoSeleccion] = useState(false)
  const [rango, setRango] = useState<RangoSeleccionado | null>(null)
  const [flotante, setFlotante] = useState(false)

  // Identificador seleccionado.
  const spanOriginal = documento.propuesta.spans.find(
    s => s.id === seleccion
  )

  const spanAnadido = anadidos.find(
    s => s.id === seleccion
  )

  const span = spanOriginal
    ? obtenerSpan(spanOriginal, decisiones)
    : spanAnadido

  const decisionActual = decisiones.find(
    d => d.span === seleccion
  )

  // ==================================================
  // PREPARACIÓN DEL BORRADOR
  // ==================================================

  const start = borrador && borrador.start.trim() !== ''
    ? Number(borrador.start)
    : NaN

  const end = borrador && borrador.end.trim() !== ''
    ? Number(borrador.end)
    : NaN

  const candidato: SpanVisual | null =
    borrador && borrador.tipo && (span || creando)
      ? {
          id: span?.id ?? '',
          start,
          end,
          type: borrador.tipo,
          replacement: span && borrador.tipo === span.type
            ? span.replacement
            : `[${borrador.tipo}]`
        }
      : null

  const hayCambios = !!candidato && (
    creando ||
    candidato.start !== span?.start ||
    candidato.end !== span?.end ||
    candidato.type !== span?.type
  )

  const errorEdicion = borrador
    ? !borrador.tipo
      ? 'Selecciona un tipo de identificador.'
      : candidato && hayCambios
        ? validarEdicion(documento, decisiones, candidato, anadidos)
        : null
    : null

  // ==================================================
  // PREVISUALIZACIÓN
  // ==================================================

  let decisionesVista = decisiones
  let anadidosVista = anadidos

  // Previsualizamos las ediciones válidas.
  // Los nuevos identificadores requieren confirmación.
  if (candidato && hayCambios && !errorEdicion && !creando) {

    if (spanAnadido) {

      anadidosVista = actualizarAnadido(anadidos, candidato)

    } else {

      decisionesVista = actualizarDecision(decisiones, {
        span: candidato.id,
        action: 'editado',
        edited_span: {
          start: candidato.start,
          end: candidato.end,
          type: candidato.type,
          replacement: candidato.replacement
        }
      })
    }
  }

  const spansVisibles = obtenerSpansVisibles(
    documento,
    decisionesVista,
    anadidosVista
  )

  // ==================================================
  // ACEPTAR Y RECHAZAR PROPUESTAS
  // ==================================================

  function decidir(accion: 'aceptado' | 'rechazado') {

    if (!spanOriginal || borrador) return

    if (accion === 'aceptado') {

      const error = validarEdicion(
        documento,
        decisiones,
        spanOriginal,
        anadidos
      )

      if (error) {
        setErrorAccion(error)
        return
      }
    }

    setErrorAccion('')

    setDecisiones(anteriores =>
      actualizarDecision(anteriores, {
        span: spanOriginal.id,
        action: accion
      })
    )

    // Solo registramos decisiones válidas del estudio.
    if (evaluador && registrarEvento) {
      registrarEvento({
        evento: accion === 'aceptado' ? 'span_aceptado' : 'span_rechazado',
        span: spanOriginal.id,
        tipo: accion === 'aceptado' ? spanOriginal.type : (span?.type ?? spanOriginal.type),
        correcto: accion === 'aceptado'
          ? evaluador.aceptar(spanOriginal.id)
          : evaluador.rechazar(spanOriginal.id)
      })
    }
  }

  // ==================================================
  // EDICIÓN DE IDENTIFICADORES
  // ==================================================

  function iniciarEdicion() {

    if (!span) return

    setErrorAccion('')

    setBorrador({
      start: String(span.start),
      end: String(span.end),
      tipo: span.type
    })
  }

  function guardarEdicion(): boolean {

    if (creando) return false
    if (!borrador) return true
    if (!candidato || errorEdicion) return false

    if (hayCambios) {

      if (spanAnadido) {

        setAnadidos(anteriores =>
          actualizarAnadido(anteriores, candidato)
        )

        // Un añadido editado puede llegar a coincidir con una omisión.
        // No crea un evento de edición de propuesta del simulador.
        evaluador?.marcar(candidato)

      } else {

        setDecisiones(anteriores =>
          actualizarDecision(anteriores, {
            span: candidato.id,
            action: 'editado',
            edited_span: {
              start: candidato.start,
              end: candidato.end,
              type: candidato.type,
              replacement: candidato.replacement
            }
          })
        )

        if (evaluador && registrarEvento) {
          registrarEvento({
            evento: 'span_editado',
            span: candidato.id,
            tipo: candidato.type,
            correcto: evaluador.editar(candidato.id, candidato)
          })
        }
      }
    }

    setBorrador(null)
    setErrorAccion('')

    return true
  }

  function cancelarEdicion() {

    setBorrador(null)
    setErrorAccion('')
  }

  // ==================================================
  // ABRIR Y CERRAR EL PANEL
  // ==================================================

  function limpiarSeleccion() {

    setRango(null)
    setFlotante(false)

    window.getSelection()?.removeAllRanges()
  }

  function abrirPropuesta(
    id: string,
    inicio?: number,
    desidentificado = false
  ) {

    if (creando || id === seleccion) return
    if (!guardarEdicion()) return

    // Guardamos el identificador si el panel estaba cerrado.
    if (seleccion === null) {

      anclaApertura.current = {
        id,
        inicio,
        desidentificado
      }
    }

    limpiarSeleccion()

    setEsperandoSeleccion(false)
    setSeleccion(id)
    setErrorAccion('')

    // Solo registramos la apertura de propuestas del simulador.
    const original = documento.propuesta.spans.find(
      propuesta => propuesta.id === id
    )

    if (original) {
      const propuestaActual = obtenerSpan(original, decisiones)

      registrarEvento?.({
        evento: 'span_abierto',
        span: original.id,
        tipo: propuestaActual.type
      })
    }
  }

  function cerrarPanel() {

    // Un nuevo identificador requiere confirmación
    // o cancelación explícita.
    if (creando) return
    if (!guardarEdicion()) return

    setSeleccion(null)
    setErrorAccion('')

    limpiarSeleccion()
  }

  // ==================================================
  // CREACIÓN DE IDENTIFICADORES
  // ==================================================

  function iniciarNuevo(fragmento: RangoSeleccionado) {

    if (creando || !guardarEdicion()) return

    setSeleccion(null)
    setCreando(true)
    setEsperandoSeleccion(false)
    setErrorAccion('')

    setBorrador({
      start: String(fragmento.start),
      end: String(fragmento.end),
      tipo: ''
    })

    limpiarSeleccion()
  }

  function pulsarAnadir() {

    if (creando) return

    if (esperandoSeleccion) {

      setEsperandoSeleccion(false)
      limpiarSeleccion()

      return
    }

    // Opción A: ya existe una selección de texto.
    if (rango) {

      iniciarNuevo(rango)

      return
    }

    // Opción B: esperamos a que se seleccione el texto.
    if (!guardarEdicion()) return

    setSeleccion(null)
    setErrorAccion('')
    setEsperandoSeleccion(true)
  }

  function confirmarNuevo() {

    if (!creando || !candidato || errorEdicion) return

    // Generamos un identificador único.
    let id: string

    do {

      contadorAnadidos.current += 1
      id = `r${contadorAnadidos.current}`

    } while (
      documento.propuesta.spans.some(s => s.id === id) ||
      anadidos.some(s => s.id === id)
    )

    const nuevo: SpanAnadido = {
      id,
      start: candidato.start,
      end: candidato.end,
      type: candidato.type,
      origin: 'revisor',
      replacement: candidato.replacement
    }

    setAnadidos(anteriores => [...anteriores, nuevo])

    if (evaluador && registrarEvento) {
      registrarEvento({
        evento: 'no_detectado_marcado',
        tipo: nuevo.type,
        correcto: evaluador.marcar(nuevo)
      })
    }

    setCreando(false)
    setBorrador(null)
    setSeleccion(id)
    setErrorAccion('')
  }

  function cancelarNuevo() {

    setCreando(false)
    setBorrador(null)
    setSeleccion(null)
    setEsperandoSeleccion(false)
    setErrorAccion('')

    limpiarSeleccion()
  }

  function eliminarAnadido() {

    if (!spanAnadido || borrador) return

    setAnadidos(anteriores =>
      anteriores.filter(s => s.id !== spanAnadido.id)
    )

    setSeleccion(null)
    setErrorAccion('')
  }

  // ==================================================
  // SELECCIÓN DE TEXTO CON EL RATÓN
  // ==================================================

  // Convierte los límites de la propuesta desidentificada
  // a las posiciones correspondientes del texto original.
  function convertirLimites(start: number, end: number) {

    const fragmentos = fragmentar(
      documento.texto,
      spansVisibles,
      true
    )

    let posicionVista = 0
    let posicionOriginal = 0

    let inicioOriginal: number | null = null
    let finOriginal: number | null = null

    for (const fragmento of fragmentos) {

      const longitud = Array.from(fragmento.texto).length
      const finVista = posicionVista + longitud

      const inicio = fragmento.span?.start ?? posicionOriginal
      const fin = fragmento.span?.end ?? inicio + longitud

      const sustituido = fragmento.span &&
        fragmento.texto !== extraer(documento.texto, inicio, fin)

      // Comprobamos si la selección incluye este fragmento.
      if (start < finVista && end > posicionVista) {

        if (inicioOriginal === null) {
          inicioOriginal = sustituido
            ? inicio
            : inicio + Math.max(0, start - posicionVista)
        }

        finOriginal = sustituido
          ? fin
          : inicio + Math.min(longitud, end - posicionVista)
      }

      posicionVista = finVista
      posicionOriginal = fin
    }

    if (inicioOriginal === null || finOriginal === null) {
      return null
    }

    return { start: inicioOriginal, end: finOriginal }
  }

  function seleccionarTexto(
    evento: MouseEvent<HTMLDivElement>,
    desidentificado: boolean
  ) {

    const seleccionTexto = window.getSelection()

    if (
      !seleccionTexto ||
      seleccionTexto.isCollapsed ||
      !seleccionTexto.rangeCount
    ) {
      return
    }

    const intervalo = seleccionTexto.getRangeAt(0)
    const visor = evento.currentTarget

    // Solo permitimos seleccionar dentro del original.
    if (
      !visor.contains(intervalo.startContainer) ||
      !visor.contains(intervalo.endContainer)
    ) {
      return
    }

    const rangoInicio = document.createRange()

    rangoInicio.selectNodeContents(visor)
    rangoInicio.setEnd(
      intervalo.startContainer,
      intervalo.startOffset
    )

    const rangoFinal = document.createRange()

    rangoFinal.selectNodeContents(visor)
    rangoFinal.setEnd(
      intervalo.endContainer,
      intervalo.endOffset
    )

    // Respetamos los índices Unicode del contrato.
    let start = Array.from(rangoInicio.toString()).length
    let end = Array.from(rangoFinal.toString()).length

    if (start >= end) return

    arrastre.current = true

    // No permitimos modificar límites desde la izquierda.
    if (desidentificado && borrador) {
      seleccionTexto.removeAllRanges()
      return
    }

    // Convertimos los índices de la propuesta desidentificada.
    if (desidentificado) {

      const limites = convertirLimites(start, end)

      if (!limites) return

      start = limites.start
      end = limites.end
    }

    // Si estamos editando, actualizamos los límites.
    if (borrador) {

      setBorrador(anterior =>
        anterior ? {
          ...anterior,
          start: String(start),
          end: String(end)
        } : null
      )

      seleccionTexto.removeAllRanges()

      return
    }

    // Calculamos la posición del botón flotante.
    const rectangulo = intervalo.getBoundingClientRect()

    const fragmento: RangoSeleccionado = {
      start,
      end,
      x: Math.max(
        8,
        Math.min(rectangulo.right - 100, window.innerWidth - 120)
      ),
      y: rectangulo.top > 50
        ? rectangulo.top - 44
        : rectangulo.bottom + 5
    }

    // Opción B: el usuario había pulsado Añadir.
    if (esperandoSeleccion) {

      iniciarNuevo(fragmento)

      return
    }

    // Opciones A y C: conservamos la selección.
    setRango(fragmento)
    setFlotante(true)
  }

  // ==================================================
  // REGISTRO DE APERTURA DEL DOCUMENTO
  // ==================================================

  useLayoutEffect(() => {

    if (aperturaRegistrada.current) return

    aperturaRegistrada.current = true

    registrarEvento?.({
      evento: 'doc_abierto'
    })

  }, [registrarEvento])

  // ==================================================
  // TIEMPO MÍNIMO DE LECTURA
  // ==================================================

  useEffect(() => {

    if (esLibre) return

    // Registramos el instante de inicio de la revisión.
    inicioLectura.current = performance.now()

    // Habilitamos la condición temporal cuando corresponda.
    const temporizador = window.setTimeout(() => {

      setTiempoCumplido(true)

    }, TIEMPO_MINIMO_LECTURA_MS)

    // Eliminamos el temporizador al cambiar de documento.
    return () => {

      window.clearTimeout(temporizador)

    }

  }, [])

  // ==================================================
  // COMPROBACIÓN DEL FINAL DE LECTURA
  // ==================================================

  function marcarFinalAlcanzado() {

    // Solo registramos la primera vez que se alcanza el final.
    if (finalRegistrado.current) return

    finalRegistrado.current = true

    registrarEvento?.({
      evento: 'final_alcanzado'
    })

    setFinalAlcanzado(true)
  }

  function estaAlFinal(panel: HTMLDivElement): boolean {

    const distanciaRestante =
      panel.scrollHeight -
      panel.clientHeight -
      panel.scrollTop

    return distanciaRestante <= TOLERANCIA_SCROLL_PX
  }

  function comprobarFinalLectura(soloSiCabe = false) {

    if (esLibre) return

    const original = derecha.current
    const propuesta = izquierda.current

    if (!original || !propuesta) return

    if (original.clientHeight === 0 || propuesta.clientHeight === 0) return

    // Comprobamos si ambos documentos caben completamente.
    const originalCompleto =
      original.scrollHeight - original.clientHeight <= TOLERANCIA_SCROLL_PX

    const propuestaCompleta =
      propuesta.scrollHeight - propuesta.clientHeight <= TOLERANCIA_SCROLL_PX

    if (originalCompleto && propuestaCompleta) {

      marcarFinalAlcanzado()

      return
    }

    // Los cambios automáticos de tamaño no deben
    // confundirse con un desplazamiento manual.
    if (soloSiCabe) return

    // Comprobamos si ambos visores han llegado al final.
    if (estaAlFinal(original) && estaAlFinal(propuesta)) {

      marcarFinalAlcanzado()

    }
  }

  // ==================================================
  // SINCRONIZACIÓN DEL SCROLL
  // ==================================================

  // Desplazamiento automático de un visor.
  function posicionarScroll(
    panel: HTMLDivElement,
    posicion: number
  ) {

    panel.scrollTop = posicion

    sincronizado.current.set(
      panel,
      panel.scrollTop
    )
  }

  // Sincronización durante el desplazamiento manual.
  function desplazar(
    evento: UIEvent<HTMLDivElement>,
    destino: HTMLDivElement | null
  ) {

    const origen = evento.currentTarget

    const posicionEsperada = sincronizado.current.get(origen)

    // Ignoramos los desplazamientos automáticos.
    if (posicionEsperada !== undefined) {

      sincronizado.current.delete(origen)

      if (Math.abs(origen.scrollTop - posicionEsperada) <= 1) {
        return
      }
    }

    setFlotante(false)

    if (!destino) return

    const recorrido = origen.scrollHeight - origen.clientHeight

    if (recorrido <= 0) return

    progreso.current = origen.scrollTop / recorrido

    const posicion = progreso.current * Math.max(
      0,
      destino.scrollHeight - destino.clientHeight
    )

    if (Math.abs(destino.scrollTop - posicion) > 1) {

      posicionarScroll(destino, posicion)
    }
    // Comprobamos si el desplazamiento manual ha llegado al final.
    comprobarFinalLectura()
  }

  // ==================================================
  // MANTENER VISIBLE EL IDENTIFICADOR
  // ==================================================

  function mantenerVisible(
    panel: HTMLDivElement,
    id: string,
    inicio?: number
  ) {

    // Buscamos el identificador dentro del documento.
    const elementos = Array.from(
      panel.querySelectorAll<HTMLElement>('[data-span-id]')
    ).filter(elemento => elemento.dataset.spanId === id)

    const elemento = elementos.find(
      elemento => Number(elemento.dataset.spanStart) === inicio
    ) ?? elementos[0]

    if (!elemento) return

    const zonaVisible = panel.getBoundingClientRect()
    const fragmento = elemento.getBoundingClientRect()

    const superior =
      fragmento.top - zonaVisible.top - panel.clientTop

    const inferior = superior + fragmento.height

    // Solo desplazamos el visor si el identificador
    // no está completamente visible.
    if (superior < 0 || inferior > panel.clientHeight) {

      const posicion =
        panel.scrollTop +
        superior -
        (panel.clientHeight - fragmento.height) / 2

      posicionarScroll(panel, posicion)
    }
  }

  // ==================================================
  // AJUSTAR EL SCROLL DESPUÉS DE CAMBIAR LA INTERFAZ
  // ==================================================

  useLayoutEffect(() => {

    // Conservamos aproximadamente la posición de lectura.
    for (const panel of [izquierda.current, derecha.current]) {

      if (panel) {

        posicionarScroll(
          panel,
          progreso.current * Math.max(
            0,
            panel.scrollHeight - panel.clientHeight
          )
        )
      }
    }

    const ancla = anclaApertura.current

    // Si acabamos de abrir el panel, comprobamos
    // que el identificador sea visible en ambos textos.
    if (ancla) {

      for (const panel of [izquierda.current, derecha.current]) {

        if (panel) {

          mantenerVisible(
            panel,
            ancla.id,
            ancla.inicio
          )
        }
      }

      const origen = ancla.desidentificado
        ? izquierda.current
        : derecha.current

      if (origen) {

        const recorrido = origen.scrollHeight - origen.clientHeight

        progreso.current = recorrido > 0
          ? origen.scrollTop / recorrido
          : 0
      }

      anclaApertura.current = null
    }
    comprobarFinalLectura(true)
  }, [seleccion, decisiones, borrador, anadidos, creando])

  // ==================================================
  // COMPROBAR CAMBIOS EN EL TAMAÑO DE LOS VISORES
  // ==================================================

  useLayoutEffect(() => {

    if (esLibre) return

    const observador = new ResizeObserver(() => {

      comprobarFinalLectura(true)

    })

    if (izquierda.current) {

      observador.observe(izquierda.current)

    }

    if (derecha.current) {

      observador.observe(derecha.current)

    }

    return () => {

      observador.disconnect()

    }

  }, [])

  // ==================================================
  // REPRESENTACIÓN DE LOS DOCUMENTOS
  // ==================================================

  function mostrar(desidentificado: boolean) {

    return fragmentar(
      documento.texto,
      spansVisibles,
      desidentificado
    ).map((f, i) => {

      if (!f.span) {
        return <span key={`texto-${i}`}>{f.texto}</span>
      }

      const propuesta = f.span

      const esAnadido = anadidosVista.some(
        s => s.id === propuesta.id
      )

      const decision = decisionesVista.find(
        d => d.span === propuesta.id
      )

      const estado = esAnadido
        ? 'anadido'
        : decision?.action ?? 'sin-revisar'

      return (

        <span
          key={`${propuesta.id}-${propuesta.start}`}
          data-span-id={propuesta.id}
          data-span-start={propuesta.start}
          role="button"
          tabIndex={0}
          className={`entidad tipo-${propuesta.type} ${estado} ${seleccion === propuesta.id ? 'seleccionada' : ''}`}
          aria-label={`${f.texto}, ${propuesta.type}, estado: ${estado}`}
          aria-pressed={seleccion === propuesta.id}
          onClick={e => {
            e.stopPropagation()
            abrirPropuesta(propuesta.id, propuesta.start, desidentificado)
          }}
          onKeyDown={e => {

            if (e.key === 'Enter' || e.key === ' ') {

              e.preventDefault()
              e.stopPropagation()

              abrirPropuesta(propuesta.id, propuesta.start, desidentificado)
            }
          }}
        >
          {f.texto}
        </span>
      )
    })
  }

  // ==================================================
  // INFORMACIÓN DEL PANEL
  // ==================================================

  const fragmentoPanel =
    borrador && limitesValidos(documento.texto, start, end)
      ? extraer(documento.texto, start, end)
      : span
        ? extraer(documento.texto, span.start, span.end)
        : ''

  const estados = {
    aceptado: 'Aceptado',
    rechazado: 'Rechazado',
    editado: 'Editado'
  }

  const tituloPanel = creando
    ? 'NUEVO'
    : spanAnadido
      ? 'AÑADIDO'
      : 'PROPUESTA'

  const tipoPanel = borrador?.tipo ?? span?.type ?? ''

  const rechazadosRelacionados = span
    ? documento.propuesta.spans.filter(otro =>
        otro.id !== span.id &&
        decisiones.some(d =>
          d.span === otro.id && d.action === 'rechazado'
        ) &&
        otro.start < span.end &&
        otro.end > span.start
      )
    : []

  // ==================================================
  // CONDICIONES DE APROBACIÓN DEL DOCUMENTO
  // ==================================================

  const puedeAprobar =
    cumpleCriterioLectura(esLibre, finalAlcanzado, tiempoCumplido) &&
    !creando &&
    !esperandoSeleccion &&
    !errorEdicion

  // En el modo libre, navegar descarta la revisión actual tras confirmarlo.
  // No se guarda ningún estado de revisión al cambiar de documento.
  function salirRevisionLibre(destino?: () => void) {
    if (!esLibre || !destino || aprobacionEnCurso.current) return
    const hayTrabajo = decisiones.length > 0 || anadidos.length > 0 ||
      borrador !== null || creando || esperandoSeleccion
    if (hayTrabajo && !window.confirm('Se descartarán los cambios de esta revisión. ¿Quieres continuar?')) return
    aprobacionEnCurso.current = true
    destino()
  }

  // ==================================================
  // INTERFAZ VISUAL
  // ==================================================

  return (

    <main className={esLibre ? "revision revision-libre" : "revision"} onClick={cerrarPanel}>

      {/* CABECERA DE REVISIÓN */}

      <div className="revision-cabecera">

        {esperandoSeleccion && (

          <p className="aviso-seleccion" role="status">
            Selecciona un fragmento del texto.
          </p>

        )}

        <h1 className="titulo-pestana">{titulo}</h1>

        <button
          className="boton"
          disabled={creando}
          onClick={e => {

            e.stopPropagation()
            pulsarAnadir()

          }}
        >
          {esperandoSeleccion ? 'Cancelar selección' : '＋ Añadir'}
        </button>

      </div>

      <div className={`revision-cuerpo ${span || creando ? 'con-panel' : ''}`}>

        {/* PANEL LATERAL */}

        {(span || creando) && (

          <aside className="panel-lateral" onClick={e => e.stopPropagation()}>

            <section className="panel-tarjeta">

              <button
                type="button"
                className="cerrar-panel"
                aria-label="Cerrar panel"
                onClick={creando ? cancelarNuevo : cerrarPanel}
              >
                ×
              </button>

              <h2 className={tipoPanel ? `tipo-${tipoPanel}` : 'tipo-nuevo'}>
                {tituloPanel}
              </h2>

              <label>
                Fragmento original
                <input readOnly value={fragmentoPanel} />
              </label>

              {/* LÍMITES */}

              <div className="limites">

                <label>

                  Start

                  <input
                    type="number"
                    readOnly={!borrador}
                    value={borrador?.start ?? span?.start ?? ''}
                    onChange={e => setBorrador(anterior =>
                      anterior ? {
                        ...anterior,
                        start: e.target.value
                      } : null
                    )}
                  />

                </label>

                <label>

                  End

                  <input
                    type="number"
                    readOnly={!borrador}
                    value={borrador?.end ?? span?.end ?? ''}
                    onChange={e => setBorrador(anterior =>
                      anterior ? {
                        ...anterior,
                        end: e.target.value
                      } : null
                    )}
                  />

                </label>

              </div>

              {/* TIPO */}

              <label>

                Tipo

                {borrador ? (

                  <select
                    value={borrador.tipo}
                    onChange={e => setBorrador(anterior =>
                      anterior ? {
                        ...anterior,
                        tipo: e.target.value as TipoEntidad | ''
                      } : null
                    )}
                  >

                    {creando && (
                      <option value="" disabled>
                        Selecciona un tipo
                      </option>
                    )}

                    {TIPOS.map(tipo => (
                      <option key={tipo} value={tipo}>{tipo}</option>
                    ))}

                  </select>

                ) : (

                  <input readOnly value={span?.type ?? ''} />

                )}

              </label>

              {/* ESTADO */}

              <p className="estado-propuesta">

                Estado: {
                  creando
                    ? 'Pendiente de confirmar'
                    : borrador
                      ? 'En edición'
                      : spanAnadido
                        ? 'Añadido'
                        : decisionActual
                          ? estados[decisionActual.action]
                          : 'Sin revisar'
                }

              </p>

              {borrador && (

                <p className="ayuda">
                  Modifica los límites manualmente o selecciona
                  el fragmento en el texto original.
                </p>

              )}

              {(errorEdicion || errorAccion) && (

                <p className="error-edicion" role="alert">
                  {errorEdicion || errorAccion}
                </p>

              )}

              {/* BOTONES */}

              <div className="acciones-propuesta">

                {creando ? (

                  <>
                    <button
                      type="button"
                      className="boton-propuesta aceptar"
                      aria-label="Confirmar nuevo identificador"
                      title="Confirmar nuevo identificador"
                      disabled={!candidato || !!errorEdicion}
                      onClick={confirmarNuevo}
                    >
                      ✓
                    </button>

                    <button
                      type="button"
                      className="boton-propuesta rechazar"
                      aria-label="Cancelar nuevo identificador"
                      title="Cancelar nuevo identificador"
                      onClick={cancelarNuevo}
                    >
                      ×
                    </button>
                  </>

                ) : (

                  <>

                    {!spanAnadido && (

                      <button
                        type="button"
                        className="boton-propuesta aceptar"
                        aria-label="Aceptar propuesta original"
                        title="Aceptar propuesta original"
                        disabled={!!borrador}
                        onClick={() => decidir('aceptado')}
                      >
                        ✓
                      </button>

                    )}

                    <button
                      type="button"
                      className="boton-propuesta editar"
                      aria-label={borrador ? 'Guardar edición' : 'Editar identificador'}
                      title={borrador ? 'Guardar edición' : 'Editar identificador'}
                      disabled={!!errorEdicion}
                      onClick={() => borrador
                        ? guardarEdicion()
                        : iniciarEdicion()
                      }
                    >
                      {borrador ? '💾' : '✎'}
                    </button>

                    <button
                      type="button"
                      className="boton-propuesta rechazar"
                      aria-label={spanAnadido ? 'Eliminar identificador' : 'Rechazar propuesta'}
                      title={spanAnadido ? 'Eliminar identificador' : 'Rechazar propuesta'}
                      disabled={!!borrador}
                      onClick={() => spanAnadido
                        ? eliminarAnadido()
                        : decidir('rechazado')
                      }
                    >
                      ×
                    </button>

                  </>

                )}

              </div>

              {borrador && !creando && (

                <button
                  type="button"
                  className="cancelar-edicion"
                  onClick={cancelarEdicion}
                >
                  Cancelar edición
                </button>

              )}

              {!borrador && rechazadosRelacionados.map(otro => (

                <button
                  type="button"
                  className="cancelar-edicion"
                  key={otro.id}
                  onClick={() => abrirPropuesta(otro.id)}
                >
                  Ver propuesta rechazada: {
                    extraer(documento.texto, otro.start, otro.end)
                  }
                </button>

              ))}

            </section>

          </aside>

        )}

        {/* DOCUMENTO DESIDENTIFICADO */}

        <section className="columna-texto">

          <h2>Propuesta desidentificada</h2>

          <div
            className={`visor ${esperandoSeleccion ? 'seleccionando' : ''}`}
            ref={izquierda}
            tabIndex={0}
            role="region"
            aria-label="Propuesta desidentificada"
            onScroll={e => desplazar(e, derecha.current)}
            onMouseDown={() => {

              arrastre.current = false
              setRango(null)
              setFlotante(false)

            }}
            onMouseUp={e => seleccionarTexto(e, true)}
            onClickCapture={e => {

              if (arrastre.current) {

                e.stopPropagation()
                arrastre.current = false
              }
            }}
          >
            {mostrar(true)}
          </div>

        </section>

        {/* DOCUMENTO ORIGINAL */}

        <section className="columna-texto">

          <h2>Texto original</h2>

          <div
            className={`visor ${borrador || esperandoSeleccion ? 'seleccionando' : ''}`}
            ref={derecha}
            tabIndex={0}
            role="region"
            aria-label="Texto original"
            onScroll={e => desplazar(e, izquierda.current)}
            onMouseDown={() => {

              arrastre.current = false
              setRango(null)
              setFlotante(false)

            }}
            onMouseUp={e => seleccionarTexto(e, false)}
            onClickCapture={e => {

              // Evitamos que el arrastre se interprete como
              // una pulsación sobre otro identificador.
              if (arrastre.current) {

                e.stopPropagation()
                arrastre.current = false
              }
            }}
          >
            {mostrar(false)}
          </div>

        </section>

      </div>

      {/* BOTÓN FLOTANTE PARA AÑADIR */}

      {flotante && rango && !borrador && !creando && (

        <button
          type="button"
          className="anadir-flotante"
          style={{
            left: rango.x,
            top: rango.y
          }}
          onMouseDown={e => e.preventDefault()}
          onClick={e => {

            e.stopPropagation()
            iniciarNuevo(rango)

          }}
        >
          ＋ Añadir
        </button>

      )}

      {/* BOTONES INFERIORES */}

      <div className="acciones">

        <p className="aviso-lectura aviso-aprobacion" role="status">

          {creando || esperandoSeleccion
            ? 'Completa o cancela la creación del identificador.'
            : errorEdicion
              ? 'Corrige o cancela la edición pendiente.'
              : esLibre
                ? 'Puedes finalizar la revisión cuando quieras.'
                : !finalAlcanzado
                ? 'Desplázate hasta el final de los documentos.'
                : !tiempoCumplido
                  ? 'Continúa revisando el documento.'
                  : 'Ya puedes aprobar el documento.'
          }

        </p>

        <button
          className="boton"
          disabled={!puedeAprobar}
          onClick={e => {

            e.stopPropagation()

            // Impedimos aprobaciones incorrectas o duplicadas.
            if (
              !puedeAprobar ||
              aprobacionEnCurso.current ||
              e.detail > 1
            ) return

            // Verificamos nuevamente el tiempo transcurrido.
            if (!esLibre && (
              inicioLectura.current === null ||
              performance.now() - inicioLectura.current <
              TIEMPO_MINIMO_LECTURA_MS
            )) return

            // Guardamos cualquier edición válida pendiente.
            if (!guardarEdicion()) return

            aprobacionEnCurso.current = true

            // Registramos la aprobación antes de cambiar de documento.
            registrarEvento?.({
              evento: 'aprobado'
            })

            // Las vistas ya incluyen la edición válida pendiente, si existe.
            // setState es asíncrono: no debemos usar las decisiones antiguas.
            const resultado = evaluador?.resumir(decisionesVista, anadidosVista)

            // Pasamos únicamente los agregados, nunca el contenido revisado.
            aprobar(resultado)

          }}
        >
          {esLibre ? 'Finalizar revisión' : 'Aprobar y enviar'}
        </button>

        {navegacionLibre && (
          <nav className="navegacion-libre" aria-label="Navegación del modo libre">
            <button type="button" className="boton secundario" disabled={!navegacionLibre.anterior}
              onClick={e => { e.stopPropagation(); salirRevisionLibre(navegacionLibre.anterior) }}>
              ← Anterior
            </button>
            <button type="button" className="boton secundario"
              onClick={e => { e.stopPropagation(); salirRevisionLibre(navegacionLibre.volver) }}>
              Volver al selector
            </button>
            <button type="button" className="boton secundario" disabled={!navegacionLibre.siguiente}
              onClick={e => { e.stopPropagation(); salirRevisionLibre(navegacionLibre.siguiente) }}>
              Siguiente →
            </button>
          </nav>
        )}

      </div>

    </main>
  )
}