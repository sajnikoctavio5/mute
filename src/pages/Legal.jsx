import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, useAuth, usePlayer, STYLES, MOODS, TRACK_SELECT, publicUrl, stats, fmt } from '../lib.jsx'
import { TrackCard, PostCard, Cover, Header } from '../ui.jsx'

import { Empty } from './Feed.jsx'

export function Legal() {
  return (
    <div className="legal">
      <Link to="/" className="muted">← Inicio</Link>
      <h1 className="title">Términos, privacidad y normas</h1>
      <p className="muted small">Versión borrador · diciembre 2026. Pendiente de revisión legal.</p>
      <h3>Términos</h3>
      <p>MUTE es una plataforma gratuita para publicar música, darse feedback y conectar artistas y productores. Lo que subís sigue siendo tuyo: nos das permiso no exclusivo para alojarlo y mostrarlo acá mientras esté publicado. Declarás que tenés los derechos de todo lo que subís, incluidos los samples. Los acuerdos entre usuarios son entre ustedes. El servicio se ofrece "tal cual"; guardá siempre copia de tus archivos. Podemos quitar contenido o suspender cuentas que no cumplan estas reglas. Ley aplicable: República Argentina.</p>
      <h3>Privacidad</h3>
      <p>Guardamos tu mail, tu perfil público y lo que publicás para que el servicio funcione. No vendemos tus datos. Usamos proveedores (Supabase, Vercel) que pueden almacenar datos fuera de Argentina. Podés pedir acceso, corrección o borrado de tus datos (Ley 25.326) escribiendo a [MAIL DE CONTACTO], y borrar tu cuenta cuando quieras.</p>
      <h3>Derechos de autor</h3>
      <p>Solo se puede subir música propia o con permiso. Si alguien subió algo tuyo, usá "Denunciar" en el tema: lo ocultamos de forma preventiva y le pedimos pruebas a quien lo subió.</p>
      <h3>Normas de la comunidad</h3>
      <p>Feedback con respeto. Nada de spam, odio, acoso, estafas, contenido sexual explícito ni datos personales de otros. Edad mínima: 16 años (a confirmar).</p>
    </div>
  )
}

export function NotFound() { return <Empty>Esta página no existe. <Link className="acc" to="/">Volver al inicio</Link></Empty> }
