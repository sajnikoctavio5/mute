import '@fontsource-variable/archivo/standard.css'
import '@fontsource-variable/instrument-sans/standard.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider, PlayerProvider } from './lib.jsx'
import { BottomNav, MiniPlayer, AccountSheet, OfflineBanner } from './ui.jsx'
import { Feed, TrackPage, ProfilePage, Search, AuthPage, NewPassword, Onboarding, Upload, NewPost, Legal, NotFound, Admin, Board, Notifications, Feedback, Saved } from './pages.js'
import { Analytics } from '@vercel/analytics/react'
import { Component } from 'react'
import { registerSW } from 'virtual:pwa-register'
import './styles.css'
import './extra.css'

class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="pad center" style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
        <span className="logo">MUTE<i /></span>
        <p className="muted">Algo se rompió de nuestro lado. Ya lo vamos a arreglar.</p>
        <button className="btn" style={{ maxWidth: 260 }} onClick={() => (window.location.href = '/')}>Volver al inicio</button>
      </div>
    )
  }
}

function App() {
  return (
    <div className="app">
      <main className="main">
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/buscar" element={<Search />} />
          <Route path="/tema/:id" element={<TrackPage />} />
          <Route path="/u/:username" element={<ProfilePage />} />
          <Route path="/entrar" element={<AuthPage />} />
          <Route path="/clave" element={<NewPassword />} />
          <Route path="/perfil/completar" element={<Onboarding />} />
          <Route path="/subir" element={<Upload />} />
          <Route path="/postear" element={<NewPost />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/tablon" element={<Board />} />
          <Route path="/notificaciones" element={<Notifications />} />
          <Route path="/beta" element={<Feedback />} />
          <Route path="/guardados" element={<Saved />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <OfflineBanner />
      <MiniPlayer />
      <BottomNav />
      <AccountSheet />
    </div>
  )
}

registerSW({ immediate: true })

createRoot(document.getElementById('root')).render(
  <ErrorBoundary><BrowserRouter><AuthProvider><PlayerProvider><App /><Analytics /></PlayerProvider></AuthProvider></BrowserRouter></ErrorBoundary>
)
