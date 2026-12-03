'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

// ── Schemas ───────────────────────────────────────────────────
const SignInSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

export type AuthActionState = {
  error: string | null
  success: boolean
}

// ── Sign In ───────────────────────────────────────────────────
export async function signInAction(
  _prev: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = SignInSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })

  if (!parsed.success) {
    return {
      error: parsed.error?.message[0] ?? 'Invalid input',
      success: false,
    }
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    // Normalize Supabase error messages — don't expose internals
    const message =
      error.message === 'Invalid login credentials'
        ? 'Incorrect email or password.'
        : 'Sign in failed. Please try again.'
    return { error: message, success: false }
  }

  revalidatePath('/', 'layout')
  redirect('/schools')
}

// ── Sign Out ──────────────────────────────────────────────────
export async function signOutAction(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/sign-in')
}

// ── Get Current User Profile ──────────────────────────────────
export async function getCurrentUserProfile() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  return profile
}