import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Modal } from './Modal'
import type { ColumnInfo } from '../types'

export const SYSTEM_COLUMNS = ['id', 'created_at', 'updated_at']
const COLUMN_TYPES = ['text', 'integer', 'numeric', 'boolean', 'timestamptz', 'date', 'jsonb']

type Props = {
  table: string
  columns: ColumnInfo[]
  onAdd: (name: string, type: string, defaultValue: string | null) => Promise<unknown>
  onRename: (oldName: string, newName: string) => Promise<unknown>
}

export function ColumnManager({ table, columns, onAdd, onRename }: Props) {
  const [name, setName] = useState('')
  const [type, setType] = useState('text')
  const [defaultValue, setDefaultValue] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [busy, setBusy] = useState(false)

  const add = async () => {
    if (!name.trim()) return
    setBusy(true)
    await onAdd(name.trim().toLowerCase(), type, defaultValue || null)
    setBusy(false)
    setName('')
    setDefaultValue('')
  }

  const commitRename = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!renaming || !renameValue.trim()) return
    setBusy(true)
    await onRename(renaming, renameValue.trim().toLowerCase())
    setBusy(false)
    setRenaming(null)
  }

  return (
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
                </div>
              )}
            </div>
          )
        })}
        <div className="col-form">
          <input
            className="field"
            placeholder="column_name"
            value={name}
            onChange={e => setName(e.target.value)}
          />
          <select className="field" value={type} onChange={e => setType(e.target.value)}>
            {COLUMN_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <input
            className="field"
            placeholder="default (optional)"
            value={defaultValue}
            onChange={e => setDefaultValue(e.target.value)}
          />
          <button className="btn primary" onClick={() => void add()} disabled={busy || !name.trim()}>
            Add column
          </button>
        </div>
      </div>

      {renaming && (
        <Modal title="Rename column" onClose={() => setRenaming(null)}>
          <form className="form" onSubmit={commitRename}>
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
              <button type="submit" className="btn primary" disabled={busy}>Rename</button>
            </div>
          </form>
        </Modal>
      )}

    </section>
  )
}

export function editableColumns(columns: ColumnInfo[]) {
  return columns.filter(c => !SYSTEM_COLUMNS.includes(c.column_name))
}
