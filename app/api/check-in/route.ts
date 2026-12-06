import { createHmac } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { configured, database } from '../../../lib/database'

const submission = z.object({ eventId: z.uuid(), device: z.uuid() })
const reply = (message: string, status: number) => NextResponse.json({ message }, { status })

export async function POST(request: Request) {
  if (!configured()) return reply('Check-in is temporarily unavailable.', 503)
  if (request.headers.get('sec-fetch-site') === 'cross-site') return reply('Invalid request.', 403)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply('Invalid request.', 415)
  const reader = request.body?.getReader()
  if (!reader) return reply('Invalid request.', 400)
  let body = ''
  let size = 0
  const decoder = new TextDecoder()
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 1024) {
        await reader.cancel()
        return reply('Invalid request.', 413)
      }
      body += decoder.decode(value, { stream: true })
    }
    body += decoder.decode()
  } catch {
    return reply('Invalid request.', 400)
  }
  let parsed
  try { parsed = submission.safeParse(JSON.parse(body)) } catch { return reply('Invalid request.', 400) }
  if (!parsed.success) return reply('Invalid check-in details.', 400)
  const { eventId, device } = parsed.data
  const hmac = (value: string) => createHmac('sha256', process.env.CHECKIN_HMAC_KEY!).update(value).digest('hex')
  const ip = process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() : null
  const { data, error } = await database().rpc('gombe_check_in', {
    event_id: eventId,
    visitor_key: hmac('event:' + eventId + ':' + device),
    network_key: ip ? hmac('network:' + ip) : null,
  })
  if (error) return reply('Check-in could not be saved. Please try again.', 503)
  switch (data) {
    case 'recorded': return reply('Your check-in has been recorded.', 201)
    case 'duplicate': return reply('You’ve already checked in for this event on this browser.', 200)
    case 'closed': return reply('Check-in is closed for this event.', 409)
    case 'limited': return reply('Too many requests. Please try again in a minute.', 429)
    default: return reply('Check-in is temporarily unavailable.', 503)
  }
}
