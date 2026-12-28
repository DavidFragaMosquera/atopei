import type { Store } from './types'

export const MAX_BACKUP_BYTES = 10 * 1024 * 1024

export type AppBackup = {
  app: 'Atopei'
  backupType: 'full'
  schemaVersion: 1
  exportedAt: string
  appVersion: string
  data: Store
}

const requiredArrays = ['zones', 'racks', 'positions', 'materials', 'machines', 'stock', 'movements', 'mapElements'] as const

export function createBackup(store: Store): AppBackup {
  return { app: 'Atopei', backupType: 'full', schemaVersion: 1, exportedAt: new Date().toISOString(), appVersion: '1.0.0', data: JSON.parse(JSON.stringify(store)) as Store }
}

export function validateBackup(value: unknown): AppBackup {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('El archivo no contiene un objeto JSON de backup.')
  const backup = value as Partial<AppBackup>
  if (backup.app !== 'Atopei') throw new Error('El archivo no pertenece a Atopei.')
  if (backup.backupType !== 'full') throw new Error('El archivo no es una copia completa de Atopei.')
  if (backup.schemaVersion !== 1) throw new Error('La versión de esta copia no es compatible con esta aplicación.')
  if (typeof backup.exportedAt !== 'string' || !Number.isFinite(Date.parse(backup.exportedAt))) throw new Error('La fecha de exportación de la copia no es válida.')
  const data = backup.data as Store | undefined
  if (!data || typeof data !== 'object' || Array.isArray(data) || !requiredArrays.every((key) => Array.isArray((data as unknown as Record<string, unknown>)[key]))) throw new Error('La copia está incompleta o sus datos están dañados.')
  const ids = (items: Array<{ id?: unknown }>) => items.every((item) => item && typeof item === 'object' && typeof item.id === 'string')
  if (!requiredArrays.every((key) => ids(data[key] as Array<{ id?: unknown }>))) throw new Error('La copia contiene registros con identificadores no válidos.')
  if (!requiredArrays.every((key) => new Set(data[key].map((item) => item.id)).size === data[key].length)) throw new Error('La copia contiene identificadores duplicados.')
  if (data.stock.some((unit) => !data.materials.some((material) => material.id === unit.materialId) || typeof unit.quantity !== 'number' || !Number.isFinite(unit.quantity) || unit.quantity < 0 || !['physical', 'auto', 'machine', 'exit'].includes(unit.locationType) || !['active', 'out', 'consumed'].includes(unit.status))) throw new Error('La copia contiene unidades de stock no válidas o referencias de material inexistentes.')
  if (data.racks.some((rack) => !data.zones.some((zone) => zone.id === rack.zoneId)) || data.positions.some((position) => !data.racks.some((rack) => rack.id === position.rackId)) || data.stock.some((unit) => unit.positionId && !data.positions.some((position) => position.id === unit.positionId))) throw new Error('La copia contiene referencias incoherentes entre zonas, estructuras, posiciones y stock.')
  if (data.movements.some((movement) => typeof movement.quantity !== 'number' || !Number.isFinite(movement.quantity) || typeof movement.createdAt !== 'string')) throw new Error('La copia contiene movimientos no válidos.')
  return backup as AppBackup
}

export function formatBackupFilename(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `Atopei_Copia_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}.json`
}

export function summarizeBackup(backup: AppBackup) {
  return `${backup.data.stock.length} paquetes, ${backup.data.materials.length} materiales, ${backup.data.movements.length} movimientos, ${backup.data.positions.length} huecos y ${backup.data.mapElements.length} elementos del plano.`
}
