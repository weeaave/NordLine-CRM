import { useEffect, useState, type CSSProperties } from 'react'
import { formatDelta } from '../lib/analytics'

export function useCountUp(target: number, duration = 650) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target)
      return
    }
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(target * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return value
}

export function DeltaBadge({ value }: { value: number | null }) {
  const tone = value === null ? '' : value > 0 ? ' up' : value < 0 ? ' down' : ''
  const arrow = value !== null && value !== 0 ? (value > 0 ? '▲' : '▼') : ''
  return (
    <span className={'delta' + tone}>
      {arrow && <span className="delta-arrow">{arrow}</span>}
      {formatDelta(value)}
    </span>
  )
}

export type ChartPoint = {
  label: string
  value: number
  detail?: string
}

export function ColumnChart({ data, format }: { data: ChartPoint[]; format: (n: number) => string }) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(...data.map(d => d.value), 1)

  return (
    <div className="chart-canvas">
      <div className="chart-guides">
        {[100, 50, 0].map(level => (
          <div className="chart-guide" key={level}>
            <span>{format(Math.round((max * level) / 100))}</span>
          </div>
        ))}
      </div>
      <div className="chart-body" onMouseLeave={() => setActive(null)}>
        {data.map((point, index) => {
          const pct = (point.value / max) * 100
          return (
            <div
              className={'chart-col' + (active === index ? ' active' : '')}
              key={`${point.label}-${index}`}
              style={{ '--bar-h': `${pct}%` } as CSSProperties}
              onMouseEnter={() => setActive(index)}
            >
              <div
                className="chart-bar"
                style={{ animationDelay: `${index * 22}ms` }}
              />
              <span className="chart-x">{point.label}</span>
              {active === index && (
                <div className="chart-tip">
                  <strong>{format(point.value)}</strong>
                  {point.detail && <span>{point.detail}</span>}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function AreaChart({ data, format }: { data: ChartPoint[]; format: (n: number) => string }) {
  const [active, setActive] = useState<number | null>(null)
  const width = 600
  const height = 190
  const padX = 10
  const padY = 14
  const max = Math.max(...data.map(d => d.value), 1)
  const usableW = width - padX * 2
  const usableH = height - padY * 2

  const points = data.map((point, index) => ({
    x: padX + (data.length > 1 ? (index / (data.length - 1)) * usableW : usableW / 2),
    y: padY + usableH - (point.value / max) * usableH,
    point,
  }))

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const area = points.length
    ? `${line} L ${points[points.length - 1].x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`
    : ''

  const current = active === null ? null : points[active]

  return (
    <div className="chart-canvas">
      <div className="chart-guides">
        {[100, 50, 0].map(level => (
          <div className="chart-guide" key={level}>
            <span>{format(Math.round((max * level) / 100))}</span>
          </div>
        ))}
      </div>
      <div className="area-wrap" onMouseLeave={() => setActive(null)}>
        <svg className="area-svg" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {area && <path className="area-fill" d={area} />}
          {line && <path className="area-line" d={line} />}
          {points.map((p, index) => (
            <g key={index}>
              <circle
                className="area-dot"
                cx={p.x}
                cy={p.y}
                r={active === index ? 4 : 2.5}
                style={{ animationDelay: `${180 + index * 22}ms` }}
              />
              <rect
                x={p.x - usableW / Math.max(1, data.length - 1) / 2}
                y={0}
                width={usableW / Math.max(1, data.length - 1)}
                height={height}
                fill="transparent"
                onMouseEnter={() => setActive(index)}
              />
            </g>
          ))}
          {current && (
            <line className="area-cross" x1={current.x} y1={0} x2={current.x} y2={height} />
          )}
        </svg>
        <div className="area-labels">
          {data.map((point, index) => (
            <span key={`${point.label}-${index}`}>{point.label}</span>
          ))}
        </div>
        {current && (
          <div
            className="chart-tip area-tip"
            style={{
              left: `${(current.x / width) * 100}%`,
              top: `${(current.y / height) * 100}%`,
            }}
          >
            <strong>{format(current.point.value)}</strong>
            {current.point.detail && <span>{current.point.detail}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
