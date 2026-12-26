# NordLine CRM

Work-order and client tracking for a car detailing workshop, with Supabase Auth, role-based access, owner analytics and an in-browser database editor.

## What's inside

- **Work orders** — stages from `new` to `paid`, search, stage counters, quick stage switching, and collected revenue.
- **Clients** — contact details, vehicles, visit counts, spending, and notes.
- **Analytics & Charts** — revenue, pipeline, average ticket, breakdowns by master and service, plus monthly/yearly client and earnings dynamics.
- **Database editor** — browse, insert, edit and delete rows, and add, rename or drop columns on `orders` and `clients` right from the UI.
- **Roles** — owner, admin and master, enforced with Supabase Auth and Postgres row-level security. Masters never see prices.
- **Server-side lists** — 50 rows per page with SQL-side counts and aggregates, plus trigram indexes for search.

## Stack

React 19 · TypeScript · Vite · Supabase (Postgres, Auth, RLS) · React Router · Lucide icons · hand-written SVG charts

## Getting started

1. Install dependencies:

```bash
npm install
```

2. Create `.env` from `.env.example` and fill in your Supabase project URL and **publishable / anon** key:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

Never put a `service_role` key or any `sb_secret_...` value in `.env`, `src/` or git. Those keys bypass row-level security and give full database access. If a secret key was ever pasted into frontend code or committed, rotate it in Supabase → Settings → API.

3. Open `supabase/schema.sql` in the Supabase SQL Editor and run it. It creates the tables, indexes, RLS policies, owner-only schema-management functions, and the paginated/aggregation RPCs. No demo rows are inserted. At the end it reloads the PostgREST schema cache.

If you re-run the SQL later, you can refresh the API cache on its own with:

```sql
notify pgrst, 'reload schema';
```

4. Create a user in Supabase → Authentication → Users, then give them the owner role:

```sql
insert into public.profiles (id, full_name, role)
values ('<auth-user-uuid>', 'Owner', 'owner');
```

Without a row in `public.profiles`, the app redirects to `/setup` instead of opening an unprotected dashboard.

5. Start the dev server:

```bash
npm run dev
```

Production build:

```bash
npm run build
```

## Roles

| Role | Can do |
| --- | --- |
| `owner` | Everything: analytics, charts, database editor, column changes, team management |
| `admin` | Create and update work orders and clients |
| `master` | Read-only access to orders and clients, with financial figures hidden |

Access checks live in Postgres RLS policies, column grants and views — not only in the UI. `authenticated` has no direct `SELECT` on `orders.price` or `clients.total_spent`; both are exposed through `orders_read` and `clients_read`, which return `null` for money columns when the caller's role is `master`. Self-registration always creates a `master` profile, so nobody can grant themselves `owner` or `admin` through the API.

## Database notes

Lists come from `orders_page` and `clients_page`; dashboards use `orders_summary`, `analytics_summary` and `chart_series` so the browser never pulls whole tables. Until PostgREST picks up a fresh `schema.sql`, those RPC calls can return `PGRST202` — the frontend falls back to reads from `orders_read` / `clients_read` with a 50,000-row cap. Run `notify pgrst, 'reload schema';` to get back on the RPC path.

`db_add_column`, `db_rename_column`, `db_drop_column` and `db_rows` are owner-only and limited to `orders` and `clients`. Identifiers are quoted with `format('%I')`, defaults with `format('%L')`.
