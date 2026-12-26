import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import {
  buildSeries,
  type AnalyticsSummary,
  type Bucket,
  type Granularity,
  type OrdersSummary,
} from './analytics';
import type { Client, Order } from '../types';

const missingRpc = (message: string) =>
  /could not find the function|schema cache|pgrst202/i.test(message);

export function useDebounced<T>(value: T, delay = 220): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

type PageOptions = {
  query?: string;
  stage?: string | null;
  page?: number;
  pageSize?: number;
};

export function usePagedTable<T extends { id: number; total_count?: number | string }>(
  rpc: 'nl_orders_page' | 'nl_clients_page',
  table: 'orders' | 'clients',
  options: PageOptions = {}
) {
  const { query = '', stage = null, page = 0, pageSize = 50 } = options;
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const reload = useCallback(async () => {
    setLoading(true);
    const search = query.trim();
    const params = rpc === 'nl_orders_page'
      ? { p_stage: stage, p_query: search || null, p_limit: pageSize, p_offset: page * pageSize }
      : { p_query: search || null, p_limit: pageSize, p_offset: page * pageSize };

    let { data, error: err } = await supabase.rpc(rpc, params);
    let fallbackCount: number | null = null;

    if (err && missingRpc(err.message)) {
      const view = table === 'orders' ? 'orders_read' : 'clients_read';
      let request = supabase.from(view).select('*', { count: 'exact' });
      if (table === 'orders' && stage) request = request.eq('stage', stage);
      const needle = search.replace(/[(),.*]/g, ' ').trim();
      if (needle) {
        const fields = table === 'orders'
          ? ['client_name', 'phone', 'car', 'service', 'master', 'tag']
          : ['name', 'phone', 'car', 'notes'];
        request = request.or(fields.map(field => `${field}.ilike.%${needle}%`).join(','));
      }
      const result = await request
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(page * pageSize, page * pageSize + pageSize - 1);
      data = result.data;
      err = result.error;
      fallbackCount = result.count ?? 0;
    }

    if (err) {
      setError(err.message);
    } else {
      const list = (data ?? []) as T[];
      setRows(list);
      const resolved = fallbackCount !== null
        ? fallbackCount
        : list.length ? Number(list[0].total_count ?? list.length) : 0;
      setTotal(prev => resolved || page === 0 ? resolved : prev);
      setError(null);
    }
    setLoading(false);
  }, [rpc, table, query, stage, page, pageSize, revision]);

  useEffect(() => { void reload(); }, [reload]);

  const mutate = useCallback(async (
    action: () => PromiseLike<{ error: { message: string } | null }>
  ) => {
    const { error: err } = await action();
    if (err) {
      setError(err.message);
      return false;
    }
    setError(null);
    setRevision(v => v + 1);
    return true;
  }, []);

  const insert = useCallback(
    (payload: Record<string, unknown>) => mutate(() => supabase.from(table).insert(payload).select('id')),
    [table, mutate]
  );

  const update = useCallback(
    (id: number, payload: Record<string, unknown>) =>
      mutate(() => supabase.from(table).update(payload).eq('id', id).select('id')),
    [table, mutate]
  );

  const remove = useCallback(
    (id: number) => mutate(() => supabase.from(table).delete().eq('id', id).select('id')),
    [table, mutate]
  );

  return { rows, total, loading, error, setError, revision, reload, insert, update, remove };
}

export async function fetchOrdersSummary(): Promise<OrdersSummary> {
  const { data, error: err } = await supabase.rpc('nl_orders_summary');
  if (!err) {
    const row = (Array.isArray(data) ? data[0] : data) as OrdersSummary | null;
    if (row) return row;
  }
  if (err && !missingRpc(err.message)) throw new Error(err.message);

  const { data: fallbackData, error: fallbackErr } = await supabase
    .from('orders_read')
    .select('stage,price')
    .limit(50000);
  if (fallbackErr) throw new Error(fallbackErr.message);

  const list = (fallbackData ?? []) as Array<{ stage: string; price: number | null }>;
  return {
    total_count: list.length,
    new_count: list.filter(r => r.stage === 'new').length,
    booked_count: list.filter(r => r.stage === 'booked').length,
    work_count: list.filter(r => r.stage === 'work').length,
    paid_count: list.filter(r => r.stage === 'paid').length,
    collected: list.reduce((sum, r) => sum + (r.stage === 'paid' ? Number(r.price || 0) : 0), 0),
  };
}

