import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'

// ⚠️  NEVER expose this client to the browser.
// Used only in server-side trusted contexts:
//   - Edge Functions
//   - Migration scripts
//   - Synthetic data seeding
//   - AI inference pipeline
if (typeof window !== 'undefined') {
  throw new Error('Admin Supabase client must not be used in browser context.')
}

export const supabaseAdmin = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)