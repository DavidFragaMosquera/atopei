import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Photo } from './photo'
import type { Point, SheetSpan } from './stackCounter'

type Props = { photo: Photo; top?: Point; bottom?: Point; sheets: SheetSpan[]; /** Cuántas habrá cuando termine de marcarlas. */ total: number; onTap: (point: Point) => void; onDrag: (which: End, point: Point) => void; onDrop: (which: End, point: Point) => void }
export type End = 'top' | 'bottom'
type View = { x: number; y: number; k: number }
/** El tirador queda a un lado para que el dedo no tape el borde. */
const HANDLE = 38
const between = (min: number, value: number, max: number) => Math.min(max, Math.max(min, value))

/** Foto con zoom y las chapas marcadas encima. Los toques salen de 0 a 1. */
export function PhotoView({ photo, top, bottom, sheets, total, onTap, onDrag, onDrop }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const pointers = useRef(new Map<number, Point>())
  const [hover, setHover] = useState<Point>()
  const held = useRef<{ which: End; dx: number; dy: number; last?: Point } | null>(null)
  const start = useRef<{ point: Point; view: View; moved: boolean } | null>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    const observer = new ResizeObserver(() => setSize({ width: node.clientWidth, height: node.clientHeight }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const fit = Math.min(size.width / photo.width, size.height / photo.height) || 0
  const width = photo.width * fit * view.k
  const height = photo.height * fit * view.k
  const left = (size.width - width) / 2 + view.x
  const upper = (size.height - height) / 2 + view.y

  const at = (point: Point) => ({ x: left + point.x * width, y: upper + point.y * height })
  const a = top && at(top)
  const b = bottom && at(bottom)

  const limit = (next: View): View => {
    const k = between(1, next.k, 14)
    const spareX = Math.max(0, (photo.width * fit * k - size.width) / 2 + 60)
    const spareY = Math.max(0, (photo.height * fit * k - size.height) / 2 + 60)
    return k === 1 ? { x: 0, y: 0, k } : { k, x: between(-spareX, next.x, spareX), y: between(-spareY, next.y, spareY) }
  }
  const zoom = (from: View, k: number, at: Point) => {
    const next = between(1, k, 14)
    const cx = at.x - size.width / 2
    const cy = at.y - size.height / 2
    return limit({ k: next, x: cx - (cx - from.x) / from.k * next, y: cy - (cy - from.y) / from.k * next })
  }
  const local = (event: { clientX: number; clientY: number }): Point => { const box = ref.current!.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top } }
  const zoomRef = useRef<(event: WheelEvent) => void>(() => {})
  zoomRef.current = (event) => { event.preventDefault(); setView(zoom(view, view.k * Math.exp(-event.deltaY * .0016), local(event))) }
  useLayoutEffect(() => {
    const node = ref.current!
    const onWheel = (event: WheelEvent) => zoomRef.current(event)
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [])

  const down = (event: PointerEvent) => {
    if ((event.target as Element).closest('button')) return
    const point = local(event)
    pointers.current.set(event.pointerId, point)
    ref.current!.setPointerCapture(event.pointerId)
    start.current = { point, view, moved: pointers.current.size > 1 }
    // Los extremos se agarran directamente en la foto, con margen para el dedo.
    const reach = event.pointerType === 'mouse' ? 16 : 30
    const near = a && b && pointers.current.size === 1 ? ([['top', a], ['bottom', b]] as Array<[End, Point]>).find(([, end]) => Math.min(Math.hypot(end.x - point.x, end.y - point.y), Math.hypot(end.x - HANDLE - point.x, end.y - point.y)) < reach) : undefined
    held.current = near ? { which: near[0], dx: near[1].x - point.x, dy: near[1].y - point.y } : null
  }
  const move = (event: PointerEvent) => {
    const previous = pointers.current.get(event.pointerId)
    if (event.pointerType === 'mouse') setHover(local(event))
    if (!previous || !start.current) return
    const point = local(event)
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, point)
    if (held.current && !other) {
      if (!held.current.last && Math.hypot(point.x - start.current.point.x, point.y - start.current.point.y) < 3) return
      const next = { x: between(0, (point.x + held.current.dx - left) / width, 1), y: between(0, (point.y + held.current.dy - upper) / height, 1) }
      held.current.last = next
      onDrag(held.current.which, next)
      return
    }
    if (other) {
      const ratio = Math.hypot(point.x - other.x, point.y - other.y) / Math.max(1, Math.hypot(previous.x - other.x, previous.y - other.y))
      setView((now) => zoom({ ...now, x: now.x + (point.x - previous.x) / 2, y: now.y + (point.y - previous.y) / 2 }, now.k * ratio, { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 }))
      return
    }
    const origin = start.current
    if (!origin.moved && Math.hypot(point.x - origin.point.x, point.y - origin.point.y) < (event.pointerType === 'mouse' ? 4 : 10)) return
    origin.moved = true
    setView((now) => limit({ ...now, x: now.x + point.x - previous.x, y: now.y + point.y - previous.y }))
  }
  const up = (event: PointerEvent) => {
    if (!pointers.current.delete(event.pointerId)) return
    const origin = start.current
    if (pointers.current.size) return
    start.current = null
    const grabbed = held.current
    held.current = null
    if (grabbed?.last) { onDrop(grabbed.which, grabbed.last); return }
    if (!origin || origin.moved || event.type === 'pointercancel') return
    const point = { x: (origin.point.x - left) / width, y: (origin.point.y - upper) / height }
    if (point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1) onTap(point)
  }
  const long = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0
  const pitch = long / Math.max(1, total)
  const every = [1, 5, 10, 20, 50].find((step) => step * pitch >= 17) ?? 100
  return <div ref={ref} className="photo-view" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setHover(undefined)}>
    <img src={photo.url} alt="Pila de chapas" draggable={false} style={{ left, top: upper, width, height }} />
    <svg width={size.width} height={size.height} aria-hidden="true">
      {a && b && sheets.map(({ from, to }, index) => {
        const middle = (from + to) / 2
        const x = a.x + (b.x - a.x) * middle
        const y = a.y + (b.y - a.y) * middle
        const number = index + 1
        return <g key={index}>
          <line x1={x - 9} x2={x + 9} y1={y} y2={y} strokeWidth={between(1.2, (to - from) * long * .5, 12)} className={index % 2 ? 'mark-odd' : 'mark-even'} />
          {((number % every === 0 && (total - number) * pitch >= 17) || number === total) && <text x={x + 14} y={y + 5}>{number}</text>}
        </g>
      })}
      {a && !b && hover && <line className="rubber" x1={a.x} y1={a.y} x2={hover.x} y2={hover.y} />}
      {[a, b].map((point, index) => point && <g key={index} className="cross"><path d={`M${point.x - 30} ${point.y}h60`} /><circle cx={point.x - HANDLE} cy={point.y} r={7} /></g>)}
    </svg>
    {view.k === 1 && <p className="zoom-hint"><span className="touch-only">Pellizca para ampliar</span><span className="mouse-only">Usa la rueda o el botón + para ampliar</span></p>}
    <div className="map-controls"><button type="button" aria-label="Acercar" onClick={() => setView(zoom(view, view.k * 1.6, { x: size.width / 2, y: size.height / 2 }))}>+</button><button type="button" aria-label="Alejar" onClick={() => setView(zoom(view, view.k / 1.6, { x: size.width / 2, y: size.height / 2 }))}>−</button></div>
  </div>
}

