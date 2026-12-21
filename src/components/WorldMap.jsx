import { useMemo, useState } from 'react'
import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import world from 'world-atlas/countries-110m.json'
import { ANON, fmt, flag } from '../format.js'

const W = 960, H = 500
const land = feature(world, world.objects.countries)

export default function WorldMap({ actors, onPick }) {
  const [filter, setFilter] = useState('all')
  const [hover, setHover] = useState(null)
  const { path, proj } = useMemo(() => {
    const proj = geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H - 10]], { type: 'Sphere' })
    return { proj, path: geoPath(proj) }
  }, [])

  const shown = actors.filter((a) => filter === 'all' || (filter === 'anon' ? a.anonymizer !== 'none' : a.status === 'blocked'))
  const maxReq = Math.max(...actors.map((a) => a.requests))
  const r = (n) => 3 + 16 * Math.sqrt(n / maxReq)

  const byCountry = {}
  for (const a of shown) {
    const c = (byCountry[a.exit.country] ||= { cc: a.exit.country, name: a.exit.name, n: 0, anon: 0 })
    c.n += a.requests
    if (a.anonymizer !== 'none') c.anon += a.requests
  }
  const countries = Object.values(byCountry).sort((x, y) => y.n - x.n).slice(0, 8)
  const cmax = countries[0]?.n || 1

  const arc = (a) => {
    const [x1, y1] = proj([a.origin.lon, a.origin.lat])
    const [x2, y2] = proj([a.exit.lon, a.exit.lat])
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - Math.hypot(x2 - x1, y2 - y1) * 0.28
    return `M${x1},${y1} Q${mx},${my} ${x2},${y2}`
  }

  return (
    <section className="section dark" id="map">
      <p className="eyebrow">Geolocation · exit node vs inferred origin</p>
      <div className="split">
        <h2 className="h2">Where requests really come from.</h2>
        <p className="lede">
          Dots sit where the IP exits. For anonymized traffic, an arc traces back to the origin we infer from timezone,
          Accept-Language and RTT triangulation, so a "Mexico City" VPN exit run from Lagos still reads as Lagos.
        </p>
      </div>
      <div className="map-grid">
        <div className="map-box chart-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="World map of request sources" onMouseLeave={() => setHover(null)}>
            <path d={path({ type: 'Sphere' })} fill="#0b0b0b" />
            {land.features.map((f) => (
              <path key={f.id} d={path(f)} fill="#1f1b19" stroke="#000" strokeWidth={0.5} />
            ))}
            {shown.filter((a) => a.anonymizer !== 'none' && a.origin.country !== a.exit.country).map((a) => (
              <path key={'arc' + a.ip} d={arc(a)} fill="none" stroke={ANON[a.anonymizer].color} strokeOpacity={hover?.ip === a.ip ? 0.95 : 0.28} strokeWidth={hover?.ip === a.ip ? 1.6 : 0.8} strokeDasharray="3 3" />
            ))}
            {shown.map((a) => {
              const [x, y] = proj([a.exit.lon, a.exit.lat])
              return (
                <g key={a.ip} style={{ cursor: 'pointer' }} onMouseEnter={() => setHover({ ...a, x, y })} onClick={() => onPick(a.ip)}>
                  <circle cx={x} cy={y} r={r(a.requests)} fill={ANON[a.anonymizer].color} fillOpacity={0.22} />
                  <circle cx={x} cy={y} r={2.4} fill={ANON[a.anonymizer].color} />
                  {a.status === 'blocked' && <circle cx={x} cy={y} r={r(a.requests) + 2} fill="none" stroke="#d94218" strokeWidth={1} />}
                </g>
              )
            })}
          </svg>
          {hover && (
            <div className="tip" style={{ left: `${(hover.x / W) * 100}%`, top: `${(hover.y / H) * 100}%` }}>
              <b className="mono">{hover.ip}</b> · {hover.label}<br />
              Exit: {flag(hover.exit.country)} {hover.exit.city}, {hover.exit.name}<br />
              {hover.anonymizer !== 'none' && <>Origin: {flag(hover.origin.country)} {hover.origin.name} ({Math.round(hover.origin.confidence * 100)}% conf.)<br /></>}
              {ANON[hover.anonymizer].label} · {hover.provider}<br />
              {fmt(hover.requests)} requests · {hover.status}
            </div>
          )}
        </div>
        <aside className="map-side">
          <div className="seg" role="tablist">
            {[['all', 'All IPs'], ['anon', 'Anonymized'], ['blocked', 'Blocked']].map(([k, l]) => (
              <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <div>
            <h4>Exit type</h4>
            <div className="legend" style={{ flexDirection: 'column', gap: 8 }}>
              {Object.entries(ANON).map(([k, v]) => (
                <span key={k}><i style={{ background: v.color }} />{v.label} · {shown.filter((a) => a.anonymizer === k).length} IPs</span>
              ))}
              <span><i style={{ border: '1px solid #d94218', background: 'transparent' }} />Ring = blocked</span>
            </div>
          </div>
          <div>
            <h4>Requests by exit country</h4>
            {countries.map((c) => (
              <div className="bar-row" key={c.cc}>
                <span>{flag(c.cc)}</span>
                <div>
                  <div style={{ fontSize: 13, marginBottom: 4 }}>{c.name}</div>
                  <div className="bar">
                    <span style={{ width: `${(c.n / cmax) * 100}%`, background: '#776d65' }} />
                    <span style={{ width: `${(c.anon / cmax) * 100}%`, background: '#5db3e8' }} />
                  </div>
                </div>
                <span className="num">{fmt(c.n)}</span>
              </div>
            ))}
            <p style={{ fontSize: 12, color: '#a8a29f', margin: '8px 0 0' }}>Blue share = via VPN, proxy, datacenter or Tor.</p>
          </div>
        </aside>
      </div>
    </section>
  )
}
