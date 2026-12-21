import { useState } from 'react'
import { DECISION, fmt, hm } from '../format.js'
import { Help } from './Help.jsx'
import { H as HELP } from '../help.js'

const W = 1200, H = 300, PAD = { l: 44, r: 8, t: 8, b: 28 }
const KEYS = ['allow', 'challenge', 'block']

export default function Timeline({ timeline }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(...timeline.map((b) => b.allow + b.challenge + b.block))
  const niceMax = Math.ceil(max / 100) * 100
  const bw = (W - PAD.l - PAD.r) / timeline.length
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / niceMax)
  const ticks = [0, niceMax / 2, niceMax]

  return (
    <div>
      <div className="legend">
        {KEYS.map((k) => (
          <span key={k}><i style={{ background: DECISION[k].color }} />{DECISION[k].label}</span>
        ))}
        <span><Help text={HELP.decisions} align="start" /></span>
        <span style={{ marginLeft: 'auto', color: 'var(--taupe)' }}>Requests per 15 minutes · UTC<Help text={HELP.timeline} align="end" /></span>
      </div>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Requests over 24 hours by decision" onMouseLeave={() => setHover(null)}>
          <g className="axis">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="rgba(0,0,0,0.1)" />
                <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end">{fmt(t)}</text>
              </g>
            ))}
            {timeline.map((b, i) => (i % 16 === 0 ? <text key={i} x={PAD.l + i * bw} y={H - 8}>{hm(b.t)}</text> : null))}
          </g>
          {timeline.map((b, i) => {
            let acc = 0
            return (
              <g key={i} onMouseEnter={() => setHover(i)}>
                <rect x={PAD.l + i * bw} y={PAD.t} width={bw} height={H - PAD.t - PAD.b} fill={hover === i ? 'rgba(0,0,0,0.05)' : 'transparent'} />
                {KEYS.map((k) => {
                  const v = b[k]
                  if (!v) return null
                  const y0 = y(acc), y1 = y(acc + v)
                  acc += v
                  return <rect key={k} x={PAD.l + i * bw + 1} y={y1} width={Math.max(bw - 2, 1)} height={y0 - y1} fill={DECISION[k].color} />
                })}
              </g>
            )
          })}
        </svg>
        {hover != null && (
          <div className="tip" style={{ left: `${((PAD.l + (hover + 0.5) * bw) / W) * 100}%`, top: 0 }}>
            <b>{hm(timeline[hover].t)}–{hm(timeline[hover].t + 900)} UTC</b><br />
            {KEYS.map((k) => (
              <span key={k}>{DECISION[k].label}: {fmt(timeline[hover][k])}<br /></span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
