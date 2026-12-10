import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useState, useRef, useEffect } from 'react'
import { supabase, useAuth, usePlayer, publicUrl, stats, fmt, nice, POST_KINDS, errMsg, share } from './lib.jsx'

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
export const Icon = {
  play: <svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg>,
  pause: <svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor" /></svg>,
  home: <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M4 10.5 12 4l8 6.5V20h-5v-6h-6v6H4z" /></svg>,
  search: <svg viewBox="0 0 24 24" width="22" height="22" {...P}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>,
  plus: <svg viewBox="0 0 24 24" width="24" height="24" {...P} strokeWidth="2.4"><path d="M12 5v14M5 12h14" /></svg>,
  post: <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M4 5h16v11H9l-5 4z" /></svg>,
  bell: <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></svg>,
  share: <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" /></svg>,
  user: <svg viewBox="0 0 24 24" width="22" height="22" {...P}><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3" /></svg>,
}

export function Wave({ n = 36, pct = 0, seed = 7 }) {
  const bars = Array.from({ length: n }, (_, i) => 25 + Math.abs(Math.sin(i * 0.9 + seed) * 55 + Math.sin(i * 0.31 + seed * 2) * 20))
  return <div className="wave" aria-hidden="true">{bars.map((h, i) => <i key={i} className={i / n < pct / 100 ? 'on' : ''} style={{ height: Math.min(h, 100) + '%' }} />)}</div>
}

export function Logo() {
  return <span className="logo">MUTE<i /></span>
}

export function Cover({ path, size = 60, radius = 12 }) {
  const url = publicUrl('covers', path)
  return url
    ? <img className="cover" src={url} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: radius }} loading="lazy" />
    : <div className="cover cover-empty" style={{ width: size, height: size, borderRadius: radius }} />
}

export function TrackCard({ t, queue }) {
  const { play, track, playing } = usePlayer()
  const on = track?.id === t.id && playing
  const s = stats(t)
  return (
    <div className="card">
      <Link to={`/tema/${t.id}`} className="card-main">
        <Cover path={t.cover_path} size={56} radius={6} />
        <div className="card-info">
          <strong className="ellipsis">{t.title}</strong>
          <span className="muted ellipsis small">@{t.profiles?.username}</span>
          <span className="meta">{t.style && <em className="tag">{t.style}</em>}{t.bpm && <em className="tag mono">{t.bpm} BPM</em>}<span className="mono muted">★ {s.count ? s.avg.toFixed(1) : '–'} · ♥ {t.likes_count || 0} · ▶ {t.plays}</span></span>
        </div>
      </Link>
      <button className={'play' + (on ? ' live' : '')} aria-label={on ? 'Pausar' : 'Reproducir'} onClick={() => play(t, queue)}>{on ? Icon.pause : Icon.play}</button>
    </div>
  )
}

export function PostCard({ p, onChange }) {
  const { user, requireAccount } = useAuth()
  const [done, setDone] = useState(false)
  const [closed, setClosed] = useState(p.closed)
  const [open, setOpen] = useState(false)
  const mine = user?.id === p.user_id
  const report = async () => {
    if (!requireAccount('Para denunciar necesitás una cuenta', '/')) return
    const reason = prompt('¿Por qué denunciás este post?')
    if (reason) { await supabase.from('reports').insert({ reporter_id: user.id, target_type: 'post', target_id: p.id, reason }); setDone(true) }
  }
  const toggleClosed = async () => { const { error } = await supabase.from('posts').update({ closed: !closed }).eq('id', p.id); if (!error) setClosed(!closed) }
  const remove = async () => { if (confirm('¿Borrar este posteo?')) { await supabase.from('posts').delete().eq('id', p.id); onChange?.() } }
  return (
    <div className={'post' + (closed ? ' closed' : '')}>
      <div className="post-head">
        <span className="meta">{p.kind && p.kind !== 'otro' && <em className="tag acc-tag">{POST_KINDS[p.kind]}</em>}{p.style && <em className="tag">{p.style}</em>}{closed && <em className="tag">Resuelto</em>}</span>
        {mine ? <span className="meta"><button className="dots" onClick={toggleClosed}>{closed ? 'Reabrir' : 'Marcar resuelto'}</button><button className="dots" onClick={remove}>Borrar</button></span>
          : done ? <span className="muted small">Denunciado</span> : <button className="dots" onClick={report} aria-label="Denunciar post">Denunciar</button>}
      </div>
      <p>{p.body}</p>
      {p.tracks && <Link to={`/tema/${p.tracks.id}`} className="post-track">▶ {p.tracks.title}</Link>}
      <div className="post-foot"><Link to={`/u/${p.profiles?.username}`} className="muted small">@{p.profiles?.username}</Link><button className="dots acc" onClick={() => setOpen(!open)}>{open ? 'Cerrar' : mine ? 'Ver respuestas' : closed ? 'Ver respuestas' : 'Responder / postularme'}</button></div>
      {open && <PostReplies post={p} closed={closed} />}
    </div>
  )
}

