import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Menu, Monitor, Moon, Sprout, Sun, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { SectionLink } from './SectionLink'
import { About, Contact, Faq, Home, Privacy, Research } from './Pages'
import { DiseaseLibrary } from './DiseaseLibrary'
import { classesBySlug, cropsById } from './catalog'

const primaryLinks = [
  { to: '#detect', label: 'Detect' },
  { to: '#disease-library', label: 'Disease Library' },
  { to: '#research', label: 'Research' },
  { to: '#contact', label: 'Contact Us' },
]

const secondaryLinks = [
  { to: '#about', label: 'About' },
  { to: '#faq', label: 'FAQ' },
  { to: '#privacy', label: 'Privacy' },
]

const themeOptions = ['system', 'light', 'dark'] as const
type Theme = (typeof themeOptions)[number]

function isTheme(value: string | undefined): value is Theme {
  return value === 'system' || value === 'light' || value === 'dark'
}

function ThemeSelect() {
  const [theme, setTheme] = useState<Theme>(() => {
    const bootTheme = document.documentElement.dataset.theme
    return isTheme(bootTheme) ? bootTheme : 'system'
  })
  const Icon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor

  function chooseTheme(value: string) {
    if (!isTheme(value)) return
    setTheme(value)
    document.documentElement.dataset.theme = value
    try {
      localStorage.setItem('leaf-lab-theme', value)
    } catch {
      // The selection still applies to the current view.
    }
  }

  return (
    <label className="theme-select">
      <Icon className="theme-icon" size={17} aria-hidden="true" />
      <span className="sr-only">Color theme</span>
      <select value={theme} onChange={(event) => chooseTheme(event.currentTarget.value)}>
        {themeOptions.map((value) => (
          <option key={value} value={value}>{value[0]?.toUpperCase()}{value.slice(1)}</option>
        ))}
      </select>
      <ChevronDown className="theme-chevron" size={14} aria-hidden="true" />
    </label>
  )
}

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <SectionLink className="brand" to="#top" aria-label="Leaf Lab home" onClick={onClick}>
      <span className="brand-icon"><Sprout size={23} strokeWidth={1.8} aria-hidden="true" /></span>
      <span>Leaf Lab</span>
    </SectionLink>
  )
}

function Header() {
  const [openOnLocation, setOpenOnLocation] = useState<string | null>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const navigation = useRef<HTMLElement>(null)
  const location = useLocation()
  const open = openOnLocation === location.key

  useEffect(() => {
    if (open) navigation.current?.querySelector('a')?.focus()
  }, [open])

  function closeMenu() {
    setOpenOnLocation(null)
  }

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          closeMenu()
          menuButton.current?.focus()
        }
      }}
    >
      <div className="layout header-content">
        <Brand onClick={closeMenu} />
        <nav ref={navigation} id="primary-navigation" className="site-nav" data-open={open} aria-label="Main">
          {primaryLinks.map(({ to, label }) => <SectionLink key={to} to={to} aria-current={location.hash === to ? 'location' : undefined} onClick={closeMenu}>{label}</SectionLink>)}
          <div className="mobile-nav-secondary">
            {secondaryLinks.map(({ to, label }) => <SectionLink key={to} to={to} aria-current={location.hash === to ? 'location' : undefined} onClick={closeMenu}>{label}</SectionLink>)}
          </div>
        </nav>
        <div className="header-actions">
          <ThemeSelect />
          <button
            className="icon-button menu-button"
            ref={menuButton}
            type="button"
            aria-expanded={open}
            aria-controls="primary-navigation"
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            onClick={() => setOpenOnLocation(open ? null : location.key)}
          >
            {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div className="reading-progress" aria-hidden="true" />
    </header>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="layout footer-content">
        <Brand />
        <nav aria-label="Footer">
          {[{ to: '#contact', label: 'Contact Us' }, ...secondaryLinks].map(({ to, label }) => <SectionLink key={to} to={to}>{label}</SectionLink>)}
        </nav>
      </div>
    </footer>
  )
}

function legacyLocation(pathname: string, search: string) {
  const path = pathname.replace(/\/+$/, '') || '/'
  const section = path.slice(1)
  const slug = path.match(/^\/disease-library\/([^/]+)$/)?.[1]
  const params = new URLSearchParams(search)
  if (slug && cropsById.has(slug)) params.set('crop', slug)
  if (slug && classesBySlug.has(slug)) params.set('entry', slug)
  const hash = slug ? '#disease-library'
    : path === '/support' ? '#contact'
    : [...primaryLinks, ...secondaryLinks].find(({ to }) => to === '#' + section)?.to ?? '#top'
  return { pathname: '/', search: params.toString(), hash }
}

export function App() {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const lastSection = useRef('')

  useEffect(() => {
    if (pathname !== '/') {
      void navigate(legacyLocation(pathname, search), { replace: true })
      return
    }
    if (lastSection.current === hash) return
    lastSection.current = hash
    if (!hash || classesBySlug.has(new URLSearchParams(search).get('entry') ?? '')) return
    const target = document.getElementById(hash.slice(1))
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
  }, [hash, navigate, pathname, search])

  return (
    <>
      <div id="top" tabIndex={-1} />
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header />
      <main tabIndex={-1} id="main-content">
        <Home />
        <DiseaseLibrary />
        <Research />
        <About />
        <Faq />
        <Contact />
        <Privacy />
      </main>
      <Footer />
    </>
  )
}
