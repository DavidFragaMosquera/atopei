/** Operaciones sobre el plano. Puras, igual que las de stock: devuelven el nuevo estado o un error. */
import { freshId } from '../data/stock'
import { isAvailable } from '../data/labels'
import type { ElementRole, MapElement, MapElementType, Position, Store, Zone } from '../data/types'

export type Rect = { x: number; y: number; width: number; height: number }
export type LayoutResult = { ok: true; store: Store; ids?: string[] } | { ok: false; error: string }
const fail = (error: string): LayoutResult => ({ ok: false, error })

export const layoutKeys = ['mapElements', 'zones', 'racks', 'positions', 'machines'] as const
export type Layout = Pick<Store, (typeof layoutKeys)[number]>
export const layoutOf = ({ mapElements, zones, racks, positions, machines }: Store): Layout => ({ mapElements, zones, racks, positions, machines })

const stockAt = (store: Store, positionIds: Set<string>) => store.stock.some((unit) => isAvailable(unit) && unit.positionId && positionIds.has(unit.positionId))
const stockIn = (store: Store, machine: string) => store.stock.some((unit) => isAvailable(unit) && unit.locationType === 'machine' && unit.destinationName === machine)

const nextZoneCode = (zones: Zone[]) => {
  const used = new Set(zones.map((zone) => zone.code))
  for (let i = 65; i <= 90; i += 1) if (!used.has(String.fromCharCode(i))) return String.fromCharCode(i)
  for (let i = 1; ; i += 1) if (!used.has(`Z${i}`)) return `Z${i}`
}
const nextRackNumber = (store: Pick<Store, 'racks'>, zoneId: string) => Math.max(0, ...store.racks.filter((rack) => rack.zoneId === zoneId).map((rack) => rack.number)) + 1
const uniqueName = (name: string, used: string[]) => {
  let candidate = name
  for (let i = 2; used.includes(candidate); i += 1) candidate = `${name} ${i}`
  return candidate
}
const makePositions = (rackId: string, from: number, to: number): Position[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({ id: `${rackId}-${from + i}`, rackId, number: from + i, description: `Posición ${from + i}`, active: true }))

/** Extremos reales de un elemento, contando su rotación. */
export function boundsOf(elements: MapElement[]): Rect | null {
  if (!elements.length) return null
  const points = elements.flatMap((element) => {
    const cx = element.x + element.width / 2
    const cy = element.y + element.height / 2
    const angle = (element.rotation ?? 0) * Math.PI / 180
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const dx = sx * element.width / 2
      const dy = sy * element.height / 2
      return [cx + dx * Math.cos(angle) - dy * Math.sin(angle), cy + dx * Math.sin(angle) + dy * Math.cos(angle)]
    })
  })
  const xs = points.map((point) => point[0])
  const ys = points.map((point) => point[1])
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

export function addElement(store: Store, type: MapElementType, rect: Rect, storageMode: MapElement['storageMode'] = 'rack', role?: ElementRole): LayoutResult {
  const element: MapElement = { id: freshId(`map-${type}`), type, ...rect, title: '' }
  let next = store
  if (type === 'zone') {
    const code = nextZoneCode(store.zones)
    element.zoneId = freshId('zone')
    element.title = `Zona ${code}`
    next = { ...store, zones: [...store.zones, { id: element.zoneId, code, description: element.title, active: true }] }
  } else if (type === 'rack') {
    const x = rect.x + rect.width / 2
    const y = rect.y + rect.height / 2
    const zone = store.mapElements.find((item) => item.type === 'zone' && x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height)
    const zoneId = zone?.zoneId
    if (!zoneId) return fail('Dibuja la estantería dentro de una zona: su letra forma parte del código.')
    const number = nextRackNumber(store, zoneId)
    const rackId = freshId('rack')
    element.title = storageMode === 'floor' ? 'Suelo' : 'Estantería'
    Object.assign(element, { zoneId, rackId, storageMode, orientation: rect.width > rect.height * 1.6 ? 'horizontal' : 'vertical' })
    next = { ...store, racks: [...store.racks, { id: rackId, zoneId, number, description: element.title, active: true }], positions: [...store.positions, ...makePositions(rackId, 1, storageMode === 'floor' ? 3 : 5)] }
  } else if (type === 'machine') {
    element.machineId = freshId('machine')
    element.title = uniqueName(`Máquina ${store.machines.length + 1}`, store.machines.map((item) => item.name))
    next = { ...store, machines: [...store.machines, { id: element.machineId, name: element.title, description: '', active: true }] }
  } else if (role) {
    if (store.mapElements.some((item) => item.role === role)) return fail(role === 'auto' ? 'El almacén automatizado ya está en el plano.' : 'La salida ya está en el plano.')
    element.title = role === 'auto' ? 'Almacén automatizado' : 'Salida'
    element.role = role
  } else element.title = { area: 'Área de trabajo', door: 'Acceso', line: 'Línea', label: 'Texto' }[type]
  return { ok: true, ids: [element.id], store: { ...next, mapElements: [...next.mapElements, element] } }
}

