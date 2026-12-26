import { useState } from 'react'
import { coerceCell, formatCell } from '../lib/dbCells'
import type { ColumnInfo } from '../types'

type Props = {
  table: string
  columns: ColumnInfo[]
  onInsert: (payload: Record<string, unknown>) => Promise<void>
  onCancel: () => void
}

export function NewRowForm({ table, columns, onInsert, onCancel }: Props) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const payload: Record<string, unknown> = {}
    for (const column of columns) {
      const raw = values[column.column_name]
      if (raw === undefined || raw === '') continue
      payload[column.column_name] = coerceCell(raw, column.data_type)
    }
    setBusy(true)
    await onInsert(payload)
    setBusy(false)
    setValues({})
  }

  return (
    <section className="db-panel">
      <div className="db-panel-head">
        <span>New row · {table}</span>
        <span className="muted">{columns.length} fields</span>
      </div>
      <div className="db-panel-body">
        <div className="newrow-grid">
          {columns.map(column => (
            <label className="field-label" key={column.column_name}>
              <span>{column.column_name} ({column.data_type})</span>
              <input
                className="field"
                value={values[column.column_name] ?? ''}
                onChange={e => setValues(prev => ({ ...prev, [column.column_name]: e.target.value }))}
                placeholder={column.column_default ? formatCell(column.column_default) : ''}
              />
            </label>
          ))}
        </div>
        <div className="form-actions">
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn primary" onClick={() => void submit()} disabled={busy}>Insert row</button>
        </div>
      </div>
    </section>
  )
}
