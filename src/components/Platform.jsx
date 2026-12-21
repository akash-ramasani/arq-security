import { Help } from './Help.jsx'
import { H } from '../help.js'

const STAGES = [
  { n: '01', h: 'Ingest', bg: '#000', fg: '#f4ece6', p: 'Pull and normalize logs into one event schema.', li: ['cloudflare-logpush', 'api-gateway access logs', 'okta system log', 'aws cloudtrail · guardduty'] },
  { n: '02', h: 'Enrich', bg: '#5db3e8', fg: '#000', p: 'Attach geolocation, ASN, anonymizer and account context to every IP.', li: ['geoip + asn lookup', 'vpn / proxy / tor lists', 'origin inference', 'account ↔ device graph'] },
  { n: '03', h: 'Detect', bg: '#f0ff9c', fg: '#000', p: 'Rules as code, reviewed in PRs, replayed against yesterday before they ship.', li: ['sliding-window counters', 'impossible travel', 'card BIN enumeration', 'backtest on replay'] },
  { n: '04', h: 'Respond', bg: '#d94218', fg: '#fff', p: 'Turn a detection into an edge block, a step-up, or a session kill in seconds.', li: ['waf ip lists (ttl)', 'step-up auth hook', 'session revoke', 'auto-expire + appeal'] },
  { n: '05', h: 'Close the loop', bg: '#00301c', fg: '#f4ece6', p: 'Every action leaves a ticket and a Slack thread; false positives retrain the rules.', li: ['slack alerts', 'jira tickets', 'audit trail', 'weekly rule review'] },
]

const ROADMAP = [
  { when: 'First 30 days', what: 'Sit with Security and Engineering, list the manual work, pick the two most expensive loops. Ship log ingest and IP enrichment as one FastAPI service with a Postgres event store.' },
  { when: 'Day 30–60', what: 'Rules-as-code engine with replay, so a new rule is tested against yesterday before it blocks anyone. Automated WAF block lists with TTLs, and Slack + Jira on every action.' },
  { when: 'Day 60–90', what: 'Single-IP and single-account investigation API (this page is the UI). Time-to-block becomes a tracked SLO, with a weekly review of the slowest blocks.' },
]

const MANUAL = [
  ['Look up an IP across WAF, gateway and auth logs', '20 min', '1 request'],
  ['Decide if a VPN login is a traveller or a takeover', 'Judgement call', 'Scored with signals'],
  ['Add an attacker to the WAF block list', 'Ticket + deploy', '< 10s, auto-expires'],
  ['Write up an incident timeline', 'Hours', 'Generated from the event store'],
]

export default function Platform() {
  return (
    <section className="section light" id="platform">
      <p className="eyebrow">The platform behind this page<Help text={H.pipeline} align="start" /></p>
      <div className="split">
        <h2 className="h2">Built from the ground up.</h2>
        <p className="lede">
          Python services, APIs and integrations that connect the security tools already in place and automate the work
          the team does by hand today. The API serving this page is the first slice: <span className="mono">/api/telemetry</span> and <span className="mono">/api/ip</span>.
        </p>
      </div>
      <div className="pipeline">
        {STAGES.map((s) => (
          <div className="stage" key={s.n} style={{ background: s.bg, color: s.fg }}>
            <span className="n">{s.n}</span>
            <h4>{s.h}</h4>
            <p>{s.p}</p>
            <ul>{s.li.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 56, marginTop: 96 }} className="split-2">
        <div>
          <h3 style={{ fontWeight: 300, fontSize: 36, letterSpacing: '-.02em', margin: '0 0 24px' }}>What goes first.</h3>
          {ROADMAP.map((r) => (
            <div key={r.when} style={{ borderTop: '1px solid #000', padding: '18px 0 24px' }}>
              <div style={{ fontSize: 13, letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: 8 }}>{r.when}</div>
              <div style={{ fontSize: 16 }}>{r.what}</div>
            </div>
          ))}
        </div>
        <div>
          <h3 style={{ fontWeight: 300, fontSize: 36, letterSpacing: '-.02em', margin: '0 0 24px' }}>Manual today, automatic tomorrow.</h3>
          <table className="table">
            <thead><tr><th>Task</th><th>Today</th><th>With the platform</th></tr></thead>
            <tbody>
              {MANUAL.map(([t, a, b]) => (
                <tr key={t}><td>{t}</td><td style={{ color: 'var(--taupe)' }}>{a}</td><td style={{ fontWeight: 500 }}>{b}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
