import type { Destination, Material, StockUnit, Store } from './types'

export const formatNumber = (value: number) => value.toLocaleString('es-ES', { maximumFractionDigits: 2 })
export const sheets = (quantity: number) => `${formatNumber(quantity)} ${quantity === 1 ? 'chapa' : 'chapas'}`
/** Fecha local en formato AAAA-MM-DD. */
export const today = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const formatDate = (value: string) => value.split('-').reverse().join('/')
export const packages = (count: number) => `${count} ${count === 1 ? 'paquete' : 'paquetes'}`

export const findMaterial = (store: Store, unit: StockUnit) => store.materials.find((item) => item.id === unit.materialId)
export const materialName = (material?: Material) => material ? `${material.name} ${formatNumber(material.thickness)} mm` : 'Material desconocido'
export const unitMaterialName = (store: Store, unit: StockUnit) => materialName(findMaterial(store, unit))

/** Formato real del paquete: los sobrantes usan sus medidas, el resto las del material. */
export function unitFormat(store: Store, unit: StockUnit) {
  const material = findMaterial(store, unit)
  const length = unit.remnantLength ?? material?.length
  const width = unit.remnantWidth ?? material?.width
  return length && width ? `${length} × ${width}` : ''
}

export function positionCode(store: Store, positionId?: string) {
  const position = store.positions.find((item) => item.id === positionId)
  const rack = store.racks.find((item) => item.id === position?.rackId)
  const zone = store.zones.find((item) => item.id === rack?.zoneId)
  return position && rack && zone ? `${zone.code}-${rack.number}-${String(position.number).padStart(2, '0')}` : 'Sin ubicación'
}

export function destinationLabel(store: Store, destination: Destination) {
  if (destination.type === 'physical') return positionCode(store, destination.positionId)
  if (destination.type === 'auto') return 'Almacén automatizado'
  return destination.name || (destination.type === 'machine' ? 'Máquina' : 'Salida')
}

export const unitLocation = (store: Store, unit: StockUnit) =>
  destinationLabel(store, { type: unit.locationType, positionId: unit.positionId, name: unit.destinationName })

export const isAvailable = (unit: StockUnit) => unit.status === 'active' && unit.quantity > 0

/** Paquetes de un hueco, de arriba abajo. */
export const pileAt = (store: Store, positionId: string) => store.stock
  .map((unit, index) => ({ unit, index }))
  .filter(({ unit }) => isAvailable(unit) && unit.locationType === 'physical' && unit.positionId === positionId)
  .sort((a, b) => (b.unit.placedAt ?? '').localeCompare(a.unit.placedAt ?? '') || a.index - b.index)
  .map(({ unit }) => unit)

export type Family = 'hierro' | 'inox' | 'aluminio' | 'otros'
export const families: Record<Family, string> = { hierro: 'Hierro', inox: 'Inoxidable', aluminio: 'Aluminio', otros: 'Otros' }
export const familyShort: Record<Family, string> = { ...families, inox: 'Inox' }
export const familyList = Object.keys(families) as Family[]

/** Deduce la familia por la calidad escrita. Es una propuesta: manda la que se elija. */
export function guessFamily(name: string): Family | undefined {
  const text = name.toLowerCase()
  if (/inox|aisi|\b(304|316|430|1\.4\d{3})l?\b/.test(text)) return 'inox'
  if (/alum|\b(5754|5083|6082|1050)\b/.test(text)) return 'aluminio'
  if (/lat[oó]n|cobre|bronce|titanio|\bcu/.test(text)) return 'otros'
  if (/hierro|acero|carbono|corten|\bs(235|275|355|420|700)|\bdc0|\bdd1|\bdx5|\bdec\b|decapad|galvan|hardox/.test(text)) return 'hierro'
  return undefined
}
export function familyOf(material?: Material): Family {
  const chosen = familyList.find((family) => families[family] === material?.category)
  return chosen ?? guessFamily(`${material?.category ?? ''} ${material?.name ?? ''}`) ?? 'otros'
}
