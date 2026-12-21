import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// "?" help tips. Open on hover, keyboard focus or tap; close on Escape, blur or tapping elsewhere.
// The bubble renders in a portal on <body> with fixed positioning, so tables, canvases and
// overflow containers can never clip it.
const GAP = 8
const MARGIN = 8

export function Help({ text, align = 'center', label = 'What is this?' }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const id = useId()
  const btnRef = useRef(null)
  const tipRef = useRef(null)

  const place = useCallback(() => {
    const b = btnRef.current?.getBoundingClientRect()
    const t = tipRef.current?.getBoundingClientRect()
    if (!b || !t) return
    const vw = document.documentElement.clientWidth
    const want = align === 'start' ? b.left - 4 : align === 'end' ? b.right - t.width + 4 : b.left + b.width / 2 - t.width / 2
    const left = Math.min(Math.max(want, MARGIN), vw - t.width - MARGIN)
    const above = b.top - GAP - t.height
    setPos({ left, top: above >= MARGIN ? above : b.bottom + GAP })
  }, [align])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    const onDown = (e) => {
      if (!btnRef.current?.contains(e.target) && !tipRef.current?.contains(e.target)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  const close = () => {
    setOpen(false)
    setPos(null)
  }

  return (
    <span className="help" onMouseEnter={() => setOpen(true)} onMouseLeave={close}>
      <button
        ref={btnRef}
        type="button"
        className="help-btn"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={close}
      >
        ?
      </button>
      {open &&
        createPortal(
          <span
            ref={tipRef}
            id={id}
            role="tooltip"
            className="help-tip"
            style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden' }}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  )
}

/** Dismissible "how this page works" strip; remembers dismissal in localStorage. */
export function Guide({ id, title, steps }) {
  const key = `wt.guide.${id}`
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    let dismissed = false
    try {
      dismissed = localStorage.getItem(key) === '1'
    } catch {}
    setHidden(dismissed)
  }, [key])

  const set = (v) => {
    try {
      v ? localStorage.setItem(key, '1') : localStorage.removeItem(key)
    } catch {}
    setHidden(v)
  }

  if (hidden) {
    return (
      <button type="button" className="guide-open" onClick={() => set(false)}>
        How does this page work?
      </button>
    )
  }
  return (
    <section className="guide" aria-label={title}>
      <div className="guide-head">
        <p>{title}</p>
        <button type="button" onClick={() => set(true)}>Hide guide</button>
      </div>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title}>
            <span className="guide-n">{i + 1}</span>
            <div>
              <b>{s.title}</b>
              <p>{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
