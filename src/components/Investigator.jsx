import { useEffect, useState } from 'react'
import { ANON, DECISION, clock, flag, fmt, getJSON, secs } from '../format.js'

export default function Investigator({ ip, setIp, actors, source }) {
  const [input, setInput] = useState(ip)
  const [res, setRes] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const examples = [
    ...actors.filter((a) => a.status === 'blocked').slice(0, 4),
    actors.find((a) => a.kind === 'traveler_vpn'),
    actors.find((a) => a.kind === 'customer'),
  ].filter(Boolean)

  useEffect(() => {
    if (!ip) return
    setInput(ip)
    setBusy(true)
    setErr('')
    getJSON(`/api/ip?ip=${encodeURIComponent(ip)}`)
      .then(setRes)
      .catch(() => {
        const a = actors.find((x) => x.ip === ip)
        if (a) setRes({ ...a, known: true, requests_log: [], per_minute: [], response_timeline: [], signals: [], origin_to_exit_km: null })
        else setErr(source === 'snapshot' ? 'API offline: only IPs in the snapshot can be investigated.' : 'Not a valid IP address.')
      })
      .finally(() => setBusy(false))
  }, [ip])

  const submit = (e) => {
    e.preventDefault()
    const v = input.trim()
    if (!/^[0-9a-fA-F:.]+$/.test(v)) return setErr('Enter an IPv4 or IPv6 address.')
    setIp(v)
  }

  return (
    <section className="section light" id="investigate">
      <p className="eyebrow">Investigate · single IP</p>
      <div className="split">
        <h2 className="h2">Everything one IP did today.</h2>
        <p className="lede">
          Geolocation, network, anonymizer, every endpoint it touched and the exact seconds between its first bad request
          and the block. Try an address from the map, or type any IP: unknown ones get a deterministic synthetic profile.
        </p>
      </div>
      <form className="ip-form" onSubmit={submit}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="203.0.113.42" spellCheck="false" aria-label="IP address" />
        <button type="submit">{busy ? 'Looking up…' : 'Investigate'}</button>
      </form>
      {err && <p className="err">{err}</p>}
      <div className="examples">
        <span style={{ color: 'var(--taupe)' }}>Try:</span>
        {examples.map((a) => (
          <button key={a.ip} onClick={() => setIp(a.ip)}>{a.ip} · {a.label}</button>
        ))}
      </div>
      {res && !res.error && <Detail d={res} />}
    </section>
  )
}

