import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { FormEvent } from 'react'
import { KeyRound, LogOut, Trash2, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { accountChanged, accountRequest, AccountRequestError, useAccount } from './auth'
import type { Account } from './auth'

type AuthMode = 'signin' | 'signup' | 'reset'
const recoveryPath = '/reset-password'

function readField(form: FormData, key: string) {
  return String(form.get(key) ?? '')
}

export function Credentials({ initial = 'signin', inDialog = false }: { initial?: AuthMode; inDialog?: boolean }) {
  const { available, google, loading, refresh } = useAccount()
  const [mode, setMode] = useState<AuthMode>(initial)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function changeMode(mode: AuthMode) {
    setMode(mode)
    setNotice('')
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!available || busy) return
    setBusy(true)
    setNotice('')
    setError('')
    const form = new FormData(event.currentTarget)
    const email = readField(form, 'email').trim()
    const password = readField(form, 'password')
    try {
      if (mode === 'reset') {
        await accountRequest('request-reset', { email })
        setNotice('If an account exists, check your email for a reset link.')
      } else if (mode === 'signup') {
        await accountRequest('signup', { email, password })
        setNotice('Check your email to confirm your account. Keep this tab open to finish your scan.')
      } else {
        await accountRequest('login', { email, password })
        await refresh()
        accountChanged()
        setNotice('Signed in.')
      }
    } catch {
      setError(mode === 'signin' ? 'Sign-in failed. Check your email and password.' : 'The request failed. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  function openGoogle() {
    const popup = window.open('about:blank', 'leaf-lab-google', 'popup,width=520,height=690')
    if (!popup) {
      setError('Allow pop-ups for this site, then try Google again.')
      return
    }
    popup.opener = null
    popup.location.replace('/api/v1/account/google')
    setError('')
    setNotice('Finish signing in with Google in the other window.')
  }

  if (loading) return <p role="status">Checking account availability…</p>
  if (!available) return <p role="status">Accounts are unavailable in this preview. The illustrated sample is still available.</p>

  return (
    <>
      {!inDialog && <p>Use your Leaf Lab account to get insights from your own photo.</p>}
      <form className="account-form" key={mode} onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        {mode !== 'reset' && (
          <label>Password<input name="password" type="password" required minLength={mode === 'signup' ? 12 : 1}
            maxLength={128} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></label>
        )}
        <button className="button primary" disabled={busy}>
          {mode === 'reset' ? 'Send reset link' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
        {mode !== 'reset' && google && <button className="button secondary" type="button" disabled={busy} onClick={openGoogle}>Continue with Google</button>}
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="account-error" role="alert">{error}</p>}
      <div className="account-actions">
        {mode !== 'signin' && <button type="button" className="text-link" onClick={() => changeMode('signin')}>Back to sign in</button>}
        {mode === 'signin' && <button type="button" className="text-link" onClick={() => changeMode('signup')}>Sign up</button>}
        {mode !== 'reset' && <button type="button" className="text-link" onClick={() => changeMode('reset')}>Reset password</button>}
        {!inDialog && mode !== 'reset' && <Link className="text-link" to={recoveryPath}>Change password</Link>}
      </div>
    </>
  )
}

export function SignInPage({ signup = false }: { signup?: boolean }) {
  const { account } = useAccount()
  return (
    <AccountPage title={signup ? 'Create an account' : 'Sign in'}>
      {!account ? <Credentials initial={signup ? 'signup' : 'signin'} /> : (
        <Link className="text-link" to="/profile">Open your profile</Link>
      )}
    </AccountPage>
  )
}

export function AuthCallback() {
  const { account, loading, refresh } = useAccount()
  const [verification, setVerification] = useState<'pending' | 'verified' | 'failed'>()
  const attempted = useRef(false)
  const google = new URLSearchParams(window.location.search).get('google')
  useEffect(() => {
    if (attempted.current) return
    attempted.current = true
    if (google === 'ok') {
      void refresh().then(accountChanged)
      return
    }
    const token = new URLSearchParams(window.location.hash.slice(1)).get('verify')
    if (!token) return
    window.history.replaceState(window.history.state, '', window.location.pathname)
    setVerification('pending')
    void accountRequest('verify-email', { token }).then(
      () => setVerification('verified'), () => setVerification('failed'),
    )
  }, [google, refresh])

  return (
    <AccountPage title="Account confirmation">
      {verification === 'pending' || loading ? <p role="status">Checking the account…</p> : account ? (
        <>
          <p>You’re signed in. If you selected a photo in another window, return there to continue.</p>
          <Link className="text-link" to="/profile">Open your profile</Link>
        </>
      ) : (
        <>
          <p>{verification === 'verified'
            ? 'Email confirmed. Sign in to use your account.'
            : google === 'error' ? 'Google sign-in could not finish. Try again or sign in with your email.'
              : 'The link could not be confirmed. Sign in or request a new link.'}</p>
          <Link className="text-link" to="/sign-in">Go to sign in</Link>
        </>
      )}
    </AccountPage>
  )
}

function AccountPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="layout page-shell account-page">
      <header className="page-heading"><h1>{title}</h1></header>
      <div className="info-panel">{children}</div>
    </div>
  )
}

