import type { Modo } from '../tipos'
interface Props { modo: Modo; bloqueado: boolean; cambiarModo: () => void; animar?: boolean }
export default function Cabecera({ modo, bloqueado, cambiarModo, animar = modo === 'libre' }: Props) {
  return <header className="cabecera">
    <img className="logo-upm" src={`${import.meta.env.BASE_URL}imagenes/upm.png`} alt="Universidad Politécnica de Madrid" />
    <div className="marca">SORDINA</div>
    <button className={`selector-modo ${modo}${animar ? ' animar-interruptor' : ''}`} type="button" role="switch" aria-checked={modo === 'estudio'} aria-label="Modo estudio" disabled={bloqueado} onClick={cambiarModo}>
      <span className="interruptor" aria-hidden="true"><span /></span>
      <span>{modo === 'estudio' ? 'Estudio' : 'Libre'}</span>
    </button>
  </header>
}
