import type { Metadata } from 'next'
import { CalendarDays, MapPin, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Gombe Event Check-in', template: '%s | Gombe Event Check-in' },
  description: 'Event schedule and anonymous community event check-in for Gombe State.',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <header className="site-header"><div className="shell header-content">
      <Link href="/" className="brand"><span className="brand-mark"><CalendarDays size={22} strokeWidth={2.1} /></span><span>Gombe<span className="brand-light"> Events</span><small>COMMUNITY CHECK-IN</small></span></Link>
      <Link href="/admin" className="staff-link"><ShieldCheck size={17} /> <span>Staff access</span></Link>
    </div></header>
    {children}
    <footer className="site-footer"><div className="shell footer-content"><span><MapPin size={15} /> Gombe State, Nigeria</span><span>All dates use West Africa Time (WAT).</span></div></footer>
  </body></html>
}
