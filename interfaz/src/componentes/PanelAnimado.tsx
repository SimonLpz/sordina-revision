import { Component, createRef, type ReactNode } from 'react'

interface Props {
  visible: boolean
  children: ReactNode
}
interface State { contenido: ReactNode }

// La cuadrícula se reajusta inmediatamente. Solo permanece la presentación
// del panel saliente, inerte y fuera del flujo, durante la animación.
export default class PanelAnimado extends Component<Props, State, DOMRect | null> {
  state: State = { contenido: null }
  private panel = createRef<HTMLElement>()
  private limpieza: number | undefined

  static getDerivedStateFromProps(props: Props): Partial<State> | null {
    return props.visible ? { contenido: props.children } : null
  }

  getSnapshotBeforeUpdate(anterior: Props): DOMRect | null {
    return anterior.visible && !this.props.visible
      ? this.panel.current?.getBoundingClientRect() ?? null
      : null
  }

  componentDidUpdate(anterior: Props, _estado: State, rect: DOMRect | null) {
    const panel = this.panel.current
    if (!panel) return
    if (this.props.visible) {
      if (!anterior.visible) {
        window.clearTimeout(this.limpieza)
        panel.removeAttribute('inert')
        panel.removeAttribute('aria-hidden')
        for (const propiedad of ['top', 'left', 'width', 'height']) panel.style.removeProperty(propiedad)
      }
      return
    }
    if (!anterior.visible) return

    // No queda ningún control disponible ni enfocable durante la salida.
    const foco = document.activeElement
    if (foco instanceof HTMLElement && panel.contains(foco)) foco.blur()
    panel.setAttribute('inert', '')
    panel.setAttribute('aria-hidden', 'true')
    if (!rect || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.terminarSalida()
      return
    }
    Object.assign(panel.style, {
      top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px`
    })
    // Respaldo si el navegador cancela animationend. No gobierna la revisión.
    this.limpieza = window.setTimeout(this.terminarSalida, 260)
  }

  private terminarSalida = () => {
    window.clearTimeout(this.limpieza)
    if (!this.props.visible) this.setState({ contenido: null })
  }

  componentWillUnmount() { window.clearTimeout(this.limpieza) }

  render() {
    if (!this.props.visible && this.state.contenido === null) return null
    return <aside ref={this.panel}
      className={`panel-lateral${this.props.visible ? '' : ' panel-saliendo'}`}
      onClick={e => e.stopPropagation()}
      onAnimationEnd={e => {
        if (e.target === e.currentTarget && e.animationName === 'sordina-panel-salida') this.terminarSalida()
      }}>
      {this.props.visible ? this.props.children : this.state.contenido}
    </aside>
  }
}
