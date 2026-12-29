import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
import {
  SHORTAGE_THRESHOLDS,
  getStockDelta,
  RESOURCE_TYPE_LABELS,
  EVENT_TYPE_LABELS,
  EVENT_TYPE_VARIANTS,
} from './helpers'

export {
  getStockDelta,
  RESOURCE_TYPE_LABELS,
  EVENT_TYPE_LABELS,
  EVENT_TYPE_VARIANTS,
}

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
  event_type: 'delivery' | 'issue' | 'transfer' | 'maintenance' | 'loss' | 'return'
  quantity: number
  unit: string | null
  event_date: string
  notes: string | null
  created_at: string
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

  const cleanSearch = sanitizeSearchTerm(filter.search)
  if (cleanSearch) {
    const pattern = `%${cleanSearch}%`
    schoolQuery = schoolQuery.or(`name.ilike.${pattern},emis_code.ilike.${pattern}`)
  }

  const { data: schools, error: schoolError, count } = await schoolQuery
  if (schoolError) throw new Error(schoolError.message)

  const schoolIds = (schools ?? []).map((s) => s.id)

  if (schoolIds.length === 0) {
    return { data: [], count: 0, page, page_size }
  }

  const { data: stockRows, error: stockError } = await supabase.rpc('get_inventory_stock', {
    p_school_ids: schoolIds,
  })
  if (stockError) throw new Error(stockError.message)

  const stockMap: Record<string, Record<string, { stock: number; last_date: string | null }>> = {}
  for (const row of stockRows ?? []) {
    stockMap[row.school_id] ??= {}
    stockMap[row.school_id]![row.resource_type] = { stock: Number(row.current_stock), last_date: row.last_event_date }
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

  const [schoolResult, stockResult, eventsResult] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, school_type, unit_id')
      .eq('id', school_id)
      .eq('data_mode', DATA_MODE)
      .maybeSingle(),
    supabase.rpc('get_inventory_stock', { p_school_ids: [school_id] }),
    supabase
      .from('resource_events')
      .select('*')
      .eq('school_id', school_id)
      .eq('data_mode', DATA_MODE)
      .order('event_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  if (schoolResult.error) throw new Error(schoolResult.error.message)
  if (stockResult.error) throw new Error(stockResult.error.message)
  if (eventsResult.error) throw new Error(eventsResult.error.message)
  if (!schoolResult.data) return null

  const stocks = (stockResult.data ?? []).map((row) => {
    const current_stock = Number(row.current_stock)
    return {
      resource_type: row.resource_type,
      current_stock,
      last_event_date: row.last_event_date as string | null,
      is_shortage: current_stock < (SHORTAGE_THRESHOLDS[row.resource_type] ?? 10),
    }
  }).sort((a, b) => a.resource_type.localeCompare(b.resource_type))

  return {
    school: schoolResult.data,
    stocks,
    events: (eventsResult.data ?? []) as ResourceEvent[],
  }
}
