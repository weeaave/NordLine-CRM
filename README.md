# NordLine CRM

A small, practical CRM for a car detailing workshop — built to track work orders, clients, revenue and staff workload without drowning in spreadsheets.

Everything lives in one place: a daily board for orders, a client directory, owner-only analytics and charts, and a built-in database editor for people who are comfortable changing the schema directly.

## What's inside

- **Work orders** — stages from `new` to `paid`, search, stage counters, quick stage switching, and collected revenue.
- **Clients** — contact details, vehicles, visit counts, spending, and notes.
- **Analytics & Charts** — revenue, pipeline, average ticket, breakdowns by master and service, plus monthly/yearly client and earnings dynamics.
- **Database editor** — browse, insert, edit and delete rows, and add, rename or drop columns on `orders` and `clients` right from the UI.
- **Roles** — owner, admin and master, enforced with Supabase Auth and Postgres row-level security. Masters never see prices.
- **Built for growth** — server-side pagination and SQL aggregates, debounced search with trigram indexes, so thousands of records still open fast.

## Stack

React 19 · TypeScript · Vite · Supabase (Postgres, Auth, RLS) · React Router · Lucide icons · hand-written SVG charts

No chart library, no Tailwind, no heavy UI framework — just a small, readable codebase with a dark industrial palette.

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

3. Open `supabase/schema.sql` in the Supabase SQL Editor and run it. It creates the tables, indexes, RLS policies, seed rows, owner-only schema-management functions, and the paginated/aggregation RPCs. At the end it reloads the PostgREST schema cache.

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

## Notes on the database layer

List screens fetch 50 rows per page via `nl_orders_page` and `nl_clients_page` with a server-side total count. Dashboards and charts use `nl_orders_summary`, `nl_analytics_summary` and `nl_chart_series`, which return a handful of aggregated rows instead of pulling whole tables into the browser. If those RPCs are missing from PostgREST's cache, the frontend falls back to paginated reads from the same views until the cache is refreshed.

Column changes (`nl_add_column`, `nl_rename_column`, `nl_drop_column`) and full grid reads (`nl_db_page`) are restricted to the `owner` role and a fixed whitelist of `orders` and `clients`. Column names, types and defaults go through `format()` quoting rather than string concatenation.
