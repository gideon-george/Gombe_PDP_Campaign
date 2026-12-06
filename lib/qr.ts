import 'server-only'

export function qrDestination() {
  if (process.env.QR_RELEASED !== '1' || process.env.VERCEL_ENV === 'preview') return null
  try {
    const url = new URL(process.env.PRODUCTION_URL ?? '')
    return url.protocol === 'https:' && url.href === url.origin + '/' ? url.href : null
  } catch {
    return null
  }
}
