import { createClient } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)

export const STYLES = ['Trap', 'Drill', 'Rage', 'Plugg', 'PluggnB', 'Jerk', 'RKT', 'Reggaetón', 'Dembow', 'R&B', 'Hip Hop', 'Boom Bap', 'Phonk', 'Hyperpop', 'Afrobeats', 'Cumbia', 'Lo-fi', 'Pop', 'Electrónica', 'Otro']
export const PROFILE_COLS = 'id,username,display_name,role,styles,bio,avatar_url,instagram,whatsapp,spotify,created_at'
export const POST_KINDS = { cantante: 'Busco cantante', beat: 'Busco beat', colab: 'Colaboración', otro: 'Otro' }
export const POST_SELECT = 'id,body,kind,style,closed,created_at,user_id,track_id,profiles!posts_user_id_fkey(username),tracks!posts_track_id_fkey(id,title)'
export const errMsg = (e) => { const m = e?.message || ''; if (typeof navigator !== 'undefined' && !navigator.onLine) return 'Estás sin conexión. Esto necesita internet; probá cuando vuelvas a tener señal.'; if (/rate_limit/.test(m)) return 'Vas muy rápido, esperá un ratito y probá de nuevo.'; if (/row-level security/.test(m)) return 'No podés hacer esto (puede que este usuario te haya bloqueado o el posteo esté cerrado).'; return 'Algo salió mal: ' + m }
export const MOODS = ['Dark', 'Sad', 'Chill', 'Hype', 'Money', 'Fronteo', 'Love', 'Party', 'Agresivo', 'Melódico', 'Bouncy', 'Nostalgia']
export const publicUrl = (bucket, path) => (path ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : null)
export const TRACK_SELECT = 'id,title,bpm,musical_key,style,audio_path,cover_path,plays,created_at,user_id,profiles!tracks_user_id_fkey(username,display_name),avg_stars,ratings_count,mood,likes_count,allow_download'

export function stats(t) {
  return { avg: Number(t?.avg_stars || 0), count: t?.ratings_count || 0 }
}

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [ready, setReady] = useState(false)
  const [gate, setGate] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  const loadProfile = useCallback(async (uid) => {
    if (!uid) { setProfile(null); setIsAdmin(false); return null }
    const { data } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', uid).maybeSingle()
    setProfile(data)
    supabase.rpc('is_admin').then(({ data: a }) => setIsAdmin(!!a))
    return data
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session); await loadProfile(data.session?.user?.id); setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); loadProfile(s?.user?.id) })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  useEffect(() => {
    if (ready && session && !profile && location.pathname !== '/perfil/completar') navigate('/perfil/completar')
  }, [ready, session, profile, location.pathname, navigate])

  const requireAccount = (texto, volverA) => {
    if (session && profile) return true
    try { localStorage.setItem('volverA', volverA || location.pathname) } catch {}
    setGate(texto || 'Para hacer esto necesitás una cuenta')
    return false
  }
  const afterLogin = () => {
    let to = '/'
    try { to = localStorage.getItem('volverA') || '/'; localStorage.removeItem('volverA') } catch {}
    return to
  }

  return (
    <AuthCtx.Provider value={{ session, user: session?.user, profile, ready, loadProfile, requireAccount, afterLogin, gate, setGate, isAdmin }}>
      {children}
    </AuthCtx.Provider>
  )
}

const PlayerCtx = createContext(null)
export const usePlayer = () => useContext(PlayerCtx)

