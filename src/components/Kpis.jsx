import { fmt, pct, secs } from '../format.js'
import { Help } from './Help.jsx'
import { H } from '../help.js'

export default function Kpis({ k, live }) {
  const items = [
    { h: H.requests, v: fmt(k.requests + (live?.count || 0)), k: 'Requests', s: live ? `+${fmt(live.count)} since you opened this` : `${k.countries} exit countries` },
    { h: H.blocked, v: fmt(k.blocked_requests + (live?.blocked || 0)), k: 'Blocked at the edge', s: `${pct(k.blocked_requests / k.requests)} of traffic` },
    { h: H.ips, v: fmt(k.unique_ips), k: 'Unique IPs', s: `${k.blocked_ips} on the block list` },
    { h: H.anon, v: pct(k.anonymized_share), k: 'Traffic via VPN / proxy / Tor', s: `${k.anonymized_ips} anonymized IPs` },
    { h: H.ttb, v: secs(k.median_ttb_s), k: 'Median time to block', s: `p95 ${secs(k.p95_ttb_s)}` },
    { h: H.challenges, v: fmt(k.challenged_requests), k: 'Step-up challenges', s: 'OTP / biometric re-auth' },
  ]
  return (
    <div className="kpis">
      {items.map((i) => (
        <div className="kpi" key={i.k}>
          <div className="v">{i.v}</div>
          <div className="k">{i.k}<Help text={i.h} align="start" /></div>
          <div className="s">{i.s}</div>
        </div>
      ))}
    </div>
  )
}
