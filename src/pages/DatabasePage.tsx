import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCw, Trash2, Save, Columns3, Table2, Pencil } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Confirm, Modal } from '../components/Modal'
import { Pager } from './BoardPage'
import type { ColumnInfo } from '../types'

const TABLES = ['orders', 'clients'] as const
type TableName = typeof TABLES[number]
type Row = Record<string, unknown>

const SYSTEM_COLUMNS = ['id', 'created_at', 'updated_at']
const COLUMN_TYPES = ['text', 'integer', 'numeric', 'boolean', 'timestamptz', 'date', 'jsonb']
const PAGE_SIZE = 100

export function DatabasePage() {
  const [table, setTable] = useState<TableName>('orders')
  const [columns, setColumns] = useState<ColumnInfo[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dirty, setDirty] = useState<Record<string, Row>>({})
  const [showColumns, setShowColumns] = useState(true)
  const [showNewRow, setShowNewRow] = useState(false)
  const [newRow, setNewRow] = useState<Record<string, string>>({})
  const [colName, setColName] = useState('')
  const [colType, setColType] = useState('text')
  const [colDefault, setColDefault] = useState('')
  const [colBusy, setColBusy] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [dropping, setDropping] = useState<string | null>(null)
  const [dropBusy, setDropBusy] = useState(false)
  const [deletingRow, setDeletingRow] = useState<Row | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    setDirty({})
    const from = page * PAGE_SIZE
    const [cols, data] = await Promise.all([
      supabase.rpc('nl_list_columns', { tbl: table }),
      supabase
        .from(table)
        .select('*', { count: 'exact' })
        .order('id', { ascending: false })
        .range(from, from + PAGE_SIZE - 1),
    ])
    if (cols.error) setError(cols.error.message)
    else setColumns((cols.data as ColumnInfo[]) || [])
    if (data.error) setError(prev => prev || data.error.message)
    else {
      setRows((data.data as Row[]) || [])
      setTotal(data.count ?? 0)
    }
    setLoading(false)
  }, [table, page])

  useEffect(() => {
    void load()
  }, [load])

  const editable = useMemo(
    () => columns.filter(c => !SYSTEM_COLUMNS.includes(c.column_name)),
    [columns]
  )

  const setCell = (rowId: string, column: string, value: unknown) => {
    setDirty(prev => ({ ...prev, [rowId]: { ...(prev[rowId] || {}), [column]: value } }))
    setRows(prev => prev.map(r => (String(r.id) === rowId ? { ...r, [column]: value } : r)))
  }

  const saveRow = async (row: Row) => {
    const rowId = String(row.id)
    const changes = dirty[rowId]
    if (!changes) return
    const { error: err } = await supabase.from(table).update(changes).eq('id', row.id as number)
    if (err) {
      setError(err.message)
      return
    }
    setError(null)
    setDirty(prev => {
      const next = { ...prev }
      delete next[rowId]
      return next
    })
    setNotice('Row saved.')
  }

  const insertRow = async () => {
    const payload: Row = {}
    for (const column of editable) {
      const value = newRow[column.column_name]
      if (value === undefined || value === '') continue
      payload[column.column_name] = coerce(value, column.data_type)
    }
    const { data, error: err } = await supabase.from(table).insert(payload).select('*').single()
    if (err) {
      setError(err.message)
      return
    }
    setError(null)
    setRows(prev => [data as Row, ...prev])
    setNewRow({})
    setShowNewRow(false)
    setNotice('Row added.')
  }

  const addColumn = async () => {
    if (!colName.trim()) return
    setColBusy(true)
    const { error: err } = await supabase.rpc('nl_add_column', {
      tbl: table,
      col_name: colName.trim().toLowerCase(),
      col_type: colType,
      col_default: colDefault || null,
    })
    setColBusy(false)
    if (err) {
      setError(err.message)
      return
    }
    setError(null)
    setColName('')
    setColDefault('')
    setNotice('Column added.')
    await load()
  }

  const commitRename = async () => {
    if (!renaming || !renameValue.trim()) return
    const { error: err } = await supabase.rpc('nl_rename_column', {
      tbl: table,
      old_name: renaming,
      new_name: renameValue.trim().toLowerCase(),
    })
    if (err) {
      setError(err.message)
      return
    }
    setError(null)
    setNotice('Column renamed.')
    setRenaming(null)
    await load()
  }

  const commitDrop = async () => {
    if (!dropping) return
    setDropBusy(true)
    const { error: err } = await supabase.rpc('nl_drop_column', { tbl: table, col_name: dropping })
    setDropBusy(false)
    setDropping(null)
    if (err) {
      setError(err.message)
      return
    }
    setError(null)
    setNotice('Column dropped.')
    await load()
  }

  const commitDeleteRow = async () => {
    if (!deletingRow) return
    const { error: err } = await supabase.from(table).delete().eq('id', deletingRow.id as number)
    if (err) {
      setError(err.message)
      return
    }
    setError(null)
    setRows(prev => prev.filter(r => r.id !== deletingRow.id))
    setDeletingRow(null)
    setNotice('Row deleted.')
  }

  return (
    <div>
      <header className="page-head">
        <div>
          <div className="eyebrow">Owner view</div>
          <h1>Database</h1>
          <div className="page-note">Editable rows and schema · 100 rows per page</div>
        </div>
        <div className="toolbar">
          <button className="btn" onClick={() => void load()}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="btn" onClick={() => setShowColumns(v => !v)}>
            <Columns3 size={14} /> Columns
          </button>
          <button className="btn primary" onClick={() => setShowNewRow(v => !v)}>
            <Plus size={14} /> New row
          </button>
        </div>
      </header>

      <div className="db-layout">
        <nav className="db-rail">
          <div className="db-rail-label">Tables</div>
          {TABLES.map(name => (
            <button
              key={name}
              className={'db-rail-btn' + (table === name ? ' active' : '')}
              onClick={() => {
                setTable(name)
                setPage(0)
                setNotice(null)
                setError(null)
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Table2 size={13} /> {name}
              </span>
              {table === name && <span className="db-count">{rows.length}</span>}
            </button>
          ))}
        </nav>

        <div className="db-pane">
          {error && <div className="alert err">{error}</div>}
          {notice && <div className="alert ok">{notice}</div>}

          {showColumns && (
            <section className="db-panel">
              <div className="db-panel-head">
                <span>Columns · {table}</span>
                <span className="muted">{columns.length} total</span>
              </div>
              <div className="db-panel-body">
                {columns.map(column => {
                  const locked = SYSTEM_COLUMNS.includes(column.column_name)
                  return (
                    <div className="col-row" key={column.column_name}>
                      <div>
                        <div>{column.column_name}</div>
                        <div className="col-meta">
                          {column.data_type}
                          {column.is_nullable === 'NO' ? ' · not null' : ''}
                          {column.column_default ? ` · default ${column.column_default}` : ''}
                        </div>
                      </div>
                      {locked ? (
                        <span className="tag">system</span>
                      ) : (
                        <div className="row-actions">
                          <button
                            className="btn sm"
                            onClick={() => {
                              setRenaming(column.column_name)
                              setRenameValue(column.column_name)
                            }}
                          >
                            <Pencil size={12} /> Rename
                          </button>
                          <button
                            className="btn sm danger"
                            onClick={() => setDropping(column.column_name)}
                            disabled={dropBusy}
                          >
                            <Trash2 size={12} /> Drop
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
                <div className="col-form">
                  <input
                    className="field"
                    placeholder="column_name"
                    value={colName}
                    onChange={e => setColName(e.target.value)}
                  />
                  <select className="field" value={colType} onChange={e => setColType(e.target.value)}>
                    {COLUMN_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input
                    className="field"
                    placeholder="default (optional)"
                    value={colDefault}
                    onChange={e => setColDefault(e.target.value)}
                  />
                  <button className="btn primary" onClick={() => void addColumn()} disabled={colBusy || !colName.trim()}>
                    {colBusy ? 'Adding…' : 'Add column'}
                  </button>
                </div>
              </div>
            </section>
          )}

          {showNewRow && (
            <section className="db-panel">
              <div className="db-panel-head">
                <span>New row · {table}</span>
                <span className="muted">{editable.length} fields</span>
              </div>
              <div className="db-panel-body">
                <div className="newrow-grid">
                  {editable.map(column => (
                    <label className="field-label" key={column.column_name}>
                      <span>{column.column_name} ({column.data_type})</span>
                      <input
                        className="field"
                        value={newRow[column.column_name] ?? ''}
                        onChange={e => setNewRow(prev => ({ ...prev, [column.column_name]: e.target.value }))}
                        placeholder={column.column_default || ''}
                      />
                    </label>
                  ))}
                </div>
                <div className="form-actions">
                  <button className="btn" onClick={() => setShowNewRow(false)}>Cancel</button>
                  <button className="btn primary" onClick={() => void insertRow()}>Insert row</button>
                </div>
              </div>
            </section>
          )}

          <div className="section-swap" key={`${table}:${page}`}>
          <div className="db-scroll">
            {loading ? (
              <div className="empty">Loading {table}…</div>
            ) : (
              <table className="db-grid">
                <thead>
                  <tr>
                    {columns.map(column => {
                      const locked = SYSTEM_COLUMNS.includes(column.column_name)
                      return (
                        <th key={column.column_name}>
                          <div className="th-head">
                            <span>
                              {column.column_name}
                              <span className="th-type">{column.data_type}</span>
                            </span>
                            {!locked && (
                              <button
                                className="icon-btn danger"
                                onClick={() => setDropping(column.column_name)}
                                disabled={dropBusy}
                                title={`Drop column ${column.column_name}`}
                                aria-label={`Drop column ${column.column_name}`}
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </th>
                      )
                    })}
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => {
                    const rowId = String(row.id)
                    const changed = Boolean(dirty[rowId])
                    return (
                      <tr key={rowId} className={changed ? 'dirty' : ''}>
                        {columns.map(column => {
                          const locked = SYSTEM_COLUMNS.includes(column.column_name)
                          return (
                            <td key={column.column_name}>
                              {locked ? (
                                <span className="cell-readonly">{formatCell(row[column.column_name])}</span>
                              ) : (
                                <input
                                  className="cell-input"
                                  value={formatCell(row[column.column_name])}
                                  onChange={e => setCell(rowId, column.column_name, coerce(e.target.value, column.data_type))}
                                />
                              )}
                            </td>
                          )
                        })}
                        <td>
                          <div className="row-actions">
                            <button
                              className="icon-btn"
                              disabled={!changed}
                              onClick={() => void saveRow(row)}
                              title="Save row"
                              aria-label="Save row"
                            >
                              <Save size={14} />
                            </button>
                            <button
                              className="icon-btn danger"
                              onClick={() => setDeletingRow(row)}
                              title="Delete row"
                              aria-label="Delete row"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {rows.length === 0 && (
                    <tr><td colSpan={columns.length + 1} className="empty">No rows</td></tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
          <Pager
            page={page}
            pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
            total={total}
            size={PAGE_SIZE}
            onChange={setPage}
          />
          </div>
        </div>
      </div>

      {renaming && (
        <Modal title="Rename column" onClose={() => setRenaming(null)}>
          <form className="form" onSubmit={e => { e.preventDefault(); void commitRename() }}>
            <label className="field-label">
              <span>New name (lowercase snake_case)</span>
              <input
                className="field"
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                pattern="[a-z][a-z0-9_]{0,40}"
                required
                autoFocus
              />
            </label>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setRenaming(null)}>Cancel</button>
              <button type="submit" className="btn primary">Rename</button>
            </div>
          </form>
        </Modal>
      )}

      {dropping && (
        <Confirm
          title="Drop column"
          message={`Drop "${dropping}" from ${table}? All data in this column will be lost.`}
          confirmLabel="Drop column"
          danger
          onClose={() => setDropping(null)}
          onConfirm={() => void commitDrop()}
        />
      )}

      {deletingRow && (
        <Confirm
          title="Delete row"
          message={`Delete row #${String(deletingRow.id)} from ${table}?`}
          confirmLabel="Delete"
          danger
          onClose={() => setDeletingRow(null)}
          onConfirm={() => void commitDeleteRow()}
        />
      )}
    </div>
  )
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function coerce(value: string, dataType: string): unknown {
  if (value === '') return null
  if (['integer', 'bigint', 'smallint'].includes(dataType)) {
    const n = Number(value)
    return Number.isFinite(n) ? Math.trunc(n) : value
  }
  if (['numeric', 'double precision', 'real'].includes(dataType)) {
    const n = Number(value)
    return Number.isFinite(n) ? n : value
  }
  if (dataType === 'boolean') {
    if (value === 'true') return true
    if (value === 'false') return false
    return value
  }
  if (['jsonb', 'json'].includes(dataType)) {
    try {
      return JSON.parse(value)
    } catch {
      return value
    }
  }
  return value
}
