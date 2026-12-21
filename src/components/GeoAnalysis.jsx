import { useEffect, useState } from 'react'
import { fmt, flag, pct } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'
import { subsolar, isDay } from './Globe.jsx'

const latLabel = (v) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'N' : 'S'}`
const lonLabel = (v) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'E' : 'W'}`

/** Live "right now" readout for the globe's side panel. */
export function RightNow({ actors }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(id)
  }, [])
  const sun = subsolar(now)
  const exits = actors.filter((a) => isDay([a.exit.lon, a.exit.lat], sun)).length
  const origins = actors.filter((a) => a.anonymizer !== 'none' && isDay([a.origin.lon, a.origin.lat], sun)).length
  const anon = actors.filter((a) => a.anonymizer !== 'none').length
  return (
    <div>
      <h4>Right now<Help text={H.rightNow} align="start" /></h4>
      <div style={{ fontSize: 28, fontWeight: 300, letterSpacing: '-.02em' }}>
        {now.toISOString().slice(11, 16)} <span style={{ fontSize: 14, color: '#a8a29f' }}>UTC</span>
      </div>
      <div style={{ fontSize: 13.5, color: '#a8a29f', marginTop: 6, lineHeight: 1.6 }}>
        <span style={{ color: '#ffd98a' }}>☀</span> Sun overhead at {latLabel(sun[1])}, {lonLabel(sun[0])}<br />
        {exits} of {actors.length} exit nodes in daylight<br />
        {origins} of {anon} anonymized senders' real origins in daylight
      </div>
    </div>
  )
}

