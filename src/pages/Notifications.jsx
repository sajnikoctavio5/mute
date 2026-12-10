import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase, useAuth } from '../lib.jsx'
import { Header } from '../ui.jsx'
import { Empty } from './Feed.jsx'

const TXT = { like: 'le dio ♥ a', comment: 'comentó', reply: 'te respondió en', follow: 'empezó a seguirte', rating: 'calificó', post_reply: 'respondió tu posteo del tablón' }
const ago = (d) => { const s = (Date.now() - new Date(d)) / 1000; return s < 3600 ? `${Math.max(1, Math.floor(s / 60))} min` : s < 86400 ? `${Math.floor(s / 3600)} h` : `${Math.floor(s / 86400)} d` }

export function Notifications() {
  const { user, ready } = useAuth()
  const nav = useNavigate()
  const [items, setItems] = useState(null)
  useEffect(() => { if (ready && !user) nav('/entrar') }, [ready, user])
  useEffect(() => {
    if (!user) return
    supabase.from('notifications').select('id,type,stars,read,created_at,track_id,actor:profiles!notifications_actor_id_fkey(username,display_name,avatar_url),track:tracks!notifications_track_id_fkey(title)')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => {
        setItems(data || [])
        if (data?.some((x) => !x.read)) supabase.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false)
      })
  }, [user])
  return (
    <>
      <Header title="Actividad" />
      {!items ? <Empty>Cargando…</Empty> : items.length === 0 ? <Empty>Todavía no hay movimiento. Subí un beat y compartilo.</Empty> : items.map((n) => (
        <Link key={n.id} to={n.track_id ? `/tema/${n.track_id}` : n.type === 'post_reply' ? '/tablon' : `/u/${n.actor?.username}`} className={'notif' + (n.read ? '' : ' unread')}>
          <div className="avatar sm">{n.actor?.avatar_url ? <img src={n.actor.avatar_url} alt="" /> : (n.actor?.display_name || '?')[0]}</div>
          <p><b>@{n.actor?.username}</b> {TXT[n.type]}{n.track ? <> <b>{n.track.title}</b></> : ''}{n.type === 'rating' ? <span className="mono acc"> {n.stars}★</span> : ''}</p>
          <span className="mono muted small">{ago(n.created_at)}</span>
        </Link>
      ))}
    </>
  )
}
