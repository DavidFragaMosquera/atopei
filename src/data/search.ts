import { familyOf, findMaterial, isAvailable, positionCode, unitLocation, type Family } from './labels'
import type { Material, Position, StockUnit, Store } from './types'

export type Filters = { family?: Family; thickness?: number; format?: string }

const plain = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const squash = (value: string) => plain(value).replace(/[^a-z0-9]/g, '')

export type Query = {
  words: string[]
  /** Números sueltos por debajo de 100: se leen como espesor. */
  thickness: number[]
  sizes: Array<[number, number]>
  location?: string
}

/** Interpreta lo que escribe el operario: "s275 5", "inox 2mm", "3000x1500", "A-5-03". */
export function parseQuery(text: string, store: Store): Query {
  let rest = plain(text).replace(/(\d),(\d)/g, '$1.$2')
  const words: string[] = []
  // «láser 1» es una máquina, no un milímetro de espesor. Los nombres largos van antes: «láser 1 bis».
  for (const name of store.machines.map((machine) => plain(machine.name).trim()).filter(Boolean).sort((a, b) => b.length - a.length)) {
    const at = ` ${rest} `.indexOf(` ${name} `)
    if (at < 0) continue
    words.push(squash(name))
    rest = `${rest.slice(0, at)} ${rest.slice(at + name.length)}`
  }
  const sizes: Query['sizes'] = []
  rest = rest.replace(/(\d{2,5})\s*[x×*]\s*(\d{2,5})/g, (_, a: string, b: string) => { sizes.push([Number(a), Number(b)]); return ' ' })
  const thickness: number[] = []
  rest = rest.replace(/(^|\s)(\d+(?:\.\d+)?)\s*mm(?=\s|$)/g, (_, space: string, value: string) => { thickness.push(Number(value)); return space })
  let location: string | undefined
  for (const token of rest.split(/\s+/).filter(Boolean)) {
    const place = token.match(/^([a-z0-9]{1,3})-(\d{1,3})(?:-(\d{1,3}))?$/)
    const zone = place && store.zones.find((item) => plain(item.code) === place[1])
    if (place && zone && store.racks.some((rack) => rack.zoneId === zone.id && rack.number === Number(place[2]))) {
      location = `${zone.code}-${Number(place[2])}-${place[3] ? place[3].padStart(2, '0') : ''}`
    } else if (/^\d{1,2}(\.\d+)?$/.test(token)) thickness.push(Number(token))
    else if (squash(token)) words.push(squash(token))
  }
  return { words, thickness, sizes, location }
}

const fits = (size: [number, number], length?: number, width?: number) =>
  (size[0] === length && size[1] === width) || (size[1] === length && size[0] === width)

function matches(store: Store, unit: StockUnit, query: Query) {
  const material = findMaterial(store, unit)
  const length = unit.remnantLength ?? material?.length
  const width = unit.remnantWidth ?? material?.width
  if (query.location && !(unit.locationType === 'physical' && positionCode(store, unit.positionId).startsWith(query.location))) return false
  if (!query.thickness.every((value) => material?.thickness === value)) return false
  if (!query.sizes.every((size) => fits(size, length, width))) return false
  const fields = [material?.name, material?.category, familyOf(material) === 'hierro' ? 'acero al carbono' : '', material?.reference, unit.internalCode, unit.batch, unit.heat, unit.labelReference, unit.supplier, unit.observations, unit.order, unit.unitType,
    unit.locationType === 'physical' ? '' : unitLocation(store, unit)].map((value) => squash(value ?? ''))
  return query.words.every((word) => fields.some((field) => field.includes(word)) || (/^\d+$/.test(word) && (Number(word) === length || Number(word) === width)))
}

export type MaterialFilters = { family?: Family; name?: string; thickness?: number }

/** Los dos atajos al registrar: el último material que entró y el que más veces ha entrado. */
export function materialShortcuts(store: Store): { last?: Material; most?: Material } {
  const units = new Map(store.stock.map((unit) => [unit.id, unit.materialId]))
  const entries = store.movements.filter((movement) => movement.movementType === 'Entrada').map((movement) => units.get(movement.stockUnitId)).filter((id) => id !== undefined)
  const count = new Map<string, number>()
  entries.forEach((id) => count.set(id, (count.get(id) ?? 0) + 1))
  const find = (id?: string) => store.materials.find((item) => item.id === id && item.active)
  const last = find(entries[0])
  // Si el último es también el más usado, el segundo atajo es el siguiente: dos botones iguales no ayudan.
  const most = [...count.entries()].filter(([id]) => id !== last?.id).sort((a, b) => b[1] - a[1]).map(([id]) => find(id)).find(Boolean)
  return { last, most }
}

