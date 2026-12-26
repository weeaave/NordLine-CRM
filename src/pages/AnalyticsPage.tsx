import { useEffect, useState } from 'react'
import { fetchAnalyticsSummary } from '../lib/data'
import type { AnalyticsSummary } from '../lib/analytics'
import { money } from '../lib/constants'

export function AnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary>({
    collected: 0,
    pipeline: 0,
    order_count: 0,
    average_ticket: 0,
    by_master: [],
    by_service: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchAnalyticsSummary()
      .then(result => {
        if (!active) return
        setSummary(result)
        setError(null)
        setLoading(false)
      })
      .catch(err => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Could not load analytics')
        setLoading(false)
      })
    return () => { active = false }
  }, [])

  // pipeline already includes paid orders; by_master sums every order's price once.
  const total = Number(summary.pipeline) || 1

  return (
    <div>
      <header className="page-head">
        <div>
          <div className="eyebrow">Workshop ledger</div>
          <h1>Analytics</h1>
          <div className="page-note">Revenue and workload across the workshop</div>
        </div>
      </header>

      {error && <div className="alert err">{error}</div>}

      <div className="ledger-totals">
        <div><span>Collected</span><strong>{money(summary.collected)}</strong></div>
        <div><span>Pipeline</span><strong>{money(summary.pipeline)}</strong></div>
        <div><span>Orders</span><strong>{Number(summary.order_count).toLocaleString('en-US')}</strong></div>
        <div><span>Average ticket</span><strong>{money(summary.average_ticket)}</strong></div>
      </div>

      {loading ? (
        <div className="sheet"><div className="empty">Totalling the workshop ledger…</div></div>
      ) : (
        <div className="ledger">
          <section>
            <h3>Master workload</h3>
            <table className="ledger-table">
              <thead>
                <tr><th>Master</th><th>Share</th><th className="num">Amount</th></tr>
              </thead>
              <tbody>
                {summary.by_master.map(row => {
                  const sum = Number(row.sum)
                  return (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td>
                        <div className="ledger-track"><i style={{ width: `${(sum / total) * 100}%` }} /></div>
                        <span className="ledger-pct">{Math.round((sum / total) * 100)}%</span>
                      </td>
                      <td className="num">{money(sum)}</td>
                    </tr>
                  )
                })}
                {summary.by_master.length === 0 && (
                  <tr><td colSpan={3} className="empty">No assigned work yet.</td></tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="ledger-services">
            <h3>Service mix</h3>
            <ol className="service-rank">
              {summary.by_service.map((row, index) => (
                <li key={row.name}>
                  <span className="num muted">{String(index + 1).padStart(2, '0')}</span>
                  <span>{row.name}</span>
                  <span className="num">{money(row.sum)}</span>
                </li>
              ))}
              {summary.by_service.length === 0 && <li className="muted">No services logged yet.</li>}
            </ol>
          </section>
        </div>
      )}
    </div>
  )
}
