/**
 * Operaciones de inventario. Son funciones puras: reciben el estado y devuelven el siguiente,
 * o un error explicado. La interfaz no modifica stock por su cuenta, así que esta capa
 * se puede sustituir por una API o por RPC de base de datos sin tocar las pantallas.
 */
import { destinationLabel, materialName, unitLocation } from './labels'
import type { Destination, JobResult, LocationType, Material, MaterialChoice, Movement, MovementType, StockUnit, Store, UnitDetails } from './types'

export type Result = { ok: true; store: Store; unit: StockUnit } | { ok: false; error: string }
const fail = (error: string): Result => ({ ok: false, error })
export const freshId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

export function movementTypeFor(source: LocationType, destination: LocationType): MovementType {
  if (destination === 'physical') return source === 'physical' ? 'Reubicación' : 'Retorno'
  if (destination === 'auto') return 'Envío al almacén'
  if (destination === 'machine') return 'Envío a máquina'
  return 'Salida'
}

function checkDestination(store: Store, destination: Destination): string | null {
  if (destination.type === 'physical') {
    const position = store.positions.find((item) => item.id === destination.positionId)
    const rack = store.racks.find((item) => item.id === position?.rackId)
    return position?.active && rack?.active ? null : 'Elige un hueco activo del plano.'
  }
  if (destination.type === 'machine') {
    return store.machines.some((item) => item.active && item.name === destination.name) ? null : 'Elige una máquina activa.'
  }
  return null
}

export const sameLocation = (unit: StockUnit, destination: Destination) => unit.status === 'active'
  && unit.locationType === destination.type
  && (destination.type === 'physical' ? unit.positionId === destination.positionId : destination.type === 'machine' ? unit.destinationName === destination.name : true)

const positive = (value?: number) => typeof value === 'number' && Number.isFinite(value) && value > 0

const snapshot = (store: Store, unit: StockUnit) => ({
  unitCode: unit.internalCode,
  materialName: materialName(store.materials.find((item) => item.id === unit.materialId)),
})

function childCode(store: Store, parent: StockUnit) {
  const codes = new Set(store.stock.map((unit) => unit.internalCode))
  let suffix = 2
  while (codes.has(`${parent.internalCode}-${suffix}`)) suffix += 1
  return `${parent.internalCode}-${suffix}`
}

export function moveStock(store: Store, unitId: string, destination: Destination, quantity: number, now = new Date()): Result {
  const unit = store.stock.find((item) => item.id === unitId)
  if (!unit || unit.quantity <= 0 || unit.status === 'consumed') return fail('Ese paquete ya no existe.')
  if (!Number.isInteger(quantity) || quantity <= 0) return fail('La cantidad debe ser un número entero mayor que cero.')
  if (quantity > unit.quantity) return fail(`Solo hay ${unit.quantity} en este paquete.`)
  const destinationError = checkDestination(store, destination)
  if (destinationError) return fail(destinationError)
  if (sameLocation(unit, destination)) return fail('El material ya está en ese sitio.')

  const createdAt = now.toISOString()
  const partial = quantity < unit.quantity
  const placement: Partial<StockUnit> = {
    locationType: destination.type,
    positionId: destination.type === 'physical' ? destination.positionId : undefined,
    destinationName: destination.type === 'physical' ? undefined : destinationLabel(store, destination),
    status: destination.type === 'exit' ? 'out' : 'active',
    placedAt: createdAt,
  }
  // Un movimiento completo conserva la identidad del paquete. Solo un parcial crea otro nuevo.
  const moved: StockUnit = partial
    ? { ...unit, ...placement, id: freshId('stock'), internalCode: childCode(store, unit), quantity, parentId: unit.id }
    : { ...unit, ...placement }
  const movement: Movement = {
    id: freshId('mov'),
    stockUnitId: moved.id,
    ...(partial ? { partial, parentUnitId: unit.id } : {}),
    movementType: movementTypeFor(unit.locationType, destination.type),
    source: unitLocation(store, unit),
    destination: destinationLabel(store, destination),
    quantity,
    ...snapshot(store, moved),
    createdAt,
  }
  const stock = partial
    ? [...store.stock.map((item) => item.id === unit.id ? { ...item, quantity: item.quantity - quantity } : item), moved]
    : store.stock.map((item) => item.id === unit.id ? moved : item)
  return { ok: true, unit: moved, store: { ...store, stock, movements: [movement, ...store.movements] } }
}

/**
 * Cierra el trabajo de un paquete que está en una máquina. Lo gastado sale del stock, lo entero vuelve
 * con el mismo código y el retal pasa a ser un sobrante que hereda la etiqueta.
 */
