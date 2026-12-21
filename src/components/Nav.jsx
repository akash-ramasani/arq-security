export const Mark = ({ size = 30, color = '#f4ece6' }) => (
  <svg width={size * 1.6} height={size} viewBox="0 0 48 30" aria-hidden="true">
    <path d="M0 30V15A15 15 0 0 1 30 15v15h-8V15a7 7 0 0 0-14 0v15z" fill={color} />
    <rect x="34" y="0" width="14" height="30" fill={color} />
    <rect x="38" y="6" width="6" height="6" fill="#000" />
  </svg>
)

export default function Nav({ live, liveCount }) {
  return (
    <nav className="nav">
      <a href="#" className="wordmark">
        <Mark />
        <span>Watchtower</span>
      </a>
      <span className="chip-dark">Security</span>
      {live && <span className="nav-live"><span className="live-dot" />Live · +{liveCount.toLocaleString()}</span>}
      <div className="nav-links">
        <a href="#map">Geo</a>
        <a href="#anonymizers">VPNs</a>
        <a href="#endpoints">Endpoints</a>
        <a href="#ttb">Time to block</a>
        <a href="#accounts">Accounts</a>
        <a href="#rules">Rule lab</a>
        <a href="#api">API</a>
        <a className="btn-white" href="#investigate">Investigate IP</a>
      </div>
    </nav>
  )
}
