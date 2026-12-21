import { useState } from 'react'
import { fmt, secs } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'

const STAGE = { waf: 'WAF', intel: 'Threat intel', rate: 'Stream rate', geo: 'Geo / session' }

export default function TimeToBlock({ data, onPick }) {
  const [hover, setHover] = useState(null)
  const h = data.ttb_histogram
  const max = Math.max(...h.map((b) => b.n))
  const blocked = data.actors.filter((a) => a.seconds_to_block != null).sort((a, b) => b.seconds_to_block - a.seconds_to_block)

  return (
    <section className="section blue" id="ttb">
      <p className="eyebrow">Detection → response<Help text={H.ttb} align="start" /></p>
      <div className="split">
        <h2 className="h2">Seconds from first probe to block.</h2>
        <p className="lede">
          Time to block is measured from an attacker's first malicious request to the moment the edge returns 403.
          WAF signatures land in about a second; velocity rules need a window to fill; scraping looks normal for minutes.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 56, alignItems: 'end', marginBottom: 80 }} className="ttb-top">
        <div>
          <div className="ttb-big">{secs(data.kpis.median_ttb_s)}</div>
          <div style={{ marginTop: 14, fontSize: 15, opacity: 0.8 }}>median across {blocked.length} blocked IPs<Help text={H.histogram} align="start" /><br />p95 {secs(data.kpis.p95_ttb_s)}</div>
        </div>
        <div className="chart-wrap">
          <svg viewBox="0 0 900 260" width="100%" role="img" aria-label="Histogram of seconds to block" onMouseLeave={() => setHover(null)}>
            {h.map((b, i) => {
              const bw = 900 / h.length
              const bh = (b.n / max) * 210
              return (
                <g key={i} onMouseEnter={() => setHover(i)}>
                  <rect x={i * bw} y={0} width={bw} height={230} fill="transparent" />
                  <rect x={i * bw + 3} y={230 - bh} width={bw - 6} height={bh} fill={hover === i ? '#f4ece6' : '#5db3e8'} />
                  <text x={i * bw + bw / 2} y={226 - bh} textAnchor="middle" fill="#f4ece6" fontSize="13">{b.n || ''}</text>
                  <text x={i * bw + bw / 2} y={252} textAnchor="middle" fill="#a8a29f" fontSize="12">
                    {b.hi == null ? `${b.lo}s+` : `${b.lo}–${b.hi}s`}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Rule</th><th>Logic</th><th>Stage<Help text={H.stage} align="start" /></th><th className="num">IPs blocked</th>
              <th className="num">Median detect<Help text={H.detect} align="end" /></th><th className="num">Median block<Help text={H.block} align="end" /></th><th className="num">Requests absorbed<Help text={H.absorbed} align="end" /></th>
            </tr>
          </thead>
          <tbody>
            {data.rules.map((r) => (
              <tr key={r.id}>
                <td><span className="mono" style={{ opacity: 0.7, marginRight: 10 }}>{r.id}</span>{r.name}</td>
                <td style={{ fontSize: 14, opacity: 0.85 }}>{r.logic}</td>
                <td>{STAGE[r.stage]}</td>
                <td className="num">{r.hits}</td>
                <td className="num">{secs(r.median_detect_s)}</td>
                <td className="num" style={{ fontWeight: 500 }}>{secs(r.median_block_s)}</td>
                <td className="num">{fmt(r.requests_absorbed)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ fontWeight: 300, fontSize: 32, letterSpacing: '-.02em', margin: '80px 0 20px' }}>Slowest blocks: where the next rule should go.<Help text={H.slowest} align="start" /></h3>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr><th>IP</th><th>Behaviour</th><th>Rule</th><th className="num">Requests before block</th><th className="num">Time to block</th></tr>
          </thead>
          <tbody>
            {blocked.slice(0, 6).map((a) => (
              <tr key={a.ip} className="click" onClick={() => onPick(a.ip)}>
                <td className="mono">{a.ip}</td>
                <td>{a.label}</td>
                <td>{a.rule} · {a.rule_name}</td>
                <td className="num">{fmt(a.requests - a.blocked_requests)}</td>
                <td className="num" style={{ color: '#f35a27', fontWeight: 500 }}>{secs(a.seconds_to_block)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
