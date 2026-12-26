export type Role = 'owner' | 'admin' | 'master'

export type Profile = {
  id: string
  full_name: string
  role: Role
  created_at: string
}

export type OrderStage = 'new' | 'booked' | 'work' | 'paid'

export type Order = {
  id: number
  stage: OrderStage
  client_name: string
  phone: string
  car: string
  service: string
  master: string
  price: number
  tag: string
  scheduled_time: string
  notes: string
  created_at: string
  updated_at: string
  [key: string]: unknown
}

export type Client = {
  id: number
  name: string
  phone: string
  car: string
  visits: number
  total_spent: number
  notes: string
  created_at: string
  [key: string]: unknown
}

export type ColumnInfo = {
  column_name: string
  data_type: string
  is_nullable: string
  column_default: string | null
}
