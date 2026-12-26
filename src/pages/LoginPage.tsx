import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { supabaseConfigured } from '../lib/supabase'
import Noise from '../components/reactbits/Noise'

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const result = await signIn(email.trim(), password)
    setBusy(false)
    if (result.error) {
      setError(result.error === 'Invalid login credentials' ? 'Invalid email or password.' : result.error)
    }
  }

  return (
    <div className="auth-page">
      <Noise opacity={0.012} fps={0} fixed style={{ pointerEvents: 'none' }} />
      <div className="auth-card">
        <div className="auth-head">
          <div className="logo-mark">NL</div>
          <div>
            <div className="logo-name">NordLine</div>
            <div className="logo-sub">WORKSHOP CRM</div>
          </div>
        </div>

        <div className="eyebrow">Staff access</div>
        <h1 style={{ marginBottom: 18 }}>Sign in</h1>

        {!supabaseConfigured && (
          <div className="alert err">Supabase is not configured. See <code>/setup</code>.</div>
        )}

        <form className="form" onSubmit={submit}>
          <label className="field-label">
            <span>Email</span>
            <input
              className="field"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="staff@nordline.com"
              autoComplete="email"
              required
            />
          </label>
          <label className="field-label">
            <span>Password</span>
            <input
              className="field"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {error && <div className="alert err" style={{ marginBottom: 0 }}>{error}</div>}
          <button className="btn primary" type="submit" disabled={busy || !supabaseConfigured}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="auth-foot">ROLE-BASED ACCESS · SUPABASE RLS</div>
      </div>
    </div>
  )
}
