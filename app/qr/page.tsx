import { Download, QrCode } from 'lucide-react'
import { siteName } from '../../lib/events'
import { qrDestination } from '../../lib/qr'
export const metadata = { title: 'Print materials' }
export const dynamic = 'force-dynamic'

export default function PrintMaterials() {
  const destination = qrDestination()
  return <main className="shell admin-main"><section className="panel print">
    <span className="brand-mark"><QrCode size={22} /></span>
    <h1>{siteName} QR code</h1>
    {destination ? <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/qr/svg?inline=1" alt={`QR code for ${siteName}`} width="260" height="260" />
      <p>Open your phone’s camera, scan the code, then tap the link to see the event schedule and check in.</p>
      <p className="muted print-url">{destination}</p>
      <div className="report-links">{['png', 'svg', 'pdf'].map(format =>
        <a className="button secondary" key={format} href={'/qr/' + format}><Download size={16} /> {format.toUpperCase()}</a>)}</div>
    </> : <p className="muted">Print materials are released after the production website is verified.</p>}
  </section></main>
}
