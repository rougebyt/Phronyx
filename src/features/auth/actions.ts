'use server'

import { safeRedirectPath } from '@/lib/safe-redirect'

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
      error: parsed.error.issues[0]?.message ?? 'Invalid input',
      success: false,
    }
  }

  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    // Normalize Supabase error messages - don't expose internals
    const message =
      error.message === 'Invalid login credentials'
        ? 'Incorrect email or password.'
        : 'Sign in failed. Please try again.'
    return { error: message, success: false }
  }

  revalidatePath('/', 'layout')

  const { data: { user: signedInUser } } = await supabase.auth.getUser()
  const { data: profile } = signedInUser
    ? await supabase
        .from('user_profiles')
        .select('must_change_credentials')
        .eq('id', signedInUser.id)
        .maybeSingle()
    : { data: null }

  if (profile?.must_change_credentials) redirect('/setup')
  redirect(safeRedirectPath(formData.get('redirectTo')))
}

// ── Sign Out ──────────────────────────────────────────────────
export async function signOutAction(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/sign-in')
}

// ── Get Current User Profile ──────────────────────────────────
export type SetupActionState = {
  error: string | null
  success: boolean
}

const SetupSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(12, 'Password must be at least 12 characters'),
  confirm_password: z.string(),
}).refine((value) => value.password === value.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
})

export async function completeFirstAdminSetup(
  _prev: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  const parsed = SetupSchema.safeParse({
    full_name: formData.get('full_name'),
    email: formData.get('email'),
    password: formData.get('password'),
    confirm_password: formData.get('confirm_password'),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid setup details', success: false }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You must sign in again.', success: false }

  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('role, must_change_credentials, is_active')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError || !profile?.must_change_credentials || !profile.is_active) {
    return { error: 'Credential setup is not available for this account.', success: false }
  }

  const updatePayload: { email?: string; password: string; data: { full_name: string } } = {
    password: parsed.data.password,
    data: { full_name: parsed.data.full_name },
  }
  if (profile.role === 'super_admin' && parsed.data.email !== user.email) {
    updatePayload.email = parsed.data.email
  }

  const { error: authError } = await supabase.auth.updateUser(updatePayload)

  if (authError) {
    return { error: 'Could not update credentials. Use a stronger password and try again.', success: false }
  }

  const { error: rpcError } = await supabase.rpc('complete_credential_setup', {
    p_full_name: parsed.data.full_name,
  })

  if (rpcError) {
    if (profile.role === 'super_admin') {
      const { error: legacyRpcError } = await supabase.rpc('complete_admin_bootstrap', {
        p_full_name: parsed.data.full_name,
      })
      if (!legacyRpcError) {
        revalidatePath('/', 'layout')
        redirect('/dashboard')
      }
    }
    return { error: 'Credentials changed, but the setup profile could not be finalized.', success: false }
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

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