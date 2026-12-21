import { useEffect, useState } from 'react'
import { ANON, fmt, flag, getJSON, hm } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'

const VERDICT = {
  Takeover: { bg: '#d94218', fg: '#fff' },
  Targeted: { bg: '#f35a27', fg: '#fff' },
  Review: { bg: '#e2e475', fg: '#000' },
  Travelling: { bg: '#5db3e8', fg: '#000' },
  Normal: { bg: '#00aa5d', fg: '#fff' },
}

// Account view: one person, every IP and device they used today. Takeovers show
// up here rather than per IP: a familiar device at home, then a new device on a
// VPN half a world away minutes later.
export default function Accounts({ accounts, selected, setSelected, onPick }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const current = selected || accounts[0]?.account

  useEffect(() => {
    if (!current) return
    setErr('')
    getJSON(`/api/account?id=${encodeURIComponent(current)}`)
      .then(setD)
      .catch(() => setErr('Account view needs the live API.'))
  }, [current])

  return (
    <section className="section dark" id="accounts">
      <p className="eyebrow">Accounts · one person, many IPs<Help text={H.accounts} align="start" /></p>
      <div className="split">
        <h2 className="h2">Follow the account, not the IP.</h2>
        <p className="lede">
          An IP tells you where a request came from. An account tells you whether it makes sense: same phone, plausible travel,
          or a new device on a VPN half a world away minutes after the owner logged in at home.
        </p>
      </div>

      <div className="acct-grid">
        <div className="table-scroll">
          <table className="table" style={{ fontSize: 14 }}>
            <thead>
              <tr><th>Account</th><th>Verdict<Help text={H.verdict} align="start" /></th><th className="num">IPs</th><th className="num">Devices</th><th className="num">Fastest hop</th></tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.account} className={`click${a.account === current ? ' sel' : ''}`} onClick={() => setSelected(a.account)}>
                  <td className="mono">{a.account}<div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>{a.countries.map(flag).join(' ')}</div></td>
                  <td><span className="tag" style={{ background: VERDICT[a.verdict].bg, color: VERDICT[a.verdict].fg }}>{a.verdict}</span></td>
                  <td className="num">{a.ips}</td>
                  <td className="num">{a.devices}</td>
                  <td className="num" style={{ color: a.max_kmh > 900 ? '#f35a27' : undefined }}>{fmt(a.max_kmh)} km/h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          {err && <p className="err">{err}</p>}
          {d && d.account === current && <Detail d={d} onPick={onPick} />}
        </div>
      </div>
    </section>
  )
}

function Detail({ d, onPick }) {
  const { start, end } = d.window
  const W = 720
  const x = (t) => ((t - start) / (end - start)) * W
  const lanes = d.ips
  const v = VERDICT[d.verdict]
  return (
    <div>
      <div className="ip-head" style={{ marginBottom: 18 }}>
        <span className="ip" style={{ fontSize: 34 }}>{d.account}</span>
        <span className="status" style={{ background: v.bg, color: v.fg }}>{d.verdict}</span>
        <span style={{ fontSize: 15, color: '#a8a29f' }}>Home: {flag(d.home.country)} {d.home.city}</span>
      </div>

      <h4 className="card-h" style={{ color: '#a8a29f' }}>Sessions in the last 24h, one lane per IP<Help text={H.lanes} align="start" /></h4>
      <div className="lanes">
        {lanes.map((ip) => (
          <div className="lane" key={ip.ip}>
            <button className="lane-label" onClick={() => onPick(ip.ip)} title="Investigate this IP">
              <span className="mono">{ip.ip}</span>
              <span>{flag(ip.exit.country)} {ip.exit.city} · <span style={{ color: ANON[ip.anonymizer].color }}>{ANON[ip.anonymizer].label}</span> · <span className="mono">{ip.device}</span></span>
            </button>
            <svg viewBox={`0 0 ${W} 26`} preserveAspectRatio="none" className="lane-track">
              <line x1="0" x2={W} y1="13" y2="13" stroke="rgba(255,255,255,0.12)" />
              {d.sessions.filter((s) => s.ip === ip.ip).map((s, i) => (
                <rect key={i} x={x(s.start)} y="4" width={Math.max(x(s.end) - x(s.start), 4)} height="18"
                  fill={s.blocked ? '#d94218' : s.money ? '#e2e475' : '#a8a29f'}>
                  <title>{`${hm(s.start)}–${hm(s.end)} UTC · ${s.requests} requests${s.failed ? ` · ${s.failed} failed` : ''}${s.money ? ' · money movement' : ''}${s.blocked ? ` · ${s.blocked} blocked` : ''}`}</title>
                </rect>
              ))}
            </svg>
          </div>
        ))}
        <div className="lane-axis"><span>{hm(start)}</span><span>{hm((start + end) / 2)}</span><span>{hm(end)} UTC</span></div>
        <div className="legend" style={{ marginTop: 10 }}>
          <span><i style={{ background: '#a8a29f' }} />Session</span>
          <span><i style={{ background: '#e2e475' }} />Moved money</span>
          <span><i style={{ background: '#d94218' }} />Blocked</span>
        </div>
      </div>

      <div className="acct-two">
        <div>
          <h4 className="card-h" style={{ color: '#a8a29f' }}>Travel between sessions<Help text={H.travel} align="start" /></h4>
          {d.travel.length === 0 && <p style={{ fontSize: 14, color: '#a8a29f' }}>No hops between different IPs.</p>}
          {d.travel.map((l, i) => (
            <div key={i} className="hop">
              <span>{flag(l.from_cc)} {l.from} <span className="arrow-inline">→</span> {flag(l.to_cc)} {l.to}</span>
              <span className="num">{fmt(l.km)} km in {l.minutes} min</span>
              <b className="num" style={{ color: l.impossible ? '#f35a27' : '#a8a29f' }}>{fmt(l.kmh)} km/h{l.impossible ? ' · impossible' : ''}</b>
            </div>
          ))}
        </div>
        <div>
          <h4 className="card-h" style={{ color: '#a8a29f' }}>Signals<Help text={H.signals} align="start" /></h4>
          <ul className="signals dark-signals">
            {d.signals.map((s, i) => (
              <li key={i}>
                <i style={{ background: s.weight === 'high' ? '#d94218' : s.weight === 'medium' ? '#e2e475' : '#00aa5d' }} />
                <span className="k">{s.k}</span><span>{s.v}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
