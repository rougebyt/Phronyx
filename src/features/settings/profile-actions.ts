'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

export type SelfServiceState = {
  error: string | null
  success: string | null
}

const ProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
})

const ChangePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required'),
    new_password: z.string().min(12, 'New password must be at least 12 characters'),
    confirm_password: z.string(),
  })
  .refine((v) => v.new_password === v.confirm_password, {
    message: 'New passwords do not match',
    path: ['confirm_password'],
  })

export async function updateOwnProfileAction(
  _prev: SelfServiceState,
  formData: FormData
): Promise<SelfServiceState> {
  const parsed = ProfileSchema.safeParse({
    full_name: formData.get('full_name'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid profile name', success: null }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized', success: null }

  const { error: profileError } = await supabase
    .from('user_profiles')
    .update({
      full_name: parsed.data.full_name,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id)

  if (profileError) {
    return { error: `Failed to update profile: ${profileError.message}`, success: null }
  }

  await supabase.auth.updateUser({
    data: { full_name: parsed.data.full_name },
  })

  revalidatePath('/settings')
  revalidatePath('/', 'layout')
  return { error: null, success: 'Profile name updated.' }
}

export async function changeOwnPasswordAction(
  _prev: SelfServiceState,
  formData: FormData
): Promise<SelfServiceState> {
  const parsed = ChangePasswordSchema.safeParse({
    current_password: formData.get('current_password'),
    new_password: formData.get('new_password'),
    confirm_password: formData.get('confirm_password'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid password input', success: null }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !user.email) {
    return { error: 'Unauthorized', success: null }
  }

  // Re-authenticate with current password before changing credentials
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.current_password,
  })
  if (verifyError) {
    return { error: 'Current password is incorrect.', success: null }
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.new_password,
  })
  if (updateError) {
    return { error: updateError.message || 'Could not change password.', success: null }
  }

  revalidatePath('/settings')
  return { error: null, success: 'Password updated successfully.' }
}