export function removeElements(store: Store, ids: string[]): LayoutResult {
  const removing = store.mapElements.filter((element) => ids.includes(element.id))
  const rackIds = new Set(removing.flatMap((element) => element.rackId ?? []))
  const zoneIds = new Set(removing.flatMap((element) => element.type === 'zone' && element.zoneId ? element.zoneId : []))
  const machineIds = new Set(removing.flatMap((element) => element.machineId ?? []))
  const positionIds = new Set(store.positions.filter((position) => rackIds.has(position.rackId)).map((position) => position.id))
  if (stockAt(store, positionIds)) return fail('Hay material en esa estantería. Muévelo antes de eliminarla.')
  if (store.machines.some((machine) => machineIds.has(machine.id) && stockIn(store, machine.name))) return fail('Hay material en esa máquina. Muévelo antes de eliminarla.')
  if (store.racks.some((rack) => zoneIds.has(rack.zoneId) && !rackIds.has(rack.id))) return fail('Esa zona contiene estanterías. Elimínalas o cámbialas de zona primero.')
  return { ok: true, store: {
    ...store,
    mapElements: store.mapElements.filter((element) => !ids.includes(element.id)),
    zones: store.zones.filter((zone) => !zoneIds.has(zone.id)),
    racks: store.racks.filter((rack) => !rackIds.has(rack.id)),
    positions: store.positions.filter((position) => !positionIds.has(position.id)),
    machines: store.machines.filter((machine) => !machineIds.has(machine.id)),
  } }
}

export function duplicateElements(store: Store, ids: string[]): LayoutResult {
  let next = store
  const zoneIds = new Map<string, string>()
  const sources = store.mapElements.filter((element) => ids.includes(element.id)).sort((a, b) => Number(b.type === 'zone') - Number(a.type === 'zone'))
  const copies = sources.map((source): MapElement => {
    const copy: MapElement = { ...source, id: freshId(`map-${source.type}`), x: source.x + 30, y: source.y + 30, role: undefined }
    if (source.type === 'zone' && source.zoneId) {
      copy.zoneId = freshId('zone')
      zoneIds.set(source.zoneId, copy.zoneId)
      next = { ...next, zones: [...next.zones, { id: copy.zoneId, code: nextZoneCode(next.zones), description: source.title, active: true }] }
    } else if (source.rackId) {
      const rack = store.racks.find((item) => item.id === source.rackId)!
      const zoneId = zoneIds.get(rack.zoneId) ?? rack.zoneId
      copy.rackId = freshId('rack')
      copy.zoneId = zoneId
      next = {
        ...next,
        racks: [...next.racks, { ...rack, id: copy.rackId, zoneId, number: nextRackNumber(next, zoneId) }],
        positions: [...next.positions, ...store.positions.filter((item) => item.rackId === rack.id).map((item) => ({ ...item, id: `${copy.rackId}-${item.number}`, rackId: copy.rackId! }))],
      }
    } else if (source.machineId) {
      copy.machineId = freshId('machine')
      copy.title = uniqueName(source.title, next.machines.map((item) => item.name))
      next = { ...next, machines: [...next.machines, { id: copy.machineId, name: copy.title, description: '', active: true }] }
    }
    return copy
  })
  return { ok: true, ids: copies.map((copy) => copy.id), store: { ...next, mapElements: [...next.mapElements, ...copies] } }
}

const renameMachineStock = (store: Store, machines: Store['machines']) => {
  const names = new Map(store.machines.map((machine) => [machine.name, machines.find((item) => item.id === machine.id)?.name ?? machine.name]))
  return store.stock.map((unit) => unit.locationType === 'machine' && unit.destinationName && names.has(unit.destinationName) ? { ...unit, destinationName: names.get(unit.destinationName) } : unit)
}

