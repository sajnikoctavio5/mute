import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header } from '../ui.jsx'

import { Empty } from './Feed.jsx'

export function AuthPage() {
  const [sp] = useSearchParams()
  const [mode, setMode] = useState(sp.get('modo') === 'registro' ? 'registro' : 'entrar')
  const [email, setEmail] = useState(''); const [pass, setPass] = useState('')
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const { afterLogin } = useAuth(); const nav = useNavigate()
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg('')
    if (mode === 'registro') {
      const { data, error } = await supabase.auth.signUp({ email, password: pass, options: { emailRedirectTo: window.location.origin + '/perfil/completar' } })
      if (error) setMsg(traducir(error.message))
      else if (data.user && data.user.identities && data.user.identities.length === 0) {
        await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin + '/perfil/completar' } })
        setMsg('Ese mail ya tiene cuenta. Si no la confirmaste, te reenviamos el mail (fijate en spam). Si ya la confirmaste, iniciá sesión.')
      } else if (!data.session) setMsg('¡Listo! Te mandamos un mail para confirmar tu cuenta. Abrilo y volvé (fijate en spam).'); else nav('/perfil/completar')
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pass })
      if (error && /not confirmed/i.test(error.message)) {
        await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin + '/perfil/completar' } })
        setMsg('Todavía no confirmaste el mail. Te lo reenviamos recién (fijate en spam).')
      } else if (error) setMsg(traducir(error.message)); else nav(afterLogin())
    }
    setBusy(false)
  }
  const reset = async () => {
    if (!email) return setMsg('Escribí tu mail arriba y tocá de nuevo.')
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/clave' })
    setMsg('Si el mail existe, te llegó un link para cambiar la contraseña.')
  }
  const google = () => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/' } })
  return (
    <form onSubmit={submit} className="form">
      <Link to="/" className="muted">← Volver</Link>
      <h1 className="title">{mode === 'registro' ? 'Creá tu cuenta' : 'Entrá a tu cuenta'}</h1>
      <p className="muted">Subí tus beats, calificá y conectá con gente del under.</p>
      <button type="button" className="btn" onClick={google}>Continuar con Google</button>
      <span className="muted center small">o con tu mail</span>
      <label>Mail<input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Contraseña<input className="input" type="password" required minLength={8} autoComplete={mode === 'registro' ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)} /></label>
      {mode === 'registro' && <p className="muted small">Al crear tu cuenta aceptás los <Link to="/legal" className="acc">Términos, la Privacidad y las Normas</Link>.</p>}
      <button className="btn btn2" disabled={busy}>{busy ? 'Un segundo…' : mode === 'registro' ? 'Crear cuenta' : 'Entrar'}</button>
      {mode === 'entrar' && <button type="button" className="link" onClick={reset}>Me olvidé la contraseña</button>}
      <button type="button" className="link acc" onClick={() => setMode(mode === 'registro' ? 'entrar' : 'registro')}>{mode === 'registro' ? '¿Ya tenés cuenta? Entrá' : '¿No tenés cuenta? Creala'}</button>
      {msg && <p className="toast">{msg}</p>}
    </form>
  )
}

function traducir(m) {
  if (/Invalid login/i.test(m)) return 'Mail o contraseña incorrectos.'
  if (/already registered/i.test(m)) return 'Ese mail ya tiene cuenta. Entrá con tu contraseña.'
  if (/Email not confirmed/i.test(m)) return 'Primero confirmá tu mail (revisá spam).'
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Probá en unos minutos.'
  return 'Algo salió mal: ' + m
}

export function NewPassword() {
  const [p, setP] = useState(''); const [msg, setMsg] = useState('')
  return (
    <form className="form" onSubmit={async (e) => { e.preventDefault(); const { error } = await supabase.auth.updateUser({ password: p }); setMsg(error ? 'No se pudo cambiar.' : 'Listo, contraseña cambiada.') }}>
      <h1 className="title">Nueva contraseña</h1>
      <input className="input" type="password" minLength={8} required value={p} onChange={(e) => setP(e.target.value)} />
      <button className="btn">Guardar</button>{msg && <p className="toast">{msg}</p>}
    </form>
  )
}
