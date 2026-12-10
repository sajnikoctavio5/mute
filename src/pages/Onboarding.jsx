import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header, AvatarCrop } from '../ui.jsx'

import { Empty } from './Feed.jsx'

export function Onboarding() {
  const { user, profile, loadProfile, afterLogin, session, ready } = useAuth()
  const nav = useNavigate()
  const [f, setF] = useState({ username: '', display_name: '', role: 'productor', city: '', styles: [], bio: '', instagram: '', whatsapp: '', spotify: '' })
  const [msg, setMsg] = useState('')
  const [avatar, setAvatar] = useState(null)
  const [raw, setRaw] = useState(null)
  const [preview, setPreview] = useState(null)
  useEffect(() => { if (profile) { setF((x) => ({ ...x, ...Object.fromEntries(Object.entries(profile).map(([k, v]) => [k, v ?? ''])) })); supabase.rpc('my_city').then(({ data, error }) => { if (!error && data) setF((x) => ({ ...x, city: data })) }) } }, [profile])
  useEffect(() => { if (ready && !session) nav('/entrar') }, [ready, session])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const toggle = (s) => setF({ ...f, styles: f.styles.includes(s) ? f.styles.filter((x) => x !== s) : [...f.styles, s] })
  const save = async (e) => {
    e.preventDefault(); setMsg('')
    const row = { ...f, id: user.id, username: f.username.toLowerCase().trim() }
    for (const k of ['city', 'bio', 'instagram', 'whatsapp', 'spotify']) if (!row[k]) row[k] = null
    delete row.created_at; delete row.avatar_url
    if (avatar) {
      const path = `${user.id}/avatar-${Date.now()}.jpg`
      const up = await supabase.storage.from('covers').upload(path, avatar, { contentType: 'image/jpeg' })
      if (up.error) return setMsg('No se pudo subir la foto: ' + up.error.message)
      if (!up.error) row.avatar_url = publicUrl('covers', path)
    }
    const { id, ...rest } = row
    const { error } = profile ? await supabase.from('profiles').update(rest).eq('id', id) : await supabase.from('profiles').insert(row)
    if (error) return setMsg(/duplicate/.test(error.message) ? 'Ese usuario ya existe, probá otro.' : /username/.test(error.message) ? 'El usuario solo puede tener minúsculas, números, punto o guion bajo (3 a 24).' : 'No se pudo guardar: ' + error.message)
    await loadProfile(user.id); nav(profile ? `/u/${row.username}` : afterLogin())
  }
  const deleteAccount = async () => {
    if (prompt('Esto borra tu perfil, tus temas, comentarios y likes para siempre. Escribí BORRAR para confirmar.') !== 'BORRAR') return
    for (const b of ['audio', 'covers']) {
      const { data } = await supabase.storage.from(b).list(user.id, { limit: 1000 })
      if (data?.length) await supabase.storage.from(b).remove(data.map((x) => `${user.id}/${x.name}`))
    }
    const { error } = await supabase.rpc('delete_my_account')
    if (error) return setMsg('No se pudo borrar: ' + error.message)
    await supabase.auth.signOut(); window.location.href = '/'
  }
  return (
    <form className="form" onSubmit={save}>
      {!profile && <span className="kicker">● Último paso</span>}
      <h1 className="title">{profile ? 'Editar perfil' : '¿Quién sos en el under?'}</h1>
      <div className="row3">{['productor', 'artista', 'ambos'].map((r) => <button type="button" key={r} className={'chip big' + (f.role === r ? ' on' : '')} onClick={() => setF({ ...f, role: r })}>{r[0].toUpperCase() + r.slice(1)}</button>)}</div>
      {raw
        ? <AvatarCrop file={raw} onCancel={() => setRaw(null)} onDone={(blob, url) => { setAvatar(blob); setPreview(url); setRaw(null) }} />
        : <label className="av-row"><div className="avatar">{preview || profile?.avatar_url ? <img src={preview || profile.avatar_url} alt="" /> : (f.display_name || '?')[0]}</div><span className="chip add">{preview || profile?.avatar_url ? 'Cambiar foto' : '+ Foto de perfil'}</span><input type="file" accept="image/*" hidden onChange={(e) => { if (e.target.files[0]) setRaw(e.target.files[0]); e.target.value = '' }} /></label>}
      <label>Nombre artístico<input className="input" required maxLength={40} value={f.display_name} onChange={set('display_name')} /></label>
      <label>Usuario (para tu link)<input className="input" required pattern="[a-zA-Z0-9_.]{3,24}" value={f.username} onChange={set('username')} placeholder="octa" /></label>
      <label>Ciudad <span style={{ textTransform: 'none', letterSpacing: 0 }}>(no se muestra en tu perfil)</span><input className="input" maxLength={60} value={f.city} onChange={set('city')} /></label>
      <span className="label">Estilos</span>
      <div className="chips wrap">{STYLES.map((s) => <button type="button" key={s} className={'chip' + (f.styles.includes(s) ? ' on' : '')} onClick={() => toggle(s)}>{s}</button>)}</div>
      <label>Bio<textarea className="input" maxLength={280} rows={3} value={f.bio} onChange={set('bio')} /></label>
      <label>Instagram<input className="input" maxLength={60} value={f.instagram} onChange={set('instagram')} placeholder="@usuario" /></label>
      <label>WhatsApp<input className="input" maxLength={30} value={f.whatsapp} onChange={set('whatsapp')} placeholder="+54 9 11 ..." /></label>
      <label>Spotify (link)<input className="input" maxLength={200} value={f.spotify} onChange={set('spotify')} /></label>
      <button className="btn">{profile ? 'Guardar' : 'Listo, seguir'}</button>
      {msg && <p className="toast">{msg}</p>}
      {profile && <div className="danger-zone"><span className="label">Zona peligrosa</span><button type="button" className="link danger" style={{ padding: '8px 0', alignSelf: 'flex-start' }} onClick={deleteAccount}>Borrar mi cuenta y todo lo que subí</button></div>}
    </form>
  )
}
