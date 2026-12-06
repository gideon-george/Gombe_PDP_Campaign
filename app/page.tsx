import { CalendarDays, Clock3, MapPin, ShieldCheck, UsersRound } from 'lucide-react'
import { configured, database } from '../lib/database'
import { dateLabel, initialEvents, lagosDate, queueLabels, status, type Event } from '../lib/events'
import CheckIn from './check-in'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const connected = configured()
  const result = connected
    ? await database().from('gombe_events').select('id,name,location,event_date,enabled,archived,queue')
      .eq('archived', false).eq('enabled', true).order('event_date').order('location')
    : { data: initialEvents, error: null }
  const events = (result.data ?? []) as Event[]
  const today = lagosDate()
  const active = connected ? events.filter(event => status(event, today) === 'Active') : []
  const next = events.find(event => event.event_date > today)
  const highlight = active[0] ?? next

  return <main className="shell public-main">
    <section className="hero">
      <div className="hero-inner">
        <span className="eyebrow hero-label"><MapPin size={15} /> GOMBE STATE, NIGERIA</span>
        <h1>Gombe State<br /><em>PDP Campaign Check-in</em></h1>
        <p>Find your event and check in anonymously on the day. No account or personal details are required.</p>
        <a className="button hero-button" href={active.length ? '#check-in' : '#schedule'}><CalendarDays size={17} /> {active.length ? 'Go to check-in' : 'View event schedule'}</a>
      </div>
      {highlight && <aside className="hero-card">
        <span className="hero-icon"><CalendarDays size={24} /></span>
        <span className="eyebrow">{active.length ? 'CHECK-IN OPEN TODAY' : 'NEXT ON THE SCHEDULE'}</span>
        <strong>{highlight.location}</strong>
        <span>{dateLabel(highlight.event_date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </aside>}
    </section>

    {(!connected || result.error) && <p role="status" className="notice">{result.error ? 'The live schedule is temporarily unavailable. Reload to try again.' : 'Schedule preview. Live check-in is unavailable until the database is connected.'}</p>}

    {active.length > 0 && <section id="check-in" className="section">
      <h2>Check in today</h2>
      <div className="active-grid">{active.map(event => <article className="panel active-card" key={event.id}>
        <h3>{event.name}</h3>
        <p className="muted"><UsersRound size={17} /> {queueLabels[event.queue]}</p>
        <CheckIn eventId={event.id} />
      </article>)}</div>
    </section>}

    <section id="schedule" className="section">
      <div className="section-heading"><div><span className="eyebrow green"><CalendarDays size={16} /> EVENT CALENDAR</span><h2>Event schedule</h2></div><span className="timezone"><Clock3 size={15} /> WAT</span></div>
      {events.length === 0 && <p className="panel empty">{result.error ? 'Schedule unavailable.' : 'There are no published events right now.'}</p>}
      <ul className="schedule">{events.map(event => {
        const current = status(event, today)
        return <li key={event.id} className={current === 'Active' ? 'current' : ''}>
          <time dateTime={event.event_date} className="date-tile"><span>{dateLabel(event.event_date, { month: 'short' })}</span><b>{event.event_date.slice(-2)}</b></time>
          <div className="schedule-name"><h3>{event.location}</h3><p><MapPin size={14} /> {dateLabel(event.event_date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p></div>
          <span className={'pill ' + (current === 'Active' ? 'pill-active' : '')}>{current === 'Active' ? 'Today' : current}</span>
        </li>
      })}</ul>
    </section>
    <aside className="privacy"><ShieldCheck size={23} /><div><h3>Anonymous by design</h3><p>A random identifier in your browser helps prevent repeat check-ins. Check-in is optional and does not affect access to services.</p></div></aside>
  </main>
}
