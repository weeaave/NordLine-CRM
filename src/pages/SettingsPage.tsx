import { useEffect, useState } from 'react'
import { Save, RefreshCw, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { ROLE_LABELS } from '../lib/constants'
import type { Profile, Role } from '../types'

const ROLES: Role[] = ['owner', 'admin', 'master']

export function SettingsPage() {
  const { profile: me, refreshProfile } = useAuth()
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [uid, setUid] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<Role>('master')
  const [creating, setCreating] = useState(false)

  const load = async () => {
    setLoading(true)
    const { data, error: err } = await supabase
      .from('profiles')
      .select('id, full_name, role, created_at')
      .order('created_at', { ascending: true })
      .limit(200)
    if (err) setError(err.message)
    else {
      setProfiles((data as Profile[]) || [])
      setError(null)
    }
    setLoading(false)
  }

  useEffect(() => {
    void load()
  }, [])

  const saveProfile = async (id: string, patch: Partial<Pick<Profile, 'full_name' | 'role'>>) => {
    setBusyId(id)
    setError(null)
    setNotice(null)
    const { error: err } = await supabase.from('profiles').update(patch).eq('id', id)
    setBusyId(null)
    if (err) {
      setError(err.message)
      return
    }
    setProfiles(prev => prev.map(p => (p.id === id ? { ...p, ...patch } : p)))
    if (me?.id === id) await refreshProfile()
    setNotice('Profile saved.')
  }

  const addProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanUid = uid.trim()
    if (!cleanUid) return
    setCreating(true)
    setError(null)
    setNotice(null)
    const { data, error: err } = await supabase
      .from('profiles')
      .insert({ id: cleanUid, full_name: fullName.trim(), role })
      .select('id, full_name, role, created_at')
      .single()
    setCreating(false)
    if (err) {
      setError(err.message.includes('duplicate') ? 'A profile with this UID already exists.' : err.message)
      return
    }
    setProfiles(prev => [...prev, data as Profile])
    setUid('')
    setFullName('')
    setRole('master')
    setNotice('Team member added.')
  }

  return (
    <div>
      <header className="page-head">
        <div>
          <div className="eyebrow">Owner view</div>
          <h1>Team</h1>
          <div className="page-note">{profiles.length} profiles · permissions enforced by Supabase RLS</div>
        </div>
        <div className="toolbar">
          <button className="btn" onClick={() => void load()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </header>

      {error && <div className="alert err">{error}</div>}
      {notice && <div className="alert ok">{notice}</div>}

      <div className="team-grid">
        <section className="sheet">
          <div className="db-panel-head">
            <span>Members</span>
            <span className="muted">role</span>
          </div>
          {loading ? (
            <div className="empty">Loading team…</div>
          ) : profiles.length === 0 ? (
            <div className="empty">No profiles</div>
          ) : profiles.map(profile => (
            <ProfileRow
              key={profile.id}
              profile={profile}
              isSelf={profile.id === me?.id}
              busy={busyId === profile.id}
              onSave={patch => saveProfile(profile.id, patch)}
            />
          ))}
        </section>

        <section className="sheet">
          <div className="db-panel-head">
            <span>Add member</span>
          </div>
          <div className="db-panel-body">
            <form className="form" onSubmit={addProfile}>
              <label className="field-label">
                <span>Auth user UID</span>
                <input
                  className="field"
                  value={uid}
                  onChange={e => setUid(e.target.value)}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  required
                />
              </label>
              <label className="field-label">
                <span>Name</span>
                <input
                  className="field"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Full name"
                />
              </label>
              <label className="field-label">
                <span>Role</span>
                <select className="field" value={role} onChange={e => setRole(e.target.value as Role)}>
                  {ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </label>
              <div className="form-actions">
                <button className="btn primary" type="submit" disabled={creating || !uid.trim()}>
                  <UserPlus size={14} /> {creating ? 'Adding…' : 'Add member'}
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>
    </div>
  )
}

function ProfileRow({ profile, isSelf, busy, onSave }: {
  profile: Profile
  isSelf: boolean
  busy: boolean
  onSave: (patch: Partial<Pick<Profile, 'full_name' | 'role'>>) => Promise<void>
}) {
  const [name, setName] = useState(profile.full_name)
  const [role, setRole] = useState<Role>(profile.role)
  const changed = name !== profile.full_name || role !== profile.role

  useEffect(() => {
    setName(profile.full_name)
    setRole(profile.role)
  }, [profile.full_name, profile.role])

  return (
    <div className="team-row">
      <div className="team-avatar">{(profile.full_name || 'U').slice(0, 1).toUpperCase()}</div>
      <div style={{ minWidth: 0 }}>
        <input
          className="field"
          style={{ height: 30 }}
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Full name"
          aria-label={`Name for ${profile.id}`}
        />
        <div className="team-uid" title={profile.id}>{profile.id}{isSelf ? ' · you' : ''}</div>
      </div>
      <div>
        <select
          className="field"
          style={{ height: 30 }}
          value={role}
          onChange={e => setRole(e.target.value as Role)}
          disabled={isSelf}
          aria-label={`Role for ${profile.full_name || profile.id}`}
        >
          {ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
      </div>
      <div className="row-actions">
        <button
          className="btn sm"
          disabled={!changed || busy}
          onClick={() => void onSave({ full_name: name.trim(), role })}
        >
          <Save size={13} /> {busy ? '…' : 'Save'}
        </button>
      </div>
    </div>
  )
}
