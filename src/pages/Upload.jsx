import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { compressImage, errMsg, useTagOptions, supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header, TagPicker } from '../ui.jsx'

import { Empty } from './Feed.jsx'

export function Upload() {
  const { user, profile, requireAccount, ready } = useAuth()
  const nav = useNavigate()
  const [audio, setAudio] = useState(null); const [cover, setCover] = useState(null)
  const [f, setF] = useState({ title: '', bpm: '', musical_key: '', style: 'Trap', mood: '', allow_download: false })
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const tags = useTagOptions()
  useEffect(() => { if (ready && !(user && profile)) { requireAccount('Para subir tu beat necesitás una cuenta', '/subir'); nav('/') } }, [ready])
  const pickAudio = (e) => {
    const file = e.target.files[0]; setMsg('')
    if (!file) return
    if (!/audio\/(mpeg|mp3)/.test(file.type) && !/\.mp3$/i.test(file.name)) return setMsg('Solo mp3 por ahora.')
    if (file.size > 15 * 1024 * 1024) return setMsg('El mp3 pesa más de 15 MB. Exportalo a 192 o 256 kbps.')
    setAudio(file); if (!f.title) setF({ ...f, title: file.name.replace(/\.mp3$/i, '').slice(0, 80) })
  }
  const pickCover = async (e) => {
    const file = e.target.files[0]; if (!file) return
    setCover(await compressImage(file))
  }
  const submit = async (e) => {
    e.preventDefault(); if (!audio) return setMsg('Elegí el mp3.')
    setBusy(true); setMsg('Subiendo…')
    const stamp = Date.now()
    const aPath = `${user.id}/${stamp}.mp3`
    const up = await supabase.storage.from('audio').upload(aPath, audio, { contentType: 'audio/mpeg' })
    if (up.error) { setBusy(false); return setMsg('No se pudo subir el audio: ' + up.error.message) }
    let cPath = null
    if (cover) { cPath = `${user.id}/${stamp}.${cover.name.split('.').pop().toLowerCase()}`; const c = await supabase.storage.from('covers').upload(cPath, cover, { contentType: cover.type }); if (c.error) cPath = null }
    const { data, error } = await supabase.from('tracks').insert({ user_id: user.id, title: f.title, bpm: f.bpm ? Number(f.bpm) : null, musical_key: f.musical_key || null, style: f.style, mood: f.mood || null, allow_download: f.allow_download, audio_path: aPath, cover_path: cPath }).select('id').single()
    setBusy(false)
    if (error) { await supabase.storage.from('audio').remove([aPath]); return setMsg(errMsg(error)) }
    nav(`/tema/${data.id}`)
  }
  return (
    <form className="form" onSubmit={submit}>
      <Header title="Subir" />
      <label className="drop">{audio ? `✓ ${audio.name}` : '+ Elegir mp3'}<span className="muted small">Hasta 15 MB</span><input type="file" accept="audio/mpeg,.mp3" onChange={pickAudio} hidden /></label>
      <label className="drop small-drop">{cover ? `✓ ${cover.name}` : '+ Portada (opcional)'}<input type="file" accept="image/*" onChange={pickCover} hidden /></label>
      <label>Título<input className="input" required maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <div className="row2">
        <label>BPM<input className="input" type="number" inputMode="numeric" min={40} max={250} value={f.bpm} onChange={(e) => setF({ ...f, bpm: e.target.value })} /></label>
        <label>Tonalidad<input className="input" maxLength={8} placeholder="Am" value={f.musical_key} onChange={(e) => setF({ ...f, musical_key: e.target.value })} /></label>
      </div>
      <span className="label">Estilo</span>
      <TagPicker options={tags.styles} value={f.style} onChange={(v) => setF({ ...f, style: v })} placeholder="Tu género" />
      <span className="label">Mood</span>
      <TagPicker options={tags.moods} value={f.mood} allowEmpty onChange={(v) => setF({ ...f, mood: v })} placeholder="Tu mood" />
      <label className="check"><input type="checkbox" checked={f.allow_download} onChange={(e) => setF({ ...f, allow_download: e.target.checked })} /> Permitir que lo descarguen (con cuenta)</label>
      <p className="muted small">Subí solo música tuya o con samples liberados. Ver <Link className="acc" to="/legal">derechos de autor</Link>.</p>
      <button className="btn" disabled={busy}>{busy ? 'Subiendo…' : 'Publicar'}</button>
      {msg && <p className="toast">{msg}</p>}
    </form>
  )
}
