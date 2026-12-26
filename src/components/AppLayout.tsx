import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Users, BarChart3, LineChart, Database, Settings2, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { ROLE_LABELS } from '../lib/constants'
import Noise from './reactbits/Noise'

export function AppLayout() {
  const { profile, signOut, isRole } = useAuth()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  const leave = async () => {
    await signOut()
    navigate('/login')
  }

  const navClass = ({ isActive }: { isActive: boolean }) =>
    'rail-link' + (isActive ? ' active' : '')

  const close = () => setOpen(false)

  return (
    <div className={'shell' + (open ? ' menu-open' : '')}>
      <Noise opacity={0.012} fps={0} fixed style={{ pointerEvents: 'none' }} />

      <aside className="rail">
        <div className="rail-head" onClick={() => { navigate('/'); close() }}>
          <div className="logo-mark">NL</div>
          <div>
            <div className="logo-name">NordLine</div>
            <div className="logo-sub">WORKSHOP CRM</div>
          </div>
        </div>

        <nav className="rail-nav">
          <NavLink to="/" end className={navClass} onClick={close}>
            <LayoutDashboard size={15} /> <span>Work orders</span>
          </NavLink>
          <NavLink to="/clients" className={navClass} onClick={close}>
            <Users size={15} /> <span>Clients</span>
          </NavLink>
          {isRole('owner') && (
            <>
              <NavLink to="/analytics" className={navClass} onClick={close}>
                <BarChart3 size={15} /> <span>Analytics</span>
              </NavLink>
              <NavLink to="/charts" className={navClass} onClick={close}>
                <LineChart size={15} /> <span>Charts</span>
              </NavLink>
              <NavLink to="/database" className={navClass} onClick={close}>
                <Database size={15} /> <span>Database</span>
              </NavLink>
              <NavLink to="/settings" className={navClass} onClick={close}>
                <Settings2 size={15} /> <span>Team</span>
              </NavLink>
            </>
          )}
        </nav>

        <div className="rail-foot">
          <div className="account">
            <div className="account-avatar">{(profile?.full_name || 'U').slice(0, 1).toUpperCase()}</div>
            <div style={{ minWidth: 0 }}>
              <div className="account-name">{profile?.full_name || 'Staff'}</div>
              <div className="account-role">{profile ? ROLE_LABELS[profile.role] : '—'}</div>
            </div>
          </div>
          <button className="btn" style={{ width: '100%' }} onClick={leave}>
            <LogOut size={14} /> <span>Sign out</span>
          </button>
        </div>
      </aside>

      {open && <button className="rail-overlay" aria-label="Close navigation" onClick={close} />}

      <div style={{ minWidth: 0 }}>
        <div className="top-strip">
          <button className="icon-btn" onClick={() => setOpen(v => !v)} aria-label="Toggle navigation">
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="logo-name">NordLine</div>
          {profile && <span className="muted">{ROLE_LABELS[profile.role]}</span>}
        </div>
        <main className="view">
          <div className="route-fade" key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
