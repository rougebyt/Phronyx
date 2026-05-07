import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

export interface ResourceStock {
  school_id: string
  school_name: string
  resource_type: string
  current_stock: number
  last_event_date: string | null
}

export interface SchoolInventorySummary {
  school_id: string
  school_name: string
  school_type: string
  resources: {
    resource_type: string
    current_stock: number
    last_event_date: string | null
  }[]
  total_resource_types: number
  has_shortage: boolean
}

export interface ResourceEvent {
  id: string
  school_id: string
  resource_type: string
  event_type: string
  quantity: number
  event_date: string
  source: string | null
  notes: string | null
  created_at: string
}

// Shortage threshold per resource type
const SHORTAGE_THRESHOLDS: Record<string, number> = {
  textbook:        20,
  desk:            10,
  chair:           10,
  lab_equipment:    5,
  sports_equipment: 5,
}

export async function getInventoryOverview(filter: {
  search?: string
  resource_type?: string
  page?: number
  page_size?: number
} = {}) {
  const supabase = await createClient()
  const { page = 1, page_size = 20 } = filter
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  // Get schools with inventory data
  let schoolQuery = supabase
    .from('schools')
    .select('id, name, school_type', { count: 'exact' })
    .eq('data_mode', DATA_MODE)
    .eq('operational_status', 'active')
    .order('name', { ascending: true })
    .range(from, to)

  if (filter.search) {
    schoolQuery = schoolQuery.ilike('name', `%${filter.search}%`)
  }

  const { data: schools, error: schoolError, count } = await schoolQuery
  if (schoolError) throw new Error(schoolError.message)

  const schoolIds = (schools ?? []).map((s) => s.id)

  if (schoolIds.length === 0) {
    return { data: [], count: 0, page, page_size }
  }

  // Get aggregated stock per school per resource type
  const { data: events, error: eventError } = await supabase
    .from('resource_events')
    .select('school_id, resource_type, quantity, event_date')
    .in('school_id', schoolIds)
    .eq('data_mode', DATA_MODE)

  if (eventError) throw new Error(eventError.message)

  // Compute current stock = sum(quantity) per school per resource type
  const stockMap: Record<string, Record<string, { stock: number; last_date: string | null }>> = {}

  for (const event of events ?? []) {
    if (!stockMap[event.school_id]) stockMap[event.school_id] = {}
    if (!stockMap[event.school_id]![event.resource_type]) {
      stockMap[event.school_id]![event.resource_type] = { stock: 0, last_date: null }
    }
    stockMap[event.school_id]![event.resource_type]!.stock += event.quantity
    const current = stockMap[event.school_id]![event.resource_type]!.last_date
    if (!current || event.event_date > current) {
      stockMap[event.school_id]![event.resource_type]!.last_date = event.event_date
    }
  }

  const summaries: SchoolInventorySummary[] = (schools ?? []).map((school) => {
    const schoolStock = stockMap[school.id] ?? {}
    const resources = Object.entries(schoolStock).map(([resource_type, data]) => ({
      resource_type,
      current_stock: data.stock,
      last_event_date: data.last_date,
    }))

    const has_shortage = resources.some((r) => {
      const threshold = SHORTAGE_THRESHOLDS[r.resource_type] ?? 10
      return r.current_stock < threshold
    })

    return {
      school_id: school.id,
      school_name: school.name,
      school_type: school.school_type,
      resources,
      total_resource_types: resources.length,
      has_shortage,
    }
  })

  return {
    data: summaries,
    count: count ?? 0,
    page,
    page_size,
  }
}

export async function getSchoolInventory(school_id: string) {
  const supabase = await createClient()

  const [schoolResult, eventsResult] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, school_type, kebele_id')
      .eq('id', school_id)
      .single(),
    supabase
      .from('resource_events')
      .select('*')
      .eq('school_id', school_id)
      .eq('data_mode', DATA_MODE)
      .order('event_date', { ascending: false }),
  ])

  if (schoolResult.error) throw new Error(schoolResult.error.message)
  if (eventsResult.error) throw new Error(eventsResult.error.message)

  const events = (eventsResult.data ?? []) as ResourceEvent[]

  // Compute current stock per resource type
  const stockMap: Record<string, number> = {}
  const lastEventMap: Record<string, string> = {}

  for (const event of events) {
    stockMap[event.resource_type] = (stockMap[event.resource_type] ?? 0) + event.quantity
    if (!lastEventMap[event.resource_type]) {
      lastEventMap[event.resource_type] = event.event_date
    }
  }

  const stocks = Object.entries(stockMap).map(([resource_type, current_stock]) => ({
    resource_type,
    current_stock,
    last_event_date: lastEventMap[resource_type] ?? null,
    is_shortage: current_stock < (SHORTAGE_THRESHOLDS[resource_type] ?? 10),
  })).sort((a, b) => a.resource_type.localeCompare(b.resource_type))

  return {
    school: schoolResult.data,
    stocks,
    events,
  }
}

export const RESOURCE_TYPE_LABELS: Record<string, string> = {
  textbook:         'Textbooks',
  desk:             'Desks',
  chair:            'Chairs',
  lab_equipment:    'Lab Equipment',
  sports_equipment: 'Sports Equipment',
}

export const EVENT_TYPE_LABELS: Record<string, string> = {
  received:     'Received',
  distributed:  'Distributed',
  damaged:      'Damaged',
  audited:      'Audited',
}

export const EVENT_TYPE_VARIANTS: Record<string, 'green' | 'blue' | 'red' | 'slate'> = {
  received:     'green',
  distributed:  'blue',
  damaged:      'red',
  audited:      'slate',
}
