import { useEffect, useState } from 'react'
import { ANON, DECISION, clock, flag } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'

// Replays the last 160 log lines as if they were arriving now.
export default function LiveTail({ tail, onPick, live, setLive, liveEvents }) {
  const [n, setN] = useState(24)
  useEffect(() => {
    if (live) return
    const id = setInterval(() => setN((x) => (x >= tail.length ? 24 : x + 1)), 900)
    return () => clearInterval(id)
  }, [tail.length, live])
  const rows = live && liveEvents.length ? liveEvents.slice(-24).reverse() : tail.slice(Math.max(0, n - 24), n).reverse()

  return (
    <section className="section dark" id="tail">
      <p className="eyebrow"><span className="live-dot" />Edge log · {live ? 'live' : 'replay'}<Help text={H.tail} align="start" /></p>
      <div className="split">
        <h2 className="h2">The raw feed.</h2>
        <div>
          <p className="lede" style={{ marginBottom: 20 }}>Normalized from WAF, API gateway and auth logs into one schema. Click any line to investigate the IP.</p>
          <div className="seg" style={{ maxWidth: 320 }}>
            <button className={live ? 'on' : ''} onClick={() => setLive(true)}>Live stream</button>
            <button className={!live ? 'on' : ''} onClick={() => setLive(false)}>Replay last 24h</button>
          </div>
        </div>
      </div>
      <div className="tail">
        {rows.map((l) => (
          <div className="tail-row" key={`${l.t}-${l.ip}-${l.path}`} onClick={() => onPick(l.ip)}>
            <span style={{ opacity: 0.6 }}>{clock(l.t)}</span>
            <span className="opt">{flag(l.cc)}</span>
            <span>{l.ip}</span>
            <span className="opt">{l.method}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.path}</span>
            <span style={{ color: l.status >= 400 ? '#f35a27' : '#a8a29f' }}>{l.status}</span>
            <span className="opt">
              <span className="dec" style={{ background: DECISION[l.decision].color, color: l.decision === 'allow' ? '#fff' : '#000' }}>{l.decision}</span>
              {l.anonymizer !== 'none' && <span style={{ color: ANON[l.anonymizer].color, marginLeft: 8 }}>{ANON[l.anonymizer].label}</span>}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
