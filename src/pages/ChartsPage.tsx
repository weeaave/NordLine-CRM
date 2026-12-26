import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Users, Wallet, ClipboardList, UserCheck } from 'lucide-react'
import { fetchChartSeries } from '../lib/data'
import { growth, type Bucket, type Granularity } from '../lib/analytics'
import { money } from '../lib/constants'
import { AreaChart, ColumnChart, DeltaBadge, useCountUp, type ChartPoint } from '../components/Charts'

type ClientMetric = 'clients' | 'active_clients'
type RevenueMetric = 'earnings' | 'pipeline'

export function ChartsPage() {
  const [granularity, setGranularity] = useState<Granularity>('month')
  const [clientMetric, setClientMetric] = useState<ClientMetric>('clients')
  const [revenueMetric, setRevenueMetric] = useState<RevenueMetric>('earnings')
  const [series, setSeries] = useState<Bucket[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    void fetchChartSeries(granularity).then(result => {
      if (!active) return
      setSeries(result)
      setError(null)
      setLoading(false)
    }).catch(err => {
      if (!active) return
      setError(err instanceof Error ? err.message : 'Failed to load charts')
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [granularity])

  const current = series[series.length - 1]
  const previous = series[series.length - 2]
  const compare = granularity === 'month' ? 'vs prev month' : 'vs prev year'

  const clientData: ChartPoint[] = useMemo(
    () => series.map(b => ({
      label: b.label,
      value: Number(b[clientMetric]),
      detail: `${b.orders} orders`,
    })),
    [series, clientMetric]
  )

  const revenueData: ChartPoint[] = useMemo(
    () => series.map(b => ({
      label: b.label,
      value: Number(b[revenueMetric]),
      detail: `${b.orders} orders`,
    })),
    [series, revenueMetric]
  )

  return (
    <div>
      <header className="page-head">
        <div>
          <div className="eyebrow">Owner view</div>
          <h1>Charts</h1>
          <div className="page-note">Client base and revenue dynamics</div>
        </div>
        <div className="toolbar">
          <div className="segmented" role="tablist" aria-label="Period">
            <button
              className={'segment' + (granularity === 'month' ? ' active' : '')}
              onClick={() => setGranularity('month')}
              role="tab"
              aria-selected={granularity === 'month'}
            >
              Monthly
            </button>
            <button
              className={'segment' + (granularity === 'year' ? ' active' : '')}
              onClick={() => setGranularity('year')}
              role="tab"
              aria-selected={granularity === 'year'}
            >
              Yearly
            </button>
          </div>
        </div>
      </header>

      {error && <div className="alert err">{error}</div>}

      <div className="section-swap" key={granularity}>
        <div className="chart-stats">
          <ChartStat
            label={granularity === 'month' ? 'New clients this month' : 'New clients this year'}
            value={Number(current?.clients ?? 0)}
            delta={growth(Number(current?.clients ?? 0), Number(previous?.clients ?? 0))}
            caption={compare}
            icon={<Users size={15} />}
          />
          <ChartStat
            label="Active clients"
            value={Number(current?.active_clients ?? 0)}
            delta={growth(Number(current?.active_clients ?? 0), Number(previous?.active_clients ?? 0))}
            caption={compare}
            icon={<UserCheck size={15} />}
          />
          <ChartStat
            label={granularity === 'month' ? 'Earnings this month' : 'Earnings this year'}
            value={Number(current?.earnings ?? 0)}
            delta={growth(Number(current?.earnings ?? 0), Number(previous?.earnings ?? 0))}
            caption={compare}
            format={money}
            icon={<Wallet size={15} />}
          />
          <ChartStat
            label="Work orders"
            value={Number(current?.orders ?? 0)}
            delta={growth(Number(current?.orders ?? 0), Number(previous?.orders ?? 0))}
            caption={compare}
            icon={<ClipboardList size={15} />}
          />
        </div>

        {loading ? (
          <div className="sheet"><div className="empty">Loading charts…</div></div>
        ) : (
          <div className="chart-panels">
            <section className="chart-panel">
              <div className="chart-panel-head">
                <div>
                  <h3>Clients</h3>
                  <div className="chart-sub">
                    <DeltaBadge value={growth(Number(current?.[clientMetric] ?? 0), Number(previous?.[clientMetric] ?? 0))} />
                    <span className="muted">{compare}</span>
                  </div>
                </div>
                <div className="segmented sm">
                  <button
                    className={'segment' + (clientMetric === 'clients' ? ' active' : '')}
                    onClick={() => setClientMetric('clients')}
                  >
                    New
                  </button>
                  <button
                    className={'segment' + (clientMetric === 'active_clients' ? ' active' : '')}
                    onClick={() => setClientMetric('active_clients')}
                  >
                    Active
                  </button>
                </div>
              </div>
              <div className="section-swap" key={clientMetric}>
                <ColumnChart data={clientData} format={String} />
              </div>
            </section>

            <section className="chart-panel">
              <div className="chart-panel-head">
                <div>
                  <h3>Earnings</h3>
                  <div className="chart-sub">
                    <DeltaBadge value={growth(Number(current?.[revenueMetric] ?? 0), Number(previous?.[revenueMetric] ?? 0))} />
                    <span className="muted">{compare}</span>
                  </div>
                </div>
                <div className="segmented sm">
                  <button
                    className={'segment' + (revenueMetric === 'earnings' ? ' active' : '')}
                    onClick={() => setRevenueMetric('earnings')}
                  >
                    Collected
                  </button>
                  <button
                    className={'segment' + (revenueMetric === 'pipeline' ? ' active' : '')}
                    onClick={() => setRevenueMetric('pipeline')}
                  >
                    Pipeline
                  </button>
                </div>
              </div>
              <div className="section-swap" key={revenueMetric}>
                <AreaChart data={revenueData} format={money} />
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

function ChartStat({ label, value, delta, caption, format = String, icon }: {
  label: string
  value: number
  delta: number | null
  caption: string
  format?: (n: number) => string
  icon: ReactNode
}) {
  const animated = useCountUp(value)

  return (
    <div className="chart-stat">
      <div className="chart-stat-head">
        <span className="summary-label">{label}</span>
        <span className="chart-stat-icon">{icon}</span>
      </div>
      <div className="chart-stat-val num">{format(Math.round(animated))}</div>
      <div className="chart-stat-foot">
        <DeltaBadge value={delta} />
        <span className="muted">{caption}</span>
      </div>
    </div>
  )
}
