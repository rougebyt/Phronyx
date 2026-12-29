export const SHORTAGE_THRESHOLDS: Record<string, number> = {
  textbook: 20,
  desk: 10,
  chair: 10,
  lab_equipment: 5,
  sports_equipment: 5,
}

export function getStockDelta(eventType: string, quantity: number): number {
  if (eventType === 'delivery' || eventType === 'return') return quantity
  if (eventType === 'issue' || eventType === 'loss') return -quantity
  return 0
}

export const RESOURCE_TYPE_LABELS: Record<string, string> = {
  textbook: 'Textbooks',
  desk: 'Desks',
  chair: 'Chairs',
  lab_equipment: 'Lab Equipment',
  sports_equipment: 'Sports Equipment',
}

export const EVENT_TYPE_LABELS: Record<string, string> = {
  delivery: 'Delivery',
  issue: 'Issued',
  transfer: 'Transfer (no stock change)',
  maintenance: 'Maintenance (no stock change)',
  loss: 'Loss',
  return: 'Return',
}

export const EVENT_TYPE_VARIANTS: Record<string, 'green' | 'blue' | 'red' | 'amber' | 'slate'> = {
  delivery: 'green',
  return: 'green',
  issue: 'blue',
  transfer: 'slate',
  maintenance: 'amber',
  loss: 'red',
}
