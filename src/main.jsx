import '@fontsource-variable/archivo/standard.css'
import '@fontsource-variable/instrument-sans/standard.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider, PlayerProvider } from './lib.jsx'
import { BottomNav, MiniPlayer, AccountSheet } from './ui.jsx'
import { Feed, TrackPage, ProfilePage, Search, AuthPage, NewPassword, Onboarding, Upload, NewPost, Legal, NotFound, Admin, Board, Notifications } from './pages.js'
import './styles.css'
import './extra.css'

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
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <MiniPlayer />
      <BottomNav />
      <AccountSheet />
    </div>
  )
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter><AuthProvider><PlayerProvider><App /></PlayerProvider></AuthProvider></BrowserRouter>
)