export function useScrub(onSeek) {
  const [drag, setDrag] = useState(null)
  const ref = useRef(null)
  const on = useRef(false)
  const pctAt = (x) => { const r = ref.current.getBoundingClientRect(); return Math.min(1, Math.max(0, (x - r.left) / r.width)) }
  const handlers = {
    ref,
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); on.current = true; setDrag(pctAt(e.clientX)) },
    onPointerMove: (e) => { if (on.current) setDrag(pctAt(e.clientX)) },
    onPointerUp: (e) => { if (on.current) { on.current = false; onSeek(pctAt(e.clientX)); setDrag(null) } },
    onPointerCancel: () => { on.current = false; setDrag(null) },
    onKeyDown: (e) => { if (e.key === 'ArrowRight') onSeek(null, 5); if (e.key === 'ArrowLeft') onSeek(null, -5) },
  }
  return { drag, handlers }
}

export function MiniPlayer() {
  const { track, playing, play, progress, seek, skip, next } = usePlayer()
  const { drag, handlers } = useScrub((p, delta) => (delta ? skip(delta) : seek(p)))
  if (!track) return null
  const d = progress.d || 0
  const pct = drag !== null ? drag : d ? progress.t / d : 0
  return (
    <div className="mini">
      <div className="mini-row">
        <Link to={`/tema/${track.id}`} className="mini-main">
          <Cover path={track.cover_path} size={42} radius={5} />
          <div className="card-info"><strong className="ellipsis">{track.title}</strong><span className="muted small ellipsis">@{track.profiles?.username}</span></div>
        </Link>
        <button className="mini-btn" onClick={() => play(track)} aria-label="Play/pausa">{playing ? Icon.pause : Icon.play}</button>
        <button className="mini-next" onClick={next} aria-label="Siguiente tema"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 5v14l10-7zM17 5h2.5v14H17z" fill="currentColor" /></svg></button>
      </div>
      <div className="scrub-row">
        <span className="mono time">{fmt(pct * d)}</span>
        <div className={'scrub' + (drag !== null ? ' active' : '')} role="slider" tabIndex={0} aria-label="Adelantar o atrasar" aria-valuemin={0} aria-valuemax={Math.round(d)} aria-valuenow={Math.round(pct * d)} {...handlers}>
          <div className="scrub-track"><div className="scrub-fill" style={{ width: pct * 100 + '%' }} /></div>
          <div className="scrub-thumb" style={{ left: pct * 100 + '%' }} />
        </div>
        <span className="mono time muted">{fmt(d)}</span>
      </div>
    </div>
  )
}

export function BottomNav() {
  const { requireAccount, profile } = useAuth()
  const nav = useNavigate()
  const subir = (e) => { e.preventDefault(); if (requireAccount('Para subir tu beat necesitás una cuenta', '/subir')) nav('/subir') }
  const perfil = (e) => { e.preventDefault(); if (requireAccount('Para tener tu perfil necesitás una cuenta', '/')) nav(`/u/${profile.username}`) }
  return (
    <nav className="bottom-nav">
      <NavLink to="/" end>{Icon.home}<span>Inicio</span></NavLink>
      <NavLink to="/buscar">{Icon.search}<span>Buscar</span></NavLink>
      <a href="/subir" className="nav-plus" onClick={subir} aria-label="Subir">{Icon.plus}</a>
      <NavLink to="/postear" onClick={(e) => { if (!requireAccount('Para publicar necesitás una cuenta', '/postear')) e.preventDefault() }}>{Icon.post}<span>Postear</span></NavLink>
      <a href="/perfil" onClick={perfil}>{Icon.user}<span>Perfil</span></a>
    </nav>
  )
}

