import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { MapElement, MapElementType, Store } from '../data/types'
import Icon from '../ui/Icon'
import { boundsOf, type Rect } from './layout'
import { Callout, ElementShape, rectOfPosition, type MapMarks } from './shapes'
import { useViewport } from './useViewport'

export type Tool = 'select' | 'pan' | 'line' | 'zone' | 'area' | 'rack' | 'floor' | 'machine' | 'label' | 'door' | 'auto' | 'exit'
export type PlaceRef = { positionId?: string; elementId?: string }
export const DRAG_TYPE = 'application/x-atopei-unit'

type DesignProps = {
  tool: Tool
  snap: boolean
  selectedIds: string[]
  onSelect: (ids: string[]) => void
  onDraw: (type: MapElementType, rect: Rect) => void
  onChange: (elements: MapElement[]) => void
}
type Props = {
  store: Store
  marks: MapMarks
  /** Al cambiar, la cámara se asegura de que ese sitio se vea. */
  reveal?: string
  /** Al cambiar, se encaja el plano entero. */
  fitSignal?: number
  onPick: (place: PlaceRef) => void
  onDropUnit: (unitId: string, place: PlaceRef) => void
  design?: DesignProps
  /** En móvil, el acceso a editar vive junto al zoom. */
  onEdit?: () => void
  /** Plano fijo, para la portada: se puede tocar, pero no roba el desplazamiento de la página. */
  still?: boolean
}
type Point = { x: number; y: number }
type Action =
  | { kind: 'pan' | 'tap'; start: Point; from: Point; place: PlaceRef | null }
  | { kind: 'pinch'; distance: number; k: number }
  | { kind: 'draw'; start: Point; type: MapElementType }
  | { kind: 'move'; start: Point; ids: Set<string> }
  | { kind: 'resize'; start: Point; id: string }
  | { kind: 'marquee'; start: Point; additive: boolean }

const layers: Record<MapElementType, number> = { zone: 0, line: 1, area: 2, machine: 3, rack: 3, door: 3, label: 4 }
const toolType: Partial<Record<Tool, MapElementType>> = { line: 'line', zone: 'zone', area: 'area', rack: 'rack', floor: 'rack', machine: 'machine', label: 'label', door: 'door', auto: 'area', exit: 'door' }
const defaultSize: Record<MapElementType, [number, number]> = { zone: [420, 300], rack: [190, 230], machine: [210, 120], area: [170, 120], door: [120, 80], label: [140, 30], line: [0, 0] }
const placeOf = (target: EventTarget | null): PlaceRef | null => {
  const node = target instanceof Element ? target.closest<SVGElement>('[data-position],[data-element]') : null
  return node ? { positionId: node.dataset.position, elementId: node.dataset.element } : null
}

