import { useEffect, useRef, useState, ViewTransition } from 'react'
import { ChevronDown, Menu, Monitor, Moon, Sprout, Sun, X } from 'lucide-react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { About, Contact, Detect, Faq, Home, NotFound, Privacy, Research, Support } from './Pages'
import { DiseaseLibrary, LibraryEntry } from './DiseaseLibrary'
import { libraryTitle } from './catalog'
import { AccountLink, AuthCallback, PasswordPage, ProfilePage, SignInPage } from './AccountPages'

const primaryLinks = [
  { to: '/detect', label: 'Detect' },
  { to: '/disease-library', label: 'Disease Library' },
  { to: '/research', label: 'Research' },
]

const secondaryLinks = [
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
  { to: '/support', label: 'Support' },
  { to: '/contact', label: 'Contact Us' },
  { to: '/privacy', label: 'Privacy' },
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
    <Link className="brand" to="/" aria-label="Leaf Lab home" onClick={onClick}>
      <span className="brand-icon"><Sprout size={23} strokeWidth={1.8} aria-hidden="true" /></span>
      <span>Leaf Lab</span>
    </Link>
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
          {primaryLinks.map(({ to, label }) => <NavLink key={to} to={to} onClick={closeMenu}>{label}</NavLink>)}
          <div className="mobile-nav-secondary">
            {secondaryLinks.map(({ to, label }) => <NavLink key={to} to={to} onClick={closeMenu}>{label}</NavLink>)}
          </div>
        </nav>
        <div className="header-actions">
          <ThemeSelect />
          <AccountLink />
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
    </header>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="layout footer-content">
        <Brand />
        <nav aria-label="Footer">
          {secondaryLinks.map(({ to, label }) => <Link key={to} to={to}>{label}</Link>)}
        </nav>
      </div>
    </footer>
  )
}

export function App() {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)

  useEffect(() => {
    const links = [...primaryLinks, ...secondaryLinks,
      { to: '/profile', label: 'Profile' }, { to: '/sign-in', label: 'Sign in' },
      { to: '/sign-up', label: 'Create an account' }, { to: '/reset-password', label: 'Your password' },
      { to: '/auth/callback', label: 'Account confirmation' },
    ]
    const path = pathname.replace(/\/+$/, '') || '/'
    const librarySlug = path.match(/^\/disease-library\/([^/]+)$/)?.[1]
    const label = librarySlug ? libraryTitle(librarySlug) : links.find(({ to }) => path === to)?.label
    document.title = path === '/' ? 'Leaf Lab · Plant leaf photo preview' : (label ?? 'Page not found') + ' · Leaf Lab'
    if (previousPath.current !== pathname) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      main.current?.focus({ preventScroll: true })
      previousPath.current = pathname
    }
  }, [pathname])

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header />
      <main ref={main} tabIndex={-1} id="main-content">
        <ViewTransition key={pathname} name="leaf-route" default="none" share="route-fade">
          <div>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/detect" element={<Detect />} />
              <Route path="/disease-library" element={<DiseaseLibrary />} />
              <Route path="/disease-library/:slug" element={<LibraryEntry />} />
              <Route path="/research" element={<Research />} />
              <Route path="/about" element={<About />} />
              <Route path="/faq" element={<Faq />} />
              <Route path="/support" element={<Support />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/sign-in" element={<SignInPage />} />
              <Route path="/sign-up" element={<SignInPage signup />} />
              <Route path="/reset-password" element={<PasswordPage />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
        </ViewTransition>
      </main>
      <Footer />
    </>
  )
}
