import '@fontsource-variable/inter/wght.css'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { classesBySlug, cropsById } from './catalog'
import './styles.css'
import './motion.css'

const sections = new Set(['detect', 'disease-library', 'research', 'about', 'faq', 'contact', 'privacy'])

function normalizeLegacyUrl() {
  const url = new URL(window.location.href)
  if (url.pathname === '/') return
  const path = url.pathname.replace(/\/+$/, '')
  const section = path.slice(1)
  const slug = path.match(/^\/disease-library\/([^/]+)$/)?.[1]

  if (slug && cropsById.has(slug)) url.searchParams.set('crop', slug)
  if (slug && classesBySlug.has(slug)) url.searchParams.set('entry', slug)
  url.pathname = '/'
  url.hash = slug ? 'disease-library' : section === 'support' ? 'contact' : sections.has(section) ? section : 'top'
  window.history.replaceState(window.history.state, '', url)
}

normalizeLegacyUrl()

const root = document.getElementById('root')

if (root) {
  createRoot(root).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  )
}
