'use client'
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="shell public-main"><div className="panel empty"><h1>Something went wrong</h1><p>Please try again in a moment.</p><button className="button primary" onClick={reset}>Try again</button></div></main>
}
