import { useState } from 'react'
import { Help } from './Help.jsx'
import { H } from '../help.js'

// The API behind the page. Every endpoint is a Python function on Vercel
// (standard library only); "Try it" calls the real thing.
export default function ApiDocs({ sampleIp, sampleAccount }) {
  const at = () => Math.floor(Date.now() / 3000) * 3 - 1
  const endpoints = [
    { path: '/api/telemetry', desc: '24h aggregate: KPIs, timeline, endpoints, actors, anonymizers, rules, geo analysis, accounts.', params: [], example: () => '/api/telemetry' },
    { path: '/api/ip', desc: 'Everything one IP did: enrichment, signals, per-minute activity, request log, detect → block timeline.', params: [['ip', 'IPv4 or IPv6 address (unknown ones get a synthetic profile)']], example: () => `/api/ip?ip=${sampleIp}` },
    { path: '/api/account', desc: 'Every IP, device and session for one account, with travel speed between sessions and a verdict.', params: [['id', 'account id, e.g. acct_…']], example: () => `/api/account?id=${sampleAccount}` },
    { path: '/api/replay', desc: 'Replay a detection rule with a new threshold/window against the last 24h: caught, missed, false positives, time to block, sweep.', params: [['rule', 'R-101 | R-114 | R-122 | R-162'], ['threshold', 'count that triggers the rule'], ['window', 'seconds']], example: () => '/api/replay?rule=R-101&threshold=4&window=60' },
    { path: '/api/report', desc: 'Incident write-up for one IP: markdown report, Slack alert text and ticket fields.', params: [['ip', 'IP address']], example: () => `/api/report?ip=${sampleIp}` },
    { path: '/api/live', desc: 'Synthetic edge events for the 3 seconds ending at `at`. Deterministic per second, so it is CDN-cached for every viewer.', params: [['at', 'unix seconds, within the last 2 minutes']], example: () => `/api/live?at=${at()}` },
  ]
  return (
    <section className="section dark" id="api">
      <p className="eyebrow">API<Help text={H.api} align="start" /></p>
      <div className="split">
        <h2 className="h2">Everything here is an API.</h2>
        <p className="lede">
          The page is just a client. Each panel is backed by a small Python function you can call yourself, so the same data can
          feed Slack bots, Jira automations or a notebook.
        </p>
      </div>
      <div className="api-list">
        {endpoints.map((e) => <Endpoint key={e.path} e={e} />)}
      </div>
    </section>
  )
}

function Endpoint({ e }) {
  const [out, setOut] = useState(null)
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState(e.example())
  const run = async () => {
    const u = e.example()
    setUrl(u)
    setBusy(true)
    try {
      const r = await fetch(u)
      const j = await r.json()
      const text = JSON.stringify(j, null, 2)
      setOut({ status: r.status, text: text.length > 2400 ? text.slice(0, 2400) + '\n  …' : text, ms: null })
    } catch (err) {
      setOut({ status: 'error', text: String(err) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="api-item">
      <div className="api-top">
        <span className="api-method">GET</span>
        <span className="mono api-path">{e.path}</span>
        <button className="btn-white" onClick={run}>{busy ? 'Calling…' : 'Try it'}</button>
      </div>
      <p className="api-desc">{e.desc}</p>
      {e.params.length > 0 && (
        <div className="api-params">
          {e.params.map(([k, v]) => <div key={k}><span className="mono">{k}</span><span>{v}</span></div>)}
        </div>
      )}
      <pre className="api-curl">curl "{location.origin}{url}"</pre>
      {out && <pre className="api-out"><span style={{ color: out.status === 200 ? '#00aa5d' : '#f35a27' }}>HTTP {out.status}</span>{'\n'}{out.text}</pre>}
    </div>
  )
}
