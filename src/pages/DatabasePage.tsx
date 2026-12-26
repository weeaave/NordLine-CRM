import { useCallback, useEffect, useState } from 'react'
import { Plus, RefreshCw, Trash2, Save, Columns3, Table2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fetchDbPage } from '../lib/data'
import { DB_PAGE_SIZE } from '../lib/constants'
import { cx } from '../lib/cx'
import { coerceCell, formatCell } from '../lib/dbCells'
import { ColumnManager, editableColumns, SYSTEM_COLUMNS } from '../components/ColumnManager'
import { NewRowForm } from '../components/NewRowForm'
import { Confirm } from '../components/Modal'
import { Pager } from './BoardPage'
import type { ColumnInfo } from '../types'

const TABLES = ['orders', 'clients'] as const
type TableName = typeof TABLES[number]
type Row = Record<string, unknown>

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
  const [dropping, setDropping] = useState<string | null>(null)
  const [deletingRow, setDeletingRow] = useState<Row | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    setDirty({})
    try {
      const [cols, pageData] = await Promise.all([
        supabase.rpc('db_columns', { tbl: table }),
        fetchDbPage(table, page, DB_PAGE_SIZE),
      ])
      if (cols.error) setError(cols.error.message)
      else setColumns((cols.data as ColumnInfo[]) || [])
      setRows(pageData.rows)
      setTotal(pageData.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load rows')
    }
    setLoading(false)
  }, [table, page])

  useEffect(() => { void load() }, [load])

  const runDbAction = async (work: () => Promise<string | null>, okText: string) => {
    const message = await work()
    if (message) {
      setError(message)
      return false
    }
    setError(null)
    setNotice(okText)
    await load()
    return true
  }

  const runQuery = (
    work: () => PromiseLike<{ error: { message: string } | null }>,
    okText: string
  ) => runDbAction(async () => (await work()).error?.message ?? null, okText)

  const callRpc = (fn: string, params: Record<string, unknown>, okText: string) =>
    runQuery(() => supabase.rpc(fn, params), okText)

  const confirmDrop = async () => {
    if (!dropping) return
    const ok = await callRpc('db_drop_column', { tbl: table, col_name: dropping }, 'Column dropped.')
    if (ok) setDropping(null)
  }

  const confirmDeleteRow = async () => {
    if (!deletingRow) return
    const ok = await runQuery(
      () => supabase.from(table).delete().eq('id', deletingRow.id as number).select('id'),
      'Row deleted.'
    )
    if (ok) setDeletingRow(null)
  }

  const setCell = (rowId: string, column: string, value: unknown) => {
    setDirty(prev => ({ ...prev, [rowId]: { ...(prev[rowId] || {}), [column]: value } }))
    setRows(prev => prev.map(r => (String(r.id) === rowId ? { ...r, [column]: value } : r)))
  }

  const saveRow = async (row: Row) => {
    const rowId = String(row.id)
    const changes = dirty[rowId]
    if (!changes) return
    await runQuery(
      () => supabase.from(table).update(changes).eq('id', row.id as number).select('id'),
      'Row saved.'
    )
  }

  const editable = editableColumns(columns)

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
              className={cx('db-rail-btn', table === name && 'active')}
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
              {table === name && <span className="db-count">{total}</span>}
            </button>
          ))}
        </nav>

        <div className="db-pane">
          {error && <div className="alert err">{error}</div>}
          {notice && <div className="alert ok">{notice}</div>}

          {showColumns && (
            <ColumnManager
              table={table}
              columns={columns}
              onAdd={(name, type, defaultValue) =>
                callRpc('db_add_column', {
                  tbl: table, col_name: name, col_type: type, col_default: defaultValue,
                }, 'Column added.')}
              onRename={(oldName, newName) =>
                callRpc('db_rename_column', {
                  tbl: table, old_name: oldName, new_name: newName,
                }, 'Column renamed.')}
            />
          )}

          {showNewRow && (
            <NewRowForm
              table={table}
              columns={editable}
              onCancel={() => setShowNewRow(false)}
              onInsert={async payload => {
                const ok = await runQuery(
                  () => supabase.from(table).insert(payload).select('id').single(),
                  'Row added.'
                )
                if (ok) setShowNewRow(false)
              }}
            />
          )}

          <div className="section-swap" key={`${table}:${page}`}>
            <div className="db-scroll">
              {loading ? (
                <div className="empty">Opening {table}…</div>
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
                                  title={`Drop column ${column.column_name}`}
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
                      return (
                        <tr key={rowId} className={dirty[rowId] ? 'dirty' : ''}>
                          {columns.map(column => (
                            <td key={column.column_name}>
                              {SYSTEM_COLUMNS.includes(column.column_name) ? (
                                <span className="cell-readonly">{formatCell(row[column.column_name])}</span>
                              ) : (
                                <input
                                  className="cell-input"
                                  value={formatCell(row[column.column_name])}
                                  onChange={e => setCell(rowId, column.column_name, coerceCell(e.target.value, column.data_type))}
                                />
                              )}
                            </td>
                          ))}
                          <td>
                            <div className="row-actions">
                              <button
                                className="icon-btn"
                                disabled={!dirty[rowId]}
                                onClick={() => void saveRow(row)}
                                title="Save row"
                              >
                                <Save size={14} />
                              </button>
                              <button
                                className="icon-btn danger"
                                onClick={() => setDeletingRow(row)}
                                title="Delete row"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {rows.length === 0 && (
                      <tr><td colSpan={columns.length + 1} className="empty">{table} has no rows on this page.</td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
            <Pager
              page={page}
              pages={Math.max(1, Math.ceil(total / DB_PAGE_SIZE))}
              total={total}
              size={DB_PAGE_SIZE}
              onChange={setPage}
            />
          </div>
        </div>
      </div>

      {dropping && (
        <Confirm
          title="Drop column"
          message={`Drop "${dropping}" from ${table}? All data in this column will be lost.`}
          confirmLabel="Drop column"
          danger
          onClose={() => setDropping(null)}
          onConfirm={() => void confirmDrop()}
        />
      )}

      {deletingRow && (
        <Confirm
          title="Delete row"
          message={`Delete row #${String(deletingRow.id)} from ${table}?`}
          confirmLabel="Delete"
          danger
          onClose={() => setDeletingRow(null)}
          onConfirm={() => void confirmDeleteRow()}
        />
      )}
    </div>
  )
}