/** Busca en el catálogo con las mismas reglas: «s275 5» es calidad y espesor. */
export function searchMaterials(store: Store, text: string, filters: MaterialFilters = {}): Material[] {
  const query = parseQuery(text, store)
  // Vale también la referencia impresa en las etiquetas de ese material.
  const printed = (item: Material) => store.stock.filter((unit) => unit.materialId === item.id && unit.labelReference).map((unit) => squash(unit.labelReference!))
  return store.materials.filter((item) => item.active
    && (!filters.family || familyOf(item) === filters.family) && (!filters.name || item.name === filters.name) && (filters.thickness === undefined || item.thickness === filters.thickness)
    && query.thickness.every((value) => item.thickness === value)
    && query.sizes.every((size) => fits(size, item.length, item.width))
    && query.words.every((word) => [...[item.name, item.category, item.reference].map(squash), ...printed(item)].some((field) => field.includes(word)) || Number(word) === item.length || Number(word) === item.width))
}

export type PositionHint = { position: Position; same: boolean }

/** Dónde guardar un retal: donde ya hay sobrantes, y primero los huecos libres. */
export function suggestRemnantPositions(store: Store): PositionHint[] {
  const rackOf = new Map(store.positions.map((position) => [position.id, position.rackId]))
  const placed = store.stock.filter((unit) => isAvailable(unit) && unit.positionId)
  const racks = new Set(placed.filter((unit) => unit.unitType === 'Sobrante').map((unit) => rackOf.get(unit.positionId!)))
  const busy = new Set(placed.map((unit) => unit.positionId))
  const options = store.positions.filter((position) => position.active && racks.has(position.rackId))
  return [...options.filter((position) => !busy.has(position.id)), ...options.filter((position) => busy.has(position.id))].slice(0, 4).map((position) => ({ position, same: false }))
}

/** Huecos donde encaja un material: junto al mismo, o libres en estanterías de su familia. */
export function suggestPositions(store: Store, materialId: string | undefined, excluded?: string): PositionHint[] {
  const material = store.materials.find((item) => item.id === materialId)
  if (!material) return []
  const stored = store.stock.filter((unit) => isAvailable(unit) && unit.locationType === 'physical' && unit.unitType !== 'Sobrante')
  const ordered = store.positions.filter((position) => position.active && position.id !== excluded).sort((a, b) => positionCode(store, a.id).localeCompare(positionCode(store, b.id), 'es', { numeric: true }))
  const same = ordered.filter((position) => stored.some((unit) => unit.positionId === position.id && unit.materialId === material.id))
  const count = (rackId: string) => stored.filter((unit) => store.positions.find((item) => item.id === unit.positionId)?.rackId === rackId && familyOf(findMaterial(store, unit)) === familyOf(material)).length
  const free = ordered.filter((position) => !store.stock.some((unit) => isAvailable(unit) && unit.positionId === position.id) && count(position.rackId) > 0)
    .sort((a, b) => count(b.rackId) - count(a.rackId))
  return [...same.slice(0, 2).map((position) => ({ position, same: true })), ...free.slice(0, 2).map((position) => ({ position, same: false }))]
}

export const formatKey = (length?: number, width?: number) => `${length} × ${width}`

export function filterUnits(store: Store, units: StockUnit[], filters: Filters) {
  return units.filter((unit) => {
    const material = findMaterial(store, unit)
    return (!filters.family || familyOf(material) === filters.family)
      && (filters.thickness === undefined || material?.thickness === filters.thickness)
      && (!filters.format || formatKey(material?.length, material?.width) === filters.format)
  })
}

const placeOrder = { physical: 0, machine: 1, auto: 2, exit: 3 }

export function searchUnits(store: Store, text: string, filters: Filters = {}): StockUnit[] {
  const query = parseQuery(text, store)
  return filterUnits(store, store.stock.filter((unit) => isAvailable(unit) && matches(store, unit, query)), filters)
    .sort((a, b) => placeOrder[a.locationType] - placeOrder[b.locationType]
      || unitLocation(store, a).localeCompare(unitLocation(store, b), 'es', { numeric: true }))
}

/** Huecos que coinciden con un código escrito, también si están vacíos. */
export function searchPositions(store: Store, text: string): Position[] {
  const { location } = parseQuery(text, store)
  return location ? store.positions.filter((position) => positionCode(store, position.id).startsWith(location)) : []
}

/** Sobrantes de los que sale una pieza de al menos esas medidas, girándola si hace falta. El más ajustado, primero. */
export function remnantsFor(units: StockUnit[], length?: number, width?: number) {
  const area = (unit: StockUnit) => (unit.remnantLength ?? 0) * (unit.remnantWidth ?? 0)
  const need = [length || 0, width || 0].sort((a, b) => b - a)
  return units.filter((unit) => {
    const has = [unit.remnantLength ?? 0, unit.remnantWidth ?? 0].sort((a, b) => b - a)
    return has[0] >= need[0] && has[1] >= need[1]
  }).sort((a, b) => area(a) - area(b))
}
