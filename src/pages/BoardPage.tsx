import { useEffect, useState } from 'react';
import { Plus, Search, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { fetchOrdersSummary, useDebounced, usePagedTable } from '../lib/data';
import type { OrdersSummary } from '../lib/analytics';
import { MASTERS, SERVICES, STAGES, money } from '../lib/constants';
import { Modal } from '../components/Modal';
import type { Order, OrderStage } from '../types';

type Filter = OrderStage | 'all';
const PAGE_SIZE = 50;

export function BoardPage() {
  const { profile, isRole } = useAuth();
  const hideMoney = profile?.role === 'master';
  const canEdit = isRole('owner', 'admin');
  const [query, setQuery] = useState('');
  const debounced = useDebounced(query);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const [summary, setSummary] = useState<OrdersSummary>({
    total_count: 0, new_count: 0, booked_count: 0, work_count: 0, paid_count: 0, collected: 0,
  });

  const { rows: orders, total, loading, error, revision, insert, update } = usePagedTable<Order>(
    'nl_orders_page',
    'orders',
    { query: debounced, stage: filter === 'all' ? null : filter, page, pageSize: PAGE_SIZE }
  );

  useEffect(() => { setPage(0); }, [debounced, filter]);

  useEffect(() => {
    let active = true;
    fetchOrdersSummary()
      .then(result => { if (active) setSummary(result); })
      .catch(() => {});
    return () => { active = false; };
  }, [revision]);

  const counts: Record<OrderStage, number> = {
    new: Number(summary.new_count),
    booked: Number(summary.booked_count),
    work: Number(summary.work_count),
    paid: Number(summary.paid_count),
  };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <header className="page-head">
        <div>
          <div className="eyebrow">Daily operations</div>
          <h1>Work orders</h1>
          <div className="page-note">
            {Number(summary.total_count).toLocaleString('en-US')} records · {counts.work} in the bay
          </div>
        </div>
        <div className="toolbar">
          <div className="search">
            <Search size={14} />
            <input
              className="field"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search client, car, service"
              aria-label="Search work orders"
            />
          </div>
          {canEdit && (
            <button className="btn primary" onClick={() => setCreating(true)}>
              <Plus size={15} /> <span>New order</span>
            </button>
          )}
        </div>
      </header>

      {error && <div className="alert err">{error}</div>}

      <div className="summary">
        {STAGES.map(stage => (
          <div className="summary-cell" key={stage.id}>
            <div className="summary-label">{stage.title}</div>
            <div className="summary-val">{counts[stage.id].toLocaleString('en-US')}</div>
          </div>
        ))}
        <div className="summary-cell highlight">
          <div className="summary-label">{hideMoney ? 'On shift' : 'Collected'}</div>
          <div className="summary-val">
            {hideMoney
              ? (counts.booked + counts.work).toLocaleString('en-US')
              : money(summary.collected)}
          </div>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab${filter === 'all' ? ' active' : ''}`} onClick={() => setFilter('all')}>
          All <span className="count">{Number(summary.total_count).toLocaleString('en-US')}</span>
        </button>
        {STAGES.map(stage => (
          <button
            key={stage.id}
            className={`tab${filter === stage.id ? ' active' : ''}`}
            onClick={() => setFilter(stage.id)}
          >
            {stage.title} <span className="count">{counts[stage.id].toLocaleString('en-US')}</span>
          </button>
        ))}
      </div>

      <div className="section-swap" key={`${filter}:${page}`}>
        <div className="sheet">
          <div className={`sheet-head${hideMoney ? ' nomoney' : ''}`}>
            <span>#</span>
            <span>Time</span>
            <span>Vehicle / Service</span>
            <span>Client</span>
            <span>Master</span>
            <span>Tag</span>
            {!hideMoney && <span className="cell-price">Total</span>}
            <span>Stage</span>
          </div>

          {loading ? (
            <div className="empty">Loading orders…</div>
          ) : orders.length === 0 ? (
            <div className="empty">Nothing here yet.</div>
          ) : orders.map(order => (
            <div className={`order-row${hideMoney ? ' nomoney' : ''}`} key={order.id}>
              <span className="mono muted">#{order.id}</span>
              <span className="mono muted">{order.scheduled_time || '-'}</span>
              <div className="cell-main">
                <div className="cell-vehicle">{order.car}</div>
                <div className="cell-service">{order.service}</div>
              </div>
              <div className="cell-main">
                <div>{order.client_name}</div>
                <div className="cell-sub mono">{order.phone}</div>
              </div>
              <span className="muted">{order.master || '-'}</span>
              <span>
                {order.tag ? (
                  <span className={`tag${order.tag === 'VIP' ? ' accent' : order.tag === 'Rush' ? ' warn' : ''}`}>
                    {order.tag}
                  </span>
                ) : <span className="muted">-</span>}
              </span>
              {!hideMoney && <span className="cell-price">{money(order.price)}</span>}
              <span className="cell-stage">
                {canEdit ? (
                  <select
                    className="field"
                    value={order.stage}
                    onChange={e => void update(order.id, { stage: e.target.value as OrderStage })}
                    aria-label={`Stage for order ${order.id}`}
                  >
                    {STAGES.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
                  </select>
                ) : (
                  <span className="mono muted">{STAGES.find(s => s.id === order.stage)?.title}</span>
                )}
              </span>
            </div>
          ))}
        </div>
        <Pager page={page} pages={pages} total={total} size={PAGE_SIZE} onChange={setPage} />
      </div>

      {creating && (
        <NewOrderModal
          onClose={() => setCreating(false)}
          onCreate={async payload => {
            if (await insert(payload)) setCreating(false);
          }}
        />
      )}
    </div>
  );
}

export function Pager({ page, pages, total, size, onChange }: {
  page: number;
  pages: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}) {
  const from = total === 0 ? 0 : page * size + 1;
  const to = Math.min((page + 1) * size, total);
  return (
    <div className="pager">
      <span className="muted num">{from}–{to} of {total.toLocaleString('en-US')}</span>
      <div className="row-actions">
        <button className="btn sm" disabled={page === 0} onClick={() => onChange(page - 1)}>
          <ChevronLeft size={13} /> Prev
        </button>
        <button className="btn sm" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>
          Next <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

function NewOrderModal({ onClose, onCreate }: {
  onClose: () => void;
  onCreate: (payload: Partial<Order>) => Promise<void>;
}) {
  const [client, setClient] = useState('');
  const [phone, setPhone] = useState('');
  const [car, setCar] = useState('');
  const [serviceIndex, setServiceIndex] = useState(0);
  const [master, setMaster] = useState(MASTERS[0]);
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState(false);

  const [serviceName, price] = SERVICES[serviceIndex];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await onCreate({
      stage: 'new',
      client_name: client.trim(),
      phone: phone.trim(),
      car: car.trim(),
      service: serviceName,
      master,
      price,
      tag: 'New',
      scheduled_time: time.trim(),
    });
    setBusy(false);
  };

  return (
    <Modal title="New work order" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <label className="field-label">
            <span>Client</span>
            <input className="field" value={client} onChange={e => setClient(e.target.value)} required />
          </label>
          <label className="field-label">
            <span>Phone</span>
            <input className="field" value={phone} onChange={e => setPhone(e.target.value)} required />
          </label>
        </div>
        <label className="field-label">
          <span>Vehicle</span>
          <input className="field" value={car} onChange={e => setCar(e.target.value)} required />
        </label>
        <label className="field-label">
          <span>Service</span>
          <select
            className="field"
            value={serviceIndex}
            onChange={e => setServiceIndex(Number(e.target.value))}
          >
            {SERVICES.map(([name, cost], index) => (
              <option key={name} value={index}>{name} — {money(cost)}</option>
            ))}
          </select>
        </label>
        <div className="form-row">
          <label className="field-label">
            <span>Master</span>
            <select className="field" value={master} onChange={e => setMaster(e.target.value)}>
              {MASTERS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="field-label">
            <span>Time</span>
            <input className="field" value={time} onChange={e => setTime(e.target.value)} placeholder="10:00" />
          </label>
        </div>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            <X size={14} /> Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Create order'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
