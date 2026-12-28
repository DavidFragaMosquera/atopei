import type { KeyboardEvent } from 'react'
import { APP_NAME } from '../brand'
import { familyOf, findMaterial, formatNumber, isAvailable, pileAt, positionCode, sheets, unitMaterialName } from '../data/labels'
import type { MapElement, Position, StockUnit, Store } from '../data/types'
import type { Rect } from './layout'

/** Lo que el plano debe destacar en cada momento. */
export type MapMarks = {
  /** Con una búsqueda activa, los sitios que coinciden. Lo demás se atenúa. */
  found?: Set<string>
  selected?: string
  /** El sitio donde el plano dice «Atopei!» un momento, tras buscar. */
  hail?: { id: string; key: string }
  /** Al mover o registrar: los sitios se pueden pulsar como destino. */
  targeting?: 'any' | 'position'
  origin?: string
  target?: string
}

export const rotate = (element: MapElement) => element.rotation ? `rotate(${element.rotation} ${element.x + element.width / 2} ${element.y + element.height / 2})` : undefined
const HEADER = 32
const PAD = 8
/** Por debajo de esta altura en píxeles, la estantería se resume en una etiqueta. */
const COMPACT = 15
/** Pila de 250 mm = hueco lleno. Es una altura orientativa. */
const FULL_PILE = 250

export function slotRect(element: MapElement, index: number, count: number): Rect {
  const gap = 4
  const width = element.width - PAD * 2
  const height = element.height - HEADER - PAD
  if (element.orientation === 'vertical') {
    const h = (height - gap * (count - 1)) / count
    return { x: element.x + PAD, y: element.y + HEADER + index * (h + gap), width, height: Math.max(4, h) }
  }
  const w = (width - gap * (count - 1)) / count
  return { x: element.x + PAD + index * (w + gap), y: element.y + HEADER, width: Math.max(4, w), height: Math.max(4, height) }
}

export const positionsOf = (store: Store, rackId?: string) => store.positions.filter((item) => item.rackId === rackId).sort((a, b) => a.number - b.number)

export function rectOfPosition(store: Store, positionId: string): { slot: Rect; element: MapElement } | null {
  const position = store.positions.find((item) => item.id === positionId)
  const element = store.mapElements.find((item) => item.rackId && item.rackId === position?.rackId)
  if (!position || !element) return null
  const all = positionsOf(store, position.rackId)
  return { element, slot: slotRect(element, all.findIndex((item) => item.id === positionId), all.length) }
}

const clamp = (min: number, value: number, max: number) => Math.min(max, Math.max(min, value))
/** Recorta un texto al ancho disponible con la letra estrecha del plano. */
const cut = (text: string, width: number, px: number) => {
  const max = Math.floor(width / (px * .44))
  return text.length <= max ? text : max < 4 ? '' : `${text.slice(0, max - 1).trimEnd()}…`
}

type SlotProps = { store: Store; element: MapElement; position: Position; rect: Rect; k: number; marks: MapMarks; interactive: boolean; onActivate: (positionId: string) => void }

