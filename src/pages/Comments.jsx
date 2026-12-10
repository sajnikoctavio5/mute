import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, useAuth, errMsg } from '../lib.jsx'

const ago = (d) => { const s = (Date.now() - new Date(d)) / 1000; return s < 60 ? 'recién' : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h` : `${Math.floor(s / 86400)} d` }

export function Comments({ trackId }) {
  const { user, requireAccount } = useAuth()
  const [list, setList] = useState([])
  const [body, setBody] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [msg, setMsg] = useState('')
  const [fb, setFb] = useState({ fb_mix: null, fb_melody: null, fb_drums: null })
  const [showFb, setShowFb] = useState(false)
  const load = () => supabase.from('comments').select('id,body,parent_id,created_at,user_id,fb_mix,fb_melody,fb_drums,profiles!comments_user_id_fkey(username)').eq('track_id', trackId).order('created_at').then(({ data }) => setList(data || []))
  useEffect(() => { load() }, [trackId])
  const send = async (e) => {
    e.preventDefault()
    if (!requireAccount('Para comentar necesitás una cuenta', `/tema/${trackId}`)) return
    const { error } = await supabase.from('comments').insert({ track_id: trackId, user_id: user.id, body: body.trim(), parent_id: replyTo?.id || null, ...(replyTo ? {} : fb) })
    if (error) setMsg(errMsg(error)); else { setBody(''); setReplyTo(null); setMsg(''); setFb({ fb_mix: null, fb_melody: null, fb_drums: null }); setShowFb(false); load() }
  }
  const remove = async (c) => { if (confirm('¿Borrar comentario?')) { await supabase.from('comments').delete().eq('id', c.id); load() } }
  const report = async (c) => {
    if (!requireAccount('Para denunciar necesitás una cuenta', `/tema/${trackId}`)) return
    const reason = prompt('¿Por qué denunciás este comentario?')
    if (reason) { await supabase.from('reports').insert({ reporter_id: user.id, target_type: 'comment', target_id: c.id, reason }); setMsg('Recibimos tu denuncia.') }
  }
  const roots = list.filter((c) => !c.parent_id)
  const Item = ({ c, reply }) => (
    <div className={'comment' + (reply ? ' reply' : '')}>
      <div className="comment-head"><Link to={`/u/${c.profiles?.username}`} className="bold small">@{c.profiles?.username}</Link><span className="mono muted small">{ago(c.created_at)}</span></div>
      {(c.fb_mix || c.fb_melody || c.fb_drums) && <div className="fb-tags">{[['Mezcla', c.fb_mix], ['Melodía', c.fb_melody], ['Drums', c.fb_drums]].filter(([, v]) => v).map(([k, v]) => <em key={k} className="tag mono">{k} {v}/5</em>)}</div>}
      <p>{c.body}</p>
      <div className="c-actions">
        {!reply && <button className="dots" onClick={() => setReplyTo(c)}>Responder</button>}
        {user?.id === c.user_id ? <button className="dots" onClick={() => remove(c)}>Borrar</button> : <button className="dots" onClick={() => report(c)}>Denunciar</button>}
      </div>
    </div>
  )
  return (
    <section>
      <h3>Comentarios <span className="mono">{list.length}</span></h3>
      {roots.length === 0 && <p className="muted small">Todavía nadie comentó. Tirá el primer feedback.</p>}
      {roots.map((c) => <div key={c.id}><Item c={c} />{list.filter((r) => r.parent_id === c.id).map((r) => <Item key={r.id} c={r} reply />)}</div>)}
      <form className="form" style={{ marginTop: 12 }} onSubmit={send}>
        {replyTo && <span className="muted small">Respondiendo a @{replyTo.profiles?.username} · <button type="button" className="dots" onClick={() => setReplyTo(null)}>cancelar</button></span>}
        <textarea className="input" rows={2} maxLength={500} required value={body} onChange={(e) => setBody(e.target.value)} placeholder="Qué te pareció la mezcla, los drums, la melodía…" onFocus={() => requireAccount('Para comentar necesitás una cuenta', `/tema/${trackId}`)} />
        {!replyTo && (showFb
          ? <div className="fb-grid">{[['fb_mix', 'Mezcla'], ['fb_melody', 'Melodía'], ['fb_drums', 'Drums']].map(([k, l]) => (
              <div key={k} className="fb-row"><span className="label">{l}</span><div className="fb-dots">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-label={`${l} ${n} de 5`} className={'fb-dot' + (fb[k] >= n ? ' on' : '')} onClick={() => setFb({ ...fb, [k]: fb[k] === n ? null : n })}>{n}</button>)}</div></div>
            ))}</div>
          : <button type="button" className="dots" style={{ alignSelf: 'flex-start' }} onClick={() => setShowFb(true)}>+ Puntuar mezcla, melodía y drums</button>)}
        <button className="btn btn2">Comentar</button>
        {msg && <p className="toast">{msg}</p>}
      </form>
    </section>
  )
}
