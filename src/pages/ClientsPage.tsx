import { useEffect, useState } from 'react'
import { Plus, Search, Pencil, Trash2, X } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useDebounced, usePageQuery } from '../lib/data'
import { BOARD_PAGE_SIZE, money } from '../lib/constants'
import { cx } from '../lib/cx'
import { Confirm, Modal } from '../components/Modal'
import { Pager } from './BoardPage'
import type { Client } from '../types'

export function ClientsPage() {
  const { profile, isRole } = useAuth()
  const hideMoney = profile?.role === 'master'
  const canEdit = isRole('owner', 'admin')
  const [query, setQuery] = useState('')
  const debounced = useDebounced(query)
  const [page, setPage] = useState(0)
  const { rows: clients, total, loading, error, insert, update, remove } = usePageQuery<Client>(
    'clients_page',
    'clients',
    { query: debounced, page, pageSize: BOARD_PAGE_SIZE }
  )
  const [editing, setEditing] = useState<Client | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Client | null>(null)

  useEffect(() => {
    setPage(0)
  }, [debounced])

  const pages = Math.max(1, Math.ceil(total / BOARD_PAGE_SIZE))

  const save = async (payload: Partial<Client>, id?: number) => {
    if (id ? await update(id, payload) : await insert(payload)) setEditing(null)
  }

  return (
    <div>
      <header className="page-head">
        <div>
          <div className="eyebrow">Customer records</div>
          <h1>Clients</h1>
          <div className="page-note">{total.toLocaleString('en-US')} records</div>
        </div>
        <div className="toolbar">
          <div className="search">
            <Search size={14} />
            <input
              className="field"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search name, phone, vehicle"
              aria-label="Search clients"
            />
          </div>
          {canEdit && (
            <button className="btn primary" onClick={() => setEditing('new')}>
              <Plus size={15} /> <span>New client</span>
            </button>
          )}
        </div>
      </header>

      {error && <div className="alert err">{error}</div>}

      <div className="section-swap" key={page}>
        <div className="sheet">
          <div className={cx('c-head', hideMoney && 'nomoney')}>
            <span>Client</span>
            <span>Phone</span>
            <span>Vehicle</span>
            <span>Visits</span>
            {!hideMoney && <span className="cell-price">Spent</span>}
            {canEdit && <span />}
          </div>

          {loading ? (
            <div className="empty">Reading client records…</div>
          ) : clients.length === 0 ? (
            <div className="empty">No clients match that search.</div>
          ) : clients.map(client => (
            <div className={cx('c-row', hideMoney && 'nomoney')} key={client.id}>
              <div>
                <div>{client.name}</div>
                {client.notes && <div className="cell-sub">{client.notes}</div>}
              </div>
              <span className="mono muted">{client.phone || '—'}</span>
              <span>{client.car || '—'}</span>
              <span className="num">{client.visits}</span>
              {!hideMoney && <span className="cell-price">{money(client.total_spent)}</span>}
              {canEdit && (
                <div className="row-actions">
                  <button className="icon-btn" onClick={() => setEditing(client)} title="Edit client">
                    <Pencil size={14} />
                  </button>
                  <button className="icon-btn danger" onClick={() => setDeleting(client)} title="Delete client">
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        <Pager page={page} pages={pages} total={total} size={BOARD_PAGE_SIZE} onChange={setPage} />
      </div>

      {editing && (
        <ClientModal
          client={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}

      {deleting && (
        <Confirm
          title="Delete client"
          message={`Remove ${deleting.name} from client records? This cannot be undone.`}
          confirmLabel="Delete"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (await remove(deleting.id)) setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

function ClientModal({ client, onClose, onSave }: {
  client: Client | null
  onClose: () => void
  onSave: (payload: Partial<Client>, id?: number) => Promise<void>
}) {
  const [name, setName] = useState(client?.name ?? '')
  const [phone, setPhone] = useState(client?.phone ?? '')
  const [car, setCar] = useState(client?.car ?? '')
  const [visits, setVisits] = useState<number>(client?.visits ?? 0)
  const [total, setTotal] = useState<number>(Number(client?.total_spent ?? 0))
  const [notes, setNotes] = useState(client?.notes ?? '')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    await onSave({ name: name.trim(), phone: phone.trim(), car: car.trim(), visits, total_spent: total, notes }, client?.id)
    setBusy(false)
  }

  return (
    <Modal title={client ? 'Edit client' : 'New client'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field-label">
          <span>Name</span>
          <input className="field" value={name} onChange={e => setName(e.target.value)} required />
        </label>
        <div className="form-row">
          <label className="field-label">
            <span>Phone</span>
            <input className="field" value={phone} onChange={e => setPhone(e.target.value)} />
          </label>
          <label className="field-label">
            <span>Vehicle</span>
            <input className="field" value={car} onChange={e => setCar(e.target.value)} />
          </label>
        </div>
        <div className="form-row">
          <label className="field-label">
            <span>Visits</span>
            <input className="field" type="number" min={0} value={visits} onChange={e => setVisits(Number(e.target.value))} />
          </label>
          <label className="field-label">
            <span>Total spent</span>
            <input className="field" type="number" min={0} value={total} onChange={e => setTotal(Number(e.target.value))} />
          </label>
        </div>
        <label className="field-label">
          <span>Notes</span>
          <textarea className="field" rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            <X size={14} /> Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