export default function MapCanvas({ store, marks, reveal, fitSignal, onPick, onDropUnit, onEdit, still, design }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const content = useMemo(() => boundsOf(store.mapElements), [store.mapElements])
  const viewport = useViewport(wrap, content, still ? 16 : undefined)
  const { view, size } = viewport
  const pointers = useRef(new Map<number, Point>())
  const action = useRef<Action | null>(null)
  const [draft, setDraft] = useState<MapElement[] | null>(null)
  const [ghost, setGhost] = useState<Rect | null>(null)
  const elements = draft ?? store.mapElements

  const screen = (event: { clientX: number; clientY: number }): Point => {
    const box = wrap.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const world = (point: Point): Point => ({ x: (point.x - view.x) / view.k, y: (point.y - view.y) / view.k })
  const snap = (value: number) => design?.snap ? Math.round(value / 10) * 10 : Math.round(value)
  const snapped = (point: Point): Point => ({ x: snap(point.x), y: snap(point.y) })

  useEffect(() => {
    if (!reveal || !size.width) return
    const place = rectOfPosition(store, reveal)
    const element = place?.element ?? store.mapElements.find((item) => item.id === reveal)
    if (!element) return
    viewport.reveal(boundsOf([element])!, place ? Math.min(1.4, 17 / Math.min(place.slot.height, place.slot.width)) : .3, place ? 1.05 : .6)
  }, [reveal, size.width > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (fitSignal) viewport.fit() }, [fitSignal]) // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = viewport.zoomAt
  useEffect(() => {
    const node = wrap.current
    if (!node || still) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const box = node.getBoundingClientRect()
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY
      zoomAt(view.k * Math.exp(-delta * (event.ctrlKey ? .01 : .0014)), event.clientX - box.left, event.clientY - box.top)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [view.k, zoomAt, still])

  const activate = (place: PlaceRef) => {
    // En pantallas pequeñas los huecos vistos de lejos no se pueden acertar: el primer toque acerca la estantería.
    const slot = place.positionId ? rectOfPosition(store, place.positionId) : null
    if (slot && Math.min(slot.slot.height, slot.slot.width) * view.k < 20) {
      viewport.reveal(boundsOf([slot.element])!, Math.min(1.4, 34 / Math.min(slot.slot.height, slot.slot.width)))
      return
    }
    const rack = place.positionId ? undefined : store.mapElements.find((item) => item.id === place.elementId && item.type === 'rack')
    if (rack) { viewport.reveal(boundsOf([rack])!, .7, 1.05); return }
    onPick(place)
  }

  const cancelDrawing = () => { setDraft(null); setGhost(null) }

  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return
    const point = screen(event)
    pointers.current.set(event.pointerId, point)
    wrap.current?.setPointerCapture(event.pointerId)
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      cancelDrawing()
      action.current = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: view.k }
      return
    }
    if (pointers.current.size > 2) return
    const place = placeOf(event.target)
    const start = world(point)
    if (!design || design.tool === 'pan' || event.button === 1) {
      action.current = { kind: 'tap', start: point, from: { x: view.x, y: view.y }, place: design ? null : place }
      return
    }
    const type = toolType[design.tool]
    if (type) {
      action.current = { kind: 'draw', start: snapped(start), type }
      return
    }
    const handle = event.target instanceof SVGElement ? event.target.dataset.handle : undefined
    if (handle) { action.current = { kind: 'resize', start, id: handle }; return }
    if (place?.elementId) {
      const id = place.elementId
      const ids = event.shiftKey
        ? design.selectedIds.includes(id) ? design.selectedIds.filter((item) => item !== id) : [...design.selectedIds, id]
        : design.selectedIds.includes(id) ? design.selectedIds : [id]
      design.onSelect(ids)
      // Una zona arrastra consigo sus estanterías.
      const zones = new Set(store.mapElements.filter((item) => ids.includes(item.id) && item.type === 'zone').map((item) => item.zoneId))
      action.current = { kind: 'move', start, ids: new Set([...ids, ...store.mapElements.filter((item) => item.type === 'rack' && zones.has(item.zoneId)).map((item) => item.id)]) }
      return
    }
    action.current = { kind: 'marquee', start, additive: event.shiftKey }
  }

  const onPointerMove = (event: ReactPointerEvent) => {
    const previous = pointers.current.get(event.pointerId)
    if (!previous) return
    const point = screen(event)
    pointers.current.set(event.pointerId, point)
    const current = action.current
    if (!current) return
    if (current.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()]
      if (!b) return
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const moved = { x: view.x + (point.x - previous.x) / 2, y: view.y + (point.y - previous.y) / 2 }
      const k = Math.min(3, Math.max(.12, current.k * Math.hypot(a.x - b.x, a.y - b.y) / current.distance))
      viewport.set({ k, x: middle.x - (middle.x - moved.x) / view.k * k, y: middle.y - (middle.y - moved.y) / view.k * k })
      return
    }
    if (current.kind === 'tap' || current.kind === 'pan') {
      if (current.kind === 'tap' && Math.hypot(point.x - current.start.x, point.y - current.start.y) < (event.pointerType === 'mouse' ? 4 : 10)) return
      action.current = { ...current, kind: 'pan' }
      viewport.set({ k: view.k, x: current.from.x + point.x - current.start.x, y: current.from.y + point.y - current.start.y })
      return
    }
    const position = world(point)
    if (current.kind === 'draw') {
      const end = snapped(position)
      setGhost(current.type === 'line'
        ? { ...current.start, width: end.x - current.start.x, height: end.y - current.start.y }
        : { x: Math.min(current.start.x, end.x), y: Math.min(current.start.y, end.y), width: Math.abs(end.x - current.start.x), height: Math.abs(end.y - current.start.y) })
    } else if (current.kind === 'marquee') {
      setGhost({ x: Math.min(current.start.x, position.x), y: Math.min(current.start.y, position.y), width: Math.abs(position.x - current.start.x), height: Math.abs(position.y - current.start.y) })
    } else {
      const dx = position.x - current.start.x
      const dy = position.y - current.start.y
      if (!draft && Math.hypot(dx, dy) * view.k < 4) return
      setDraft(store.mapElements.map((element) => {
        if (current.kind === 'move') return current.ids.has(element.id) ? { ...element, x: snap(element.x + dx), y: snap(element.y + dy) } : element
        if (current.kind !== 'resize' || element.id !== current.id) return element
        return element.type === 'line'
          ? { ...element, width: snap(element.width + dx), height: snap(element.height + dy) }
          : { ...element, width: Math.max(40, snap(element.width + dx)), height: Math.max(28, snap(element.height + dy)) }
      }))
    }
  }

  const onPointerUp = (event: ReactPointerEvent) => {
    if (!pointers.current.delete(event.pointerId)) return
    const current = action.current
    if (current?.kind === 'pinch') {
      const rest = [...pointers.current.values()][0]
      action.current = rest ? { kind: 'pan', start: rest, from: { x: view.x, y: view.y }, place: null } : null
      return
    }
    action.current = null
    if (!current || event.type === 'pointercancel') { cancelDrawing(); return }
    if (current.kind === 'tap') { if (current.place) activate(current.place); return }
    if (!design) return
    if (current.kind === 'draw') {
      const [width, height] = defaultSize[current.type]
      const tiny = !ghost || (Math.abs(ghost.width) < 20 && Math.abs(ghost.height) < 20)
      // Un toque sin arrastrar coloca el elemento con su tamaño habitual.
      if (!(tiny && current.type === 'line')) design.onDraw(current.type, tiny ? { ...current.start, width, height } : current.type === 'line' ? ghost! : { ...ghost!, width: Math.max(40, ghost!.width), height: Math.max(28, ghost!.height) })
    } else if (current.kind === 'marquee') {
      const box = ghost
      const inside = box ? store.mapElements.filter((element) => {
        const bounds = boundsOf([element])!
        return bounds.x >= box.x && bounds.y >= box.y && bounds.x + bounds.width <= box.x + box.width && bounds.y + bounds.height <= box.y + box.height
      }).map((element) => element.id) : []
      design.onSelect(current.additive ? [...new Set([...design.selectedIds, ...inside])] : inside)
    } else if (draft) design.onChange(draft)
    cancelDrawing()
  }

  const drag = {
    onDragOver: (event: DragEvent) => { if (event.dataTransfer.types.includes(DRAG_TYPE) && placeOf(event.target)) event.preventDefault() },
    onDrop: (event: DragEvent) => { const place = placeOf(event.target); const id = event.dataTransfer.getData(DRAG_TYPE); if (place && id) { event.preventDefault(); onDropUnit(id, place) } },
  }
  const center = { x: size.width / 2, y: size.height / 2 }
  const press = still ? { onClick: (event: { target: EventTarget }) => { const place = placeOf(event.target); if (place) onPick(place) } } : { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
  return <div ref={wrap} className={`map-canvas ${still ? 'is-still' : ''} ${design ? `is-design tool-${design.tool}` : ''} ${marks.targeting ? 'is-targeting' : ''}`} {...press} {...(design || still ? {} : drag)}>
    <svg width={size.width} height={size.height} role="group" aria-label="Plano del taller">
      {design?.snap && view.k > .4 && <><defs><pattern id="grid" width={50 * view.k} height={50 * view.k} x={view.x} y={view.y} patternUnits="userSpaceOnUse"><path d={`M${50 * view.k} 0H0V${50 * view.k}`} className="grid-line" /></pattern></defs><rect width={size.width} height={size.height} fill="url(#grid)" /></>}
      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        {size.width > 0 && [...elements].sort((a, b) => layers[a.type] - layers[b.type]).map((element) => <ElementShape key={element.id} store={store} element={element} k={view.k} marks={marks} design={Boolean(design)} selected={Boolean(design?.selectedIds.includes(element.id))}
          onActivate={still ? onPick : activate} />)}
        {!design && <Callout store={store} marks={marks} k={view.k} />}
        {ghost && (action.current?.kind === 'draw' && action.current.type === 'line'
          ? <line className="ghost" x1={ghost.x} y1={ghost.y} x2={ghost.x + ghost.width} y2={ghost.y + ghost.height} />
          : <rect className="ghost" {...ghost} />)}
      </g>
    </svg>
    {!still && <div className="map-controls" onPointerDown={(event) => event.stopPropagation()}>
      {onEdit && <button className="mobile-edit" onClick={onEdit} aria-label="Editar plano"><Icon name="edit" /></button>}
      <button onClick={() => zoomAt(view.k * 1.3, center.x, center.y)} aria-label="Acercar"><Icon name="plus" /></button>
      <button onClick={() => zoomAt(view.k / 1.3, center.x, center.y)} aria-label="Alejar"><Icon name="minus" /></button>
      <button onClick={viewport.fit} aria-label="Ver todo el plano" title="Ver todo el plano"><Icon name="fit" /></button>
    </div>}
  </div>
}
