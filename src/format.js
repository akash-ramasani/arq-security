export const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'))
export const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`)
export const secs = (s) => {
  if (s == null) return '—'
  if (s < 60) return `${s.toFixed(1)}s`
  const m = Math.floor(s / 60)
  return `${m}m ${Math.round(s - m * 60)}s`
}
export const clock = (t) =>
  new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' })
export const hm = (t) =>
  new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
export const flag = (cc) =>
  cc ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : ''

export const ANON = {
  none: { label: 'Direct', color: '#f4ece6' },
  vpn: { label: 'VPN', color: '#5db3e8' },
  proxy: { label: 'Proxy', color: '#f0ff9c' },
  hosting: { label: 'Datacenter', color: '#a8a29f' },
  tor: { label: 'Tor', color: '#f35a27' },
}
export const DECISION = {
  allow: { label: 'Allowed', color: '#776d65' },
  challenge: { label: 'Challenged', color: '#e2e475' },
  block: { label: 'Blocked', color: '#d94218' },
}

export async function getJSON(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url} → ${r.status}`)
  return r.json()
}
