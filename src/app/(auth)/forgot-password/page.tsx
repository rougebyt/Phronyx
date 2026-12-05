'use client'

import { useActionState, useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  requestPasswordOtpAction,
  verifyOtpAndResetPasswordAction,
  type RequestOtpState,
  type VerifyOtpResetState,
} from '@/features/auth/password-reset-actions'
import {
  getRemainingCooldownSeconds,
  parseCooldownTimestamp,
} from '@/features/auth/password-reset-cooldown'

const STORAGE_COOLDOWN_KEY = 'edu_pw_reset_cooldown_until'
const STORAGE_EMAIL_KEY = 'edu_pw_reset_pending_email'

type TrackedRequestState = {
  state: RequestOtpState
  seq: number
}

const INITIAL_REQUEST_STATE: TrackedRequestState = {
  state: {
    error: null,
    success: null,
    step: 'request',
    email: '',
    cooldownUntil: null,
  },
  seq: 0,
}

const INITIAL_VERIFY_STATE: VerifyOtpResetState = {
  error: null,
  success: false,
}

const clockListeners = new Set<() => void>()
let clockTimer: number | null = null

function subscribeClock(listener: () => void) {
  clockListeners.add(listener)
  if (clockTimer === null && typeof window !== 'undefined') {
    clockTimer = window.setInterval(() => {
      clockListeners.forEach((cb) => cb())
    }, 500)
  }
  return () => {
    clockListeners.delete(listener)
    if (clockListeners.size === 0 && clockTimer !== null) {
      window.clearInterval(clockTimer)
      clockTimer = null
    }
  }
}

function getClockSnapshot() {
  return Math.floor(Date.now() / 500) * 500
}

function getClockServerSnapshot() {
  return 0
}

const storageListeners = new Set<() => void>()

function emitStorageChange() {
  storageListeners.forEach((cb) => cb())
}