export function finishJob(store: Store, unitId: string, job: JobResult, now = new Date()): Result {
  const unit = store.stock.find((item) => item.id === unitId)
  if (!unit || unit.status !== 'active' || unit.locationType !== 'machine') return fail('Ese paquete ya no está en la máquina.')
  if (!Number.isInteger(job.used) || job.used < 0 || job.used > unit.quantity) return fail(`Las chapas gastadas van de 0 a ${unit.quantity}.`)
  const rest = unit.quantity - job.used
  if (!job.used && (job.restPositionId === undefined || job.remnant)) return fail(job.remnant ? 'Un retal sale de una chapa gastada: indica cuántas.' : 'No hay nada que cerrar: ni gastadas ni devueltas.')
  if (rest && job.restPositionId !== undefined && checkDestination(store, { type: 'physical', positionId: job.restPositionId })) return fail('Elige el hueco al que vuelven las chapas enteras.')
  const { remnant } = job
  if (remnant) {
    const material = store.materials.find((item) => item.id === unit.materialId)
    if (!positive(remnant.length) || !positive(remnant.width)) return fail('Indica el largo y el ancho del retal.')
    const [long, short] = [remnant.length, remnant.width].sort((a, b) => b - a)
    const [maxLong, maxShort] = [unit.remnantLength ?? material?.length ?? 0, unit.remnantWidth ?? material?.width ?? 0].sort((a, b) => b - a)
    if (long > maxLong || short > maxShort) return fail(`El retal no puede ser mayor que la chapa: ${maxLong} × ${maxShort}.`)
    if (checkDestination(store, { type: 'physical', positionId: remnant.positionId })) return fail('Elige el hueco donde guardas el retal.')
  }
  const createdAt = now.toISOString()
  const machine = unitLocation(store, unit)
  const entry = (movementType: MovementType, target: StockUnit, quantity: number, destination: string, extra: Partial<Movement> = {}): Movement =>
    ({ id: freshId('mov'), stockUnitId: target.id, movementType, source: machine, destination, quantity, ...snapshot(store, target), createdAt, ...extra })

  let next = store
  const movements: Movement[] = []
  let updated: StockUnit = { ...unit, quantity: rest, ...(rest ? {} : { status: 'consumed' as const }) }
  if (job.used) movements.unshift(entry('Consumo', unit, job.used, 'Gastado', rest ? { partial: true } : {}))
  if (rest && job.restPositionId !== undefined) {
    updated = { ...updated, locationType: 'physical', positionId: job.restPositionId, destinationName: undefined, placedAt: createdAt }
    movements.unshift(entry('Retorno', updated, rest, unitLocation(store, updated)))
  }
  next = { ...next, stock: next.stock.map((item) => item.id === unit.id ? updated : item) }
  if (remnant) {
    const kept: StockUnit = {
      ...unit, id: freshId('stock'), internalCode: childCode(store, unit), parentId: unit.id, quantity: 1, unitType: 'Sobrante',
      remnantLength: remnant.length, remnantWidth: remnant.width, locationType: 'physical', positionId: remnant.positionId, destinationName: undefined, placedAt: createdAt,
    }
    next = { ...next, stock: [...next.stock, kept] }
    movements.unshift(entry('Retal guardado', kept, 1, unitLocation(store, kept), { parentUnitId: unit.id }))
  }
  return { ok: true, unit: updated, store: { ...next, movements: [...movements, ...store.movements] } }
}

const clean = (value?: string) => value?.trim() || undefined

export const suggestReference = (material: { name: string; thickness: number; length: number; width: number }) =>
  `${material.name.replace(/\s+/g, '').toUpperCase()}-${material.thickness}-${material.length}X${material.width}`

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function checkMaterial(store: Store, material: Omit<Material, 'id' | 'active'>, ownId?: string): string | null {
  if (!material.name.trim() || !material.category.trim() || !material.reference.trim()) return 'Completa la calidad y la familia del material.'
  if (![material.thickness, material.length, material.width].every(positive)) return 'Las medidas deben ser mayores que cero.'
  if (store.materials.some((item) => item.id !== ownId && sameText(item.reference, material.reference))) return `Ya existe un material con la referencia ${material.reference}.`
  return null
}

function resolveMaterial(store: Store, choice: MaterialChoice): { materials: Material[]; material: Material } | string {
  if ('materialId' in choice) {
    const material = store.materials.find((item) => item.id === choice.materialId)
    return material ? { materials: store.materials, material } : 'Elige un material.'
  }
  const draft = { ...choice.newMaterial, name: choice.newMaterial.name.trim(), category: choice.newMaterial.category.trim() }
  const reference = draft.reference?.trim() || suggestReference(draft)
  const existing = store.materials.find((item) => sameText(item.name, draft.name) && item.thickness === draft.thickness && item.length === draft.length && item.width === draft.width)
  if (existing) return { materials: store.materials, material: existing }
  const error = checkMaterial(store, { ...draft, reference })
  if (error) return error
  const material: Material = { ...draft, reference, id: freshId('mat'), active: true }
  return { materials: [...store.materials, material], material }
}

