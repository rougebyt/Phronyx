import { requireUuid } from '@/lib/route-id'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  getSchoolInventory,
  getStockDelta,
  RESOURCE_TYPE_LABELS,
  EVENT_TYPE_LABELS,
  EVENT_TYPE_VARIANTS,
} from '@/features/inventory/queries'
import { AddResourceEventModal } from '@/features/inventory/add-resource-event-modal'
import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { Badge } from '@/components/shared/badge'

interface SchoolInventoryPageProps {
  params: Promise<{ schoolId: string }>
}

export default async function SchoolInventoryPage({ params }: SchoolInventoryPageProps) {
  const { capabilities } = await enforcePageCapability('inventory:view')
  const schoolId = requireUuid((await params).schoolId)

  const result = await getSchoolInventory(schoolId)
  if (!result) notFound()

  const { school, stocks, events } = result
  const canEdit = hasCapability(capabilities, 'inventory:write')
  const today = new Date().toISOString().split('T')[0]!

  return (
    <div className="space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link href={`/inventory`} className="text-slate-500 hover:text-slate-300 transition-colors">
          Inventory
        </Link>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-600">
          <path d="M9 18l6-6-6-6"/>
        </svg>
        <span className="text-slate-300">{school.name}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            {school.name}
          </h2>
          <p className="text-slate-500 text-sm mt-1 capitalize">{school.school_type} school</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={`/schools/${school.id}`}
            className="text-blue-400 hover:text-blue-300 text-sm transition-colors flex items-center gap-1.5"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
              <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/>
            </svg>
            View School
          </Link>
          {canEdit && <AddResourceEventModal schoolId={school.id} defaultDate={today} />}
        </div>
      </div>

      {/* Current stock grid */}
      <div>
        <h3 className="text-white font-semibold text-sm mb-3">Current Stock Levels</h3>
        {stocks.length === 0 ? (
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-8 text-center">
            <p className="text-slate-500 text-sm">No inventory records for this school.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {stocks.map((stock) => (
              <div
                key={stock.resource_type}
                className={`rounded-2xl border p-4 ${
                  stock.is_shortage
                    ? 'border-red-500/20 bg-red-500/5'
                    : 'border-white/5 bg-[#0d1117]'
                }`}
              >
                <p className={`text-3xl font-bold tabular-nums ${
                  stock.is_shortage ? 'text-red-400' :
                  stock.current_stock < 30 ? 'text-amber-400' :
                  'text-white'
                }`}>
                  {stock.current_stock}
                </p>
                <p className="text-slate-400 text-xs mt-1">
                  {RESOURCE_TYPE_LABELS[stock.resource_type] ?? stock.resource_type}
                </p>
                {stock.is_shortage && (
                  <p className="text-red-400/70 text-[10px] mt-1">Below minimum</p>
                )}
                {stock.last_event_date && (
                  <p className="text-slate-700 text-[10px] mt-1">
                    Last: {new Date(stock.last_event_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Event history */}
      {events.length > 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
            <h3 className="text-white font-semibold text-sm">Event History</h3>
            <span className="text-slate-500 text-xs">{events.length === 200 ? 'Latest 200 events' : `${events.length} events`}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/5">
                  {['Date', 'Resource', 'Event', 'Quantity', 'Unit', 'Notes'].map((h) => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {events.map((event) => {
                  const delta = getStockDelta(event.event_type, event.quantity)
                  return (
                    <tr key={event.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3">
                        <span className="text-slate-400 text-sm">
                          {new Date(event.event_date).toLocaleDateString('en-GB', {
                            day: 'numeric', month: 'short', year: 'numeric'
                          })}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-slate-300 text-sm">
                          {RESOURCE_TYPE_LABELS[event.resource_type] ?? event.resource_type}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          label={EVENT_TYPE_LABELS[event.event_type] ?? event.event_type}
                          variant={EVENT_TYPE_VARIANTS[event.event_type] ?? 'slate'}
                        />
                      </td>
                      <td className="px-5 py-3">
                        <span className={`text-sm font-medium tabular-nums ${
                          delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-red-400' : 'text-slate-400'
                        }`}>
                          {delta > 0 ? `+${delta}` : delta < 0 ? delta : event.quantity}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-slate-500 text-sm">
                          {event.unit ?? 'N/A'}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-slate-600 text-sm">{event.notes ?? 'N/A'}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
