import QRCode from 'qrcode'
import PDFDocument from 'pdfkit'
import { siteName } from '../../../lib/events'
import { qrDestination } from '../../../lib/qr'

const errorCorrectionLevel = 'Q' as const

async function pdf(destination: string) {
  const document = new PDFDocument({ size: 'A4', margin: 50 })
  const chunks: Buffer[] = []
  const result = new Promise<Buffer>((resolve, reject) => {
    document.on('data', chunk => chunks.push(chunk))
    document.on('end', () => resolve(Buffer.concat(chunks)))
    document.on('error', reject)
  })
  const qr = QRCode.create(destination, { errorCorrectionLevel }).modules
  document.font('Helvetica-Bold').fontSize(25).text(siteName, 50, 120, { align: 'center' })
  const scale = 7
  const start = (document.page.width - qr.size * scale) / 2
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.get(y, x)) document.rect(start + x * scale, 220 + y * scale, scale, scale)
    }
  }
  document.fill('black')
  document.font('Helvetica').fontSize(16).text(
    'Open your phone camera and scan the code.\nTap the link to view the schedule and check in.',
    50, 250 + qr.size * scale, { align: 'center', lineGap: 5 },
  )
  document.moveDown().fontSize(12).text(destination, { align: 'center', link: destination })
  document.end()
  return result
}

export async function GET(request: Request, { params }: { params: Promise<{ format: string }> }) {
  const destination = qrDestination()
  if (!destination) return new Response('QR materials are awaiting verification.', { status: 404 })
  const { format } = await params
  const inline = format === 'svg' && new URL(request.url).searchParams.get('inline') === '1'
  let content: string | Uint8Array<ArrayBuffer>
  let type: string
  if (format === 'svg') {
    content = await QRCode.toString(destination, { type: 'svg', errorCorrectionLevel, margin: 4 })
    type = 'image/svg+xml'
  } else if (format === 'png') {
    content = new Uint8Array(await QRCode.toBuffer(destination, { width: 2400, errorCorrectionLevel, margin: 4 }))
    type = 'image/png'
  } else if (format === 'pdf') {
    content = new Uint8Array(await pdf(destination))
    type = 'application/pdf'
  } else {
    return new Response('Unknown format.', { status: 404 })
  }
  return new Response(content, { headers: {
    'Content-Type': type,
    'Cache-Control': 'public, max-age=3600',
    'Content-Disposition': (inline ? 'inline' : 'attachment') + '; filename="gombe-event-checkin.' + format + '"',
  } })
}