export function AccountSheet() {
  const { gate, setGate } = useAuth()
  const nav = useNavigate()
  if (!gate) return null
  return (
    <div className="sheet-bg" onClick={() => setGate(null)}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="grab" />
        <h2>{gate}</h2>
        <p className="muted">Es gratis y tarda un minuto. Después volvés a lo que estabas haciendo.</p>
        <button className="btn" onClick={() => { setGate(null); nav('/entrar?modo=registro') }}>Crear cuenta</button>
        <button className="btn btn2" onClick={() => { setGate(null); nav('/entrar') }}>Ya tengo cuenta</button>
        <button className="link" onClick={() => setGate(null)}>Ahora no</button>
      </div>
    </div>
  )
}

export function Header({ title, right }) {
  return <header className="header"><h1>{title}</h1>{right}</header>
}

export function TagPicker({ options, value, onChange, allowEmpty, placeholder }) {
  const [adding, setAdding] = useState(false)
  const [txt, setTxt] = useState('')
  const opts = value && !options.some((o) => o.toLowerCase() === value.toLowerCase()) ? [...options, value] : options
  const add = () => { const v = nice(txt); if (v) onChange(v); setTxt(''); setAdding(false) }
  return (
    <div className="chips wrap">
      {opts.map((o) => <button type="button" key={o} className={'chip' + (value === o ? ' on' : '')} onClick={() => onChange(allowEmpty && value === o ? '' : o)}>{o}</button>)}
      {adding
        ? <span className="tag-add"><input className="input" autoFocus maxLength={30} value={txt} placeholder={placeholder} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} /><button type="button" className="chip on" onClick={add}>OK</button></span>
        : <button type="button" className="chip add" onClick={() => setAdding(true)}>+ Otro</button>}
    </div>
  )
}

const BOX = 240
export function AvatarCrop({ file, onCancel, onDone }) {
  const [img, setImg] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const drag = useRef(null)
  useEffect(() => {
    const url = URL.createObjectURL(file); const i = new Image()
    i.onload = () => setImg(i); i.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  if (!img) return <p className="muted center">Cargando foto…</p>
  const base = BOX / Math.min(img.naturalWidth, img.naturalHeight)
  const sc = base * zoom, w = img.naturalWidth * sc, h = img.naturalHeight * sc
  const clamp = (p) => ({ x: Math.min((w - BOX) / 2, Math.max(-(w - BOX) / 2, p.x)), y: Math.min((h - BOX) / 2, Math.max(-(h - BOX) / 2, p.y)) })
  const p = clamp(pos)
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y } }
  const move = (e) => { const d = drag.current; if (d) setPos(clamp({ x: d.ox + e.clientX - d.sx, y: d.oy + e.clientY - d.sy })) }
  const up = () => { drag.current = null }
  const done = () => {
    const OUT = 512, k = OUT / BOX, c = document.createElement('canvas'); c.width = c.height = OUT
    const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (OUT - w * k) / 2 + p.x * k, (OUT - h * k) / 2 + p.y * k, w * k, h * k)
    c.toBlob((b) => onDone(b, c.toDataURL('image/jpeg', 0.6)), 'image/jpeg', 0.88)
  }
  return (
    <div className="crop">
      <span className="label">Encuadrá tu foto</span>
      <div className="crop-box" style={{ width: BOX, height: BOX }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <img src={img.src} alt="" draggable={false} style={{ width: w, height: h, transform: `translate(calc(-50% + ${p.x}px), calc(-50% + ${p.y}px))` }} />
      </div>
      <input type="range" className="zoom" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom" />
      <span className="muted small center">Arrastrá para mover · deslizá para hacer zoom</span>
      <div className="row2"><button type="button" className="btn btn2" onClick={onCancel}>Cancelar</button><button type="button" className="btn" onClick={done}>Usar foto</button></div>
    </div>
  )
}

