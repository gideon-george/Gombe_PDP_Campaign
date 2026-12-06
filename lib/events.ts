export const siteName = 'Gombe State PDP Campaign Check-in'
export const timezone = 'Africa/Lagos'
export type Event = {
  id: string
  name: string
  location: string
  event_date: string
  enabled: boolean
  archived: boolean
  queue: 'unknown' | 'short' | 'moderate' | 'busy'
}

export const queueLabels = {
  unknown: 'No queue update',
  short: 'Short queue',
  moderate: 'Moderate queue',
  busy: 'Busy queue',
} as const

export function lagosDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, dateStyle: 'short' }).format(now)
}

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timezone }).format(new Date(date + 'T12:00:00+01:00'))
}

export function status(event: Event, today = lagosDate()) {
  if (event.archived) return 'Archived'
  if (event.event_date < today) return 'Completed'
  if (!event.enabled) return 'Inactive'
  return event.event_date === today ? 'Active' : 'Upcoming'
}

export const initialEvents: Event[] = [
  ['07', 'Kaltungo East'], ['11', 'Billiri West'], ['12', 'Yamaltu West'],
  ['14', 'Yamaltu West'], ['15', 'Akko Central'], ['16', 'Billiri East'],
].map(([day, location]) => ({
  id: 'preview-' + day, name: location + ' Community Event', location,
  event_date: '2026-12-' + day, enabled: true, archived: false, queue: 'unknown',
}))
