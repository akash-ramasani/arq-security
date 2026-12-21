import { secs, clock } from '../format.js'

export default function Hero({ data, liveCount = 0 }) {
  const cols = [0, 1, 2].map((c) => data.tail.filter((_, i) => i % 3 === c))
  return (
    <header className="hero">
      <div className="hero-bg" aria-hidden="true">
        <div className="lograin">
          {cols.map((lines, c) => (
            <div className="col" key={c}>
              {[...lines, ...lines].map((l, i) => (
                <div key={i} className={`lr ${l.decision}`}>
                  {clock(l.t)}  {l.ip.padEnd(15)}  {l.method.padEnd(4)} {l.path}  {l.status}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="hero-tag"><span className="live-dot" />Streaming · {(data.kpis.requests + liveCount).toLocaleString()} requests in the last 24h</p>
      <div className="hero-card">
        <div className="hero-copy">
          <h1>Security for the global era.</h1>
          <p>
            The first internal security platform for a cross-border fintech: it watches every request across Mexico,
            Argentina, Colombia, Brazil and beyond, sees through VPNs and proxies, and blocks abuse in seconds.
          </p>
        </div>
        <a className="hero-stat" href="#ttb">
          <b>{secs(data.kpis.median_ttb_s)}</b>
          median time to block
        </a>
      </div>
    </header>
  )
}
