import { useEffect, useRef, useState } from 'react'

// Live mode: poll /api/live for the events of the last 3 seconds. The server is
// deterministic per second, so `at` is rounded to 3s and every viewer shares one
// cached response. Polling pauses while the tab is hidden.
const STEP = 3

// The globe reads recent events from here every frame (no React re-render needed).
export const pings = []

export function useLive(enabled) {
  const [events, setEvents] = useState([])
  const [count, setCount] = useState(0)
  const [blocked, setBlocked] = useState(0)
  const last = useRef(0)

  useEffect(() => {
    if (!enabled) return
    let stop = false
    const tick = async () => {
      if (document.hidden) return
      const at = Math.floor(Date.now() / 1000 / STEP) * STEP - 1
      if (at <= last.current) return
      last.current = at
      try {
        const r = await fetch(`/api/live?at=${at}`)
        if (!r.ok || stop) return
        const { events: ev } = await r.json()
        const now = performance.now()
        ev.forEach((e, i) => pings.push({ ...e, born: now + i * (STEP * 1000 / Math.max(ev.length, 1)) }))
        while (pings.length > 200) pings.shift()
        setEvents((old) => [...old, ...ev].slice(-200))
        setCount((c) => c + ev.length)
        setBlocked((b) => b + ev.filter((e) => e.decision === 'block').length)
      } catch {}
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [enabled])

  return { events, count, blocked }
}
