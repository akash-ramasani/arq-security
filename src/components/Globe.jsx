import { useEffect, useRef, useState } from 'react'
import { geoOrthographic, geoPath, geoGraticule10, geoDistance, geoInterpolate } from 'd3-geo'
import { feature, mesh } from 'topojson-client'
import world from 'world-atlas/countries-110m.json'
import { ANON, fmt, flag } from '../format.js'

const land = feature(world, world.objects.countries)
const borders = mesh(world, world.objects.countries, (a, b) => a !== b)
const graticule = geoGraticule10()
const SPEED = 0.06 // degrees per frame-ish (scaled by dt)

// A spinning, draggable orthographic globe on canvas. Dots sit at the exit node;
// anonymized IPs get an animated great-circle arc back to their inferred origin.
export default function Globe({ actors, onPick }) {
  const wrap = useRef(null)
  const canvas = useRef(null)
  const state = useRef({ rot: [72, -12, 0], drag: null, hover: null, paused: false, t: 0 })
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
      og.addColorStop(0, '#16120f')
      og.addColorStop(1, '#070606')
      ctx.fillStyle = og
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fill()

      ctx.beginPath(); path(graticule); ctx.strokeStyle = 'rgba(244,236,230,0.05)'; ctx.lineWidth = 0.6; ctx.stroke()
      ctx.beginPath(); path(land); ctx.fillStyle = '#3b342f'; ctx.fill()
      ctx.beginPath(); path(borders); ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 0.5; ctx.stroke()
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = 'rgba(244,236,230,0.18)'; ctx.lineWidth = 1; ctx.stroke()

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
        ctx.strokeStyle = ANON[a.anonymizer].color
        ctx.globalAlpha = on ? 0.95 : 0.35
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
        ctx.globalAlpha = 1
        ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill()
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
      <p className="globe-hint">Drag to turn · hover to pause · click a dot to investigate</p>
      {hover && (
        <div className="tip" style={{ left: hover.x, top: hover.y }}>
          <b className="mono">{hover.ip}</b> · {hover.label}<br />
          Exit: {flag(hover.exit.country)} {hover.exit.city}, {hover.exit.name}<br />
          {hover.anonymizer !== 'none' && <>Origin: {flag(hover.origin.country)} {hover.origin.name} ({Math.round(hover.origin.confidence * 100)}% conf.)<br /></>}
          {ANON[hover.anonymizer].label} · {hover.provider}<br />
          {fmt(hover.requests)} requests · {hover.status}
        </div>
      )}
    </div>
  )
}
