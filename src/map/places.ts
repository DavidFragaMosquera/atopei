import type { StockUnit, Store } from '../data/types'
import type { PlaceRef } from './MapCanvas'

/** Dónde está dibujado un paquete en el plano. */
export function placeOf(store: Store, unit: StockUnit): PlaceRef {
  if (unit.locationType === 'physical') return { positionId: unit.positionId }
  if (unit.locationType === 'machine') {
    const machine = store.machines.find((item) => item.name === unit.destinationName)
    return { elementId: machine && store.mapElements.find((item) => item.machineId === machine.id)?.id }
  }
  return { elementId: store.mapElements.find((item) => item.role === unit.locationType)?.id }
}
export const markOf = (place?: PlaceRef) => place?.positionId ?? place?.elementId
/** El primer resultado que se puede señalar en el plano. `key` cambia con cada búsqueda. */
export function hailOf(store: Store, units: StockUnit[], key: string) {
  const id = units.map((unit) => markOf(placeOf(store, unit))).find(Boolean)
  return id ? { id, key } : undefined
}
export const foundPlaces = (store: Store, units: StockUnit[]) => new Set(units.map((unit) => markOf(placeOf(store, unit)) ?? ''))
