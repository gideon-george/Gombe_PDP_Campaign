'use client'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useRef, useState } from 'react'

let sessionId: string | undefined

function browserId() {
  if (sessionId) return sessionId
  try {
    const stored = localStorage.getItem('gombe-event-browser')
    if (stored && /^[a-f0-9-]{36}$/i.test(stored)) return stored
    sessionId = crypto.randomUUID()
    localStorage.setItem('gombe-event-browser', sessionId)
  } catch {
    sessionId ??= crypto.randomUUID()
  }
  return sessionId
}

export default function CheckIn({ eventId }: { eventId: string }) {
  const pending = useRef(false)
  const [state, setState] = useState<'idle' | 'pending' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function checkIn() {
    if (pending.current || state === 'success') return
    pending.current = true
    setState('pending')
    setMessage('')
    try {
      const res = await fetch('/api/check-in', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, device: browserId() }),
      })
      const result = await res.json()
      setMessage(result.message)
      setState(res.ok ? 'success' : 'error')
    } catch {
      setMessage('Check your connection and try again.')
      setState('error')
    } finally {
      pending.current = false
    }
  }

  return <div className="check-in">
    {state !== 'success' && <button className="button primary" onClick={checkIn} disabled={state === 'pending'}>
      {state === 'pending' ? 'Recording check-in…' : 'Check in anonymously'} <ArrowRight size={18} />
    </button>}
    <div aria-live="polite">{message && <p className={state === 'success' ? 'success' : 'error'}>{state === 'success' && <CheckCircle2 size={18} />} {message}</p>}</div>
  </div>
}
