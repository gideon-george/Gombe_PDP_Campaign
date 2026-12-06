import { z } from 'zod'
import type { Event } from './events'
import { administrator } from './database'

type Activity = { event_id: string; checkin_date: string; hour: number; recorded: number; duplicates: number }
export type Report = { events: Event[]; activity: Activity[]; locations: string[] }

export function filters(query: { from?: unknown; to?: unknown; location?: unknown }) {
  return {
    from_date: z.iso.date().safeParse(query.from).data ?? null,
    to_date: z.iso.date().safeParse(query.to).data ?? null,
    by_location: z.string().trim().min(2).max(80).safeParse(query.location).data ?? null,
  }
}

export async function report(admin: NonNullable<Awaited<ReturnType<typeof administrator>>>, query: Parameters<typeof filters>[0]) {
  const { data, error } = await admin.client.rpc('gombe_report', filters(query))
  if (error) throw new Error('Unable to load report')
  return data as Report
}

export function summarize(data: Report) {
  const events = new Map<string, { recorded: number; duplicates: number }>()
  const hours = Array.from({ length: 24 }, (_, hour) => ({ label: String(hour).padStart(2, '0') + ':00', count: 0 }))
  const eventDates = new Map<string, number>()
  const activityDates = new Map<string, number>()
  const locations = new Map<string, number>()

  const eventsById = new Map(data.events.map(event => [event.id, event]))
  for (const event of data.events) {
    events.set(event.id, { recorded: 0, duplicates: 0 })
    eventDates.set(event.event_date, 0)
    locations.set(event.location, 0)
  }

  let recorded = 0
  let duplicates = 0
  for (const row of data.activity) {
    const event = eventsById.get(row.event_id)
    if (!event) continue
    const total = events.get(event.id)!
    total.recorded += row.recorded
    total.duplicates += row.duplicates
    recorded += row.recorded
    duplicates += row.duplicates
    eventDates.set(event.event_date, eventDates.get(event.event_date)! + row.recorded)
    activityDates.set(row.checkin_date, (activityDates.get(row.checkin_date) ?? 0) + row.recorded)
    locations.set(event.location, locations.get(event.location)! + row.recorded)
    hours[row.hour].count += row.recorded
  }
  const series = (map: Map<string, number>) => [...map].sort(([a], [b]) => a.localeCompare(b)).map(([label, count]) => ({ label, count }))
  return { recorded, duplicates, events, hours, eventDates: series(eventDates), activityDates: series(activityDates), locations: series(locations) }
}
