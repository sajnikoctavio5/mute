import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, useAuth } from '../lib.jsx'
import { Header } from '../ui.jsx'
import { Empty } from './Feed.jsx'

const LABEL = { track: 'Tema', post: 'Posteo', profile: 'Perfil' }

export function Admin() {
  const { isAdmin, ready } = useAuth()
  const [items, setItems] = useState(null)
  const [msg, setMsg] = useState('')
  const [fb, setFb] = useState([])
  const load = async () => {
    const { data } = await supabase.from('reports').select('id,target_type,target_id,reason,created_at,profiles(username)').order('created_at', { ascending: false }).limit(100)
    const rows = data || []
    const ids = (t) => rows.filter((r) => r.target_type === t).map((r) => r.target_id)
    const [tr, po, pr] = await Promise.all([
      ids('track').length ? supabase.from('tracks').select('id,title,audio_path,cover_path').in('id', ids('track')) : { data: [] },
      ids('post').length ? supabase.from('posts').select('id,body').in('id', ids('post')) : { data: [] },
      ids('profile').length ? supabase.from('profiles').select('id,username').in('id', ids('profile')) : { data: [] },
    ])
    const map = {}; for (const x of [...(tr.data || []), ...(po.data || []), ...(pr.data || [])]) map[x.id] = x
    setItems(rows.map((r) => ({ ...r, target: map[r.target_id] })))
  }
  useEffect(() => { if (isAdmin) { load(); supabase.from('feedback').select('id,kind,body,page,created_at').order('created_at', { ascending: false }).limit(100).then(({ data }) => setFb(data || [])) } }, [isAdmin])
  if (!ready) return <Empty>Cargando…</Empty>
  if (!isAdmin) return <Empty>No tenés acceso a esta sección.</Empty>
  const dismiss = async (r) => { await supabase.from('reports').delete().eq('id', r.id); load() }
  const removeContent = async (r) => {
    if (!confirm('¿Borrar este contenido para siempre?')) return
    if (r.target_type === 'track' && r.target) {
      await supabase.storage.from('audio').remove([r.target.audio_path]); if (r.target.cover_path) await supabase.storage.from('covers').remove([r.target.cover_path])
      await supabase.from('tracks').delete().eq('id', r.target_id)
    } else if (r.target_type === 'post') await supabase.from('posts').delete().eq('id', r.target_id)
    await supabase.from('reports').delete().eq('target_id', r.target_id)
    setMsg('Contenido borrado.'); load()
  }
  const href = (r) => r.target_type === 'track' ? `/tema/${r.target_id}` : r.target_type === 'profile' && r.target ? `/u/${r.target.username}` : null
  const title = (r) => !r.target ? '(ya no existe)' : r.target.title || r.target.username || r.target.body?.slice(0, 80)
  return (
    <>
      <Header title="Denuncias" right={<span className="mono muted">{items ? items.length : '··'}</span>} />
      {msg && <p className="toast">{msg}</p>}
      {!items ? <Empty>Cargando…</Empty> : items.length === 0 ? <Empty>No hay denuncias. Todo tranqui.</Empty> : items.map((r) => (
        <div key={r.id} className="post">
          <div className="post-head"><em className="tag">{LABEL[r.target_type]}</em><span className="mono muted small">{new Date(r.created_at).toLocaleDateString('es-AR')}</span></div>
          <p>{href(r) ? <Link to={href(r)} className="bold">{title(r)}</Link> : <strong>{title(r)}</strong>}</p>
          <p className="muted small">“{r.reason}” · denunció @{r.profiles?.username}</p>
          <div className="row2" style={{ marginTop: 10 }}>
            <button className="btn btn2" onClick={() => dismiss(r)}>Descartar</button>
            {r.target_type !== 'profile' && r.target ? <button className="btn" onClick={() => removeContent(r)}>Borrar contenido</button> : <span />}
          </div>
        </div>
      ))}
      <h3>Feedback de la beta <span className="mono">{fb.length}</span></h3>
      {fb.map((f) => <div key={f.id} className="post"><div className="post-head"><em className="tag">{f.kind}</em><span className="mono muted small">{new Date(f.created_at).toLocaleDateString('es-AR')}</span></div><p>{f.body}</p>{f.page && <p className="muted small">{f.page}</p>}<button className="dots" onClick={async () => { await supabase.from('feedback').delete().eq('id', f.id); setFb(fb.filter((x) => x.id !== f.id)) }}>Archivar</button></div>)}
    </>
  )
}
