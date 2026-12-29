import { notFound } from 'next/navigation'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(id: string): boolean {
  return UUID_REGEX.test(id)
}

export function requireUuid(id: string): string {
  if (!isUuid(id)) notFound()
  return id
}