export function PasswordEditor({ resetToken }: { resetToken?: string }) {
  const { refresh } = useAccount()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const target = event.currentTarget
    const form = new FormData(target)
    const password = readField(form, 'password')
    setError('')
    setNotice('')
    if (password !== readField(form, 'repeat')) {
      setError('The new passwords do not match.')
      return
    }
    setBusy(true)
    try {
      if (resetToken) {
        await accountRequest('reset-password', { token: resetToken, new_password: password })
      } else {
        await accountRequest('change-password', { password: readField(form, 'current'), new_password: password })
      }
      target.reset()
      setNotice(resetToken ? 'Password updated. You can now sign in.' : 'Password updated.')
      await refresh()
      accountChanged()
    } catch {
      setError('Password update failed. Check the current password or request a fresh reset link.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form className="account-form" onSubmit={submit}>
        {!resetToken && <label>Current password<input type="password" name="current" autoComplete="current-password" required maxLength={128} /></label>}
        <label>New password<input type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
        <label>Repeat new password<input type="password" name="repeat" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
        <button className="button primary" disabled={busy}><KeyRound size={16} aria-hidden="true" />Change password</button>
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="account-error" role="alert">{error}</p>}
    </>
  )
}

export function PasswordPage() {
  const { account } = useAccount()
  const [resetToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('reset') ?? undefined)
  useEffect(() => {
    if (resetToken) window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [resetToken])
  return (
    <AccountPage title={resetToken ? 'Set a new password' : 'Your password'}>
      {resetToken || account ? <PasswordEditor resetToken={resetToken} /> : <Credentials initial="reset" />}
      {resetToken && <Link className="text-link" to="/sign-in">Go to sign in</Link>}
    </AccountPage>
  )
}

function profileText(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function socialLink(value: string) {
  if (!value) return ''
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use an HTTPS link.')
  return url.href
}

export function ProfilePage() {
  const { account, loading } = useAccount()
  if (loading) return <AccountPage title="Profile"><p role="status">Loading your account…</p></AccountPage>
  if (!account) return <AccountPage title="Profile"><Link className="text-link" to="/sign-in">Sign in to see your profile</Link></AccountPage>
  return <ProfileDetails key={account.id} account={account} />
}

function ProfileDetails({ account }: { account: Account }) {
  const { refresh } = useAccount()
  const { email, profile: metadata } = account
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const name = profileText(metadata.full_name)
  const gender = profileText(metadata.gender)
  const mobile = profileText(metadata.profile_phone)
  const website = profileText(metadata.website)
  const linkedin = profileText(metadata.linkedin)
  const github = profileText(metadata.github)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setNote('')
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      await accountRequest('profile', {
        full_name: readField(form, 'name').trim(),
        gender: readField(form, 'gender'),
        profile_phone: readField(form, 'mobile').trim(),
        website: socialLink(readField(form, 'website').trim()),
        linkedin: socialLink(readField(form, 'linkedin').trim()),
        github: socialLink(readField(form, 'github').trim()),
      }, 'PUT')
      await refresh()
      setNote('Profile saved.')
      setEditing(false)
    } catch {
      setError('Could not save the profile. Check that links use HTTPS and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setNote('')
    setError('')
    const password = readField(new FormData(event.currentTarget), 'password')
    try {
      await accountRequest('deletion', { password })
      await refresh()
      accountChanged()
      window.location.replace('/')
    } catch (failure) {
      setError(failure instanceof AccountRequestError && failure.status === 403
        ? 'That password did not confirm your account.'
        : 'Could not confirm deletion. Check your session before trying again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountPage title="Profile">
      <span className="feature-icon"><UserRound size={23} aria-hidden="true" /></span>
      <h2>{name || 'Your account'}</h2>
      <p>{email}</p>
      {note && <p role="status">{note}</p>}
      {error && <p className="account-error" role="alert">{error}</p>}
      {editing ? (
        <>
          <form className="account-form" onSubmit={save}>
            <label>Name<input name="name" autoComplete="name" defaultValue={name} maxLength={80} /></label>
            <label>Gender (optional)
              <select name="gender" defaultValue={gender}>
                <option value="">Prefer not to say</option><option>Woman</option><option>Man</option><option>Non-binary</option><option>Self-described</option>
              </select>
            </label>
            <label>Mobile number (optional)<input name="mobile" type="tel" autoComplete="tel" defaultValue={mobile} maxLength={25} /></label>
            <label>Website (optional)<input name="website" type="url" defaultValue={website} maxLength={300} /></label>
            <label>LinkedIn (optional)<input name="linkedin" type="url" defaultValue={linkedin} maxLength={300} /></label>
            <label>GitHub (optional)<input name="github" type="url" defaultValue={github} maxLength={300} /></label>
            <button className="button primary" disabled={busy}>Save profile</button>
          </form>
          <button className="text-link" type="button" onClick={() => setEditing(false)}>Close editor</button>
          <details className="account-details">
            <summary>Change password</summary>
            <PasswordEditor />
            <Link className="text-link" to={recoveryPath}>Reset or set a password</Link>
          </details>
          <details className="account-details">
            <summary>Delete account</summary>
            <p>Deletion permanently removes this account and its profile. Confirm your current Leaf Lab password. If you use Google only, set a password through the reset flow first.</p>
            <form className="account-form" onSubmit={remove}>
              <label>Current password<input type="password" name="password" autoComplete="current-password" required maxLength={128} /></label>
              <button className="button secondary danger-button" disabled={busy}><Trash2 size={16} aria-hidden="true" />Delete my account</button>
            </form>
          </details>
        </>
      ) : (
        <>
          <dl className="project-credits">
            {[[ 'Gender', gender ], [ 'Mobile', mobile ], [ 'Website', website ], [ 'LinkedIn', linkedin ], [ 'GitHub', github ]]
              .filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <button className="button secondary" type="button" onClick={() => setEditing(true)}>Edit profile</button>
        </>
      )}
      <button className="text-link account-signout" type="button" onClick={async () => {
        try {
          await accountRequest('logout')
          await refresh()
          accountChanged()
        } catch {
          setError('Could not finish signing out.')
        }
      }}><LogOut size={16} aria-hidden="true" /> Sign out</button>
    </AccountPage>
  )
}

export function AccountLink() {
  const { account } = useAccount()
  const name = profileText(account?.profile.full_name).trim().split(/\s+/)[0] ?? ''
  return (
    <Link className="icon-button account-nav" to={account ? '/profile' : '/sign-in'}
      aria-label={account ? (name ? name + ' · Profile' : 'Profile') : 'Sign in'}>
      <UserRound size={19} aria-hidden="true" />
      <span>{account ? name || 'Profile' : 'Sign in'}</span>
    </Link>
  )
}
