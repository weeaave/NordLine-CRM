import type { Role } from '../types'

export const BOARD_PAGE_SIZE = 50
export const DB_PAGE_SIZE = 100

export const STAGES = [
  { id: 'new', title: 'New' },
  { id: 'booked', title: 'Booked' },
  { id: 'work', title: 'In progress' },
  { id: 'paid', title: 'Paid' },
] as const

export const SERVICES: Array<[string, number]> = [
  ['Body polish', 180],
  ['Ceramic coating (2 layers)', 290],
  ['Interior detailing', 115],
  ['Paint protection film', 340],
]

export const MASTERS = ['Victor Hale', 'Jonah Park', 'Miles Donovan']

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  master: 'Master',
}

export const money = (n: number) =>
  '$' + Math.round(Number(n || 0)).toLocaleString('en-US')