function Detail({ d }) {
  const paths = {}
  for (const q of d.requests_log) {
    const k = `${q.method} ${q.path}`
    const p = (paths[k] ||= { k, n: 0, fail: 0 })
    p.n++
    if (q.status >= 400) p.fail++
  }
  const pathList = Object.values(paths).sort((a, b) => b.n - a.n)
  const pmax = pathList[0]?.n || 1

  return (
    <div>
      <div className="ip-head">
        <span className="ip">{d.ip}</span>
        <span className={`status ${d.status}`}>{d.status}</span>
        <span style={{ fontSize: 18 }}>{d.label}</span>
        <span style={{ marginLeft: 'auto', fontSize: 15 }}>Risk <b style={{ fontSize: 28, fontWeight: 300 }}>{d.risk}</b>/100</span>
      </div>
      {!d.known && <p style={{ margin: '-14px 0 22px', color: 'var(--taupe)', fontSize: 14 }}>Not in today's slice: synthetic profile generated from the address.</p>}

      <div className="cards grid-4" style={{ display: 'grid' }}>
        <div className="card">
          <h5>Geolocation (exit)</h5>
          <div className="big">{flag(d.exit.country)} {d.exit.city}</div>
          <div className="sub">{d.exit.name} · {d.exit.lat.toFixed(2)}, {d.exit.lon.toFixed(2)}</div>
        </div>
        <div className="card">
          <h5>Inferred origin</h5>
          <div className="big">{flag(d.origin.country)} {d.origin.name}</div>
          <div className="sub">
            {Math.round(d.origin.confidence * 100)}% confidence{d.origin_to_exit_km ? ` · ${fmt(d.origin_to_exit_km)} km from exit` : ''}
          </div>
        </div>
        <div className="card">
          <h5>Network</h5>
          <div className="big"><span className="tag" style={{ background: ANON[d.anonymizer].color, fontSize: 14, verticalAlign: 6 }}>{ANON[d.anonymizer].label}</span> {d.asn}</div>
          <div className="sub">{d.org} · {d.provider}</div>
        </div>
        <div className="card">
          <h5>Activity</h5>
          <div className="big">{fmt(d.requests)} requests</div>
          <div className="sub">{d.account ? <span className="mono">{d.account}</span> : 'No account'} · {fmt(d.blocked_requests)} blocked</div>
        </div>
      </div>

      <div className="grid-2">
        <div>
          <h5 className="card-h">Time to block</h5>
          {d.response_timeline.length ? <BlockTrack d={d} /> : (
            <p style={{ fontSize: 15 }}>No rule fired. {d.status === 'challenged' ? 'Money movement was stepped up to re-authentication because of the anonymizer.' : 'Traffic looked like a normal customer session.'}</p>
          )}
          {d.per_minute.length > 0 && <PerMinute rows={d.per_minute} />}
        </div>
        <div>
          <h5 className="card-h">Signals</h5>
          <ul className="signals">
            {d.signals.map((s) => (
              <li key={s.k}>
                <i style={{ background: s.weight === 'high' ? '#d94218' : s.weight === 'medium' ? '#e2e475' : '#00aa5d' }} />
                <span className="k">{s.k}</span><span>{s.v}</span>
              </li>
            ))}
          </ul>
          <h5 className="card-h" style={{ marginTop: 30 }}>Endpoints tried</h5>
          {pathList.map((p) => (
            <div key={p.k} style={{ display: 'grid', gridTemplateColumns: '1fr 70px', gap: 12, fontSize: 13, padding: '6px 0' }}>
              <div>
                <div className="mono" style={{ marginBottom: 4 }}>{p.k}</div>
                <div className="stackbar" style={{ height: 6 }}>
                  <span style={{ width: `${((p.n - p.fail) / pmax) * 100}%`, background: '#776d65' }} />
                  <span style={{ width: `${(p.fail / pmax) * 100}%`, background: '#d94218' }} />
                </div>
              </div>
              <div className="num">{fmt(p.n)}<span style={{ color: 'var(--taupe)' }}> · {fmt(p.fail)} 4xx</span></div>
            </div>
          ))}
        </div>
      </div>

      {d.requests_log.length > 0 && (
        <div style={{ marginTop: 48 }}>
          <h5 className="card-h">Request log · last {d.requests_log.length}</h5>
          <div className="log">
            {[...d.requests_log].reverse().map((q, i) => (
              <div key={i}>
                <span>{clock(q.t)}</span><span>{q.method}</span><span>{q.path}</span>
                <span style={{ color: q.status >= 400 ? '#d94218' : undefined }}>{q.status}</span>
                <span className="dec" style={{ background: DECISION[q.decision || 'allow'].color, color: (q.decision || 'allow') === 'allow' ? '#fff' : '#000' }}>{q.decision || 'allow'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function BlockTrack({ d }) {
  const [first, det, blk] = d.response_timeline
  const total = blk.t - first.t
  const at = (t) => `${((t - first.t) / total) * 100}%`
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
        <span className="ttb-big" style={{ fontSize: 72 }}>{secs(d.seconds_to_block)}</span>
        <span style={{ fontSize: 15 }}>{d.rule} · {d.rule_name}</span>
      </div>
      <div className="ttb-track">
        <div className="line" />
        <div className="fill" style={{ left: 0, width: at(det.t), background: '#e2e475' }} />
        <div className="fill" style={{ left: at(det.t), width: `calc(100% - ${at(det.t)})`, background: '#d94218' }} />
        {[[first, 'First bad request'], [det, `Detected +${secs(d.seconds_to_detect)}`], [blk, `Blocked +${secs(d.seconds_to_block)}`]].map(([e, l], i) => (
          <div key={i} className={`ttb-pt ${i === 0 ? 'first' : i === 2 ? 'last' : ''}`} style={{ left: at(e.t) }}>
            <span className="lbl">{l}</span>
            <i style={i === 2 ? { background: '#d94218', borderColor: '#d94218' } : undefined} />
            <b>{clock(e.t)}</b>
          </div>
        ))}
      </div>
      <p style={{ fontSize: 13, color: 'var(--taupe)', margin: '6px 0 0' }}>{det.label} → {blk.label}</p>
    </div>
  )
}

function PerMinute({ rows }) {
  const W = 600, H = 110
  const max = Math.max(...rows.map((r) => r.allow + r.challenge + r.block))
  const t0 = rows[0].t, t1 = rows[rows.length - 1].t + 60
  const x = (t) => ((t - t0) / (t1 - t0)) * W
  const bw = Math.max(2, (W / ((t1 - t0) / 60)) - 1)
  return (
    <div style={{ marginTop: 34 }}>
      <h5 className="card-h">Requests per minute · {clock(t0)}–{clock(t1)} UTC</h5>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Requests per minute for this IP">
        {rows.map((r) => {
          let acc = 0
          return ['allow', 'challenge', 'block'].map((k) => {
            const h = (r[k] / max) * (H - 4)
            const y = H - acc - h
            acc += h
            return r[k] ? <rect key={r.t + k} x={x(r.t)} y={y} width={bw} height={h} fill={DECISION[k].color} /> : null
          })
        })}
      </svg>
    </div>
  )
}
