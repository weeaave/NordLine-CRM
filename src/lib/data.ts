import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import {
  buildSeries,
  type AnalyticsSummary,
  type Bucket,
  type Granularity,
  type OrdersSummary,
} from './analytics'
import type { Client, Order } from '../types'

const isMissingRpc = (message: string) =>
  /could not find the function|schema cache|pgrst202/i.test(message)

// PostgREST caches its function list; right after running schema.sql it can still return PGRST202.
// The 50k cap below exists only for this window — SQL RPCs have no such ceiling.
async function rpcWithFallback<T>(
  rpc: string,
  params: Record<string, unknown>,
  fallback: () => Promise<T>
): Promise<T> {
  const { data, error } = await supabase.rpc(rpc, params)
  if (!error) return data as T
  if (!isMissingRpc(error.message)) throw new Error(error.message)
  return fallback()
}

async function singleRpc<T>(
  rpc: string,
  params: Record<string, unknown>,
  fallback: () => Promise<T | null>
): Promise<T | null> {
  const data = await rpcWithFallback<T | T[] | null>(rpc, params, fallback)
  return Array.isArray(data) ? data[0] ?? null : data
}

export function useDebounced<T>(value: T, delay = 220): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])

  return debounced
}

type PageOptions = {
  query?: string
  stage?: string | null
  page?: number
  pageSize?: number
}

export function usePageQuery<T extends { id: number; total_count?: number | string }>(
  rpc: 'orders_page' | 'clients_page',
  table: 'orders' | 'clients',
  options: PageOptions = {}
) {
  const { query = '', stage = null, page = 0, pageSize = 50 } = options
  const [rows, setRows] = useState<T[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)

  const reload = useCallback(async () => {
    setLoading(true)
    const search = query.trim()
    const params = rpc === 'orders_page'
      ? { p_stage: stage, p_query: search || null, p_limit: pageSize, p_offset: page * pageSize }
      : { p_query: search || null, p_limit: pageSize, p_offset: page * pageSize }

    let { data, error: err } = await supabase.rpc(rpc, params)
    let fallbackCount: number | null = null

    if (err && isMissingRpc(err.message)) {
      const view = table === 'orders' ? 'orders_read' : 'clients_read'
      let request = supabase.from(view).select('*', { count: 'exact' })
      if (table === 'orders' && stage) request = request.eq('stage', stage)
      const needle = search.replace(/[(),.*]/g, ' ').trim()
      if (needle) {
        const fields = table === 'orders'
          ? ['client_name', 'phone', 'car', 'service', 'master', 'tag']
          : ['name', 'phone', 'car', 'notes']
        request = request.or(fields.map(field => `${field}.ilike.%${needle}%`).join(','))
      }
      const result = await request
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(page * pageSize, page * pageSize + pageSize - 1)
      data = result.data
      err = result.error
      fallbackCount = result.count ?? 0
    }

    if (err) {
      setError(err.message)
    } else {
      const list = (data ?? []) as T[]
      setRows(list)
      const resolved = fallbackCount !== null
        ? fallbackCount
        : list.length ? Number(list[0].total_count ?? list.length) : 0
      // count(*) over() yields no row past the last page, so hold on to the known total.
      setTotal(prev => resolved || page === 0 ? resolved : prev)
      setError(null)
    }
    setLoading(false)
  }, [rpc, table, query, stage, page, pageSize, revision])

  useEffect(() => { void reload() }, [reload])

  const mutate = useCallback(async (
    action: () => PromiseLike<{ error: { message: string } | null }>
  ) => {
    const { error: err } = await action()
    if (err) {
      setError(err.message)
      return false
    }
    setError(null)
    setRevision(v => v + 1)
    return true
  }, [])

  // Only id is requested back: money columns are not directly selectable by authenticated users.
  const insert = useCallback(
    (payload: Record<string, unknown>) => mutate(() => supabase.from(table).insert(payload).select('id')),
    [table, mutate]
  )

  const update = useCallback(
    (id: number, payload: Record<string, unknown>) =>
      mutate(() => supabase.from(table).update(payload).eq('id', id).select('id')),
    [table, mutate]
  )

  const remove = useCallback(
    (id: number) => mutate(() => supabase.from(table).delete().eq('id', id).select('id')),
    [table, mutate]
  )

  return { rows, total, loading, error, setError, revision, reload, insert, update, remove }
}

