// The boot splash: the page's first frame, once per page load.
//
// The Watchtower mark on black, held for 3 seconds while the page assembles
// behind it. The mark builds in four beats on a compressed stagger (arch, tower,
// the light switching on with its beam, then the wordmark), so the whole thing
// lands inside the hold. The nav carries the same mark, so the fade reads as the
// splash settling into the page rather than being replaced by it.
//
// Once per PAGE LOAD (enforced in App with module state), never again while the
// page is open. THE PAGE LOADS UNDERNEATH IT: App mounts the dashboard behind
// this opaque overlay as soon as the telemetry arrives, so the globe, charts and
// first API calls all happen during the hold, and `leaving` fades the splash out
// over a page that is already finished.
export const REVEAL = [0.1, 0.6, 1.1, 1.7]

export default function Splash({ leaving = false }) {
  return (
    <div role="status" className={`splash${leaving ? ' leaving' : ''}`}>
      <span className="sr-only">Loading Watchtower…</span>
      <div className="splash-art" aria-hidden="true">
        <svg viewBox="-40 -40 128 110" className="splash-mark">
          <defs>
            <linearGradient id="beam" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#ffb020" stopOpacity="0.6" />
              <stop offset="1" stopColor="#ffb020" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g className="splash-beam" style={{ animationDelay: `${REVEAL[2] + 0.15}s` }}>
            <path d="M41 9 L120 -18 L120 36 Z" fill="url(#beam)" />
          </g>
          <path
            className="splash-arch"
            style={{ animationDelay: `${REVEAL[0]}s` }}
            d="M0 30V15A15 15 0 0 1 30 15v15h-8V15a7 7 0 0 0-14 0v15z"
            fill="#f4ece6"
          />
          <rect className="splash-tower" style={{ animationDelay: `${REVEAL[1]}s` }} x="34" y="0" width="14" height="30" fill="#f4ece6" />
          <rect className="splash-window" style={{ animationDelay: `${REVEAL[2]}s` }} x="38" y="6" width="6" height="6" stroke="#1c1417" strokeWidth="0.6" />
        </svg>
        <div className="splash-word" style={{ animationDelay: `${REVEAL[3]}s` }}>Watchtower</div>
        <div className="splash-sub" style={{ animationDelay: `${REVEAL[3] + 0.15}s` }}>Security platform concept</div>
      </div>
    </div>
  )
}
