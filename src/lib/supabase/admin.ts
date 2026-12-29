import type { Database } from '@/types/supabase'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// ⚠️  NEVER expose this client to the browser.
// Used only in server-side trusted contexts:
//   - Server Actions / Admin routes
//   - Migration scripts
//   - Synthetic data seeding
//   - AI inference pipeline
let cachedAdminClient: SupabaseClient<Database> | null = null

export function createAdminClient(): SupabaseClient<Database> {
  if (typeof window !== 'undefined') {
    throw new Error('Admin Supabase client must not be used in browser context.')
  }

  if (cachedAdminClient) return cachedAdminClient

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for admin operations.')
  }

  cachedAdminClient = createClient<Database>(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  return cachedAdminClient
}
