import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, POST_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header, Logo, Wave, Icon, Bell } from '../ui.jsx'

export function Empty({ children }) { return <p className="muted center pad">{children}</p> }

export function Feed() {
  const { session, profile } = useAuth()
  const [style, setStyle] = useState('Todo')
  const [items, setItems] = useState(null)
  const [top, setTop] = useState([])
  useEffect(() => {
    const since = new Date(Date.now() - 7 * 864e5).toISOString()
    supabase.from('tracks').select(TRACK_SELECT).gte('created_at', since).order('likes_count', { ascending: false }).order('plays', { ascending: false }).limit(5).then(({ data }) => setTop((data || []).filter((t) => t.likes_count > 0 || t.plays > 0)))
  }, [])
  useEffect(() => {
    let q = supabase.from('tracks').select(TRACK_SELECT).order('created_at', { ascending: false }).limit(30)
    if (style !== 'Todo') q = q.eq('style', style)
    const p = style === 'Todo'
      ? supabase.from('posts').select(POST_SELECT).eq('closed', false).order('created_at', { ascending: false }).limit(15)
      : Promise.resolve({ data: [] })
    Promise.all([q, p]).then(([t, ps]) => {
      const all = [...(t.data || []).map((x) => ({ ...x, kind: 'track' })), ...(ps.data || []).map((x) => ({ ...x, kind: 'post' }))]
      all.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      setItems(all)
    })
  }, [style])
  const hero = items?.filter((x) => x.kind === 'track').sort((a, b) => b.plays - a.plays)[0]
  return (
    <>
      <Header title={<Logo />} right={session && profile ? <Bell /> : <Link className="chip" to="/entrar">Entrar</Link>} />
      <div className="chips">{['Todo', ...STYLES.slice(0, 8)].map((s) => <button key={s} className={'chip' + (s === style ? ' on' : '')} onClick={() => setStyle(s)}>{s}</button>)}</div>
      {hero && style === 'Todo' && <Hero t={hero} />}
      {style === 'Todo' && top.length >= 3 && <>
        <h3 className="sec"><span>Ranking de la semana</span><span className="mono muted">♥ + plays</span></h3>
        <ol className="rank">{top.map((t, i) => <li key={t.id}><span className="rank-n">{i + 1}</span><TrackCard t={t} queue={top} /></li>)}</ol>
      </>}
      <Link to="/tablon" className="board-link"><span><b>Tablón</b><span className="muted small"> · cantantes, beats y colabs que se buscan</span></span><span className="acc">→</span></Link>
      <h3 className="sec"><span>Nuevo en el under</span><span className="mono muted">{items ? items.length : '··'}</span></h3>
      {!items ? <Empty>Cargando…</Empty> : items.length === 0 ? <Empty>{typeof navigator !== 'undefined' && !navigator.onLine ? <>Estás sin conexión. <Link to="/guardados" className="acc">Escuchá tus guardados</Link></> : 'Todavía no hay nada acá. ¡Subí el primer beat!'}</Empty> :
        items.map((x) => x.kind === 'track' ? <TrackCard key={'t' + x.id} t={x} queue={items.filter((y) => y.kind === 'track')} /> : <PostCard key={'p' + x.id} p={x} />)}
      <Link to="/beta" className="muted small center" style={{ padding: '16px 0' }}>MUTE está en beta · <span className="acc">contanos qué mejorar</span></Link>
    </>
  )
}

function Hero({ t }) {
  const { play, track, playing, progress } = usePlayer()
  const on = track?.id === t.id
  const pct = on && progress.d ? (progress.t / progress.d) * 100 : 0
  return (
    <div className="hero">
      <div className="hero-top"><span className="kicker">● Lo más escuchado</span><span className="mono muted small">{t.plays} plays</span></div>
      <div className="hero-row">
        <Cover path={t.cover_path} size={84} radius={6} />
        <div className="card-info"><strong className="hero-title">{t.title}</strong><span className="muted small">@{t.profiles?.username}{t.bpm ? ` · ${t.bpm} BPM` : ''}</span></div>
      </div>
      <div className="hero-row"><button className={'play' + (on && playing ? ' live' : '')} onClick={() => play(t, top.length ? top : [t])} aria-label="Escuchar">{on && playing ? Icon.pause : Icon.play}</button><Wave pct={pct} seed={t.title.length} /></div>
    </div>
  )
}
