'use server'

import { cookies, headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import {
  PASSWORD_RESET_COOLDOWN_COOKIE,
  PASSWORD_RESET_COOLDOWN_MS,
  getRemainingCooldownSeconds,
  nextCooldownUntilMs,
  parseCooldownTimestamp,
} from './password-reset-cooldown'

export type RequestOtpState = {
  error: string | null
  success: string | null
  step: 'request' | 'verify'
  email: string
  cooldownUntil: number | null
}

export type VerifyOtpResetState = {
  error: string | null
  success: boolean
}

const RequestOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
})

const VerifyOtpResetSchema = z
  .object({
    email: z.string().trim().email('Valid email is required'),
    token: z
      .string()
      .trim()
      .regex(/^\d{6,8}$/, 'Enter the 6-digit verification code from your email'),
    password: z.string().min(12, 'Password must be at least 12 characters'),
    confirm_password: z.string(),
  })
  .refine((v) => v.password === v.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })

async function resolveOrigin(): Promise<string> {
  const h = await headers()
  const originHeader = h.get('origin')
  if (originHeader) return originHeader

  const host = h.get('x-forwarded-host') ?? h.get('host')
  const proto = h.get('x-forwarded-proto') ?? 'https'
  if (host) return `${proto}://${host}`

  return process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
}

export async function requestPasswordOtpAction(
  prev: RequestOtpState,
  formData: FormData
): Promise<RequestOtpState> {
  const parsed = RequestOtpSchema.safeParse({
    email: formData.get('email'),
  })

  if (!parsed.success) {
    return {
      ...prev,
      error: parsed.error.issues[0]?.message ?? 'Enter a valid email address',
      success: null,
    }
  }

  const cookieStore = await cookies()
  const now = Date.now()
  const existingUntil = parseCooldownTimestamp(
    cookieStore.get(PASSWORD_RESET_COOLDOWN_COOKIE)?.value
  )
  const remainingSeconds = getRemainingCooldownSeconds(existingUntil, now)

  if (remainingSeconds > 0 && existingUntil) {
    return {
      error: `Please wait ${remainingSeconds}s before requesting another reset code.`,
      success: null,
      step: prev.step === 'verify' ? 'verify' : 'request',
      email: parsed.data.email,
      cooldownUntil: existingUntil,
    }
  }

  const origin = await resolveOrigin()
  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  })

  const nextUntil = nextCooldownUntilMs(now)
  cookieStore.set(PASSWORD_RESET_COOLDOWN_COOKIE, String(nextUntil), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: Math.ceil(PASSWORD_RESET_COOLDOWN_MS / 1000),
    path: '/',
  })

  if (error) {
    const lower = error.message.toLowerCase()
    if (error.status === 429 || lower.includes('rate limit') || lower.includes('seconds')) {
      return {
        error: 'Too many reset requests. Please wait 60 seconds before trying again.',
        success: null,
        step: prev.step === 'verify' ? 'verify' : 'request',
        email: parsed.data.email,
        cooldownUntil: nextUntil,
      }
    }

    return {
      error: 'Could not send reset code. Please check your email and try again.',
      success: null,
      step: prev.step,
      email: parsed.data.email,
      cooldownUntil: null,
    }
  }

  return {
    error: null,
    success: `If an account exists for ${parsed.data.email}, a 6-digit verification code has been sent.`,
    step: 'verify',
    email: parsed.data.email,
    cooldownUntil: nextUntil,
  }
}

export async function verifyOtpAndResetPasswordAction(
  _prev: VerifyOtpResetState,
  formData: FormData
): Promise<VerifyOtpResetState> {
  const parsed = VerifyOtpResetSchema.safeParse({
    email: formData.get('email'),
    token: formData.get('token'),
    password: formData.get('password'),
    confirm_password: formData.get('confirm_password'),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid verification details',
      success: false,
    }
  }

  const supabase = await createClient()
  const { error: otpError } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: 'recovery',
  })

  if (otpError) {
    return {
      error: 'Invalid or expired verification code. Request a new code if needed.',
      success: false,
    }
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  })

  if (updateError) {
    return {
      error: updateError.message || 'Verification succeeded, but password could not be updated.',
      success: false,
    }
  }

  const cookieStore = await cookies()
  cookieStore.delete(PASSWORD_RESET_COOLDOWN_COOKIE)

  revalidatePath('/', 'layout')
  return { error: null, success: true }
}
