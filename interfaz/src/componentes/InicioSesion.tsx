import { useState, type FormEvent } from 'react'
import type { Modo } from '../tipos'
interface Props { modo: Modo; iniciar: (codigo: string) => void }
export default function InicioSesion({ modo, iniciar }: Props) {
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  function enviar(e: FormEvent) {
    e.preventDefault()
    const valor = codigo.trim()
    if (!/^[A-Za-z0-9-]{4,24}$/.test(valor)) {
      setError('Introduce un código de sesión de 4 a 24 caracteres (letras, números o guiones).')
      return
    }
    iniciar(valor)
  }
  return <main className="pantalla-central">
    <form className="formulario-inicio" onSubmit={enviar}>
      <section className="tarjeta-inicio">
        <img className="logo-sordina" src={`${import.meta.env.BASE_URL}imagenes/sordina.png`} alt="Símbolo de SORDINA" />
        {modo === 'estudio' ? <div className="grupo-codigo">
          <label htmlFor="codigo">Código de sesión:</label>
          <input id="codigo" value={codigo} onChange={e => { setCodigo(e.target.value); setError('') }} placeholder="Código de sesión" autoComplete="off" spellCheck={false} maxLength={24} aria-describedby="ayuda-codigo" aria-invalid={Boolean(error)} />
          <p id="ayuda-codigo" className="ayuda">Introduce únicamente el código asignado, nunca tu nombre.</p>
          {error && <p className="mensaje-error" role="alert">{error}</p>}
        </div> : <div className="aviso-libre"><h1>Modo libre</h1><p>Se incorporará después de completar el modo estudio.</p></div>}
      </section>
      {modo === 'estudio' && <button className="boton" type="submit" disabled={!codigo.trim()}>Iniciar sesión</button>}
    </form>
  </main>
}
