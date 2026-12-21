import { useState } from 'react'
import { ANON, fmt, flag, pct } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'

const TYPES = ['vpn', 'proxy', 'hosting', 'tor']
const BLOCK_BG = { vpn: '#5db3e8', proxy: '#f0ff9c', hosting: '#ebe1d9', tor: '#f35a27' }

export default function Anonymizers({ rows, actors, onPick }) {
  const [all, setAll] = useState(false)
  const totals = TYPES.map((t) => {
    const as = actors.filter((a) => a.anonymizer === t)
    return {
      t,
      ips: as.length,
      accounts: as.filter((a) => a.account).length,
      requests: as.reduce((s, a) => s + a.requests, 0),
      blocked: as.filter((a) => a.status === 'blocked').length,
    }
  })
  const pick = (g) => {
    const a = actors.find((a) => a.anonymizer === g.type && a.provider === g.provider && a.exit.country === g.exit_cc && a.origin.country === g.origin_cc)
    if (a) onPick(a.ip)
  }
  const list = all ? rows : rows.slice(0, 12)

  return (
    <section className="section light" id="anonymizers">
      <p className="eyebrow">VPNs, proxies, datacenters and Tor<Help text={H.vpnPolicy} align="start" /></p>
      <div className="split">
        <h2 className="h2">Who hides behind a VPN.</h2>
        <p className="lede">
          Travelling customers use VPNs too, so an anonymizer alone never blocks. It raises risk, and it gates money
          movement behind step-up auth. Here is who used one, where they exit, where they really are, and how much they asked for.
        </p>
      </div>
      <p className="eyebrow" style={{ marginBottom: 12 }}>By anonymizer type<Help text={H.anonBlocks} align="start" /></p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 64 }} className="anon-blocks">
        {totals.map((x) => (
          <div key={x.t} style={{ background: BLOCK_BG[x.t], color: '#000', padding: '28px 24px 30px', minHeight: 210, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 13, letterSpacing: '.08em', textTransform: 'uppercase' }}>{ANON[x.t].label}</div>
            <div style={{ fontSize: 56, fontWeight: 300, letterSpacing: '-.03em', lineHeight: 1, marginTop: 'auto' }}>{fmt(x.requests)}</div>
            <div style={{ fontSize: 14, marginTop: 10 }}>requests · {x.ips} IPs · {x.accounts} signed-in accounts</div>
            <div style={{ fontSize: 14 }}>{x.blocked} IPs blocked ({pct(x.blocked / Math.max(x.ips, 1))})</div>
          </div>
        ))}
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Type<Help text={H.exitType} align="start" /></th><th>Provider / pool<Help text={H.anonTable} align="start" /></th><th>Inferred origin → exit<Help text={H.inferred} align="start" /></th>
              <th className="num">IPs</th><th className="num">Accounts</th><th className="num">Requests</th><th className="num">Blocked IPs</th>
            </tr>
          </thead>
          <tbody>
            {list.map((g, i) => (
              <tr key={i} className="click" onClick={() => pick(g)} title="Investigate a matching IP">
                <td><span className="tag" style={{ background: ANON[g.type].color }}>{ANON[g.type].label}</span></td>
                <td>{g.provider}</td>
                <td>
                  <span className="route">{flag(g.origin_cc)} {g.origin}<span className="arrow" />{flag(g.exit_cc)} {g.exit}</span>
                </td>
                <td className="num">{g.ips}</td>
                <td className="num">{g.accounts}</td>
                <td className="num">{fmt(g.requests)}</td>
                <td className="num" style={{ color: g.blocked ? '#d94218' : undefined }}>{g.blocked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 12 && (
        <button className="btn-white" style={{ marginTop: 28, background: '#000', color: '#fff' }} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${rows.length} routes`}
        </button>
      )}
    </section>
  )
}