/** Analysis block under the globe: when and from how far away traffic really comes. */
export default function GeoAnalysis({ geo }) {
  const [hover, setHover] = useState(null)
  const cust = geo.local_hours.customer
  const att = geo.local_hours.attacker
  const cs = cust.reduce((a, b) => a + b, 0) || 1
  const as = att.reduce((a, b) => a + b, 0) || 1
  const c = cust.map((v) => v / cs)
  const a = att.map((v) => v / as)
  const max = Math.max(...c, ...a)
  const W = 960, Hh = 330, B = 26
  const bw = W / 24
  const top = geo.corridors[0]

  const cards = [
    { bg: '#d94218', fg: '#fff', v: `${pct(geo.origin_night_share.attacker)}`, k: 'of attacker requests sent between 00:00 and 06:00 where the sender really is', s: `vs ${pct(geo.origin_night_share.customer)} for customers`, h: H.nightShare },
    { bg: '#5db3e8', fg: '#000', v: pct(geo.exit_night_origin_day_share), k: 'of anonymized requests exit where it is night, while the sender is in daytime', s: 'A clock mismatch a real traveller rarely has', h: H.clockMismatch },
    { bg: '#f0ff9c', fg: '#000', v: `${fmt(geo.median_km)} km`, k: 'median distance between the real origin and the exit node', s: `Longest: ${fmt(geo.max_km)} km`, h: H.distance },
    { bg: '#f4ece6', fg: '#000', v: fmt(geo.mismatched_ips), k: 'IPs that appear in one country and sit in another', s: 'Origin ≠ exit, anonymized', h: H.mismatch },
  ]

  return (
    <div style={{ marginTop: 88 }}>
      <p className="eyebrow">Analysis</p>
      <h3 className="h3">Attackers keep different hours.</h3>
      <p className="lede" style={{ marginBottom: 40 }}>
        Put every request on the clock where its sender really is, not where the IP says. Customers follow the day: they peak in the
        afternoon and go quiet overnight. Attackers run around the clock, and a large share arrives in the small hours of their own night,
        relayed through exits where it is daytime.
      </p>

      <div className="geo-cards">
        {cards.map((x) => (
          <div key={x.k} style={{ background: x.bg, color: x.fg }}>
            <div className="v">{x.v}</div>
            <div className="k">{x.k}<Help text={x.h} align="start" /></div>
            <div className="s">{x.s}</div>
          </div>
        ))}
      </div>

      <div className="geo-grid">
        <div>
          <h4 className="geo-h">Share of requests by local hour at the real origin<Help text={H.localHour} align="start" /></h4>
          <div className="legend" style={{ marginBottom: 10 }}>
            <span><i style={{ background: '#a8a29f' }} />Customers</span>
            <span><i style={{ background: '#d94218' }} />Attackers</span>
            <span><i style={{ background: 'rgba(93,179,232,0.18)' }} />Night 00–06</span>
          </div>
          <div className="chart-wrap">
            <svg viewBox={`0 0 ${W} ${Hh + B}`} width="100%" role="img" aria-label="Requests by local hour, customers versus attackers" onMouseLeave={() => setHover(null)}>
              <rect x={0} y={0} width={bw * 6} height={Hh} fill="rgba(93,179,232,0.12)" />
              <line x1={0} x2={W} y1={Hh} y2={Hh} stroke="rgba(255,255,255,0.2)" />
              {c.map((_, i) => {
                const hc = (c[i] / max) * (Hh - 10)
                const ha = (a[i] / max) * (Hh - 10)
                return (
                  <g key={i} onMouseEnter={() => setHover(i)}>
                    <rect x={i * bw} y={0} width={bw} height={Hh} fill={hover === i ? 'rgba(255,255,255,0.05)' : 'transparent'} />
                    <rect x={i * bw + 4} y={Hh - hc} width={bw / 2 - 5} height={hc} fill="#a8a29f" />
                    <rect x={i * bw + bw / 2 + 1} y={Hh - ha} width={bw / 2 - 5} height={ha} fill="#d94218" />
                    {i % 3 === 0 && <text x={i * bw + 4} y={Hh + 17} fontSize="11" fill="#a8a29f">{String(i).padStart(2, '0')}:00</text>}
                  </g>
                )
              })}
            </svg>
            {hover != null && (
              <div className="tip" style={{ left: `${((hover + 0.5) / 24) * 100}%`, top: 0 }}>
                <b>{String(hover).padStart(2, '0')}:00–{String(hover + 1).padStart(2, '0')}:00 local</b><br />
                Customers: {pct(c[hover])} ({fmt(cust[hover])} requests)<br />
                Attackers: {pct(a[hover])} ({fmt(att[hover])} requests)
              </div>
            )}
          </div>
          <p style={{ fontSize: 14, color: '#a8a29f', marginTop: 14 }}>
            Attackers send {pct(geo.origin_night_share.attacker)} of their traffic in the six hours after local midnight; customers send{' '}
            {pct(geo.origin_night_share.customer)}. Origin-local time is a cheap, strong feature for the risk score.
          </p>
        </div>
        <div>
          <h4 className="geo-h">Busiest hidden corridors<Help text={H.corridors} align="start" /></h4>
          <table className="table" style={{ fontSize: 14 }}>
            <thead>
              <tr><th>Real origin → exit</th><th className="num">km</th><th className="num">IPs</th><th className="num">Requests</th></tr>
            </thead>
            <tbody>
              {geo.corridors.slice(0, 6).map((r) => (
                <tr key={r.origin_cc + r.exit_cc}>
                  <td><span className="route">{flag(r.origin_cc)} {r.origin}<span className="arrow" />{flag(r.exit_cc)} {r.exit}</span></td>
                  <td className="num">{fmt(r.km)}</td>
                  <td className="num">{r.ips}</td>
                  <td className="num" style={{ color: r.blocked ? '#f35a27' : undefined }}>{fmt(r.requests)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {top && (
            <p style={{ fontSize: 14, color: '#a8a29f', marginTop: 16 }}>
              Busiest: {top.origin} → {top.exit}, {fmt(top.requests)} requests across {fmt(top.km)} km
              {top.blocked === top.ips ? ', every IP blocked.' : `, ${top.blocked} of ${top.ips} IPs blocked.`}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
