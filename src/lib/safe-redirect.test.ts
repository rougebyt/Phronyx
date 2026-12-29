import { describe, expect, it } from 'vitest'
import { safeRedirectPath } from './safe-redirect'

describe('safeRedirectPath', () => {
  it('keeps local paths', () => {
    expect(safeRedirectPath('/schools?page=2')).toBe('/schools?page=2')
  })

  it('falls back for external or invalid targets', () => {
    for (const value of [null, '', 'https://example.org', '//example.org', '/\\example.org', '/sign-in']) {
      expect(safeRedirectPath(value)).toBe('/dashboard')
    }
  })
})