function Slot({ store, element, position, rect, k, marks, interactive, onActivate }: SlotProps) {
  const pile = pileAt(store, position.id)
  const quantity = pile.reduce((sum, unit) => sum + unit.quantity, 0)
  const code = positionCode(store, position.id)
  const sw = rect.width * k
  const sh = rect.height * k
  const row = rect.width >= rect.height
  const custom = position.description !== `Posición ${position.number}` ? position.description : ''
  const found = marks.found?.has(position.id)
  const state = [
    'slot', pile.length ? 'has-stock' : 'is-empty',
    marks.found && !found ? 'is-dimmed' : '', found ? 'is-found' : '',
    marks.selected === position.id ? 'is-selected' : '',
    marks.targeting && marks.origin !== position.id ? 'is-target' : '',
    marks.origin === position.id ? 'is-origin' : '', marks.target === position.id ? 'is-chosen' : '',
    position.active ? '' : 'is-inactive',
  ].join(' ')

  const f = 1 / k
  let y = rect.y + rect.height
  const bands = [...pile].reverse().map((unit) => {
    const thickness = findMaterial(store, unit)?.thickness ?? 1
    const share = clamp(.1, unit.quantity * thickness / FULL_PILE, 1)
    return { unit, family: familyOf(findMaterial(store, unit)), share }
  })
  const scale = Math.max(1, bands.reduce((sum, band) => sum + band.share, 0))
  const top = pile[0]
  const material = top && findMaterial(store, top)
  const number = String(position.number).padStart(2, '0')
  const extra = pile.length > 1 ? ` +${pile.length - 1}` : ''
  const px = clamp(14, Math.min(sh * .46, sw / 11), 21)
  const readable = HEADER * k >= COMPACT
  const texts: JSX.Element[] = []
  const text = (key: string, value: string, x: number, ty: number, size: number, className = '', anchor: 'start' | 'middle' | 'end' = 'start') => {
    if (value) texts.push(<text key={key} x={x} y={ty} fontSize={size * f} textAnchor={anchor} className={`slot-text ${className}`}>{value}</text>)
  }
  if (readable && row && sh >= 17) {
    const base = rect.y + rect.height / 2 + px * .34 * f
    if (sw >= 34) text('n', number, rect.x + 10 * f, base, px, 'slot-number')
    const right = rect.x + rect.width - 7 * f
    if (quantity && sw >= 70) text('q', formatNumber(quantity), right, base, px + 1, 'slot-quantity', 'end')
    const left = 10 + px * 1.3
    const space = sw - left - (quantity ? 14 + px * .55 * String(quantity).length : 6)
    const name = custom || material?.name || ''
    // El espesor nunca se recorta: es lo que distingue una chapa de otra.
    const tail = `${material && !custom ? ` ${formatNumber(material.thickness)}` : ''}${extra}`
    text('m', name ? `${cut(name, space - tail.length * px * .44, px)}${tail}` : '', rect.x + left * f, base, px, custom && !top ? 'slot-number' : '')
  } else if (readable && !row && sw >= 20 && sh >= 40) {
    const center = rect.x + rect.width / 2
    text('n', number, center, rect.y + 17 * f, 14, 'slot-number', 'middle')
    if (quantity) text('q', formatNumber(quantity), center, rect.y + rect.height - 8 * f, clamp(14, sw * .4, 20), 'slot-quantity', 'middle')
    if (sw >= 38 && sh >= 100) {
      text('m', cut(custom || material?.name || '', sw - 2, 14), center, rect.y + 36 * f, 14, '', 'middle')
      if (material) text('t', `${formatNumber(material.thickness)} mm`, center, rect.y + 52 * f, 14, '', 'middle')
    }
  }
  const description = `${code}. ${custom ? `${custom}. ` : ''}${pile.length ? pile.map((unit) => `${unitMaterialName(store, unit)}, ${sheets(unit.quantity)}`).join('. ') : 'Vacío'}`
  return <g className={state} data-position={position.id} data-element={element.id}
    {...(interactive ? { role: 'button', tabIndex: 0, 'aria-label': description, onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onActivate(position.id) } } } : {})}>
    <title>{description}</title>
    <rect {...rect} className="slot-base" />
    {bands.map((band) => {
      const height = band.share / scale * rect.height
      y -= height
      return <g key={band.unit.id} className={`pile fam-${band.family}`}><rect x={rect.x} y={y} width={rect.width} height={height} /><line x1={rect.x} x2={rect.x + rect.width} y1={y} y2={y} /><rect className="pile-edge" x={rect.x} y={y} width={5 * f} height={height} /></g>
    })}
    <rect {...rect} className="slot-edge" />
    {texts}
  </g>
}

type ElementProps = { store: Store; element: MapElement; k: number; marks: MapMarks; design: boolean; selected: boolean; onActivate: (place: { positionId?: string; elementId?: string }) => void }

export const unitsAtElement = (store: Store, element: MapElement): StockUnit[] => {
  const machine = store.machines.find((item) => item.id === element.machineId)
  if (machine) return store.stock.filter((unit) => isAvailable(unit) && unit.locationType === 'machine' && unit.destinationName === machine.name)
  if (element.role === 'auto') return store.stock.filter((unit) => isAvailable(unit) && unit.locationType === 'auto')
  if (element.role === 'exit') return store.stock.filter((unit) => unit.status === 'out' && unit.quantity > 0)
  return []
}

