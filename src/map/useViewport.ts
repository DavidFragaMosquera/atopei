import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Rect } from './layout'

export type View = { x: number; y: number; k: number }
const limit = (k: number) => Math.min(3, Math.max(.12, k))

/** Cámara del plano: posición y zoom en píxeles de pantalla. */
/** Franja inferior reservada a los botones de zoom. */
const FOOT = 74
export function useViewport(ref: RefObject<HTMLElement>, content: Rect | null, foot = FOOT) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const fitted = useRef(true)
  const frame = useRef(0)
  const current = useRef(view)
  current.current = view

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const update = () => setSize({ width: node.clientWidth, height: node.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])

  const fitView = useCallback((rect: Rect, padding = 16): View => {
    const height = size.height - foot
    const k = limit(Math.min((size.width - padding * 2) / Math.max(1, rect.width), (height - padding) / Math.max(1, rect.height), 1.6))
    return { k, x: size.width / 2 - (rect.x + rect.width / 2) * k, y: (height + padding) / 2 - (rect.y + rect.height / 2) * k }
  }, [size.width, size.height, foot])

  const animate = useCallback((target: View) => {
    cancelAnimationFrame(frame.current)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setView(target); return }
    const from = current.current
    const start = performance.now()
    const tick = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / 260))
      const e = 1 - (1 - t) ** 3
      setView({ x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, k: from.k + (target.k - from.k) * e })
      if (t < 1) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [])

  // Mientras nadie mueva la cámara, el plano entero sigue encajado al cambiar el tamaño.
  // Con el plano en blanco, un lienzo de al menos 900 unidades de ancho para tener sitio donde dibujar.
  useLayoutEffect(() => { if (fitted.current && !content && size.width) setView({ x: 0, y: 0, k: Math.min(1, size.width / 900) }) }, [size.width, size.height]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (fitted.current && content && size.width) { cancelAnimationFrame(frame.current); setView(fitView(content)) } }, [size.width, size.height]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const fit = useCallback(() => { if (content && size.width) { fitted.current = true; animate(fitView(content)) } }, [content, size.width, fitView, animate])
  const set = useCallback((next: View) => { cancelAnimationFrame(frame.current); fitted.current = false; setView({ ...next, k: limit(next.k) }) }, [])
  const zoomAt = useCallback((k: number, x: number, y: number) => {
    const from = current.current
    const next = limit(k)
    set({ k: next, x: x - (x - from.x) / from.k * next, y: y - (y - from.y) / from.k * next })
  }, [set])
  /** Lleva la cámara a un sitio solo si no se ve o es demasiado pequeño para leerlo. */
  const reveal = useCallback((rect: Rect, minScale: number, targetScale = minScale) => {
    const { x, y, k } = current.current
    const left = rect.x * k + x
    const top = rect.y * k + y
    const visible = left >= 8 && top >= 8 && left + rect.width * k <= size.width - 8 && top + rect.height * k <= size.height - 8
    if (visible && k >= minScale) return
    fitted.current = false
    const next = limit(Math.min(k >= minScale ? k : targetScale, Math.max(.3, (size.width - 24) / rect.width)))
    animate({ k: next, x: size.width / 2 - (rect.x + rect.width / 2) * next, y: size.height / 2 - (rect.y + rect.height / 2) * next })
  }, [size.width, size.height, animate])

  return { view, size, set, fit, zoomAt, reveal }
}