export function CoverZoom({ path, onClose }) {
  const url = publicUrl('covers', path)
  return <div className="lightbox" onClick={onClose} role="dialog" aria-label="Portada"><img src={url} alt="" /></div>
}

export function Bell() {
  const { user } = useAuth()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!user) return
    const get = () => supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('read', false).then(({ count }) => setN(count || 0))
    get(); const h = setInterval(get, 60000); return () => clearInterval(h)
  }, [user])
  if (!user) return null
  return <Link to="/notificaciones" className="bell" aria-label={`Notificaciones${n ? ` (${n} sin leer)` : ''}`}>{Icon.bell}{n > 0 && <span className="badge">{n > 9 ? '9+' : n}</span>}</Link>
}

export function OfflineBanner() {
  const [off, setOff] = useState(typeof navigator !== 'undefined' && !navigator.onLine)
  useEffect(() => { const a = () => setOff(false), b = () => setOff(true); window.addEventListener('online', a); window.addEventListener('offline', b); return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b) } }, [])
  useEffect(() => { document.body.classList.toggle('is-offline', off) }, [off])
  return off ? <div className="offline" role="status">Sin conexión · mostrando lo último que viste · <Link to="/guardados" style={{ textDecoration: 'underline' }}>Guardados</Link></div> : null
}

function PostReplies({ post, closed }) {
  const { user, requireAccount } = useAuth()
  const [list, setList] = useState(null)
  const [body, setBody] = useState('')
  const [mine, setMine] = useState([])
  const [track, setTrack] = useState('')
  const [msg, setMsg] = useState('')
  const load = () => supabase.from('post_replies').select('id,body,created_at,user_id,profiles!post_replies_user_id_fkey(username),tracks!post_replies_track_id_fkey(id,title)').eq('post_id', post.id).order('created_at').then(({ data }) => setList(data || []))
  useEffect(() => { load() }, [post.id])
  useEffect(() => { if (user) supabase.from('tracks').select('id,title').eq('user_id', user.id).order('created_at', { ascending: false }).then(({ data }) => setMine(data || [])) }, [user])
  const send = async (e) => {
    e.preventDefault()
    if (!requireAccount('Para responder necesitás una cuenta', '/tablon')) return
    const { error } = await supabase.from('post_replies').insert({ post_id: post.id, user_id: user.id, body: body.trim(), track_id: track || null })
    if (error) setMsg(errMsg(error)); else { setBody(''); setTrack(''); setMsg(''); load() }
  }
  const remove = async (r) => { await supabase.from('post_replies').delete().eq('id', r.id); load() }
  return (
    <div className="replies">
      {!list ? <p className="muted small">Cargando…</p> : list.length === 0 ? <p className="muted small">Todavía nadie respondió.</p> : list.map((r) => (
        <div key={r.id} className="comment">
          <div className="comment-head"><Link to={`/u/${r.profiles?.username}`} className="bold small">@{r.profiles?.username}</Link>{user?.id === r.user_id && <button className="dots" onClick={() => remove(r)}>Borrar</button>}</div>
          <p>{r.body}</p>
          {r.tracks && <Link to={`/tema/${r.tracks.id}`} className="post-track">▶ {r.tracks.title}</Link>}
        </div>
      ))}
      {!closed && user?.id !== post.user_id && (
        <form className="form" onSubmit={send} style={{ marginTop: 8 }}>
          <textarea className="input" rows={2} maxLength={500} required value={body} onChange={(e) => setBody(e.target.value)} placeholder="Contá por qué sos la persona indicada…" />
          {mine.length > 0 && <select className="input" value={track} onChange={(e) => setTrack(e.target.value)}><option value="">Adjuntar un tema tuyo (opcional)</option>{mine.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>}
          <button className="btn btn2">Enviar</button>
          {msg && <p className="toast">{msg}</p>}
        </form>
      )}
    </div>
  )
}

export function ShareButton({ title, text, path, className = 'btn btn2' }) {
  const [done, setDone] = useState('')
  const go = async () => { const r = await share({ title, text, path }); if (r === 'copied') { setDone('¡Link copiado!'); setTimeout(() => setDone(''), 2000) } }
  return <button className={className} onClick={go}>{Icon.share}<span style={{ marginLeft: 8 }}>{done || 'Compartir'}</span></button>
}