export function ElementShape({ store, element, k, marks, design, selected, onActivate }: ElementProps) {
  const { x, y, width, height } = element
  const f = 1 / k
  const sw = width * k
  const handle = design && selected ? <><rect x={x} y={y} width={width} height={height} className="select-frame" /><circle cx={x + width} cy={y + height} r={9 * f} className="resize-handle" data-handle={element.id} data-element={element.id} /></> : null
  const common = { transform: rotate(element), 'data-element': element.id }

  if (element.type === 'zone') {
    const zone = store.zones.find((item) => item.id === element.zoneId)
    const px = clamp(14, 30 * k, 38)
    const space = sw - px * .52 * (zone?.code.length ?? 1) - 36
    return <g {...common} className="zone">
      <rect x={x} y={y} width={width} height={height} className="zone-floor" />
      <text x={x + 18} y={y + 25 + px * .35 * f} fontSize={px * f} className="zone-code">{zone?.code}</text>
      {k > .5 && sw > 200 && <text x={x + 18 + (px * .52 * (zone?.code.length ?? 1) + px * .34) * f} y={y + 25 + px * .35 * f} fontSize={clamp(14, 18 * k, 22) * f} className="zone-name">{cut(element.title, space, clamp(14, 18 * k, 22))}</text>}
      {handle}
    </g>
  }

  if (element.type === 'rack') {
    const rack = store.racks.find((item) => item.id === element.rackId)
    const zone = store.zones.find((item) => item.id === rack?.zoneId)
    const all = positionsOf(store, rack?.id)
    const code = `${zone?.code ?? '?'}-${rack?.number ?? '?'}`
    const px = clamp(14, HEADER * k * .58, 22)
    const compact = HEADER * k < COMPACT
    const dimmed = marks.found && !all.some((item) => marks.found!.has(item.id))
    return <g {...common} className={`rack ${element.storageMode === 'floor' ? 'is-floor' : ''}`}>
      <rect x={x} y={y} width={width} height={height} className="rack-body" />
      {!compact && <text x={x + PAD} y={y + HEADER / 2 + px * .35 * f} fontSize={px * f} className="rack-code">{code}<tspan className="rack-name" dx={7 * f} fontSize={clamp(14, px * .8, 17) * f}>{cut(element.title, sw - code.length * px * .52 - 26, clamp(14, px * .8, 17))}</tspan></text>}
      {all.map((position, index) => <Slot key={position.id} store={store} element={element} position={position} rect={slotRect(element, index, all.length)} k={k} marks={marks} interactive={!design} onActivate={(positionId) => onActivate({ positionId })} />)}
      {compact && sw >= 34 && <g className={`rack-tag ${dimmed ? 'is-dimmed' : ''}`} pointerEvents="none"><rect x={x + width / 2 - 20 * f} y={y + height / 2 - 11 * f} width={40 * f} height={22 * f} /><text x={x + width / 2} y={y + height / 2 + 5.5 * f} fontSize={16 * f} textAnchor="middle">{code}</text></g>}
      {handle}
    </g>
  }

  if (element.type === 'line') return <g {...common} className={`floor-line ${selected ? 'is-selected' : ''}`}>
    <line x1={x} y1={y} x2={x + width} y2={y + height} className="line-hit" /><line x1={x} y1={y} x2={x + width} y2={y + height} className="line-paint" />
    {design && selected && <circle cx={x + width} cy={y + height} r={9 * f} className="resize-handle" data-handle={element.id} data-element={element.id} />}
  </g>

  if (element.type === 'label') {
    const px = clamp(13, 19 * k, 26)
    if (!design && k < .5) return null
    return <g {...common} className="floor-label"><rect x={x} y={y} width={width} height={height} fill="transparent" /><text x={x} y={y + height / 2 + px * .35 * f} fontSize={px * f}>{element.title}</text>{handle}</g>
  }

  // Máquinas, almacén automatizado, salida y áreas comparten dibujo: un bloque con nombre y lo que contiene.
  const units = unitsAtElement(store, element)
  const isPlace = Boolean(element.machineId || element.role)
  const quantity = units.reduce((sum, unit) => sum + unit.quantity, 0)
  const found = marks.found?.has(element.id)
  const px = clamp(14, 21 * k, 26)
  const small = clamp(14, 17 * k, 20)
  const lines = units.length && element.role !== 'exit' && height * k > px + small + 34
  const kind = element.machineId ? 'machine' : element.role === 'auto' ? 'auto' : element.role === 'exit' ? 'exit' : element.type === 'door' ? 'door' : 'area'
  const state = [
    'block', `block-${kind}`, marks.found && !found ? 'is-dimmed' : '', found ? 'is-found' : '', marks.selected === element.id ? 'is-selected' : '',
    marks.targeting === 'any' && isPlace && marks.origin !== element.id ? 'is-target' : '', marks.origin === element.id ? 'is-origin' : '', marks.target === element.id ? 'is-chosen' : '',
  ].join(' ')
  const short = cut(element.title, sw - 14, px)
  // Si no cabe, se queda la parte que la distingue: «Láser grande 2» pasa a «2».
  const numbered = short === element.title ? undefined : element.title.split(' ').find((word) => /\d/.test(word))
  const words = element.title.split(' ')
  const wraps = short !== element.title && !numbered && words.length > 1 && height * k > px * 2.4 + (lines ? small + 30 : 0)
  const parts = wraps ? [words[0], words.slice(1).join(' ')].map((part) => cut(part, sw - 14, px)) : [numbered ?? short]
  // Si ni así cabe entero (móvil), mejor la primera palabra que dos trozos cortados.
  const names = wraps && parts.some((part) => !part || part.endsWith('…')) ? [cut(words[0], sw - 8, px)] : parts
  const nameY = y + (lines ? 10 * f + px * .8 * f : height / 2 + (px * .35 - (names.length - 1) * px * .55) * f)
  const description = `${element.title}${quantity ? `, ${sheets(quantity)}` : ''}`
  return <g {...common} className={state} {...(!design && isPlace ? { role: 'button', tabIndex: 0, 'aria-label': description, onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onActivate({ elementId: element.id }) } } } : {})}>
    <title>{description}</title>
    <rect x={x} y={y} width={width} height={height} className="block-body" />
    <text x={x + 12 * f} y={nameY} fontSize={px * f} className="block-name">{names.map((name, index) => <tspan key={index} x={x + 12 * f} dy={index ? px * 1.1 * f : 0}>{name}</tspan>)}</text>
    {lines && units.slice(0, 1).map((unit) => <text key={unit.id} x={x + 12 * f} y={y + height - 12 * f} fontSize={small * f} className="block-stock">{cut(`${unitMaterialName(store, unit)}${units.length > 1 ? ` +${units.length - 1}` : ''}`, sw - 34 - small * .6 * String(quantity).length, small)}</text>)}
    {lines && <text x={x + width - 12 * f} y={y + height - 12 * f} fontSize={(small + 3) * f} textAnchor="end" className="block-quantity">{quantity}</text>}
    {handle}
  </g>
}

