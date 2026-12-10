import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, useAuth, useTagOptions, POST_KINDS, errMsg } from '../lib.jsx'
import { Header, TagPicker } from '../ui.jsx'

export function NewPost() {
  const { user, profile, ready, requireAccount } = useAuth()
  const nav = useNavigate()
  const tags = useTagOptions()
  const [f, setF] = useState({ kind: 'cantante', style: '', track_id: '', body: '' })
  const [mine, setMine] = useState([])
  const [msg, setMsg] = useState('')
  useEffect(() => { if (ready && !(user && profile)) { requireAccount('Para publicar necesitás una cuenta', '/postear'); nav('/') } }, [ready])
  useEffect(() => { if (user) supabase.from('tracks').select('id,title').eq('user_id', user.id).order('created_at', { ascending: false }).then(({ data }) => setMine(data || [])) }, [user])
  const send = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('posts').insert({ user_id: user.id, body: f.body.trim(), kind: f.kind, style: f.style || null, track_id: f.track_id || null })
    if (error) setMsg(errMsg(error)); else nav('/tablon')
  }
  return (
    <form className="form" onSubmit={send}>
      <Header title="Postear" />
      <span className="label">¿Qué buscás?</span>
      <div className="chips wrap">{Object.entries(POST_KINDS).map(([k, v]) => <button type="button" key={k} className={'chip' + (f.kind === k ? ' on' : '')} onClick={() => setF({ ...f, kind: k })}>{v}</button>)}</div>
      <span className="label">Estilo (opcional)</span>
      <TagPicker options={tags.styles} value={f.style} allowEmpty onChange={(v) => setF({ ...f, style: v })} placeholder="Tu género" />
      <label>Contá qué necesitás<textarea className="input" rows={5} maxLength={500} required value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Busco cantante de RnB para un tema a 90 BPM, zona oeste." /></label>
      <span className="muted small right">{f.body.length}/500</span>
      {mine.length > 0 && <label>Adjuntar un beat tuyo (opcional)<select className="input" value={f.track_id} onChange={(e) => setF({ ...f, track_id: e.target.value })}><option value="">Ninguno</option>{mine.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
      <button className="btn">Publicar</button>{msg && <p className="toast">{msg}</p>}
    </form>
  )
}
