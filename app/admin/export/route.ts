import { administrator } from '../../../lib/database'
import { report, summarize } from '../../../lib/report'

function csvCell(value: string | number) {
  if (typeof value === 'number') return String(value)
  const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

export async function GET(request: Request) {
  const admin = await administrator(true)
  if (!admin) return new Response('Administrator access required.', { status: 403 })
  const query = Object.fromEntries(new URL(request.url).searchParams)
  const data = await report(admin, query)
  const totals = summarize(data)
  const eventsById = new Map(data.events.map(event => [event.id, event]))
  const rows = query.view === 'hourly'
    ? [
      ['Event ID', 'Event date (WAT)', 'Event name', 'Location', 'Check-in date (WAT)', 'Hour (WAT)', 'Recorded check-ins', 'Duplicate attempts'],
      ...data.activity.flatMap(row => {
        const event = eventsById.get(row.event_id)
        return event ? [[event.id, event.event_date, event.name, event.location, row.checkin_date, String(row.hour).padStart(2, '0') + ':00', row.recorded, row.duplicates]] : []
      }),
    ]
    : [
      ['Event ID', 'Date (WAT)', 'Event name', 'Location', 'Recorded check-ins', 'Duplicate attempts', 'Queue'],
      ...data.events.map(event => [event.id, event.event_date, event.name, event.location, totals.events.get(event.id)!.recorded, totals.events.get(event.id)!.duplicates, event.queue]),
    ]
  return new Response('\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'private, no-store',
      'Content-Disposition': 'attachment; filename="gombe-event-report.csv"',
    },
  })
}