/** Placa sobre el sitio elegido, para verlo de lejos. Tras una búsqueda, anuncia el primer resultado y se va. */
export function Callout({ store, marks, k }: { store: Store; marks: MapMarks; k: number }) {
  const picked = marks.target ?? marks.selected
  const hail = picked ? undefined : marks.hail
  const id = picked ?? hail?.id
  const place = id ? rectOfPosition(store, id) : null
  const element = place?.element ?? (hail ? store.mapElements.find((item) => item.id === id) : undefined)
  if (!id || !element) return null
  const spot = place?.slot ?? element
  const f = 1 / k
  const label = hail ? APP_NAME : positionCode(store, id)
  const width = (label.length * 10.5 + 20) * f
  const cx = spot.x + spot.width / 2
  const y = spot.y - 36 * f
  return <g className={`callout ${marks.target ? 'is-go' : ''}`} transform={rotate(element)} pointerEvents="none" aria-hidden={hail ? true : undefined}>
    <g key={hail?.key} className={hail ? 'hail' : undefined}>
      <path d={`M${cx - width / 2} ${y}h${width}v${28 * f}h${-(width / 2 - 7 * f)}l${-7 * f} ${7 * f}l${-7 * f} ${-7 * f}h${-(width / 2 - 7 * f)}Z`} />
      <text x={cx} y={y + 21 * f} fontSize={21 * f} textAnchor="middle">{label}</text>
    </g>
  </g>
}
