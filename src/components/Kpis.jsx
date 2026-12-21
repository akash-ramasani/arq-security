import { fmt, pct, secs } from '../format.js'

export default function Kpis({ k }) {
  const items = [
    { v: fmt(k.requests), k: 'Requests', s: `${k.countries} exit countries` },
    { v: fmt(k.blocked_requests), k: 'Blocked at the edge', s: `${pct(k.blocked_requests / k.requests)} of traffic` },
    { v: fmt(k.unique_ips), k: 'Unique IPs', s: `${k.blocked_ips} on the block list` },
    { v: pct(k.anonymized_share), k: 'Traffic via VPN / proxy / Tor', s: `${k.anonymized_ips} anonymized IPs` },
    { v: secs(k.median_ttb_s), k: 'Median time to block', s: `p95 ${secs(k.p95_ttb_s)}` },
    { v: fmt(k.challenged_requests), k: 'Step-up challenges', s: 'OTP / biometric re-auth' },
  ]
  return (
    <div className="kpis">
      {items.map((i) => (
        <div className="kpi" key={i.k}>
          <div className="v">{i.v}</div>
          <div className="k">{i.k}</div>
          <div className="s">{i.s}</div>
        </div>
      ))}
    </div>
  )
}
