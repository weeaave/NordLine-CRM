import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Users, BarChart3, LineChart, Database, Settings2,
  LogOut, Menu, X, type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { ROLE_LABELS } from '../lib/constants'
import { cx } from '../lib/cx'
import Noise from './reactbits/Noise'

const NAV: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean; ownerOnly?: boolean }> = [
  { to: '/', label: 'Work orders', icon: LayoutDashboard, end: true },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, ownerOnly: true },
  { to: '/charts', label: 'Charts', icon: LineChart, ownerOnly: true },
  { to: '/database', label: 'Database', icon: Database, ownerOnly: true },
  { to: '/settings', label: 'Team', icon: Settings2, ownerOnly: true },
]

export function AppLayout() {
  const { profile, signOut, isRole } = useAuth()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  const leave = async () => {
    await signOut()
    navigate('/login')
  }

  const navClass = ({ isActive }: { isActive: boolean }) => cx('rail-link', isActive && 'active')

  const close = () => setOpen(false)

  return (
    <div className={cx('shell', open && 'menu-open')}>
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
          {NAV.filter(item => !item.ownerOnly || isRole('owner')).map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={navClass}
              onClick={close}
            >
              <item.icon size={15} /> <span>{item.label}</span>
            </NavLink>
          ))}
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
