import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Users, Wallet, ClipboardList, UserCheck, type LucideIcon } from 'lucide-react'
import { fetchChartSeries } from '../lib/data'
import { growth, type Bucket, type Granularity } from '../lib/analytics'
import { money } from '../lib/constants'
import { cx } from '../lib/cx'
import { AreaChart, ColumnChart, DeltaBadge, type ChartPoint } from '../components/Charts'

type ClientMetric = 'clients' | 'active_clients'
type RevenueMetric = 'earnings' | 'pipeline'

type MetricKey = 'clients' | 'active_clients' | 'earnings' | 'pipeline' | 'orders'

const STAT_CARDS: Array<{
  key: MetricKey
  monthLabel: string
  yearLabel: string
  icon: LucideIcon
  format?: (n: number) => string
}> = [
  { key: 'clients', monthLabel: 'New clients this month', yearLabel: 'New clients this year', icon: Users },
  { key: 'active_clients', monthLabel: 'Active clients', yearLabel: 'Active clients', icon: UserCheck },
  { key: 'earnings', monthLabel: 'Earnings this month', yearLabel: 'Earnings this year', icon: Wallet, format: money },
  { key: 'orders', monthLabel: 'Work orders', yearLabel: 'Work orders', icon: ClipboardList },
]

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
    fetchChartSeries(granularity)
      .then(result => {
        if (!active) return
        setSeries(result)
        setError(null)
        setLoading(false)
      })
      .catch(err => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Could not load chart series')
        setLoading(false)
      })
    return () => { active = false }
  }, [granularity])

  const current = series[series.length - 1]
  const previous = series[series.length - 2]
  const compare = granularity === 'month' ? 'vs prev month' : 'vs prev year'

  const delta = (key: MetricKey) =>
    growth(Number(current?.[key] ?? 0), Number(previous?.[key] ?? 0))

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
            <Toggle value={granularity === 'month'} onClick={() => setGranularity('month')}>Monthly</Toggle>
            <Toggle value={granularity === 'year'} onClick={() => setGranularity('year')}>Yearly</Toggle>
          </div>
        </div>
      </header>

      {error && <div className="alert err">{error}</div>}

      <div className="section-swap" key={granularity}>
        <div className="chart-stats">
          {STAT_CARDS.map(card => {
            const Icon = card.icon
            return (
              <ChartStat
                key={card.key}
                label={granularity === 'month' ? card.monthLabel : card.yearLabel}
                value={Number(current?.[card.key] ?? 0)}
                delta={delta(card.key)}
                caption={compare}
                format={card.format}
                icon={<Icon size={15} />}
              />
            )
          })}
        </div>

        {loading ? (
          <div className="sheet"><div className="empty">Crunching the numbers…</div></div>
        ) : (
          <div className="chart-panels">
            <section className="chart-panel">
              <div className="chart-panel-head">
                <div>
                  <h3>Clients</h3>
                  <div className="chart-sub">
                    <DeltaBadge value={delta(clientMetric)} />
                    <span className="muted">{compare}</span>
                  </div>
                </div>
                <div className="segmented sm">
                  <Toggle value={clientMetric === 'clients'} onClick={() => setClientMetric('clients')}>New</Toggle>
                  <Toggle value={clientMetric === 'active_clients'} onClick={() => setClientMetric('active_clients')}>Active</Toggle>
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
                    <DeltaBadge value={delta(revenueMetric)} />
                    <span className="muted">{compare}</span>
                  </div>
                </div>
                <div className="segmented sm">
                  <Toggle value={revenueMetric === 'earnings'} onClick={() => setRevenueMetric('earnings')}>Collected</Toggle>
                  <Toggle value={revenueMetric === 'pipeline'} onClick={() => setRevenueMetric('pipeline')}>Pipeline</Toggle>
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

function Toggle({ value, onClick, children }: {
  value: boolean
  onClick: () => void
  children: ReactNode
}) {
  return <button className={cx('segment', value && 'active')} onClick={onClick}>{children}</button>
}

function ChartStat({ label, value, delta, caption, format = String, icon }: {
  label: string
  value: number
  delta: number | null
  caption: string
  format?: (n: number) => string
  icon: ReactNode
}) {
  return (
    <div className="chart-stat">
      <div className="chart-stat-head">
        <span className="summary-label">{label}</span>
        <span className="chart-stat-icon">{icon}</span>
      </div>
      <div className="chart-stat-val num">{format(value)}</div>
      <div className="chart-stat-foot">
        <DeltaBadge value={delta} />
        <span className="muted">{caption}</span>
      </div>
    </div>
  )
}