function checkDetails(details: UnitDetails): string | null {
  if (!Number.isInteger(details.quantity) || details.quantity <= 0) return 'La cantidad debe ser un número entero mayor que cero.'
  if (details.entryDate && !/^\d{4}-\d{2}-\d{2}$/.test(details.entryDate)) return 'La fecha de entrada no es válida.'
  if (details.unitType === 'Sobrante' && (!positive(details.remnantLength) || !positive(details.remnantWidth))) return 'Indica el largo y el ancho reales del sobrante.'
  return null
}

const detailFields = (details: UnitDetails) => ({
  quantity: details.quantity,
  unitType: details.unitType,
  batch: clean(details.batch),
  supplier: clean(details.supplier),
  labelReference: clean(details.labelReference),
  heat: clean(details.heat),
  entryDate: clean(details.entryDate),
  observations: clean(details.observations),
  remnantLength: details.unitType === 'Sobrante' ? details.remnantLength : undefined,
  remnantWidth: details.unitType === 'Sobrante' ? details.remnantWidth : undefined,
})

export function addStock(store: Store, positionId: string, choice: MaterialChoice, details: UnitDetails, now = new Date()): Result {
  const error = checkDestination(store, { type: 'physical', positionId }) ?? checkDetails(details)
  if (error) return fail(error)
  const resolved = resolveMaterial(store, choice)
  if (typeof resolved === 'string') return fail(resolved)
  const number = Math.max(0, ...store.stock.map((unit) => Number(unit.internalCode.match(/^ATP-\d{2}-(\d+)/)?.[1] ?? 0))) + 1
  const createdAt = now.toISOString()
  const unit: StockUnit = {
    id: freshId('stock'),
    internalCode: `ATP-${String(now.getFullYear()).slice(-2)}-${String(number).padStart(4, '0')}`,
    materialId: resolved.material.id,
    ...detailFields(details),
    locationType: 'physical',
    positionId,
    placedAt: createdAt,
    status: 'active',
  }
  const next = { ...store, materials: resolved.materials }
  const movement: Movement = {
    id: freshId('mov'), stockUnitId: unit.id, movementType: 'Entrada', source: 'Recepción',
    destination: unitLocation(next, unit), quantity: unit.quantity, ...snapshot(next, unit), notes: unit.observations, createdAt,
  }
  return { ok: true, unit, store: { ...next, stock: [...store.stock, unit], movements: [movement, ...store.movements] } }
}

/** Corrige un único paquete. Cambiarle el material no altera el catálogo ni el resto de paquetes. */
export function editUnit(store: Store, unitId: string, choice: MaterialChoice, details: UnitDetails, reason: string, now = new Date()): Result {
  const unit = store.stock.find((item) => item.id === unitId)
  if (!unit || unit.status === 'consumed') return fail('Ese paquete ya no existe.')
  const error = checkDetails(details)
  if (error) return fail(error)
  const quantityChanged = details.quantity !== unit.quantity
  if (quantityChanged && !reason.trim()) return fail('Indica el motivo del cambio de cantidad.')
  const resolved = resolveMaterial(store, choice)
  if (typeof resolved === 'string') return fail(resolved)
  const updated: StockUnit = { ...unit, ...detailFields(details), materialId: resolved.material.id }
  const next = { ...store, materials: resolved.materials, stock: store.stock.map((item) => item.id === unitId ? updated : item) }
  if (!quantityChanged) return { ok: true, unit: updated, store: next }
  const location = unitLocation(store, unit)
  const difference = details.quantity - unit.quantity
  const movement: Movement = {
    id: freshId('mov'), stockUnitId: unit.id, movementType: 'Ajuste de cantidad', source: location, destination: location,
    quantity: Math.abs(difference), ...snapshot(next, updated),
    notes: `De ${unit.quantity} a ${details.quantity} (${difference > 0 ? '+' : '−'}${Math.abs(difference)}). ${reason.trim()}`,
    createdAt: now.toISOString(),
  }
  return { ok: true, unit: updated, store: { ...next, movements: [movement, ...store.movements] } }
}

/** Corrige la ficha del catálogo. Afecta a todos los paquetes de ese material, y la pantalla lo avisa. */
export function editMaterial(store: Store, materialId: string, changes: Omit<Material, 'id' | 'active'>): { ok: true; store: Store } | { ok: false; error: string } {
  const error = checkMaterial(store, changes, materialId)
  if (error) return { ok: false, error }
  const next = { ...changes, name: changes.name.trim(), category: changes.category.trim(), reference: changes.reference.trim() }
  return { ok: true, store: { ...store, materials: store.materials.map((item) => item.id === materialId ? { ...item, ...next } : item) } }
}

export const unitHistory = (store: Store, unitId: string) =>
  store.movements.filter((movement) => movement.stockUnitId === unitId || movement.parentUnitId === unitId)
