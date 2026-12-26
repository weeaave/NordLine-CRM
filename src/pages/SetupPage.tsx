import Noise from '../components/reactbits/Noise'

export function SetupPage() {
  return (
    <div className="auth-page">
      <Noise opacity={0.012} fps={0} fixed style={{ pointerEvents: 'none' }} />
      <div className="auth-card wide">
        <div className="auth-head">
          <div className="logo-mark">NL</div>
          <div>
            <div className="logo-name">NordLine</div>
            <div className="logo-sub">WORKSHOP CRM</div>
          </div>
        </div>

        <div className="eyebrow">Initial configuration</div>
        <h1 style={{ marginBottom: 4 }}>Connect Supabase</h1>
        <p className="page-note">The dashboard stays locked until a Supabase project is connected.</p>

        <ol className="steps">
          <li>Create a project at <a href="https://supabase.com" target="_blank" rel="noreferrer">supabase.com</a>.</li>
          <li>Copy <code>.env.example</code> to <code>.env</code> and set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> from Settings → API.</li>
          <li>Run <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li>
          <li>Create a user in Authentication → Users.</li>
          <li>
            Assign the owner role:
            <pre className="code-block">{`insert into public.profiles (id, full_name, role)
values ('<auth-user-uuid>', 'Owner', 'owner');`}</pre>
          </li>
          <li>Restart <code>npm run dev</code>.</li>
        </ol>
      </div>
    </div>
  )
}
