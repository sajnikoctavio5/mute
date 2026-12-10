import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PROFILE_COLS, useTitle, supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header, ShareButton } from '../ui.jsx'

import { Empty } from './Feed.jsx'

export function ProfilePage() {
  const { username } = useParams()
  const { user, requireAccount, isAdmin } = useAuth()
  const [p, setP] = useState(null)
  const [tracks, setTracks] = useState([])
  const [showContact, setShowContact] = useState(false)
  useTitle(p ? `${p.display_name} (@${p.username})` : null)
  const [counts, setCounts] = useState({ followers: 0, following: 0 })
  const [following, setFollowing] = useState(false)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    supabase.from('profiles').select(PROFILE_COLS).eq('username', username).maybeSingle().then(async ({ data }) => {
      setP(data || false)
      if (data) {
        const [a, b] = await Promise.all([
          supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('followee_id', data.id),
          supabase.from('follows').select('followee_id', { count: 'exact', head: true }).eq('follower_id', data.id),
        ]); setCounts({ followers: a.count || 0, following: b.count || 0 })
      }
      if (data) { const { data: t } = await supabase.from('tracks').select(TRACK_SELECT).eq('user_id', data.id).order('created_at', { ascending: false }); setTracks(t || []) }
    })
  }, [username])
  useEffect(() => { if (user && p) supabase.from('follows').select('followee_id').eq('follower_id', user.id).eq('followee_id', p.id).maybeSingle().then(({ data }) => setFollowing(!!data)) }, [user, p])
  useEffect(() => { if (user && p && user.id !== p.id) supabase.from('blocks').select('blocked_id').eq('blocker_id', user.id).eq('blocked_id', p.id).maybeSingle().then(({ data }) => setBlocked(!!data)) }, [user, p])
  const toggleBlock = async () => {
    if (!requireAccount('Para bloquear necesitás una cuenta', `/u/${username}`)) return
    if (blocked) { await supabase.from('blocks').delete().eq('blocker_id', user.id).eq('blocked_id', p.id); setBlocked(false) }
    else if (confirm(`¿Bloquear a @${p.username}? No va a poder comentar tus temas ni responder tus posteos.`)) { await supabase.from('blocks').insert({ blocker_id: user.id, blocked_id: p.id }); setBlocked(true) }
  }
  const follow = async () => {
    if (!requireAccount('Para seguir necesitás una cuenta', `/u/${username}`)) return
    const was = following; setFollowing(!was); setCounts({ ...counts, followers: counts.followers + (was ? -1 : 1) })
    if (was) await supabase.from('follows').delete().eq('follower_id', user.id).eq('followee_id', p.id)
    else await supabase.from('follows').insert({ follower_id: user.id, followee_id: p.id })
  }
  if (p === null) return <Empty>Cargando…</Empty>
  if (p === false) return <Empty>Este perfil no existe.</Empty>
  const me = user?.id === p.id
  const wa = p.whatsapp?.replace(/\D/g, '')
  return (
    <>
      <div className="prof-head">
        <div className="avatar">{p.avatar_url ? <img src={p.avatar_url} alt="" /> : p.display_name[0]}</div>
        <div><h1 className="title">{p.display_name}</h1><span className="muted">@{p.username} · {p.role}</span></div>
      </div>
      <div className="counts muted small"><span><b>{counts.followers}</b> seguidores</span><span><b>{counts.following}</b> seguidos</span><span><b>{tracks.length}</b> temas</span></div>
      {p.bio && <p>{p.bio}</p>}
      <div className="meta">{p.styles.map((s) => <em key={s} className="tag">{s}</em>)}</div>
      {me
        ? <div className="row2"><Link className="btn" to="/perfil/completar">Editar perfil</Link><button className="btn btn2" onClick={() => supabase.auth.signOut().then(() => (window.location.href = '/'))}>Salir</button></div>
        : <div className="row2"><button className={'btn' + (following ? ' btn2' : '')} onClick={follow}>{following ? 'Siguiendo' : 'Seguir'}</button><button className="btn btn2" onClick={() => { if (requireAccount('Para contactar necesitás una cuenta', `/u/${username}`)) setShowContact(true) }}>Contactar</button></div>}
      {p && <ShareButton title={p.display_name} text={`Mirá el perfil de @${p.username} en MUTE`} path={`/u/${p.username}`} />}
      {me && <Link className="btn btn2" to="/guardados">Guardados sin conexión</Link>}
      {me && isAdmin && <Link className="btn btn2" to="/admin">Panel de denuncias</Link>}
      {showContact && (
        <div className="contact">
          {p.instagram && <a className="chip" href={`https://instagram.com/${p.instagram.replace('@', '')}`} target="_blank" rel="noreferrer">Instagram</a>}
          {wa && <a className="chip" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">WhatsApp</a>}
          {p.spotify && <a className="chip" href={p.spotify} target="_blank" rel="noreferrer">Spotify</a>}
          {!p.instagram && !wa && !p.spotify && <span className="muted">Este usuario todavía no cargó contactos.</span>}
        </div>
      )}
      {!me && <button className="link" style={{ alignSelf: 'flex-start', padding: '4px 0' }} onClick={async () => { if (!requireAccount('Para denunciar necesitás una cuenta', `/u/${username}`)) return; const reason = prompt('¿Por qué denunciás este perfil?'); if (reason) { await supabase.from('reports').insert({ reporter_id: user.id, target_type: 'profile', target_id: p.id, reason }); alert('Recibimos tu denuncia.') } }}>Denunciar perfil</button>}
      {!me && user && <button className="link" style={{ alignSelf: 'flex-start', padding: '4px 0' }} onClick={toggleBlock}>{blocked ? 'Desbloquear' : 'Bloquear'}</button>}
      <h3>Temas</h3>
      {tracks.length ? tracks.map((t) => <TrackCard key={t.id} t={t} queue={tracks} />) : <Empty>Todavía no subió temas.</Empty>}
    </>
  )
}