export async function fetchChartSeries(granularity: Granularity): Promise<Bucket[]> {
  const { data, error: err } = await supabase.rpc('nl_chart_series', { p_granularity: granularity });
  if (!err) return (data as Bucket[]) ?? [];
  if (!missingRpc(err.message)) throw new Error(err.message);

  const cutoff = new Date();
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - (granularity === 'month' ? 1 : 5));
  cutoff.setUTCDate(1);

  const [ordersRes, clientsRes] = await Promise.all([
    supabase
      .from('orders_read')
      .select('created_at,client_name,stage,price')
      .gte('created_at', cutoff.toISOString())
      .limit(50000),
    supabase
      .from('clients_read')
      .select('created_at')
      .gte('created_at', cutoff.toISOString())
      .limit(50000),
  ]);
  if (ordersRes.error) throw new Error(ordersRes.error.message);
  if (clientsRes.error) throw new Error(clientsRes.error.message);

  return buildSeries(ordersRes.data ?? [], clientsRes.data ?? [], granularity);
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  const { data, error: err } = await supabase.rpc('nl_analytics_summary');
  if (!err) {
    const row = (Array.isArray(data) ? data[0] : data) as AnalyticsSummary | null;
    if (row) return row;
  }
  if (err && !missingRpc(err.message)) throw new Error(err.message);

  const { data: fallbackData, error: fallbackErr } = await supabase
    .from('orders_read')
    .select('stage,price,service,master')
    .limit(50000);
  if (fallbackErr) throw new Error(fallbackErr.message);

  const list = (fallbackData ?? []) as Array<{ stage: string; price: number; service: string; master: string }>;
  const group = (key: 'master' | 'service') => {
    const map = new Map<string, number>();
    for (const row of list) {
      const name = String(row[key] || '').trim() || (key === 'master' ? 'Unassigned' : 'Unspecified');
      map.set(name, (map.get(name) ?? 0) + Number(row.price || 0));
    }
    return Array.from(map, ([name, sum]) => ({ name, sum })).sort((a, b) => b.sum - a.sum);
  };
  const pipeline = list.reduce((sum, row) => sum + Number(row.price || 0), 0);

  return {
    collected: list.filter(r => r.stage === 'paid').reduce((sum, r) => sum + Number(r.price || 0), 0),
    pipeline,
    order_count: list.length,
    average_ticket: list.length ? Math.round(pipeline / list.length) : 0,
    by_master: group('master'),
    by_service: group('service'),
  };
}

export async function fetchDbPage(table: 'orders' | 'clients', page: number, pageSize: number) {
  const { data, error } = await supabase.rpc('nl_db_page', {
    tbl: table,
    p_limit: pageSize,
    p_offset: page * pageSize,
  });
  if (!error) {
    const row = (Array.isArray(data) ? data[0] : data) as { total_count: number; rows: Record<string, unknown>[] } | null;
    return { rows: row?.rows ?? [], total: Number(row?.total_count ?? 0) };
  }
  if (!missingRpc(error.message)) throw new Error(error.message);

  const view = table === 'orders' ? 'orders_read' : 'clients_read';
  const result = await supabase
    .from(view)
    .select('*', { count: 'exact' })
    .order('id', { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize - 1);
  if (result.error) throw new Error(result.error.message);
  return { rows: (result.data ?? []) as Record<string, unknown>[], total: result.count ?? 0 };
}