function subscribeStorage(listener: () => void) {
  storageListeners.add(listener)
  const onStorage = () => listener()
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    storageListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

function getStoredCooldownSnapshot(): number | null {
  try {
    return parseCooldownTimestamp(
      window.localStorage.getItem(STORAGE_COOLDOWN_KEY)
    )
  } catch {
    return null
  }
}

function getStoredEmailSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

function getNullServerSnapshot(): number | null {
  return null
}

function getEmptyStringServerSnapshot(): string {
  return ''
}

export default function ForgotPasswordPage() {
  const router = useRouter()

  const [trackedRequest, requestFormAction, isRequestPending] = useActionState(
    async (
      prev: TrackedRequestState,
      formData: FormData
    ): Promise<TrackedRequestState> => {
      const nextState = await requestPasswordOtpAction(prev.state, formData)
      return {
        state: nextState,
        seq: prev.seq + 1,
      }
    },
    INITIAL_REQUEST_STATE
  )

  const [verifyState, verifyFormAction, isVerifyPending] = useActionState(
    verifyOtpAndResetPasswordAction,
    INITIAL_VERIFY_STATE
  )

  const nowMs = useSyncExternalStore(
    subscribeClock,
    getClockSnapshot,
    getClockServerSnapshot
  )
  const storedCooldownMs = useSyncExternalStore(
    subscribeStorage,
    getStoredCooldownSnapshot,
    getNullServerSnapshot
  )
  const storedEmail = useSyncExternalStore(
    subscribeStorage,
    getStoredEmailSnapshot,
    getEmptyStringServerSnapshot
  )

  const [typedEmail, setTypedEmail] = useState<string | null>(null)
  const [dismissedSeq, setDismissedSeq] = useState(-1)
  const [manualVerify, setManualVerify] = useState(false)

  const requestState = trackedRequest.state

  // Sync latest server-issued cooldown & target email to localStorage.
  useEffect(() => {
    if (trackedRequest.seq === 0) return
    try {
      if (requestState.email) {
        window.localStorage.setItem(STORAGE_EMAIL_KEY, requestState.email)
      }
      if (requestState.cooldownUntil) {
        window.localStorage.setItem(
          STORAGE_COOLDOWN_KEY,
          String(requestState.cooldownUntil)
        )
      }
      emitStorageChange()
    } catch {
      // Ignore storage access failures in restricted browser contexts.
    }
  }, [trackedRequest.seq, requestState.email, requestState.cooldownUntil])

  // Clear recovery state and redirect once OTP verification + update succeeds.
  useEffect(() => {
    if (!verifyState.success) return
    try {
      window.localStorage.removeItem(STORAGE_COOLDOWN_KEY)
      window.localStorage.removeItem(STORAGE_EMAIL_KEY)
      emitStorageChange()
    } catch {
      // Ignore storage errors.
    }
    const timer = window.setTimeout(() => {
      router.push('/dashboard')
      router.refresh()
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [verifyState.success, router])

  const effectiveCooldownMs = Math.max(
    requestState.cooldownUntil ?? 0,
    storedCooldownMs ?? 0
  )
  const remainingSeconds =
    effectiveCooldownMs > 0 && nowMs > 0
      ? getRemainingCooldownSeconds(effectiveCooldownMs, nowMs)
      : 0
  const isCooldownActive = remainingSeconds > 0

  const emailValue = typedEmail ?? (requestState.email || storedEmail)
  const targetEmail = (requestState.email || emailValue).trim()

  const activeStep: 'request' | 'verify' =
    manualVerify ||
    (requestState.step === 'verify' && trackedRequest.seq > dismissedSeq) ||
    (trackedRequest.seq === 0 &&
      dismissedSeq < 0 &&
      isCooldownActive &&
      Boolean(storedEmail))
      ? 'verify'
      : 'request'

  function handleChangeEmail() {
    setDismissedSeq(trackedRequest.seq)
    setManualVerify(false)
    try {
      window.localStorage.removeItem(STORAGE_EMAIL_KEY)
      emitStorageChange()
    } catch {
      // Ignore storage errors.
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center p-6 sm:p-8">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-[#1e293b] bg-[#0d1117] p-8 shadow-2xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-400">
            <span>{activeStep === 'request' ? 'Step 1 of 2' : 'Step 2 of 2'}</span>
            <span aria-hidden="true">&bull;</span>
            <span>OTP Password Recovery</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f8fafc]">
            {activeStep === 'request'
              ? 'Reset your password'
              : 'Enter verification code'}
          </h1>
          <p className="text-sm text-[#94a3b8]">
            {activeStep === 'request'
              ? 'Enter your account email and we will send a 6-digit verification code (60-second cooldown between requests).'
              : `Enter the 6-digit code sent to ${targetEmail || 'your email'} and choose a new password.`}
          </p>
        </div>

        {verifyState.success ? (
          <div className="space-y-4">
            <div
              role="status"
              className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
            >
              Password updated successfully. Signing you in and redirecting to your dashboard...
            </div>
            <Link
              href="/dashboard"
              className="block w-full rounded-lg bg-[#2563eb] py-2.5 text-center text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              Continue to Dashboard
            </Link>
          </div>
        ) : activeStep === 'request' ? (
          <form action={requestFormAction} className="space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="mb-1.5 block text-sm font-medium text-[#cbd5e1]"
              >
                Work Email
              </label>
              <input
                id="reset-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={emailValue}
                onChange={(e) => setTypedEmail(e.target.value)}
                placeholder="name@school.edu"
                className="w-full rounded-lg border border-[#334155] bg-[#161e2e] px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#475569] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            {requestState.error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400"
              >
                {requestState.error}
              </div>
            )}

            <button
              type="submit"
              disabled={isRequestPending || isCooldownActive}
              className="w-full rounded-lg bg-[#2563eb] py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRequestPending
                ? 'Sending code...'
                : isCooldownActive
                  ? `Wait ${remainingSeconds}s to send another code`
                  : 'Send 6-digit code'}
            </button>

            {targetEmail && (
              <button
                type="button"
                onClick={() => setManualVerify(true)}
                className="w-full rounded-lg border border-[#334155] bg-[#161e2e] py-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#475569] hover:text-white"
              >
                Already have a code for {targetEmail}? Enter it
              </button>
            )}
          </form>
        ) : (
          <div className="space-y-5">
            {requestState.success && (
              <div
                role="status"
                className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-300"
              >
                {requestState.success}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1e293b] bg-[#161e2e] px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <span className="text-[#94a3b8]">Sending to </span>
                <span className="truncate font-medium text-[#f8fafc]">
                  {targetEmail}
                </span>
              </div>
              <button
                type="button"
                onClick={handleChangeEmail}
                className="shrink-0 font-medium text-blue-400 hover:text-blue-300"
              >
                Change email
              </button>
            </div>

            <form action={verifyFormAction} className="space-y-4">
              <input type="hidden" name="email" value={targetEmail} />

              <div>
                <label
                  htmlFor="reset-otp"
                  className="mb-1.5 block text-sm font-medium text-[#cbd5e1]"
                >
                  6-digit verification code
                </label>
                <input
                  id="reset-otp"
                  name="token"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  minLength={6}
                  maxLength={8}
                  pattern="[0-9]{6,8}"
                  placeholder="123456"
                  className="w-full rounded-lg border border-[#334155] bg-[#161e2e] px-3.5 py-2.5 font-mono text-base tracking-[0.3em] text-[#f8fafc] placeholder-[#475569] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-sm font-medium text-[#cbd5e1]"
                >
                  New password
                </label>
                <input
                  id="new-password"
                  name="password"
                  type="password"
                  required
                  minLength={12}
                  autoComplete="new-password"
                  placeholder="At least 12 characters"
                  className="w-full rounded-lg border border-[#334155] bg-[#161e2e] px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#475569] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-sm font-medium text-[#cbd5e1]"
                >
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={12}
                  autoComplete="new-password"
                  placeholder="Repeat new password"
                  className="w-full rounded-lg border border-[#334155] bg-[#161e2e] px-3.5 py-2.5 text-sm text-[#f8fafc] placeholder-[#475569] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              {verifyState.error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400"
                >
                  {verifyState.error}
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifyPending || !targetEmail}
                className="w-full rounded-lg bg-[#2563eb] py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isVerifyPending
                  ? 'Verifying & updating...'
                  : 'Verify code & update password'}
              </button>
            </form>

            <form
              action={requestFormAction}
              className="space-y-2 border-t border-[#1e293b] pt-4"
            >
              <input type="hidden" name="email" value={targetEmail} />
              {requestState.error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/25 bg-red-500/10 px-3.5 py-2 text-xs text-red-400"
                >
                  {requestState.error}
                </div>
              )}
              <button
                type="submit"
                disabled={isRequestPending || isCooldownActive || !targetEmail}
                className="w-full rounded-lg border border-[#334155] bg-[#161e2e] py-2 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#475569] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isRequestPending
                  ? 'Sending new code...'
                  : isCooldownActive
                    ? `Resend code available in ${remainingSeconds}s`
                    : 'Resend 6-digit code'}
              </button>
            </form>
          </div>
        )}

        <div className="border-t border-[#1e293b] pt-4 text-center">
          <Link
            href="/sign-in"
            className="text-xs font-medium text-[#94a3b8] transition-colors hover:text-[#f8fafc]"
          >
            &larr; Back to sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
