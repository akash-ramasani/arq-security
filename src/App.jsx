import { useEffect, useRef, useState } from 'react'
import { getJSON } from './format.js'
import Nav from './components/Nav.jsx'
import Hero from './components/Hero.jsx'
import Kpis from './components/Kpis.jsx'
import Timeline from './components/Timeline.jsx'
import WorldMap from './components/WorldMap.jsx'
import Anonymizers from './components/Anonymizers.jsx'
import Endpoints from './components/Endpoints.jsx'
import TimeToBlock from './components/TimeToBlock.jsx'
import Investigator from './components/Investigator.jsx'
import LiveTail from './components/LiveTail.jsx'
import Platform from './components/Platform.jsx'

export default function App() {
  const [data, setData] = useState(null)
  const [source, setSource] = useState('api')
  const [ip, setIp] = useState(() => new URLSearchParams(location.search).get('ip') || '')
  const invRef = useRef(null)

  useEffect(() => {
    getJSON('/api/telemetry')
      .then(setData)
      .catch(() => getJSON('/snapshot.json').then((d) => (setSource('snapshot'), setData(d))))
  }, [])

  useEffect(() => {
    if (ip) history.replaceState(null, '', `?ip=${encodeURIComponent(ip)}${location.hash}`)
  }, [ip])

  useEffect(() => {
    if (data && !ip) setIp((data.actors.find((a) => a.kind === 'account_takeover') || data.actors[0]).ip)
  }, [data])

  const investigate = (addr) => {
    setIp(addr)
    invRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  if (!data) return <div className="loading">Loading 24 hours of edge logs…</div>

  return (
    <>
      <Nav />
      <Hero data={data} />
      <section className="section light" id="overview">
        <p className="eyebrow">Last 24 hours · all edges</p>
        <div className="split">
          <h2 className="h2">Every request, accounted for.</h2>
          <p className="lede">
            One pipeline ingests WAF, API gateway and auth logs, enriches each IP with geolocation, ASN and anonymizer
            intel, and turns detections into edge blocks without a human in the loop.
          </p>
        </div>
        <Kpis k={data.kpis} />
        <div style={{ marginTop: 72 }}>
          <Timeline timeline={data.timeline} />
        </div>
      </section>
      <WorldMap actors={data.actors} onPick={investigate} />
      <Anonymizers rows={data.anonymizers} actors={data.actors} onPick={investigate} />
      <Endpoints rows={data.endpoints} />
      <TimeToBlock data={data} onPick={investigate} />
      <div ref={invRef}>
        <Investigator ip={ip} setIp={setIp} actors={data.actors} source={source} />
      </div>
      <LiveTail tail={data.tail} onPick={investigate} />
      <Platform />
      <footer className="footer">
        <div>
          <p style={{ color: '#f4ece6' }}>Watchtower — a security platform concept.</p>
          <p>
            Independent portfolio project. Not affiliated with or endorsed by ARQ. Every log line, IP, account and
            number on this page is fabricated by a seeded generator; IPs come from the RFC 5737 documentation ranges.
          </p>
        </div>
        <div>
          <p>Data source: {source === 'api' ? 'live Python API (/api/telemetry)' : 'static snapshot (API unreachable)'}</p>
          <p>Window end: {new Date(data.generated_at * 1000).toUTCString()}</p>
        </div>
      </footer>
    </>
  )
}
