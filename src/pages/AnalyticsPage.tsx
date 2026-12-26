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
    void fetchAnalyticsSummary().then(result => {
      if (!active) return
      setSummary(result)
      setError(null)
      setLoading(false)
    }).catch(err => {
      if (!active) return
      setError(err instanceof Error ? err.message : 'Failed to load analytics')
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const maxMaster = Math.max(...summary.by_master.map(r => Number(r.sum)), 1)
  const maxService = Math.max(...summary.by_service.map(r => Number(r.sum)), 1)

  return (
    <div>
      <header className="page-head">
        <div>
          <div className="eyebrow">Owner view</div>
          <h1>Analytics</h1>
          <div className="page-note">Revenue and workload across the workshop</div>
        </div>
      </header>

      {error && <div className="alert err">{error}</div>}

      <div className="metrics">
        <div className="metric">
          <div className="summary-label">Collected</div>
          <div className="summary-val">{money(summary.collected)}</div>
        </div>
        <div className="metric">
          <div className="summary-label">Pipeline</div>
          <div className="summary-val">{money(summary.pipeline)}</div>
        </div>
        <div className="metric">
          <div className="summary-label">Orders</div>
          <div className="summary-val">{Number(summary.order_count).toLocaleString('en-US')}</div>
        </div>
        <div className="metric">
          <div className="summary-label">Average ticket</div>
          <div className="summary-val">{money(summary.average_ticket)}</div>
        </div>
      </div>

      {loading ? (
        <div className="sheet"><div className="empty">Loading analytics…</div></div>
      ) : (
        <div className="bars">
          <div className="bar-panel">
            <h3>By master</h3>
            {summary.by_master.map((row, i) => (
              <div className="bar-item" key={row.name}>
                <span className="bar-name">{row.name}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${(Number(row.sum) / maxMaster) * 100}%`, animationDelay: `${i * 30}ms` }}
                  />
                </div>
                <span className="bar-val">{money(row.sum)}</span>
              </div>
            ))}
          </div>
          <div className="bar-panel">
            <h3>By service</h3>
            {summary.by_service.length === 0 ? (
              <p className="muted" style={{ fontSize: 12 }}>No records yet.</p>
            ) : summary.by_service.map((row, i) => (
              <div className="bar-item" key={row.name}>
                <span className="bar-name" title={row.name}>{row.name}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill alt"
                    style={{ width: `${(Number(row.sum) / maxService) * 100}%`, animationDelay: `${i * 30}ms` }}
                  />
                </div>
                <span className="bar-val">{money(row.sum)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
