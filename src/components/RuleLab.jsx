import { useEffect, useRef, useState } from 'react'
import { fmt, getJSON, secs } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'

const RULES = ['R-101', 'R-114', 'R-122', 'R-162']
const fmtWin = (s) => (s >= 60 ? `${Math.round(s / 6) / 10} min` : `${s}s`)

// Rule lab: change a rule's threshold or window and replay it against the last
// 24 hours before it can block anyone. Runs on the Python API (/api/replay).
export default function RuleLab({ onPick }) {
  const [rule, setRule] = useState('R-101')
  const [threshold, setThreshold] = useState(null)
  const [win, setWin] = useState(null)
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const seq = useRef(0)

  useEffect(() => {
    const n = ++seq.current
    setBusy(true)
    const q = new URLSearchParams({ rule })
    if (threshold != null) q.set('threshold', threshold)
    if (win != null) q.set('window', win)
    const t = setTimeout(() => {
      getJSON(`/api/replay?${q}`)
        .then((d) => n === seq.current && setRes(d))
        .catch(() => {})
        .finally(() => n === seq.current && setBusy(false))
    }, 120)
    return () => clearTimeout(t)
  }, [rule, threshold, win])

  const pickRule = (r) => {
    setRule(r)
    setThreshold(null)
    setWin(null)
  }

  const cur = res?.current
  const base = res?.baseline
  const th = threshold ?? res?.default.threshold
  const wi = win ?? res?.default.window
  const delta = cur && base && cur.median_ttb_s != null && base.median_ttb_s != null ? cur.median_ttb_s - base.median_ttb_s : null

  return (
    <section className="section light" id="rules">
      <p className="eyebrow">Rule lab · replay before you ship<Help text={H.ruleLab} align="start" /></p>
      <div className="split">
        <h2 className="h2">Tune a rule against yesterday.</h2>
        <p className="lede">
          Every rule is code, and every change is replayed against the last 24 hours before it can block anyone. Move the threshold
          and see who it catches, how fast, and which real customers it would wrongly lock out.
        </p>
      </div>

      <div className="seg seg-light" style={{ maxWidth: 640, marginBottom: 36 }}>
        {RULES.map((r) => (
          <button key={r} className={rule === r ? 'on' : ''} onClick={() => pickRule(r)}>{r}</button>
        ))}
      </div>

      {res && res.rule === rule && (
        <div className="lab">
          <div className="lab-controls">
            <h3 className="lab-title">{res.name}</h3>
            <label className="slider">
              <span>Block when an IP reaches <b>{th} {res.unit}</b><Help text={H.labThreshold} align="start" /></span>
              <input type="range" min={res.t_range[0]} max={res.t_range[1]} value={th} onChange={(e) => setThreshold(+e.target.value)} />
            </label>
            <label className="slider">
              <span>within <b>{fmtWin(wi)}</b><Help text={H.labWindow} align="start" /></span>
              <input type="range" min={res.w_range[0]} max={res.w_range[1]} step={res.w_range[1] > 600 ? 30 : 5} value={wi} onChange={(e) => setWin(+e.target.value)} />
            </label>
            <button className="link-btn" onClick={() => { setThreshold(null); setWin(null) }}>
              Reset to production ({res.default.threshold} in {fmtWin(res.default.window)})
            </button>

            <div className="code">
              <div className="code-head">
                <span>rules/{rule.toLowerCase()}.yaml</span>
                <button onClick={() => { navigator.clipboard?.writeText(res.as_code); setCopied(true); setTimeout(() => setCopied(false), 1400) }}>
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre>{res.as_code}</pre>
            </div>
          </div>

          <div className={`lab-results${busy ? ' busy' : ''}`}>
            <div className="lab-cards">
              <div style={{ background: '#00301c', color: '#f4ece6' }}>
                <div className="k">Attackers caught<Help text={H.labCaught} align="start" /></div>
                <div className="v">{cur.caught}<span>/{cur.targets}</span></div>
                <div className="s">{cur.missed.length ? `${cur.missed.length} slip through` : 'None missed'}</div>
              </div>
              <div style={{ background: cur.false_positives.length ? '#d94218' : '#ebe1d9', color: cur.false_positives.length ? '#fff' : '#000' }}>
                <div className="k">Customers wrongly blocked<Help text={H.labFp} align="start" /></div>
                <div className="v">{cur.false_positives.length}</div>
                <div className="s">{fmt(cur.customer_requests_blocked)} customer requests refused</div>
              </div>
              <div style={{ background: '#5db3e8', color: '#000' }}>
                <div className="k">Median time to block<Help text={H.labTtb} align="start" /></div>
                <div className="v">{secs(cur.median_ttb_s)}</div>
                <div className="s">
                  {delta == null || Math.abs(delta) < 0.05 ? 'Same as production' : `${delta < 0 ? '−' : '+'}${secs(Math.abs(delta))} vs production`}
                </div>
              </div>
              <div style={{ background: '#f0ff9c', color: '#000' }}>
                <div className="k">Attack requests absorbed<Help text={H.absorbed} align="start" /></div>
                <div className="v">{fmt(cur.requests_absorbed)}</div>
                <div className="s">production: {fmt(base.requests_absorbed)}</div>
              </div>
            </div>

            <Sweep sweep={res.sweep} current={th} targets={cur.targets} />

            {cur.false_positives.length > 0 && (
              <div style={{ marginTop: 28 }}>
                <h4 className="card-h">Who this would lock out<Help text={H.labWho} align="start" /></h4>
                <div className="examples" style={{ margin: 0 }}>
                  {cur.false_positives.slice(0, 10).map((f) => (
                    <button key={f.ip} onClick={() => onPick(f.ip)}>{f.ip} · {f.label}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function Sweep({ sweep, current, targets }) {
  const W = 640, Hh = 190, B = 24
  const lo = sweep[0].threshold, hi = sweep[sweep.length - 1].threshold
  const x = (t) => ((t - lo) / Math.max(hi - lo, 1)) * W
  const maxY = Math.max(targets, ...sweep.map((s) => s.fp), 1)
  const y = (v) => Hh - (v / maxY) * (Hh - 12)
  const line = (k) => sweep.map((s, i) => `${i ? 'L' : 'M'}${x(s.threshold)},${y(s[k])}`).join(' ')
  return (
    <div style={{ marginTop: 32 }}>
      <h4 className="card-h">Threshold tradeoff<Help text={H.labSweep} align="start" /></h4>
      <div className="legend" style={{ marginBottom: 6 }}>
        <span><i style={{ background: '#00301c' }} />Attackers caught</span>
        <span><i style={{ background: '#d94218' }} />Customers wrongly blocked</span>
      </div>
      <svg viewBox={`0 0 ${W} ${Hh + B}`} width="100%" role="img" aria-label="Attackers caught and false positives by threshold">
        <line x1="0" x2={W} y1={Hh} y2={Hh} stroke="rgba(0,0,0,0.25)" />
        <path d={line('caught')} fill="none" stroke="#00301c" strokeWidth="2.5" />
        <path d={line('fp')} fill="none" stroke="#d94218" strokeWidth="2.5" />
        {sweep.map((s) => (
          <g key={s.threshold}>
            <circle cx={x(s.threshold)} cy={y(s.caught)} r="2.5" fill="#00301c" />
            <circle cx={x(s.threshold)} cy={y(s.fp)} r="2.5" fill="#d94218" />
          </g>
        ))}
        <line x1={x(current)} x2={x(current)} y1="0" y2={Hh} stroke="#000" strokeDasharray="3 3" />
        <text x={Math.min(Math.max(x(current), 30), W - 30)} y={Hh + 18} textAnchor="middle" fontSize="12" fill="#000">{current}</text>
        <text x="0" y={Hh + 18} fontSize="11" fill="#776d65">{lo}</text>
        <text x={W} y={Hh + 18} fontSize="11" fill="#776d65" textAnchor="end">{hi}</text>
      </svg>
    </div>
  )
}