export async function fetchOrdersSummary(): Promise<OrdersSummary> {
  return await singleRpc<OrdersSummary>('orders_summary', {}, async () => {
    const { data, error } = await supabase.from('orders_read').select('stage,price').limit(50000)
    if (error) throw new Error(error.message)
    const list = (data ?? []) as Array<{ stage: string; price: number | null }>
    return {
      total_count: list.length,
      new_count: list.filter(r => r.stage === 'new').length,
      booked_count: list.filter(r => r.stage === 'booked').length,
      work_count: list.filter(r => r.stage === 'work').length,
      paid_count: list.filter(r => r.stage === 'paid').length,
      collected: list.reduce((sum, r) => sum + (r.stage === 'paid' ? Number(r.price || 0) : 0), 0),
    }
  }) ?? {
    total_count: 0, new_count: 0, booked_count: 0, work_count: 0, paid_count: 0, collected: 0,
  }
}

export async function fetchChartSeries(granularity: Granularity): Promise<Bucket[]> {
  return rpcWithFallback<Bucket[]>('chart_series', { p_granularity: granularity }, async () => {
    const cutoff = new Date()
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - (granularity === 'month' ? 1 : 5))
    cutoff.setUTCDate(1)

    const [ordersRes, clientsRes] = await Promise.all([
      supabase.from('orders_read')
        .select('created_at,client_name,stage,price')
        .gte('created_at', cutoff.toISOString())
        .limit(50000),
      supabase.from('clients_read')
        .select('created_at')
        .gte('created_at', cutoff.toISOString())
        .limit(50000),
    ])
    if (ordersRes.error) throw new Error(ordersRes.error.message)
    if (clientsRes.error) throw new Error(clientsRes.error.message)
    return buildSeries(ordersRes.data ?? [], clientsRes.data ?? [], granularity)
  })
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  return await singleRpc<AnalyticsSummary>('analytics_summary', {}, async () => {
    const { data, error } = await supabase
      .from('orders_read')
      .select('stage,price,service,master')
      .limit(50000)
    if (error) throw new Error(error.message)

    const list = (data ?? []) as Array<{ stage: string; price: number; service: string; master: string }>
    const group = (key: 'master' | 'service') => {
      const map = new Map<string, number>()
      for (const row of list) {
        const name = String(row[key] || '').trim() || (key === 'master' ? 'Unassigned' : 'Unspecified')
        map.set(name, (map.get(name) ?? 0) + Number(row.price || 0))
      }
      return Array.from(map, ([name, sum]) => ({ name, sum })).sort((a, b) => b.sum - a.sum)
    }
    const pipeline = list.reduce((sum, row) => sum + Number(row.price || 0), 0)
    return {
      collected: list.filter(r => r.stage === 'paid').reduce((sum, r) => sum + Number(r.price || 0), 0),
      pipeline,
      order_count: list.length,
      average_ticket: list.length ? Math.round(pipeline / list.length) : 0,
      by_master: group('master'),
      by_service: group('service'),
    }
  }) ?? {
    collected: 0, pipeline: 0, order_count: 0, average_ticket: 0, by_master: [], by_service: [],
  }
}

export async function fetchDbPage(table: 'orders' | 'clients', page: number, pageSize: number) {
  type DbPage = { total_count: number; rows: Record<string, unknown>[] }
  const result = await singleRpc<DbPage>('db_rows', {
    tbl: table,
    p_limit: pageSize,
    p_offset: page * pageSize,
  }, async () => {
    const view = table === 'orders' ? 'orders_read' : 'clients_read'
    const res = await supabase
      .from(view)
      .select('*', { count: 'exact' })
      .order('id', { ascending: false })
      .range(page * pageSize, page * pageSize + pageSize - 1)
    if (res.error) throw new Error(res.error.message)
    return { rows: (res.data ?? []) as Record<string, unknown>[], total_count: res.count ?? 0 }
  })
  return { rows: result?.rows ?? [], total: Number(result?.total_count ?? 0) }
}
