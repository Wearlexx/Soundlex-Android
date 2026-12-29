import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Initialize Telegram Mini App when opened inside Telegram
try {
  const tg = (window as unknown as {
    Telegram?: {
      WebApp?: {
        ready?: () => void
        expand?: () => void
        setHeaderColor?: (color: string) => void
        setBackgroundColor?: (color: string) => void
        BackButton?: { onClick?: (cb: () => void) => void }
      }
    }
  }).Telegram?.WebApp
  if (tg) {
    tg.ready?.()
    tg.expand?.()
    tg.setHeaderColor?.('#08090f')
    tg.setBackgroundColor?.('#08090f')
    tg.BackButton?.onClick?.(() => {
      window.dispatchEvent(new CustomEvent('soundlexBack'))
    })
  }
} catch {
  // ignore outside Telegram
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
