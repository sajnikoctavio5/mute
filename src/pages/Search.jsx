import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTagOptions, supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header } from '../ui.jsx'

import { Empty } from './Feed.jsx'

const KEYS = ['C', 'Cm', 'C#', 'C#m', 'D', 'Dm', 'D#', 'D#m', 'E', 'Em', 'F', 'Fm', 'F#', 'F#m', 'G', 'Gm', 'G#', 'G#m', 'A', 'Am', 'A#', 'A#m', 'B', 'Bm']
const BPMS = { '< 90': [0, 90], '90–120': [90, 120], '120–150': [120, 150], '150+': [150, 400] }

export function Search() {
  const [q, setQ] = useState('')
  const [style, setStyle] = useState('')
  const [mood, setMood] = useState('')
  const [bpm, setBpm] = useState('')
  const tags = useTagOptions()
  const [key, setKey] = useState('')
  const [city, setCity] = useState('')
  const [res, setRes] = useState({ tracks: [], people: [] })
  useEffect(() => {
    const h = setTimeout(async () => {
      let t = supabase.from('tracks').select(city ? TRACK_SELECT.replace('profiles!tracks_user_id_fkey(username,display_name)', 'profiles!tracks_user_id_fkey!inner(username,display_name,city)') : TRACK_SELECT).order('created_at', { ascending: false }).limit(30)
      if (q) t = t.ilike('title', `%${q}%`)
      if (style) t = t.ilike('style', style)
      if (mood) t = t.ilike('mood', mood)
      if (key) t = t.ilike('musical_key', key)
      if (city) t = t.ilike('profiles.city', `%${city}%`)
      if (bpm) { const [lo, hi] = BPMS[bpm]; t = t.gte('bpm', lo).lt('bpm', hi) }
      const people = q ? supabase.from('profiles').select('username,display_name,role,city').or(`username.ilike.%${q}%,display_name.ilike.%${q}%`).limit(10) : Promise.resolve({ data: [] })
      const [a, b] = await Promise.all([t, people]); setRes({ tracks: a.data || [], people: b.data || [] })
    }, 300)
    return () => clearTimeout(h)
  }, [q, style, mood, bpm, key, city])
  return (
    <>
      <Header title="Buscar" />
      <input className="input" placeholder="Temas, productores, cantantes…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">{tags.styles.map((s) => <button key={s} className={'chip' + (s === style ? ' on' : '')} onClick={() => setStyle(s === style ? '' : s)}>{s}</button>)}</div>
      <h3>BPM</h3><div className="chips">{Object.keys(BPMS).map((b) => <button key={b} className={'chip mono' + (b === bpm ? ' on' : '')} onClick={() => setBpm(b === bpm ? '' : b)}>{b}</button>)}</div>
      <div className="row2">
        <label className="label">Tonalidad<select className="input" value={key} onChange={(e) => setKey(e.target.value)}><option value="">Todas</option>{KEYS.map((k) => <option key={k}>{k}</option>)}</select></label>
        <label className="label">Ciudad<input className="input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ej: Lanús" /></label>
      </div>
      <h3>Moods</h3><div className="moods">{tags.moods.map((m) => <button key={m} className={'mood' + (m === mood ? ' on' : '')} onClick={() => setMood(m === mood ? '' : m)}>{m}</button>)}</div>
      {res.people.map((p) => <Link key={p.username} to={`/u/${p.username}`} className="post"><strong>{p.display_name}</strong><span className="muted"> @{p.username} · {p.role}{p.city ? ' · ' + p.city : ''}</span></Link>)}
      <h3>Temas</h3>
      {res.tracks.length ? res.tracks.map((t) => <TrackCard key={t.id} t={t} />) : <Empty>No encontramos nada con eso.</Empty>}
    </>
  )
}
