import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export const configured = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY && process.env.SUPABASE_PUBLISHABLE_KEY && (process.env.CHECKIN_HMAC_KEY?.length ?? 0) >= 32)

export function database() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function session(writable = false) {
  const store = await cookies()
  return createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: values => {
        if (writable) values.forEach(({ name, value, options }) =>
          store.set(name, value, { ...options, httpOnly: true, sameSite: 'lax', secure: process.env.VERCEL === '1' }))
      },
    },
  })
}

export async function administrator(writable = false) {
  if (!configured()) return null
  const client = await session(writable)
  const { data: { user } } = await client.auth.getUser()
  if (!user) return null
  const { data } = await client.from('gombe_admins').select('user_id').eq('user_id', user.id).maybeSingle()
  return data ? { client, user } : null
}
