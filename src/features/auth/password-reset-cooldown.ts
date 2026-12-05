export const PASSWORD_RESET_COOLDOWN_MS = 60_000
export const PASSWORD_RESET_COOLDOWN_COOKIE = 'edu_pw_reset_cooldown_until'

export function parseCooldownTimestamp(raw: string | undefined | null): number | null {
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export function getRemainingCooldownSeconds(
  cooldownUntilMs: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!cooldownUntilMs || !Number.isFinite(cooldownUntilMs)) return 0
  const remainingMs = cooldownUntilMs - nowMs
  if (remainingMs <= 0) return 0
  return Math.ceil(remainingMs / 1000)
}

export function nextCooldownUntilMs(nowMs: number = Date.now()): number {
  return nowMs + PASSWORD_RESET_COOLDOWN_MS
}