export function renameElement(store: Store, element: MapElement, value: string): LayoutResult {
  const title = value.trim()
  if (!title) return fail('El nombre no puede quedar vacío.')
  if (element.machineId && store.machines.some((item) => item.id !== element.machineId && item.name.toLowerCase() === title.toLowerCase())) return fail('Ya hay una máquina con ese nombre.')
  const machines = store.machines.map((item) => item.id === element.machineId ? { ...item, name: title } : item)
  return { ok: true, store: {
    ...store,
    mapElements: store.mapElements.map((item) => item.id === element.id ? { ...item, title } : item),
    zones: store.zones.map((item) => element.type === 'zone' && item.id === element.zoneId ? { ...item, description: title } : item),
    racks: store.racks.map((item) => item.id === element.rackId ? { ...item, description: title } : item),
    machines,
    stock: element.machineId ? renameMachineStock(store, machines) : store.stock,
  } }
}

export const patchElement = (store: Store, id: string, patch: Partial<MapElement>): LayoutResult =>
  ({ ok: true, store: { ...store, mapElements: store.mapElements.map((item) => item.id === id ? { ...item, ...patch } : item) } })

export const setRole = (store: Store, id: string, role?: ElementRole): LayoutResult =>
  ({ ok: true, store: { ...store, mapElements: store.mapElements.map((item) => item.id === id ? { ...item, role } : role && item.role === role ? { ...item, role: undefined } : item) } })

export function setZoneCode(store: Store, zoneId: string, value: string): LayoutResult {
  const code = value.trim().toUpperCase()
  if (!/^[A-Z0-9]{1,3}$/.test(code)) return fail('El código de zona tiene entre 1 y 3 letras o números.')
  if (store.zones.some((zone) => zone.id !== zoneId && zone.code === code)) return fail(`La zona ${code} ya existe.`)
  return { ok: true, store: { ...store, zones: store.zones.map((zone) => zone.id === zoneId ? { ...zone, code } : zone) } }
}

export function setRackPlace(store: Store, rackId: string, zoneId: string, number: number): LayoutResult {
  if (!Number.isInteger(number) || number < 1 || number > 999) return fail('El número de estantería va de 1 a 999.')
  if (store.racks.some((rack) => rack.id !== rackId && rack.zoneId === zoneId && rack.number === number)) return fail(`Ya existe la estantería ${number} en esa zona.`)
  return { ok: true, store: {
    ...store,
    racks: store.racks.map((rack) => rack.id === rackId ? { ...rack, zoneId, number } : rack),
    mapElements: store.mapElements.map((item) => item.rackId === rackId ? { ...item, zoneId } : item),
  } }
}

export function resizeRack(store: Store, rackId: string, count: number): LayoutResult {
  if (!Number.isInteger(count) || count < 1 || count > 24) return fail('Una estantería tiene entre 1 y 24 huecos.')
  const current = store.positions.filter((position) => position.rackId === rackId)
  const removed = new Set(current.filter((position) => position.number > count).map((position) => position.id))
  if (stockAt(store, removed)) return fail('Alguno de los huecos que quieres quitar tiene material.')
  const last = Math.max(0, ...current.map((position) => position.number))
  return { ok: true, store: { ...store, positions: [...store.positions.filter((position) => !removed.has(position.id)), ...makePositions(rackId, last + 1, count)] } }
}

export const renamePosition = (store: Store, positionId: string, value: string): LayoutResult =>
  ({ ok: true, store: { ...store, positions: store.positions.map((item) => item.id === positionId ? { ...item, description: value.trim() || `Posición ${item.number}` } : item) } })

/** Aplica un plano anterior (deshacer y rehacer) sin dejar stock huérfano. */
export function restoreLayout(store: Store, layout: Layout): LayoutResult {
  const positions = new Set(layout.positions.map((item) => item.id))
  const machines = new Set(layout.machines.map((item) => item.id))
  const orphaned = stockAt(store, new Set(store.positions.filter((item) => !positions.has(item.id)).map((item) => item.id)))
    || store.machines.some((item) => !machines.has(item.id) && stockIn(store, item.name))
  if (orphaned) return fail('Ese cambio quitaría un sitio que ahora tiene material.')
  return { ok: true, store: { ...store, ...layout, stock: renameMachineStock(store, layout.machines) } }
}
