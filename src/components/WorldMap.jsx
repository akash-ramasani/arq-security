import { useState } from 'react'
import { ANON, fmt, flag } from '../format.js'
import Globe from './Globe.jsx'
import GeoAnalysis, { RightNow } from './GeoAnalysis.jsx'
import { Help } from './Help.jsx'
import { H } from '../help.js'

export default function WorldMap({ actors, geo, onPick }) {
  const [filter, setFilter] = useState('all')
  const shown = actors.filter((a) => filter === 'all' || (filter === 'anon' ? a.anonymizer !== 'none' : a.status === 'blocked'))
  
  const byCountry = {}
  for (const a of shown) {
    const c = (byCountry[a.exit.country] ||= { cc: a.exit.country, name: a.exit.name, n: 0, anon: 0 })
    c.n += a.requests
    if (a.anonymizer !== 'none') c.anon += a.requests
  }
  const countries = Object.values(byCountry).sort((x, y) => y.n - x.n).slice(0, 8)
  const cmax = countries[0]?.n || 1

  return (
    <section className="section dark" id="map">
      <p className="eyebrow">Geolocation · exit node vs inferred origin<Help text={H.globe} align="start" /><Help text={H.origin} align="start" label="How is origin inferred?" /></p>
      <div className="split">
        <h2 className="h2">Where requests really come from.</h2>
        <p className="lede">
          A live globe: dots sit where each IP exits. For anonymized traffic, an arc traces back to the origin we infer from timezone,
          Accept-Language and RTT triangulation, so a "Mexico City" VPN exit run from Lagos still reads as Lagos.
        </p>
      </div>
      <div className="map-grid">
        <div className="map-box">
          <Globe actors={shown} onPick={onPick} />
        </div>
        <aside className="map-side">
          <RightNow actors={actors} />
          <div className="seg" role="tablist">
            {[['all', 'All IPs'], ['anon', 'Anonymized'], ['blocked', 'Blocked']].map(([k, l]) => (
              <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <div>
            <h4>Exit type<Help text={H.exitType} align="start" /></h4>
            <div className="legend" style={{ flexDirection: 'column', gap: 8 }}>
              {Object.entries(ANON).map(([k, v]) => (
                <span key={k}><i style={{ background: v.color }} />{v.label} · {shown.filter((a) => a.anonymizer === k).length} IPs</span>
              ))}
              <span><i style={{ border: '1px solid #d94218', background: 'transparent' }} />Pulsing ring = blocked</span>
              <span><i style={{ background: '#efe4d6' }} />Day side (sunlit now)</span>
              <span><i style={{ background: '#0b1020', border: '1px solid #444' }} />Night side · <span style={{ color: '#ffd98a' }}>dotted line</span> = sunrise / sunset</span>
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
      {geo && <GeoAnalysis geo={geo} />}
    </section>
  )
}
