/**
 * Sanitize free-text query terms before interpolating inside PostgREST `.or()` / `.ilike` patterns.
 */
export function sanitizeSearchTerm(raw: string | undefined | null): string {
  if (!raw) return ''
  return raw
    .trim()
    .replace(/[,()%*\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}
