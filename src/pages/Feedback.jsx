import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase, useAuth } from '../lib.jsx'
import { Header } from '../ui.jsx'

export function Feedback() {
  const { user } = useAuth()
  const loc = useLocation()
  const [kind, setKind] = useState('bug')
  const [body, setBody] = useState('')
  const [sent, setSent] = useState(false)
  const [msg, setMsg] = useState('')
  const send = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('feedback').insert({ user_id: user?.id || null, kind, body: body.trim(), page: loc.state?.from || document.referrer || null, device: navigator.userAgent.slice(0, 200) })
    if (error) setMsg('No se pudo mandar: ' + error.message); else setSent(true)
  }
  if (sent) return <><Header title="¡Gracias!" /><p className="muted">Lo leemos todo. Si es un bug, lo arreglamos lo antes posible.</p></>
  return (
    <form className="form" onSubmit={send}>
      <Header title="Beta" />
      <p className="muted">MUTE está en beta. Si algo anda mal o se te ocurre una idea, contanos.</p>
      <div className="row3">{[['bug', 'Algo anda mal'], ['idea', 'Tengo una idea'], ['otro', 'Otro']].map(([k, v]) => <button type="button" key={k} className={'chip big' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{v}</button>)}</div>
      <textarea className="input" rows={6} maxLength={2000} required value={body} onChange={(e) => setBody(e.target.value)} placeholder={kind === 'bug' ? 'Qué estabas haciendo, qué pasó y qué esperabas que pase.' : 'Contanos…'} />
      <button className="btn">Mandar</button>
      {msg && <p className="toast">{msg}</p>}
    </form>
  )
}
