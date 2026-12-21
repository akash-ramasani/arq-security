import { useEffect, useState } from 'react'
import { getJSON } from '../format.js'

// Incident report for one IP, written by the Python API (/api/report): the
// markdown write-up, the Slack alert and the ticket fields, ready to paste.
export default function IncidentReport({ ip, onClose }) {
  const [r, setR] = useState(null)
  const [tab, setTab] = useState('report')
  const [copied, setCopied] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    setR(null)
    setErr('')
    getJSON(`/api/report?ip=${encodeURIComponent(ip)}`).then(setR).catch(() => setErr('The report needs the live API.'))
  }, [ip])

  const copy = (text, what) => {
    navigator.clipboard?.writeText(text)
    setCopied(what)
    setTimeout(() => setCopied(''), 1400)
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([r.markdown], { type: 'text/markdown' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `incident-${ip}.md` })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="report">
      <div className="report-head">
        <div className="seg seg-light" style={{ width: 420 }}>
          {[['report', 'Report'], ['slack', 'Slack alert'], ['ticket', 'Ticket']].map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        <div className="report-actions">
          {r && tab === 'report' && <button onClick={() => copy(r.markdown, 'md')}>{copied === 'md' ? 'Copied' : 'Copy markdown'}</button>}
          {r && tab === 'report' && <button onClick={download}>Download .md</button>}
          {r && tab === 'slack' && <button onClick={() => copy(r.slack, 'slack')}>{copied === 'slack' ? 'Copied' : 'Copy message'}</button>}
          {r && tab === 'ticket' && <button onClick={() => copy(JSON.stringify(r.ticket, null, 2), 'ticket')}>{copied === 'ticket' ? 'Copied' : 'Copy JSON'}</button>}
          <button onClick={onClose}>Close</button>
        </div>
      </div>
      {err && <p className="err">{err}</p>}
      {!r && !err && <p style={{ color: 'var(--taupe)' }}>Writing the report…</p>}
      {r && tab === 'report' && <div className="md">{renderMd(r.markdown)}</div>}
      {r && tab === 'slack' && (
        <div className="slack">
          <div className="slack-av">W</div>
          <div>
            <div><b>Watchtower</b> <span className="slack-app">APP</span> <span style={{ color: 'var(--taupe)', fontSize: 12 }}>#sec-alerts</span></div>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{r.slack.replace(':rotating_light:', '🚨').replace(/\*(.+?)\*/g, '$1')}</div>
          </div>
        </div>
      )}
      {r && tab === 'ticket' && (
        <div className="ticket">
          {Object.entries(r.ticket).map(([k, v]) => (
            <div key={k}><span>{k}</span><b>{Array.isArray(v) ? v.join(', ') : v}</b></div>
          ))}
        </div>
      )}
    </div>
  )
}

// Just enough markdown for the report: headings, bullets, `code` and **bold**.
function inline(text) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p,
  )
}
function renderMd(md) {
  const out = []
  let list = []
  const flush = () => {
    if (list.length) out.push(<ul key={out.length}>{list}</ul>)
    list = []
  }
  md.split('\n').forEach((line, i) => {
    if (line.startsWith('- ')) return list.push(<li key={i}>{inline(line.slice(2))}</li>)
    flush()
    if (line.startsWith('## ')) out.push(<h4 key={i}>{line.slice(3)}</h4>)
    else if (line.startsWith('# ')) out.push(<h3 key={i}>{line.slice(2)}</h3>)
    else if (line.trim()) out.push(<p key={i}>{inline(line)}</p>)
  })
  flush()
  return out
}
