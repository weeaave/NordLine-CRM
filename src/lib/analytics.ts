import type { Client, Order } from '../types'

export type Granularity = 'month' | 'year'

export type Bucket = {
  key: string
  label: string
  clients: number
  active_clients: number
  earnings: number
  pipeline: number
  orders: number
  average: number
}

export type OrdersSummary = {
  total_count: number
  new_count: number
  booked_count: number
  work_count: number
  paid_count: number
  collected: number
}

export type AnalyticsSummary = {
  collected: number
  pipeline: number
  order_count: number
  average_ticket: number
  by_master: Array<{ name: string; sum: number }>
  by_service: Array<{ name: string; sum: number }>
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const bucketKey = (iso: string, granularity: Granularity): string => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  if (granularity === 'year') return String(year)
  return `${year}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

const keysFor = (granularity: Granularity, count: number): string[] => {
  const now = new Date()
  const result: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    if (granularity === 'year') {
      result.push(String(now.getFullYear() - i))
    } else {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
      result.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
    }
  }
  return result
}

const labelFor = (key: string, granularity: Granularity): string => {
  if (granularity === 'year') return key
  return MONTHS[Number(key.slice(5)) - 1] ?? key
}

export function buildSeries(
  orders: Array<Pick<Order, 'created_at' | 'client_name' | 'stage' | 'price'>>,
  clients: Array<Pick<Client, 'created_at'>>,
  granularity: Granularity,
  count = granularity === 'month' ? 12 : 5
): Bucket[] {
  const keys = keysFor(granularity, count)
  const map = new Map<string, Bucket>()
  const active = new Map<string, Set<string>>()

  for (const key of keys) {
    map.set(key, {
      key,
      label: labelFor(key, granularity),
      clients: 0,
      active_clients: 0,
      earnings: 0,
      pipeline: 0,
      orders: 0,
      average: 0,
    })
    active.set(key, new Set())
  }

  for (const client of clients) {
    const bucket = map.get(bucketKey(client.created_at, granularity))
    if (bucket) bucket.clients += 1
  }

  for (const order of orders) {
    const bucket = map.get(bucketKey(order.created_at, granularity))
    if (!bucket) continue
    const price = Number(order.price || 0)
    bucket.orders += 1
    bucket.pipeline += price
    if (order.stage === 'paid') bucket.earnings += price
    const name = String(order.client_name || '').trim().toLowerCase()
    if (name) active.get(bucket.key)?.add(name)
  }

  return keys.map(key => {
    const bucket = map.get(key)!
    bucket.active_clients = active.get(key)?.size ?? 0
    bucket.average = bucket.orders ? Math.round(bucket.pipeline / bucket.orders) : 0
    return bucket
  })
}

export function growth(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / previous) * 100
}

export function formatDelta(value: number | null): string {
  if (value === null) return 'n/a'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

export const EMPTY_ORDERS_SUMMARY: OrdersSummary = {
  total_count: 0,
  new_count: 0,
  booked_count: 0,
  work_count: 0,
  paid_count: 0,
  collected: 0,
}

export const EMPTY_ANALYTICS_SUMMARY: AnalyticsSummary = {
  collected: 0,
  pipeline: 0,
  order_count: 0,
  average_ticket: 0,
  by_master: [],
  by_service: [],
}
