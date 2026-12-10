import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTitle, saveOffline, removeOffline, isSaved, compressImage, useTagOptions, supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header, Wave, Icon, TagPicker, CoverZoom, useScrub, ShareButton } from '../ui.jsx'

import { Empty } from './Feed.jsx'
import { Comments } from './Comments.jsx'

export function TrackPage() {
  const { id } = useParams()
  const { user, requireAccount } = useAuth()
  const { play, track, playing, progress, seek, skip } = usePlayer()
  const [t, setT] = useState(null)
  const [mine, setMine] = useState(null)
  const [msg, setMsg] = useState('')
  const [edit, setEdit] = useState(null)
  const tags = useTagOptions()
  const [liked, setLiked] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [saved, setSaved] = useState(isSaved(id))
  const [saving, setSaving] = useState(false)
  const scrub = useScrub((p, delta) => { if (track?.id !== id) return; delta ? skip(delta) : seek(p) })
  const [newCover, setNewCover] = useState(null)
  useTitle(t ? `${t.title} — @${t.profiles?.username}` : null)
  const load = () => supabase.from('tracks').select(TRACK_SELECT).eq('id', id).maybeSingle().then(({ data }) => setT(data || false))
  useEffect(() => { load() }, [id])
  useEffect(() => { if (user) supabase.from('likes').select('track_id').eq('track_id', id).eq('user_id', user.id).maybeSingle().then(({ data }) => setLiked(!!data)) }, [id, user])
  useEffect(() => { if (user) supabase.from('ratings').select('stars').eq('track_id', id).eq('user_id', user.id).maybeSingle().then(({ data }) => setMine(data?.stars ?? null)) }, [id, user])
  if (t === null) return <Empty>Cargando…</Empty>
  if (t === false) return <Empty>Este tema no existe o fue borrado.</Empty>
  const s = stats(t); const on = track?.id === t.id
  const rate = async (n) => {
    if (!requireAccount('Para calificar necesitás una cuenta', `/tema/${id}`)) return
    const { error } = await supabase.from('ratings').upsert({ track_id: id, user_id: user.id, stars: n })
    if (error) setMsg('No se pudo guardar la nota.'); else { setMine(n); setMsg('¡Gracias por calificar!'); load() }
  }
  const like = async () => {
    if (!requireAccount('Para dar like necesitás una cuenta', `/tema/${id}`)) return
    const was = liked; setLiked(!was); setT({ ...t, likes_count: (t.likes_count || 0) + (was ? -1 : 1) })
    if (was) await supabase.from('likes').delete().eq('track_id', id).eq('user_id', user.id)
    else await supabase.from('likes').insert({ track_id: id, user_id: user.id })
  }
  const toggleSaved = async () => {
    setSaving(true)
    try { if (saved) { await removeOffline(t); setSaved(false) } else { await saveOffline(t); setSaved(true); setMsg('Guardado: lo podés escuchar sin internet desde Perfil → Guardados.') } }
    catch (e) { setMsg('No se pudo guardar: ' + (e.message || 'probá de nuevo con conexión.')) }
    setSaving(false)
  }
  const contact = () => { if (requireAccount('Para contactar necesitás una cuenta', `/tema/${id}`)) window.location.href = `/u/${t.profiles.username}` }
  const report = async () => {
    if (!requireAccount('Para denunciar necesitás una cuenta', `/tema/${id}`)) return
    const reason = prompt('¿Por qué denunciás este tema? (ej.: no es suyo, contenido ofensivo)')
    if (reason) { await supabase.from('reports').insert({ reporter_id: user.id, target_type: 'track', target_id: id, reason }); setMsg('Recibimos tu denuncia. La vamos a revisar.') }
  }
  const remove = async () => {
    if (!confirm('¿Borrar este tema? No se puede deshacer.')) return
    await supabase.storage.from('audio').remove([t.audio_path]); if (t.cover_path) await supabase.storage.from('covers').remove([t.cover_path])
    await supabase.from('tracks').delete().eq('id', id); window.location.href = '/'
  }
  const saveEdit = async (e) => {
    e.preventDefault()
    let cover_path = t.cover_path
    if (newCover) {
            const path = `${user.id}/${Date.now()}.${newCover.name.split('.').pop().toLowerCase()}`
      const up = await supabase.storage.from('covers').upload(path, newCover, { contentType: newCover.type })
      if (up.error) return setMsg('No se pudo subir la portada: ' + up.error.message)
      if (t.cover_path) await supabase.storage.from('covers').remove([t.cover_path])
      cover_path = path
    }
    const { error } = await supabase.from('tracks').update({ cover_path, title: edit.title, bpm: edit.bpm ? Number(edit.bpm) : null, musical_key: edit.musical_key || null, style: edit.style, mood: edit.mood || null, allow_download: !!edit.allow_download }).eq('id', id)
    if (error) setMsg('No se pudo guardar: ' + error.message); else { setEdit(null); setNewCover(null); setMsg('Cambios guardados.'); load() }
  }
  if (edit) return (
    <form className="form" onSubmit={saveEdit}>
      <button type="button" className="link" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => { setEdit(null); setNewCover(null) }}>← Cancelar</button>
      <h1 className="title">Editar tema</h1>
      <label className="cover-edit">{newCover ? <img src={URL.createObjectURL(newCover)} alt="" width={72} height={72} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6 }} /> : <Cover path={t.cover_path} size={72} radius={6} />}<span className="chip add">{t.cover_path || newCover ? 'Cambiar portada' : '+ Agregar portada'}</span><input type="file" accept="image/*" hidden onChange={async (e) => setNewCover(e.target.files[0] ? await compressImage(e.target.files[0]) : null)} /></label>
      <label>Título<input className="input" required maxLength={80} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
      <div className="row2">
        <label>BPM<input className="input" type="number" inputMode="numeric" min={40} max={250} value={edit.bpm ?? ''} onChange={(e) => setEdit({ ...edit, bpm: e.target.value })} /></label>
        <label>Tonalidad<input className="input" maxLength={8} value={edit.musical_key ?? ''} onChange={(e) => setEdit({ ...edit, musical_key: e.target.value })} /></label>
      </div>
      <span className="label">Estilo</span>
      <TagPicker options={tags.styles} value={edit.style} onChange={(v) => setEdit({ ...edit, style: v })} placeholder="Tu género" />
      <span className="label">Mood</span>
      <TagPicker options={tags.moods} value={edit.mood} allowEmpty onChange={(v) => setEdit({ ...edit, mood: v })} placeholder="Tu mood" />
      <label className="check"><input type="checkbox" checked={!!edit.allow_download} onChange={(e) => setEdit({ ...edit, allow_download: e.target.checked })} /> Permitir que lo descarguen</label>
      <button className="btn">Guardar cambios</button>
    </form>
  )
  return (
    <>
      <Link to="/" className="muted">← Inicio</Link>
      <div className="big-cover" onClick={() => t.cover_path && setZoom(true)}><Cover path={t.cover_path} size="100%" radius={8} /></div>
      {zoom && <CoverZoom path={t.cover_path} onClose={() => setZoom(false)} />}
      <h1 className="title">{t.title}</h1>
      <Link to={`/u/${t.profiles.username}`} className="muted">@{t.profiles.username}</Link>
      <span className="meta">{[t.style, t.mood].filter(Boolean).map((x) => <em key={x} className="tag">{x}</em>)}{t.bpm && <em className="tag mono">{t.bpm} BPM</em>}{t.musical_key && <em className="tag mono">{t.musical_key}</em>}</span>
      <div className="player">
        <button className="play big" onClick={() => play(t)}>{on && playing ? Icon.pause : Icon.play}</button>
        <div className="grow">
          <div className="seek" role="slider" tabIndex={0} aria-label="Adelantar o atrasar" {...scrub.handlers}>
            <Wave n={48} pct={on ? (scrub.drag !== null ? scrub.drag * 100 : progress.d ? (progress.t / progress.d) * 100 : 0) : 0} seed={t.title.length} />
          </div>
          <span className="muted small mono">{on ? `${fmt(scrub.drag !== null ? scrub.drag * progress.d : progress.t)} / ${fmt(progress.d)}` : `${t.plays} plays`}</span>
        </div>
      </div>
      <div className="row3" style={{ alignItems: 'center' }}><button className={'like' + (liked ? ' on' : '')} onClick={like}>{liked ? '♥' : '♡'} <span className="mono">{t.likes_count || 0}</span></button><p className="rating" style={{ margin: 0 }}>★ {s.count ? `${s.avg.toFixed(1)} (${s.count} ${s.count === 1 ? 'nota' : 'notas'})` : 'Sin calificaciones todavía'}</p></div>
      <div className="stars" aria-label="Calificar">
        {[0, 1, 2, 3, 4, 5].map((n) => <button key={n} className={'star' + (mine !== null && n <= mine && n > 0 ? ' on' : '') + (mine === n ? ' sel' : '')} onClick={() => rate(n)}>{n === 0 ? '0' : '★'}</button>)}
      </div>
      <ShareButton title={t.title} text={`Escuchá "${t.title}" de @${t.profiles?.username} en MUTE`} path={`/tema/${t.id}`} />
      <button className={'btn btn2' + (saved ? ' saved' : '')} onClick={toggleSaved} disabled={saving}>{saving ? 'Guardando…' : saved ? '✓ Guardado sin conexión' : 'Guardar sin conexión'}</button>
      {t.allow_download && <a className="btn btn2" href={publicUrl('audio', t.audio_path) + '?download=' + encodeURIComponent(t.title + '.mp3')} onClick={(e) => { if (!requireAccount('Para descargar necesitás una cuenta', `/tema/${id}`)) e.preventDefault() }}>Descargar mp3</a>}
      <div className="row2"><button className="btn" onClick={contact}>Contactar</button><button className="btn btn2" onClick={report}>Denunciar</button></div>
      {user?.id === t.user_id && <div className="row2"><button className="btn btn2" onClick={() => setEdit({ title: t.title, bpm: t.bpm, musical_key: t.musical_key, style: t.style, mood: t.mood || '', allow_download: t.allow_download })}>Editar tema</button><button className="link danger" onClick={remove}>Borrar mi tema</button></div>}
      {msg && <p className="toast">{msg}</p>}
      <Comments trackId={id} />
    </>
  )
}
