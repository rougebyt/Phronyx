'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentAuthorizedContext } from '@/lib/auth/permissions'
import type { UserRole } from '@/types'

const ALL_ROLES: [UserRole, ...UserRole[]] = [
  'super_admin',
  'organization_admin',
  'unit_admin',
  'institution_admin',
  'teacher',
  'analyst',
  'auditor',
]

const CreateUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  password: z.string().min(12, 'Temporary password must be at least 12 characters'),
  role: z.enum(ALL_ROLES),
  organization_id: z.string().uuid().nullable(),
  unit_id: z.string().uuid().nullable(),
  school_id: z.string().uuid().nullable(),
})

export type ManageUserState = {
  error: string | null
  success: boolean
}

function optionalUuid(value: FormDataEntryValue | null): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  return raw || null
}

export async function createManagedUserAction(
  _prev: ManageUserState,
  formData: FormData
): Promise<ManageUserState> {
  const auth = await getCurrentAuthorizedContext(['super_admin', 'organization_admin'])
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const parsed = CreateUserSchema.safeParse({
    full_name: formData.get('full_name'),
    email: formData.get('email'),
    password: formData.get('password'),
    role: formData.get('role'),
    organization_id: optionalUuid(formData.get('organization_id')),
    unit_id: optionalUuid(formData.get('unit_id')),
    school_id: optionalUuid(formData.get('school_id')),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid user details', success: false }
  }

  if (auth.profile.role === 'organization_admin') {
    if (parsed.data.role === 'super_admin') {
      return { error: 'Organization admins cannot create super administrators.', success: false }
    }
    if (!auth.profile.organization_id || parsed.data.organization_id !== auth.profile.organization_id) {
      return { error: 'Users must belong to your organization.', success: false }
    }
  }

  let supabaseAdmin
  try {
    supabaseAdmin = createAdminClient()
  } catch {
    return { error: 'Admin service role key is not configured on this server.', success: false }
  }

  const { data: createdAuth, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.full_name },
  })

  if (authError || !createdAuth.user) {
    return { error: authError?.message ?? 'Failed to create authentication account', success: false }
  }

  const { error: profileError } = await supabaseAdmin.from('user_profiles').insert({
    id: createdAuth.user.id,
    full_name: parsed.data.full_name,
    role: parsed.data.role,
    organization_id: parsed.data.organization_id,
    unit_id: parsed.data.unit_id,
    school_id: parsed.data.school_id,
    is_active: true,
    must_change_credentials: false,
  })

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id)
    return { error: `Failed to create profile: ${profileError.message}`, success: false }
  }

  revalidatePath('/settings')
  return { error: null, success: true }
}

export async function toggleUserActiveAction(targetUserId: string, nextActive: boolean): Promise<void> {
  const auth = await getCurrentAuthorizedContext(['super_admin', 'organization_admin'])
  if (auth.error !== null) return
  if (targetUserId === auth.userId) return

  let supabaseAdmin
  try {
    supabaseAdmin = createAdminClient()
  } catch {
    return
  }

  const { data: target } = await supabaseAdmin
    .from('user_profiles')
    .select('id, role, organization_id')
    .eq('id', targetUserId)
    .maybeSingle()

  if (!target) return
  if (auth.profile.role === 'organization_admin') {
    if (target.role === 'super_admin' || target.organization_id !== auth.profile.organization_id) {
      return
    }
  }

  await supabaseAdmin
    .from('user_profiles')
    .update({ is_active: nextActive, updated_at: new Date().toISOString() })
    .eq('id', targetUserId)

  revalidatePath('/settings')
}
