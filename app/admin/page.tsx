import { CalendarDays, Download, LogOut, MapPin, Plus, QrCode, ShieldCheck, UsersRound } from 'lucide-react'
import { administrator, configured } from '../../lib/database'
import { dateLabel, lagosDate, queueLabels, status, type Event } from '../../lib/events'
import { filters, report, summarize } from '../../lib/report'
import { archiveEvent, login, logout, saveEvent } from './actions'
import Chart from './chart'
import { qrDestination } from '../../lib/qr'

export const metadata = { title: 'Staff dashboard' }
export const dynamic = 'force-dynamic'

function EventForm({ event }: { event?: Event }) {
  return <form action={saveEvent} className="event-form">
    {event && <input type="hidden" name="id" value={event.id} />}
    <label>Event name<input name="name" defaultValue={event?.name} minLength={2} maxLength={100} required /></label>
    <label>Location<input name="location" defaultValue={event?.location} minLength={2} maxLength={80} required /></label>
    <label>Date (WAT)<input type="date" name="event_date" defaultValue={event?.event_date} min="2020-01-01" max="2100-12-31" required /></label>
    <label>Queue status<select name="queue" defaultValue={event?.queue ?? 'unknown'}>{Object.entries(queueLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="checkbox"><input type="checkbox" name="enabled" defaultChecked={event?.enabled ?? true} /> Publish and enable on event date</label>
    <button className="button primary" type="submit">{event ? 'Save changes' : 'Add event'}</button>
  </form>
}

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams
  const admin = await administrator()
  if (!admin) return <main className="shell admin-main">
    <section className="panel login">
      <span className="brand-mark"><ShieldCheck size={22} /></span>
      <h1>Staff sign-in</h1><p className="muted">Use your administrator email to access event management.</p>
      {!configured() ? <p role="status" className="notice">Staff sign-in is unavailable until the database is connected.</p> :
        <form action={login} className="login-form">
          <label>Email address<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
          <label>Password <small>(leave blank for a sign-in link)</small><input type="password" name="password" autoComplete="current-password" maxLength={256} /></label>
          <button className="button primary">Continue</button>
        </form>}
      {query.sent && <p className="success" role="status">If your email is registered, open the sign-in link on this browser.</p>}
      {query.error && <p className="error" role="alert">{query.error === 'rate' ? 'Please wait a minute before requesting another link.' : query.error === 'access' ? 'This account does not have staff access.' : 'Sign-in failed. Check your details or request a fresh link.'}</p>}
    </section>
  </main>

  const data = await report(admin, query)
  const totals = summarize(data)
  const formatDays = (values: typeof totals.eventDates) => values.map(row => ({
    ...row, label: dateLabel(row.label, { day: 'numeric', month: 'short', year: 'numeric' }),
  }))
  const range = filters(query)
  const exportQuery = new URLSearchParams()
  if (range.from_date) exportQuery.set('from', range.from_date)
  if (range.to_date) exportQuery.set('to', range.to_date)
  if (range.by_location) exportQuery.set('location', range.by_location)
  const hourlyQuery = new URLSearchParams(exportQuery)
  hourlyQuery.set('view', 'hourly')
  const today = lagosDate()
  const stats = [
    { label: 'Recorded check-ins', value: totals.recorded, icon: UsersRound },
    { label: 'Configured locations', value: data.locations.length, icon: MapPin },
    { label: 'Scheduled events', value: data.events.filter(event => !event.archived).length, icon: CalendarDays },
    { label: 'Duplicate attempts', value: totals.duplicates, icon: ShieldCheck },
  ]

  return <main className="shell admin-main">
    <div className="admin-header"><div><span className="eyebrow green">STAFF DASHBOARD</span><h1>Event overview</h1></div><form action={logout}><button className="button secondary"><LogOut size={16} /> Sign out</button></form></div>
    <p className="muted">Recorded check-ins are form submissions. Raw QR link visits are excluded. These figures do not verify unique physical attendance.</p>
    <form className="panel filters" action="/admin" method="get">
      <label>From<input name="from" type="date" defaultValue={range.from_date ?? ''} /></label>
      <label>Through<input name="to" type="date" defaultValue={range.to_date ?? ''} /></label>
      <label>Location<select name="location" defaultValue={range.by_location ?? ''}><option value="">All locations</option>{data.locations.map(location => <option key={location}>{location}</option>)}</select></label>
      <button className="button primary">Apply filters</button><a href="/admin" className="button secondary">Clear</a>
    </form>
    <div className="stats">{stats.map(({ label, value, icon: Icon }) => <article className="panel stat" key={label}><Icon size={21} /><strong>{value.toLocaleString('en-NG')}</strong><span>{label}</span></article>)}</div>
    <div className="report-links">
      <a className="button secondary" href={'/admin/export?' + exportQuery}><Download size={16} /> Event CSV</a>
      <a className="button secondary" href={'/admin/export?' + hourlyQuery}><Download size={16} /> Hourly CSV</a>
      {qrDestination() && <a className="button secondary" href="/qr"><QrCode size={16} /> Print materials</a>}
    </div>
    <div className="charts">
      <Chart title="Check-ins by event date (WAT)" values={formatDays(totals.eventDates)} />
      <Chart title="Check-ins by location" values={totals.locations} />
      <Chart title="Daily check-in activity (WAT)" values={formatDays(totals.activityDates)} />
      <Chart title="Check-ins by hour (WAT)" values={data.events.length ? totals.hours : []} />
    </div>

    <section id="events" className="section">
      <div className="section-heading"><div><span className="eyebrow green">EVENT MANAGEMENT</span><h2>Events and queues</h2></div></div>
      {query.saved && <p className="success" role="status">Event changes saved.</p>}
      {query.error && <p className="error" role="alert">Could not save the event. Check the fields and try again.</p>}
      <details className="panel manage add-event"><summary><Plus size={18} /> Add an event</summary><EventForm /></details>
      {data.events.length === 0 && <p className="panel empty">No events match the selected filters.</p>}
      {data.events.map(event => {
        const state = status(event, today)
        const count = totals.events.get(event.id)!
        return <details className="panel manage" key={event.id}>
          <summary><span>{event.name}<small>{event.location} · {dateLabel(event.event_date)} · {queueLabels[event.queue]}</small></span><span className={'pill ' + (state === 'Active' ? 'pill-active' : '')}>{state}</span></summary>
          <p className="muted">{count.recorded} recorded · {count.duplicates} duplicate attempts</p>
          {!event.archived && <EventForm event={event} />}
          {state === 'Completed' && <form action={archiveEvent}><input type="hidden" name="id" value={event.id} /><button className="button secondary">Archive completed event</button></form>}
        </details>
      })}
    </section>
  </main>
}
