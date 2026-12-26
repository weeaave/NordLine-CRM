import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import type { Role } from '../types'

export function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const { user, profile, loading, configured } = useAuth()

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
        <span>Loading</span>
      </div>
    )
  }

  if (!configured) return <Navigate to="/setup" replace />
  if (!user) return <Navigate to="/login" replace />

  if (!profile) {
    return (
      <div className="loading">
        <div className="box">
          <h2 style={{ marginBottom: 8 }}>No access</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            Your account has no assigned role. Ask the owner to create a row for{' '}
            <code>{user.id}</code> in <code>public.profiles</code>.
          </p>
        </div>
      </div>
    )
  }

  if (roles && !roles.includes(profile.role)) return <Navigate to="/" replace />
  return <Outlet />
}

export function PublicOnlyRoute() {
  const { user, loading, configured } = useAuth()
  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    )
  }
  if (!configured) return <Navigate to="/setup" replace />
  if (user) return <Navigate to="/" replace />
  return <Outlet />
}
