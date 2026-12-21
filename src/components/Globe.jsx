import { useEffect, useRef, useState } from 'react'
import { geoOrthographic, geoPath, geoGraticule10, geoDistance, geoInterpolate, geoCircle } from 'd3-geo'
import { feature, mesh } from 'topojson-client'
import world from 'world-atlas/countries-110m.json'
import { ANON, fmt, flag } from '../format.js'
import { pings } from '../live.js'

const land = feature(world, world.objects.countries)
const borders = mesh(world, world.objects.countries, (a, b) => a !== b)
const graticule = geoGraticule10()
const SPEED = 0.06 // degrees per frame-ish (scaled by dt)

// Where the sun is overhead right now (declination + equation of time; good to ~1°).
export function subsolar(date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0)
  const N = (date - start) / 864e5
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (N + 10))
  const B = (2 * Math.PI * (N - 81)) / 364
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B) // minutes
  const utcH = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600
  let lon = -15 * (utcH - 12 + eot / 60)
  lon = ((lon + 540) % 360) - 180
  return [lon, decl]
}

export const localTime = (lon) => {
  const d = new Date(Date.now() + (lon / 15) * 3600e3)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} solar`
}

export const isDay = (ll, sun) => geoDistance(ll, sun) < Math.PI / 2

// Night-side city lights (approximate metro coordinates).
const LIGHTS = [
  [-99.13, 19.43], [-103.35, 20.67], [-100.31, 25.68], [-58.38, -34.6], [-64.18, -31.42], [-74.07, 4.71], [-75.58, 6.24],
  [-46.63, -23.55], [-43.17, -22.91], [-47.88, -15.79], [-77.04, -12.05], [-70.67, -33.45], [-79.52, 8.98], [-66.9, 10.48],
  [-80.19, 25.76], [-74.0, 40.71], [-87.63, 41.88], [-118.24, 34.05], [-122.42, 37.77], [-95.37, 29.76], [-96.8, 32.78],
  [-77.04, 38.9], [-84.39, 33.75], [-79.38, 43.65], [-73.57, 45.5], [-123.12, 49.28], [-0.13, 51.51], [2.35, 48.86],
  [-3.7, 40.42], [2.17, 41.39], [4.9, 52.37], [8.68, 50.11], [13.4, 52.52], [12.5, 41.9], [9.19, 45.46], [16.37, 48.21],
  [21.01, 52.23], [26.1, 44.43], [28.98, 41.01], [37.62, 55.76], [30.32, 59.93], [31.24, 30.04], [3.38, 6.52],
  [36.82, -1.29], [28.05, -26.2], [18.42, -33.92], [55.27, 25.2], [51.39, 35.69], [46.68, 24.71], [72.88, 19.08],
  [77.21, 28.61], [77.59, 12.97], [88.36, 22.57], [90.41, 23.81], [100.5, 13.75], [105.85, 21.03], [106.66, 10.76],
  [103.82, 1.35], [106.85, -6.21], [114.17, 22.32], [121.47, 31.23], [116.4, 39.9], [113.26, 23.13], [126.98, 37.57],
  [139.69, 35.69], [135.5, 34.69], [121.0, 14.6], [151.21, -33.87], [144.96, -37.81], [174.76, -36.85], [-157.86, 21.31],
]

// A spinning, draggable orthographic globe on canvas. Dots sit at the exit node;
// anonymized IPs get an animated great-circle arc back to their inferred origin.
export default function Globe({ actors, onPick }) {
  const wrap = useRef(null)
  const canvas = useRef(null)
  const state = useRef({ rot: [72, -12, 0], init: false, drag: null, hover: null, paused: false, t: 0 })
  const [hover, setHover] = useState(null)
  const actorsRef = useRef(actors)
  actorsRef.current = actors

  useEffect(() => {
    const cv = canvas.current
    const ctx = cv.getContext('2d')
    const proj = geoOrthographic().clipAngle(90).precision(0.4)
    const path = geoPath(proj, ctx)
    let w = 0, h = 0, raf, last = performance.now()

    const resize = () => {
      const r = wrap.current.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = r.width
      h = Math.max(420, Math.min(r.width * 0.78, 640))
      cv.width = w * dpr
      cv.height = h * dpr
      cv.style.width = w + 'px'
      cv.style.height = h + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      proj.translate([w / 2, h / 2]).scale(Math.min(w, h) / 2 - 18)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap.current)

    const maxReq = Math.max(...actorsRef.current.map((a) => a.requests))
    const radius = (n) => 2.5 + 11 * Math.sqrt(n / maxReq)

    const frame = (now) => {
      const s = state.current
      const dt = Math.min(now - last, 50)
      last = now
      s.t += dt
      if (!s.init) {
        // open centred on whichever sunrise / sunset line is nearer the Americas, so day and night both show
        const sl = subsolar(new Date())[0]
        const wrap = (v) => ((v + 540) % 360) - 180
        const lines = [wrap(sl - 90), wrap(sl + 90)]
        const near = lines.reduce((p, c) => (Math.abs(wrap(c + 72)) < Math.abs(wrap(p + 72)) ? c : p))
        s.rot[0] = -near
        s.init = true
      }
      if (!s.drag && !s.paused) s.rot[0] += SPEED * dt * 0.25
      proj.rotate(s.rot)
      const center = [-s.rot[0], -s.rot[1]]
      const [cx, cy] = proj.translate()
      const R = proj.scale()

      ctx.clearRect(0, 0, w, h)

      // atmosphere glow
      const g = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.12)
      g.addColorStop(0, 'rgba(93,179,232,0.22)')
      g.addColorStop(1, 'rgba(93,179,232,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2); ctx.fill()

      // ocean
      const og = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R)
      og.addColorStop(0, '#9fd3f2')
      og.addColorStop(1, '#3f8fc4')
      ctx.fillStyle = og
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fill()

      ctx.beginPath(); path(graticule); ctx.strokeStyle = 'rgba(0,40,70,0.12)'; ctx.lineWidth = 0.6; ctx.stroke()
      ctx.beginPath(); path(land); ctx.fillStyle = '#efe4d6'; ctx.fill()
      ctx.beginPath(); path(borders); ctx.strokeStyle = 'rgba(90,70,55,0.35)'; ctx.lineWidth = 0.5; ctx.stroke()

      // sunlight: warm glow around the subsolar point
      const sun = subsolar(new Date())
      s.sun = sun
      if (geoDistance(sun, center) < Math.PI / 2) {
        const [sx, sy] = proj(sun)
        const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, R * 1.1)
        sg.addColorStop(0, 'rgba(255,250,225,0.35)')
        sg.addColorStop(1, 'rgba(255,236,200,0)')
        ctx.save(); ctx.beginPath(); path({ type: 'Sphere' }); ctx.clip()
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h); ctx.restore()
      }

      // night: stacked circles around the anti-solar point give a soft twilight band
      const anti = [sun[0] + 180, -sun[1]]
      for (const [r, a] of Array.from({ length: 13 }, (_, i) => [97 - i * 2, 0.15])) {
        ctx.beginPath(); path(geoCircle().center(anti).radius(r)())
        ctx.fillStyle = `rgba(3,8,24,${a})`; ctx.fill()
      }

      // city lights on the night side
      for (const ll of LIGHTS) {
        if (geoDistance(ll, center) > Math.PI / 2 - 0.02) continue
        const dark = geoDistance(ll, anti)
        if (dark > (78 * Math.PI) / 180) continue
        const [x, y] = proj(ll)
        const lg = ctx.createRadialGradient(x, y, 0, x, y, 6)
        lg.addColorStop(0, 'rgba(255,214,140,0.85)')
        lg.addColorStop(1, 'rgba(255,214,140,0)')
        ctx.fillStyle = lg
        ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill()
      }

      // sun marker
      if (geoDistance(sun, center) < Math.PI / 2 - 0.02) {
        const [sx, sy] = proj(sun)
        ctx.fillStyle = '#ffd98a'
        ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill()
        ctx.strokeStyle = 'rgba(255,217,138,0.5)'; ctx.lineWidth = 1
        ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.stroke()
      }
      // the terminator itself: where sunrise / sunset is happening right now
      ctx.save()
      ctx.setLineDash([7, 5])
      ctx.beginPath(); path({ type: 'LineString', coordinates: geoCircle().center(anti).radius(90).precision(2)().coordinates[0] })
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2; ctx.stroke()
      ctx.restore()

      // labels in the middle of each hemisphere (when that side faces us)
      const label = (ll, text, fg, bg) => {
        if (geoDistance(ll, center) > Math.PI / 2 - 0.25) return
        const [lx, ly] = proj(ll)
        ctx.font = '500 12px "Hanken Grotesk", sans-serif'
        const tw = ctx.measureText(text).width
        ctx.fillStyle = bg
        ctx.fillRect(lx - tw / 2 - 8, ly + 14, tw + 16, 22)
        ctx.fillStyle = fg
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        ctx.fillText(text, lx, ly + 25)
        ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'
      }
      label(sun, '☀  DAY', '#000', 'rgba(255,217,138,0.92)')
      label(anti, '☾  NIGHT', '#f4ece6', 'rgba(0,0,0,0.75)')

      ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = 'rgba(244,236,230,0.25)'; ctx.lineWidth = 1; ctx.stroke()

      const list = actorsRef.current
      const hov = s.hover

      // arcs: origin -> exit along the great circle, dashes flowing toward the exit
      ctx.save()
      ctx.setLineDash([4, 5])
      ctx.lineDashOffset = -s.t / 60
      for (const a of list) {
        if (a.anonymizer === 'none' || a.origin.country === a.exit.country) continue
        const o = [a.origin.lon, a.origin.lat], e = [a.exit.lon, a.exit.lat]
        const interp = geoInterpolate(o, e)
        const pts = Array.from({ length: 33 }, (_, i) => interp(i / 32))
        ctx.beginPath(); path({ type: 'LineString', coordinates: pts })
        const on = hov && hov.ip === a.ip
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'
        ctx.globalAlpha = on ? 0.9 : 0.4
        ctx.lineWidth = on ? 3.4 : 2.2
        ctx.stroke()
        ctx.strokeStyle = ANON[a.anonymizer].color
        ctx.globalAlpha = on ? 1 : 0.7
        ctx.lineWidth = on ? 1.8 : 0.9
        ctx.stroke()
      }
      ctx.restore()

      // dots, front hemisphere only
      const hits = []
      for (const a of list) {
        const ll = [a.exit.lon, a.exit.lat]
        if (geoDistance(ll, center) > Math.PI / 2 - 0.02) continue
        const [x, y] = proj(ll)
        const r = radius(a.requests)
        const col = ANON[a.anonymizer].color
        ctx.globalAlpha = 0.2
        ctx.fillStyle = col
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
        ctx.globalAlpha = 0.35
        ctx.strokeStyle = '#000'; ctx.lineWidth = 0.8
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke()
        ctx.globalAlpha = 1
        ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill()
        ctx.strokeStyle = '#000'; ctx.lineWidth = 1
        ctx.stroke()
        if (a.status === 'blocked') {
          const p = ((s.t / 1400 + (a.requests % 7) / 7) % 1)
          ctx.strokeStyle = '#d94218'
          ctx.globalAlpha = 1 - p
          ctx.lineWidth = 1.2
          ctx.beginPath(); ctx.arc(x, y, r + 2 + p * 10, 0, Math.PI * 2); ctx.stroke()
          ctx.globalAlpha = 1
        }
        if (hov && hov.ip === a.ip) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5
          ctx.beginPath(); ctx.arc(x, y, r + 3, 0, Math.PI * 2); ctx.stroke()
        }
        hits.push({ a, x, y, r })
      }
      // live pings: an expanding ring where each new request lands
      const tnow = performance.now()
      for (const p of pings) {
        const age = (tnow - p.born) / 1600
        if (age < 0 || age > 1) continue
        const ll = [p.lon, p.lat]
        if (geoDistance(ll, center) > Math.PI / 2 - 0.02) continue
        const [x, y] = proj(ll)
        ctx.strokeStyle = p.decision === 'block' ? '#f35a27' : p.decision === 'challenge' ? '#e2e475' : '#f4ece6'
        ctx.globalAlpha = 1 - age
        ctx.lineWidth = 1.4
        ctx.beginPath(); ctx.arc(x, y, 3 + age * 18, 0, Math.PI * 2); ctx.stroke()
        ctx.globalAlpha = 1
      }
      s.hits = hits
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [])

  const pos = (e) => {
    const r = canvas.current.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const hitTest = (x, y) => {
    let best = null, bd = Infinity
    for (const h of state.current.hits || []) {
      const d = Math.hypot(h.x - x, h.y - y)
      if (d < Math.max(h.r, 6) && d < bd) { best = h; bd = d }
    }
    return best
  }

  const onDown = (e) => {
    const [x, y] = pos(e)
    state.current.drag = { x, y, rot: [...state.current.rot], moved: false }
    canvas.current.setPointerCapture(e.pointerId)
  }
  const onMove = (e) => {
    const s = state.current
    const [x, y] = pos(e)
    if (s.drag) {
      const dx = x - s.drag.x, dy = y - s.drag.y
      if (Math.abs(dx) + Math.abs(dy) > 3) s.drag.moved = true
      s.rot = [s.drag.rot[0] + dx * 0.3, Math.max(-60, Math.min(60, s.drag.rot[1] - dy * 0.3)), 0]
      return
    }
    const h = hitTest(x, y)
    s.hover = h ? h.a : null
    s.paused = !!h
    setHover(h ? { ...h.a, x: h.x, y: h.y } : null)
  }
  const onUp = (e) => {
    const s = state.current
    const d = s.drag
    s.drag = null
    if (d && !d.moved) {
      const [x, y] = pos(e)
      const h = hitTest(x, y)
      if (h) onPick(h.a.ip)
    }
  }
  const onLeave = () => {
    state.current.hover = null
    state.current.paused = false
    setHover(null)
  }

  return (
    <div ref={wrap} className="globe chart-wrap">
      <canvas
        ref={canvas}
        role="img"
        aria-label="Rotating globe of request sources; drag to turn, click a dot to investigate"
        style={{ cursor: hover ? 'pointer' : 'grab', touchAction: 'none', display: 'block' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onLeave}
      />
      <p className="globe-hint">Live day / night · drag to turn · hover to pause · click a dot to investigate</p>
      {hover && (
        <div className="tip" style={{ left: hover.x, top: hover.y }}>
          <b className="mono">{hover.ip}</b> · {hover.label}<br />
          Exit: {flag(hover.exit.country)} {hover.exit.city}, {hover.exit.name}<br />
          {hover.anonymizer !== 'none' && <>Origin: {flag(hover.origin.country)} {hover.origin.name} ({Math.round(hover.origin.confidence * 100)}% conf.)<br /></>}
          {ANON[hover.anonymizer].label} · {hover.provider}<br />
          {fmt(hover.requests)} requests · {hover.status}<br />
          Right now at exit: {isDay([hover.exit.lon, hover.exit.lat], subsolar()) ? '☀ day' : '☾ night'} · {localTime(hover.exit.lon)}
        </div>
      )}
    </div>
  )
}
