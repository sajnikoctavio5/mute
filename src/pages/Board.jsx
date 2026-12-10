import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, POST_KINDS, POST_SELECT } from '../lib.jsx'
import { Header, PostCard } from '../ui.jsx'
import { Empty } from './Feed.jsx'

export function Board() {
  const [kind, setKind] = useState('')
  const [open, setOpen] = useState(true)
  const [items, setItems] = useState(null)
  const load = () => {
    let q = supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(50)
    if (kind) q = q.eq('kind', kind)
    if (open) q = q.eq('closed', false)
    q.then(({ data }) => setItems(data || []))
  }
  useEffect(load, [kind, open])
  return (
    <>
      <Header title="Tablón" right={<Link className="chip" to="/postear">+ Postear</Link>} />
      <div className="chips"><button className={'chip' + (!kind ? ' on' : '')} onClick={() => setKind('')}>Todo</button>{Object.entries(POST_KINDS).map(([k, v]) => <button key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{v}</button>)}</div>
      <label className="muted small" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /> Solo abiertos</label>
      {!items ? <Empty>Cargando…</Empty> : items.length === 0 ? <Empty>No hay posteos acá todavía.</Empty> : items.map((p) => <PostCard key={p.id} p={p} onChange={load} />)}
    </>
  )
}
