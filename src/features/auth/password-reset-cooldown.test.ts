import { describe, expect, it } from 'vitest'
import {
  PASSWORD_RESET_COOLDOWN_MS,
  getRemainingCooldownSeconds,
  nextCooldownUntilMs,
  parseCooldownTimestamp,
} from './password-reset-cooldown'

describe('password reset cooldown helpers', () => {
  it('computes 60s cooldown window and remaining seconds accurately', () => {
    const start = 1_700_000_000_000
    const until = nextCooldownUntilMs(start)

    expect(until - start).toBe(PASSWORD_RESET_COOLDOWN_MS)
    expect(getRemainingCooldownSeconds(until, start)).toBe(60)
    expect(getRemainingCooldownSeconds(until, start + 15_200)).toBe(45)
    expect(getRemainingCooldownSeconds(until, start + 60_000)).toBe(0)
    expect(getRemainingCooldownSeconds(until, start + 75_000)).toBe(0)
  })

  it('handles missing or malformed cooldown timestamps safely', () => {
    expect(parseCooldownTimestamp(undefined)).toBeNull()
    expect(parseCooldownTimestamp('invalid')).toBeNull()
    expect(parseCooldownTimestamp('1700000060000')).toBe(1_700_000_060_000)
    expect(getRemainingCooldownSeconds(null, 1_700_000_000_000)).toBe(0)
  })
})