export function PlayerProvider({ children }) {
  const audio = useRef(null)
  const [track, setTrack] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState({ t: 0, d: 0 })
  const counted = useRef(new Set())
  const queue = useRef([])
  const cur = useRef(null)
  const ms = typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null

  const start = (t, list) => {
    const a = audio.current
    if (list) queue.current = list.filter((x) => x.audio_path)
    cur.current = t
    a.src = publicUrl('audio', t.audio_path); a.play().catch(() => {}); setTrack(t)
    if (!counted.current.has(t.id)) { counted.current.add(t.id); supabase.rpc('increment_play', { p_track: t.id }) }
    if (ms) {
      try {
        const art = t.cover_path ? [{ src: publicUrl('covers', t.cover_path), sizes: '512x512', type: 'image/jpeg' }] : [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }]
        ms.metadata = new window.MediaMetadata({ title: t.title, artist: '@' + (t.profiles?.username || ''), album: 'MUTE', artwork: art })
      } catch {}
    }
  }
  const step = (dir) => {
    const q = queue.current, i = q.findIndex((x) => x.id === cur.current?.id)
    const n = i >= 0 ? q[i + dir] : null
    if (n) start(n); else if (dir < 0) { audio.current.currentTime = 0 }
    return !!n
  }

  useEffect(() => {
    const a = new Audio(); a.preload = 'metadata'; audio.current = a
    const on = () => { setPlaying(true); if (ms) ms.playbackState = 'playing' }
    const off = () => { setPlaying(false); if (ms) ms.playbackState = 'paused' }
    let last = 0
    const tick = () => {
      setProgress({ t: a.currentTime, d: a.duration || 0 })
      const now = Date.now()
      if (ms && ms.setPositionState && a.duration && now - last > 1000) { last = now; try { ms.setPositionState({ duration: a.duration, position: Math.min(a.currentTime, a.duration), playbackRate: 1 }) } catch {} }
    }
    const ended = () => { off(); step(1) }
    a.addEventListener('loadedmetadata', tick)
    a.addEventListener('play', on); a.addEventListener('pause', off); a.addEventListener('ended', ended); a.addEventListener('timeupdate', tick)
    if (ms) {
      const set = (k, f) => { try { ms.setActionHandler(k, f) } catch {} }
      set('play', () => a.play()); set('pause', () => a.pause())
      set('seekbackward', (d) => { a.currentTime = Math.max(0, a.currentTime - (d.seekOffset || 10)) })
      set('seekforward', (d) => { a.currentTime = Math.min(a.duration || 0, a.currentTime + (d.seekOffset || 10)) })
      set('seekto', (d) => { if (d.seekTime != null) a.currentTime = d.seekTime })
      set('nexttrack', () => step(1)); set('previoustrack', () => step(-1))
    }
    return () => { a.pause() }
  }, [])

  const play = (t, list) => {
    const a = audio.current
    if (track?.id === t.id) { if (list) queue.current = list.filter((x) => x.audio_path); a.paused ? a.play() : a.pause(); return }
    start(t, list)
  }
  const seek = (pct) => { const a = audio.current; if (a.duration) { a.currentTime = pct * a.duration; setProgress({ t: a.currentTime, d: a.duration }) } }
  const skip = (sec) => { const a = audio.current; if (a.duration) { a.currentTime = Math.min(a.duration, Math.max(0, a.currentTime + sec)); setProgress({ t: a.currentTime, d: a.duration }) } }
  const next = () => step(1)
  const prev = () => step(-1)
  return <PlayerCtx.Provider value={{ track, playing, play, progress, seek, skip, next, prev }}>{children}</PlayerCtx.Provider>
}

export async function share({ title, text, path }) {
  const url = window.location.origin + path
  try { if (navigator.share) { await navigator.share({ title, text, url }); return 'shared' } } catch (e) { if (e?.name === 'AbortError') return 'cancel' }
  try { await navigator.clipboard.writeText(url); return 'copied' } catch { window.prompt('Copiá el link:', url); return 'copied' }
}

export function useTitle(t) { useEffect(() => { document.title = t ? `${t} · MUTE` : 'MUTE · beats del under' }, [t]) }

export const fmt = (s) => (!s || !isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`)

const norm = (x) => (x || '').trim().replace(/\s+/g, ' ').slice(0, 30)
export const nice = (x) => { const v = norm(x); return v ? v[0].toUpperCase() + v.slice(1) : '' }
let tagCache = null
export function useTagOptions() {
  const [tags, setTags] = useState(tagCache || { styles: STYLES, moods: MOODS })
  useEffect(() => {
    if (tagCache) return
    supabase.from('tracks').select('style,mood').limit(2000).then(({ data }) => {
      const merge = (base, extra) => { const seen = new Set(base.map((b) => b.toLowerCase())); const out = [...base]; for (const e of extra) { const v = nice(e); if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v) } } return out }
      tagCache = { styles: merge(STYLES, (data || []).map((r) => r.style)), moods: merge(MOODS, (data || []).map((r) => r.mood)) }
      setTags(tagCache)
    })
  }, [])
  return tags
}

export function compressImage(file, max = 1000, q = 0.85) {
  return new Promise((resolve) => {
    if (!file || !/^image\//.test(file.type)) return resolve(file)
    const url = URL.createObjectURL(file); const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url)
      c.toBlob((b) => resolve(b ? new File([b], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', q)
    }
    img.onerror = () => resolve(file); img.src = url
  })
}

const OFF_KEY = 'mute-offline'
export const offlineList = () => { try { return JSON.parse(localStorage.getItem(OFF_KEY) || '[]') } catch { return [] } }
const setOfflineList = (l) => { try { localStorage.setItem(OFF_KEY, JSON.stringify(l)) } catch {} }
export const isSaved = (id) => offlineList().some((t) => t.id === id)
export async function saveOffline(t) {
  if (!('caches' in window)) throw new Error('Tu navegador no permite guardar sin conexión.')
  const c = await caches.open('mute-audio')
  await c.add(publicUrl('audio', t.audio_path))
  if (t.cover_path) { try { const cc = await caches.open('mute-covers'); await cc.add(publicUrl('covers', t.cover_path)) } catch {} }
  setOfflineList([{ ...t, saved_at: Date.now() }, ...offlineList().filter((x) => x.id !== t.id)])
}
export async function removeOffline(t) {
  if ('caches' in window) { const c = await caches.open('mute-audio'); await c.delete(publicUrl('audio', t.audio_path), { ignoreSearch: true }) }
  setOfflineList(offlineList().filter((x) => x.id !== t.id))
}
export function useOnline() {
  const [on, setOn] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => { const a = () => setOn(true), b = () => setOn(false); window.addEventListener('online', a); window.addEventListener('offline', b); return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b) } }, [])
  return on
}
