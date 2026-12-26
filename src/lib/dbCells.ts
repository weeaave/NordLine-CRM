export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export function coerceCell(value: string, dataType: string): unknown {
  if (value === '') return null
  if (['integer', 'bigint', 'smallint'].includes(dataType)) {
    const num = Number(value)
    return Number.isFinite(num) ? Math.trunc(num) : value
  }
  if (['numeric', 'double precision', 'real'].includes(dataType)) {
    const num = Number(value)
    return Number.isFinite(num) ? num : value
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
