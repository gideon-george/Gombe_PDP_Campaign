import { redirect } from 'next/navigation'
import { administrator, configured, session } from '../../../lib/database'

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code')
  if (!code || !configured()) redirect('/admin?error=login')
  const client = await session(true)
  const { error } = await client.auth.exchangeCodeForSession(code)
  if (error) redirect('/admin?error=login')
  if (!await administrator(true)) {
    await client.auth.signOut()
    redirect('/admin?error=access')
  }
  redirect('/admin')
}
