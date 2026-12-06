'use client'
import { useState } from 'react'

export default function Chart({ title, values }: { title: string; values: { label: string; count: number }[] }) {
  const [selected, select] = useState('')
  const peak = Math.max(1, ...values.map(item => item.count))
  const detail = values.find(item => item.label === selected)
  return <section className="panel chart">
    <h2>{title}</h2>
    {!values.length ? <p className="muted">No data for this filter.</p> : <>
      <p className="muted" aria-live="polite">{detail ? detail.label + ' · ' + detail.count + ' recorded' : 'Select a bar for its total.'}</p>
      <div className="chart-bars">
        {values.map(({ label, count }) => <button key={label} className="chart-row" aria-pressed={selected === label} onClick={() => select(label)}>
          <span>{label}</span><span className="bar-track"><span style={{ width: count / peak * 100 + '%' }} /></span><b>{count}</b>
        </button>)}
      </div>
    </>}
  </section>
}
