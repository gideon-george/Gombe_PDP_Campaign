'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { administrator, configured, session } from '../../lib/database'
import { lagosDate } from '../../lib/events'

export async function login(form: FormData) {
  const email = z.email().max(254).safeParse(form.get('email'))
  if (!configured() || !email.success) redirect('/admin?error=login')
  const client = await session(true)
  const password = form.get('password')
  if (typeof password === 'string' && password.length) {
    if (password.length > 256) redirect('/admin?error=login')
    const { error } = await client.auth.signInWithPassword({ email: email.data, password })
    if (error) redirect('/admin?error=login')
    if (!await administrator(true)) {
      await client.auth.signOut()
      redirect('/admin?error=access')
    }
    redirect('/admin')
  }
  const base = process.env.PRODUCTION_URL
  if (!base) redirect('/admin?error=login')
  const { error } = await client.auth.signInWithOtp({
    email: email.data, options: { shouldCreateUser: false, emailRedirectTo: new URL('/admin/callback', base).href },
  })
  if (error?.status === 429) redirect('/admin?error=rate')
  redirect('/admin?sent=1')
}

export async function logout() {
  if (configured()) await (await session(true)).auth.signOut()
  redirect('/admin')
}

const eventInput = z.object({
  name: z.string().trim().min(2).max(100),
  location: z.string().trim().transform(value => value.replace(/\s+/g, ' ')).pipe(z.string().min(2).max(80)),
  event_date: z.iso.date().refine(date => date >= '2020-01-01' && date <= '2100-12-31'),
  queue: z.enum(['unknown', 'short', 'moderate', 'busy']),
  enabled: z.boolean(),
})

export async function saveEvent(form: FormData) {
  const admin = await administrator(true)
  if (!admin) redirect('/admin?error=access')
  const id = form.get('id')
  const event = eventInput.safeParse({
    name: form.get('name'), location: form.get('location'), event_date: form.get('event_date'),
    queue: form.get('queue'), enabled: form.get('enabled') === 'on',
  })
  if (!event.success || (id && !z.uuid().safeParse(id).success)) redirect('/admin?error=event#events')
  const result = typeof id === 'string' && id
    ? await admin.client.from('gombe_events').update(event.data).eq('id', id).eq('archived', false).select('id').single()
    : await admin.client.from('gombe_events').insert(event.data).select('id').single()
  if (result.error) redirect('/admin?error=event#events')
  revalidatePath('/')
  revalidatePath('/admin')
  redirect('/admin?saved=1#events')
}

export async function archiveEvent(form: FormData) {
  const admin = await administrator(true)
  if (!admin) redirect('/admin?error=access')
  const id = z.uuid().safeParse(form.get('id'))
  if (!id.success) redirect('/admin?error=event#events')
  const { error } = await admin.client.from('gombe_events').update({ archived: true, enabled: false })
    .eq('id', id.data).eq('archived', false).lt('event_date', lagosDate()).select('id').single()
  if (error) redirect('/admin?error=event#events')
  revalidatePath('/')
  revalidatePath('/admin')
  redirect('/admin?saved=1#events')
}
