import { materialName, today, unitLocation } from './labels'
import { movementTypeFor } from './stock'
import type { MapElement, Machine, Material, Movement, Position, Rack, StockUnit, Store, Zone } from './types'

/** Datos ficticios. No representan stock real de ninguna empresa. */
export function seedStore(): Store {
  const zones: Zone[] = [
    { id: 'zone-a', code: 'A', description: 'Materia prima', active: true },
    { id: 'zone-b', code: 'B', description: 'Rotación y producción', active: true },
    { id: 'zone-c', code: 'C', description: 'Sobrantes', active: true },
  ]
  const racks: Rack[] = [
    { id: 'rack-a5', zoneId: 'zone-a', number: 5, description: 'Chapa estructural', active: true },
    { id: 'rack-a6', zoneId: 'zone-a', number: 6, description: 'Inoxidable', active: true },
    { id: 'rack-b2', zoneId: 'zone-b', number: 2, description: 'Producción', active: true },
    { id: 'rack-b3', zoneId: 'zone-b', number: 3, description: 'Aluminio', active: true },
    { id: 'rack-b4', zoneId: 'zone-b', number: 4, description: 'Suelo', active: true },
    { id: 'rack-c1', zoneId: 'zone-c', number: 1, description: 'Sobrantes grandes', active: true },
    { id: 'rack-c2', zoneId: 'zone-c', number: 2, description: 'Sobrantes pequeños', active: true },
  ]
  const slots: Record<string, number> = { 'rack-b4': 3, 'rack-c1': 4, 'rack-c2': 4 }
  const positions: Position[] = racks.flatMap((rack) => Array.from({ length: slots[rack.id] ?? 5 }, (_, i) => ({
    id: `${rack.id}-${i + 1}`, rackId: rack.id, number: i + 1, description: `Posición ${i + 1}`, active: true,
  })))
  const material = (id: string, name: string, thickness: number, length: number, width: number, category: string): Material =>
    ({ id, name, thickness, length, width, category, active: true, reference: `${name.replace(/\s/g, '').toUpperCase()}-${thickness}-${length}X${width}` })
  const materials: Material[] = [
    material('mat-s275-5', 'S275JR DEC', 5, 3000, 1500, 'Hierro'),
    material('mat-s275-8', 'S275JR', 8, 3000, 1500, 'Hierro'),
    material('mat-s275-12', 'S275JR', 12, 3000, 1500, 'Hierro'),
    material('mat-s235-3', 'S235JR', 3, 2500, 1250, 'Hierro'),
    material('mat-s235-15', 'S235JR', 1.5, 2500, 1250, 'Hierro'),
    material('mat-aisi-2', 'AISI 304', 2, 2500, 1250, 'Inoxidable'),
    material('mat-aisi-5', 'AISI 304', 5, 3000, 1500, 'Inoxidable'),
    material('mat-aisi316-3', 'AISI 316', 3, 2000, 1000, 'Inoxidable'),
    material('mat-alu-4', 'Aluminio 5754', 4, 2500, 1250, 'Aluminio'),
    material('mat-laton-2', 'Latón CuZn37', 2, 2000, 1000, 'Otros'),
    material('mat-alu-2', 'Aluminio 5754', 2, 3000, 1500, 'Aluminio'),
  ]
  const machines: Machine[] = ['Láser 1', 'Láser 2', 'Láser 3', 'Plegadora'].map((name, i) => ({ id: `machine-${i}`, name, description: '', active: true }))

  const rack = (rackId: string, x: number, y: number, width: number, height: number, extra: Partial<MapElement> = {}): MapElement => {
    const source = racks.find((item) => item.id === rackId)!
    return { id: `map-${rackId}`, type: 'rack', x, y, width, height, title: source.description, zoneId: source.zoneId, rackId, storageMode: 'rack', orientation: 'vertical', ...extra }
  }
  const mapElements: MapElement[] = [
    { id: 'map-zone-a', type: 'zone', x: 40, y: 40, width: 430, height: 300, title: 'Materia prima', zoneId: 'zone-a' },
    { id: 'map-zone-b', type: 'zone', x: 500, y: 40, width: 640, height: 300, title: 'Rotación y producción', zoneId: 'zone-b' },
    { id: 'map-zone-c', type: 'zone', x: 40, y: 430, width: 430, height: 260, title: 'Sobrantes', zoneId: 'zone-c' },
    rack('rack-a5', 60, 90, 190, 230),
    rack('rack-a6', 262, 90, 190, 230),
    rack('rack-b2', 520, 90, 190, 230),
    rack('rack-b3', 722, 90, 190, 230),
    rack('rack-b4', 924, 90, 196, 230, { storageMode: 'floor' }),
    rack('rack-c1', 60, 480, 190, 190),
    rack('rack-c2', 262, 480, 190, 190),
    { id: 'map-machine-laser1', type: 'machine', x: 500, y: 430, width: 215, height: 120, title: machines[0].name, machineId: machines[0].id },
    { id: 'map-machine-laser2', type: 'machine', x: 735, y: 430, width: 215, height: 120, title: machines[1].name, machineId: machines[1].id },
    { id: 'map-machine-laser3', type: 'machine', x: 500, y: 570, width: 215, height: 120, title: machines[2].name, machineId: machines[2].id },
    { id: 'map-machine-laser4', type: 'machine', x: 735, y: 570, width: 215, height: 120, title: machines[3].name, machineId: machines[3].id },
    { id: 'map-auto', type: 'area', x: 970, y: 430, width: 170, height: 120, title: 'Almacén automatizado', role: 'auto' },
    { id: 'map-exit', type: 'door', x: 970, y: 570, width: 170, height: 120, title: 'Salida', role: 'exit' },
    { id: 'map-label-aisle', type: 'label', x: 520, y: 372, width: 170, height: 26, title: 'Pasillo principal' },
    { id: 'map-line-aisle-top', type: 'line', x: 40, y: 358, width: 1100, height: 0, title: 'Límite de pasillo' },
    { id: 'map-line-aisle-bottom', type: 'line', x: 40, y: 412, width: 1100, height: 0, title: 'Límite de pasillo' },
  ]

  type Row = [materialId: string, quantity: number, place: string, unitType: StockUnit['unitType'], batch: string, supplier?: string, order?: string, remnant?: [number, number]]
  const rows: Row[] = [
    ['mat-s275-8', 20, 'rack-a5-1', 'Paquete', 'L-24991', 'Aceros Norte', 'P-10401'],
    ['mat-s275-5', 30, 'rack-a5-3', 'Paquete', 'L-25041', 'Aceros Norte', 'P-10482'],
    ['mat-s275-12', 10, 'rack-a5-5', 'Paquete', 'L-25033', 'Aceros Norte'],
    ['mat-s275-5', 24, 'rack-a5-4', 'Paquete', 'L-25052', 'Aceros Norte', 'P-10510'],
    ['mat-s275-8', 6, 'rack-a5-4', 'Paquete', 'L-25052', 'Aceros Norte'],
    ['mat-aisi-2', 36, 'rack-a6-1', 'Paquete', 'INOX-774', 'Inox Center', 'P-10521'],
    ['mat-aisi-5', 16, 'rack-a6-2', 'Cliente', 'INOX-780', 'Inox Center', 'P-10545'],
    ['mat-aisi316-3', 22, 'rack-a6-4', 'Paquete', 'INOX-802', 'Inox Center'],
    ['mat-s275-5', 18, 'rack-b2-1', 'Paquete', 'L-25041', 'Aceros Norte', 'P-10482'],
    ['mat-s235-3', 45, 'rack-b2-2', 'Paquete', 'L-25061', 'Aceros Norte', 'P-10532'],
    ['mat-s235-3', 12, 'rack-b2-3', 'Cliente', 'L-25061', 'Aceros Norte'],
    ['mat-s235-15', 60, 'rack-b2-5', 'Paquete', 'L-25070', 'Aceros Norte'],
    ['mat-alu-4', 28, 'rack-b3-1', 'Paquete', 'ALU-119', 'Alumisa', 'P-10502'],
    ['mat-alu-2', 40, 'rack-b3-2', 'Paquete', 'ALU-123', 'Alumisa'],
    ['mat-alu-4', 9, 'rack-b3-4', 'Cliente', 'ALU-119', 'Alumisa'],
    ['mat-laton-2', 15, 'rack-b3-5', 'Paquete', 'LAT-031', 'Metales Sur'],
    ['mat-s275-12', 14, 'rack-b4-1', 'Paquete', 'L-25080', 'Aceros Norte'],
    ['mat-s235-3', 30, 'rack-b4-2', 'Paquete', 'L-25066', 'Aceros Norte'],
    ['mat-aisi-2', 12, 'rack-b4-2', 'Paquete', 'INOX-774', 'Inox Center'],
    ['mat-s275-5', 1, 'rack-c1-1', 'Sobrante', 'L-25041', undefined, undefined, [1120, 640]],
    ['mat-s275-8', 1, 'rack-c1-1', 'Sobrante', 'L-24991', undefined, undefined, [1480, 900]],
    ['mat-aisi-2', 1, 'rack-c1-2', 'Sobrante', 'INOX-774', undefined, undefined, [980, 420]],
    ['mat-s235-3', 2, 'rack-c1-3', 'Sobrante', 'L-25061', undefined, undefined, [1250, 800]],
    ['mat-alu-4', 1, 'rack-c2-1', 'Sobrante', 'ALU-119', undefined, undefined, [640, 500]],
    ['mat-aisi-5', 1, 'rack-c2-2', 'Sobrante', 'INOX-780', undefined, undefined, [720, 310]],
    ['mat-s275-5', 10, 'Láser 1', 'Paquete', 'L-25041', 'Aceros Norte'],
    ['mat-aisi-2', 8, 'Láser 2', 'Paquete', 'INOX-774', 'Inox Center'],
    ['mat-s235-3', 8, 'Almacén automatizado', 'Paquete', 'L-25061', 'Aceros Norte'],
    ['mat-aisi-2', 6, 'Trabajo externo', 'Cliente', 'INOX-774', 'Inox Center'],
  ]
  const now = Date.now()
  const year = String(new Date(now).getFullYear()).slice(-2)
  const stock = rows.map(([materialId, quantity, place, unitType, batch, supplier, order, remnant], i): StockUnit => {
    const locationType = place.startsWith('rack-') ? 'physical' : place === 'Almacén automatizado' ? 'auto' : place.startsWith('Láser') ? 'machine' : 'exit'
    return {
      id: `stock-${String(i + 1).padStart(3, '0')}`,
      internalCode: `ATP-${year}-${String(i + 1).padStart(4, '0')}`,
      materialId, quantity, unitType, batch, supplier, observations: order, locationType,
      ...(supplier ? { heat: String(531200 + i * 137), labelReference: `REF-${String(i + 1).padStart(4, '0')}`, entryDate: today(new Date(now - (rows.length - i) * 20 * 3600000)) } : {}),
      ...(locationType === 'physical' ? { positionId: place } : { destinationName: place }),
      ...(remnant ? { remnantLength: remnant[0], remnantWidth: remnant[1] } : {}),
      status: locationType === 'exit' ? 'out' : 'active',
      placedAt: new Date(now - (rows.length - i) * 20 * 3600000).toISOString(),
    }
  })
  const store: Store = { name: 'Taller de demostración', zones, racks, positions, materials, machines, stock, movements: [], mapElements }
  const movements = stock.map((unit, i): Movement => {
    const physical = unit.locationType === 'physical'
    return {
      id: `mov-${String(i + 1).padStart(3, '0')}`, stockUnitId: unit.id,
      movementType: physical ? 'Entrada' : movementTypeFor('physical', unit.locationType),
      source: physical ? 'Recepción' : 'A-5-02', destination: unitLocation(store, unit), quantity: unit.quantity,
      unitCode: unit.internalCode, materialName: materialName(materials.find((item) => item.id === unit.materialId)),
      createdAt: unit.placedAt!,
    }
  }).reverse()
  return { ...store, movements }
}
