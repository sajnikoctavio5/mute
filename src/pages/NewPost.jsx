import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header } from '../ui.jsx'

import { Empty } from './Feed.jsx'

export function NewPost() {
  const { user, profile, ready, requireAccount } = useAuth()
  const nav = useNavigate()
  const [body, setBody] = useState(''); const [msg, setMsg] = useState('')
  useEffect(() => { if (ready && !(user && profile)) { requireAccount('Para publicar necesitás una cuenta', '/postear'); nav('/') } }, [ready])
  const send = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('posts').insert({ user_id: user.id, body: body.trim() })
    if (error) setMsg('No se pudo publicar.'); else nav('/')
  }
  return (
    <form className="form" onSubmit={send}>
      <Header title="Postear" />
      <p className="muted">Pedí lo que necesites: un cantante, un beat de drill, una cadena de voz, feedback…</p>
      <textarea className="input" rows={6} maxLength={500} required value={body} onChange={(e) => setBody(e.target.value)} placeholder="Busco cantante de RnB para un tema a 90 BPM, zona oeste." />
      <span className="muted small right">{body.length}/500</span>
      <button className="btn">Publicar</button>{msg && <p className="toast">{msg}</p>}
    </form>
  )
}
