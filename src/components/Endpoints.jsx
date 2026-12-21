import { DECISION, fmt, pct } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'

export default function Endpoints({ rows }) {
  const top = rows.slice(0, 16)
  return (
    <section className="section dark" id="endpoints">
      <p className="eyebrow">Endpoints under pressure</p>
      <div className="split">
        <h2 className="h2">What they are trying.</h2>
        <p className="lede">
          Login, OTP and card verification take the brunt; scanners go after secrets that should never be served.
          Sensitive routes are the ones that move money or identity, and they get the strictest rules.
        </p>
      </div>
      <div className="legend">
        {Object.entries(DECISION).map(([k, v]) => <span key={k}><i style={{ background: v.color }} />{v.label}</span>)}
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Endpoint<Help text={H.sensitive} align="start" /></th><th style={{ width: '32%' }}>Decision mix<Help text={H.mix} align="start" /></th>
              <th className="num">Requests</th><th className="num">Unique IPs</th><th className="num">Anonymized<Help text={H.anonymized} align="end" /></th><th className="num">Blocked</th>
            </tr>
          </thead>
          <tbody>
            {top.map((e) => (
              <tr key={e.endpoint}>
                <td className="mono" style={{ fontSize: 13.5 }}>
                  {e.endpoint}
                  {e.sensitive && <span className="sens">sensitive</span>}
                </td>
                <td>
                  <div className="stackbar" style={{ background: 'rgba(255,255,255,0.08)' }}>
                    {['allow', 'challenge', 'block'].map((k) => (
                      <span key={k} style={{ width: `${(e[k] / e.total) * 100}%`, background: DECISION[k].color }} />
                    ))}
                  </div>
                </td>
                <td className="num">{fmt(e.total)}</td>
                <td className="num">{e.unique_ips}</td>
                <td className="num">{pct(e.anonymized / e.total)}</td>
                <td className="num" style={{ color: e.block ? '#f35a27' : undefined }}>{fmt(e.block)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