/** Lupa: se arrastra la foto por debajo de la línea para afinar el borde. También con las flechas. */
export function Loupe({ photo, point, zoomHeight, label, onMove, onRelease }: { photo: Photo; point: Point; zoomHeight: number; label: string; onMove: (point: Point) => void; onRelease: (point: Point) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; point: Point; last?: Point } | null>(null)
  const [box, setBox] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => { const node = ref.current!; const observer = new ResizeObserver(() => setBox({ width: node.clientWidth, height: node.clientHeight })); observer.observe(node); return () => observer.disconnect() }, [])
  const height = box.height / zoomHeight
  const width = height * photo.width / photo.height
  const key = (event: KeyboardEvent) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    onRelease({ ...point, y: between(0, point.y + step * zoomHeight / 60, 1) })
  }
  return <div ref={ref} className="loupe" role="slider" tabIndex={0} aria-label={`Afinar ${label.toLowerCase()}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(point.y * 100)} onKeyDown={key}
    onPointerDown={(event) => { ref.current!.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, point } }}
    onPointerMove={(event) => {
      const from = drag.current
      if (!from || (!from.last && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 3)) return
      from.last = { x: between(0, from.point.x - (event.clientX - from.x) / width, 1), y: between(0, from.point.y - (event.clientY - from.y) / height, 1) }
      onMove(from.last)
    }}
    onPointerUp={() => { const last = drag.current?.last; drag.current = null; if (last) onRelease(last) }} onPointerCancel={() => { const last = drag.current?.last; drag.current = null; if (last) onRelease(last) }}>
    {height > 0 && <img src={photo.url} alt="" draggable={false} style={{ width, height, left: box.width / 2 - point.x * width, top: box.height / 2 - point.y * height }} />}
    <i /><span>{label}</span>
  </div>
}
