import { materialName } from './labels'
import { seedStore } from './seed'
import type { MapElement, StockUnit, Store } from './types'

/** La demo y el taller propio se guardan por separado: probar una nunca pisa el otro. */
export type Workspace = 'mine' | 'demo'
export const storeKeys: Record<Workspace, string> = { mine: 'atopei-store', demo: 'atopei-demo' }
export const WORKSPACE_KEY = 'atopei-workspace'
export const EMERGENCY_KEY = 'atopei-emergency-backup'

/** Mientras dure la pestaña se vuelve donde se estaba. Una visita nueva empieza en la portada. */
export const visit = {
  isOpen: () => { try { return sessionStorage.getItem('atopei-open') === '1' } catch { return false } },
  set: (open: boolean) => { try { if (open) sessionStorage.setItem('atopei-open', '1'); else sessionStorage.removeItem('atopei-open') } catch { /* Se empezará en la portada. */ } },
}

type LegacyStore = Partial<Store>

/**
 * Pone al día datos guardados por versiones anteriores. Se puede ejecutar varias veces sin efecto.
 * Repara además los paquetes que la primera versión renombraba al moverlos enteros.
 */
export function migrateStore(saved: LegacyStore): Store {
  const defaults = seedStore()
  const base: Store = { ...defaults, ...saved, name: saved.name }
  const references = new Set<string>()
  const materials = base.materials.map((material, index) => {
    const original = material.reference?.trim() || `REF-${String(index + 1).padStart(4, '0')}`
    let reference = original
    for (let suffix = 2; references.has(reference.toLowerCase()); suffix += 1) reference = `${original}-${suffix}`
    references.add(reference.toLowerCase())
    // «Acero al carbono» pasó a llamarse «Hierro», como se dice en el taller.
    return { ...material, reference, category: material.category === 'Acero al carbono' ? 'Hierro' : material.category }
  })

  let stock = base.stock.map((unit): StockUnit => ({
    ...unit,
    unitType: (unit.unitType as string) === 'Paquete parcial' ? 'Cliente' : unit.unitType,
    observations: unit.observations ?? unit.order,
  }))
  let movements = base.movements
  for (let repaired = true; repaired;) {
    repaired = false
    for (const unit of stock) {
      const parentId = unit.parentId
      if (!parentId || !unit.id.startsWith(`${parentId}-split-`) || stock.some((item) => item.id === parentId)) continue
      // Con varios descendientes no se puede saber cuál es el original: se dejan como están.
      if (stock.filter((item) => item.parentId === parentId).length > 1) continue
      const oldId = unit.id
      const grandparent = parentId.match(/^(.*)-split-\d+$/)?.[1]
      const internalCode = unit.internalCode.replace(/-P\d{4}$/, '')
      if (stock.some((item) => item.id !== oldId && item.internalCode === internalCode)) continue
      stock = stock.map((item) => item.id === oldId ? { ...item, id: parentId, internalCode, parentId: grandparent } : item.parentId === oldId ? { ...item, parentId } : item)
      movements = movements.map((item) => item.stockUnitId === oldId ? { ...item, stockUnitId: parentId } : item)
      repaired = true
      break
    }
  }

  movements = movements.map((movement) => {
    if (movement.unitCode && movement.materialName) return movement
    const unit = stock.find((item) => item.id === movement.stockUnitId) ?? stock.find((item) => item.id.startsWith(`${movement.stockUnitId}-split-`))
    return {
      ...movement,
      unitCode: movement.unitCode ?? unit?.internalCode ?? 'Sin código',
      materialName: movement.materialName ?? materialName(materials.find((item) => item.id === unit?.materialId)),
    }
  })

  const mapElements = base.mapElements.map((element): MapElement => {
    if (element.role) return element
    const title = element.title.trim().toUpperCase()
    if (element.type === 'door' && title === 'SALIDA') return { ...element, role: 'exit' }
    return element
  })
  return { ...base, materials, stock, movements, mapElements }
}

export const emptyStore = (): Store => ({ zones: [], racks: [], positions: [], materials: [], machines: [], stock: [], movements: [], mapElements: [] })
export const NAME_LENGTH = 40
export const cleanName = (value: string) => value.trim().replace(/\s+/g, ' ').slice(0, NAME_LENGTH) || undefined
export const isEmpty = (store: Store) => !store.mapElements.length && !store.stock.length

export function loadStore(workspace: Workspace): Store {
  const initial = workspace === 'demo' ? seedStore : emptyStore
  try {
    const saved = localStorage.getItem(storeKeys[workspace])
    if (!saved) return initial()
    const store = migrateStore(JSON.parse(saved) as LegacyStore)
    return workspace === 'demo' ? { ...store, name: seedStore().name } : store
  } catch {
    return initial()
  }
}

/** Sin nada guardado devuelve undefined: es la primera visita. */
export function lastWorkspace(): Workspace | undefined {
  try {
    const saved = localStorage.getItem(WORKSPACE_KEY)
    if (saved === 'mine' || saved === 'demo') return saved
    return localStorage.getItem(storeKeys.mine) ? 'mine' : undefined
  } catch { return undefined }
}
export function rememberWorkspace(workspace: Workspace) { try { localStorage.setItem(WORKSPACE_KEY, workspace) } catch { /* Se volverá a preguntar al abrir. */ } }

export function saveStore(workspace: Workspace, store: Store): boolean {
  try { localStorage.setItem(storeKeys[workspace], JSON.stringify(store)); return true } catch { return false }
}
