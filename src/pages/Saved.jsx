import { useState } from 'react'
import { Link } from 'react-router-dom'
import { offlineList, removeOffline, useOnline } from '../lib.jsx'
import { Header, TrackCard } from '../ui.jsx'
import { Empty } from './Feed.jsx'

export function Saved() {
  const [list, setList] = useState(offlineList())
  const online = useOnline()
  const remove = async (t) => { await removeOffline(t); setList(offlineList()) }
  return (
    <>
      <Header title="Guardados" right={<span className="mono muted">{list.length}</span>} />
      <p className="muted small">{online ? 'Estos temas se pueden escuchar aunque no tengas internet.' : 'Estás sin conexión: estos temas suenan igual.'}</p>
      {list.length === 0 ? <Empty>Todavía no guardaste nada. En cualquier tema tocá "Guardar sin conexión". <Link to="/" className="acc">Ir al inicio</Link></Empty>
        : list.map((t) => <div key={t.id} className="saved-row"><TrackCard t={t} queue={list} /><button className="dots" onClick={() => remove(t)}>Quitar</button></div>)}
    </>
  )
}
