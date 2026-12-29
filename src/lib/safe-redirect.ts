/** Only allow same-origin relative paths as post-login destinations. */
export function safeRedirectPath(value: unknown, fallback = '/dashboard'): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback
  if (value.includes('\\') || /[\u0000-\u001f]/.test(value)) return fallback
  if (value.startsWith('/sign-in') || value.startsWith('/api/')) return fallback
  return value
}
