import { describe, expect, it } from 'vitest'
import { familyOf, guessFamily, positionCode, unitLocation } from './labels'
import { materialShortcuts, remnantsFor, searchMaterials, searchPositions, searchUnits, suggestPositions } from './search'
import { seedStore } from './seed'
import { addStock, editUnit, finishJob, moveStock, unitHistory, type Result } from './stock'
import { emptyStore, migrateStore } from './storage'
import { advance } from '../guide'
import { generateLayout } from '../map/generate'
import { createBackup, validateBackup } from './backup'
import type { Store } from './types'

const done = (result: Result) => { if (!result.ok) throw new Error(result.error); return result }
const total = (store: Store) => store.stock.reduce((sum, unit) => sum + unit.quantity, 0)
const at = (store: Store, code: string) => store.stock.find((unit) => unitLocation(store, unit) === code)!
const position = (store: Store, code: string) => store.positions.find((item) => positionCode(store, item.id) === code)!.id

describe('mover', () => {
  it('un movimiento completo conserva el código, la identidad y el historial', () => {
    const store = seedStore()
    const unit = at(store, 'B-3-01')
    const next = done(moveStock(store, unit.id, { type: 'physical', positionId: position(store, 'A-5-02') }, unit.quantity))
    expect(next.unit.id).toBe(unit.id)
    expect(next.unit.internalCode).toBe(unit.internalCode)
    expect(next.store.stock).toHaveLength(store.stock.length)
    const history = unitHistory(next.store, unit.id)
    expect(history.map((item) => item.movementType)).toEqual(['Reubicación', 'Entrada'])
    expect(history.every((item) => item.materialName === 'Aluminio 5754 4 mm')).toBe(true)
  })

  it('un movimiento parcial divide el paquete sin alterar el total', () => {
    const store = seedStore()
    const unit = at(store, 'A-5-03')
    const next = done(moveStock(store, unit.id, { type: 'machine', name: 'Láser 2' }, 10))
    expect(total(next.store)).toBe(total(store))
    expect(next.store.stock.find((item) => item.id === unit.id)?.quantity).toBe(20)
    expect(next.unit).toMatchObject({ quantity: 10, parentId: unit.id, internalCode: `${unit.internalCode}-2` })
    expect(next.store.movements[0]).toMatchObject({ movementType: 'Envío a máquina', partial: true, parentUnitId: unit.id })
  })

  it('dos parciales del mismo paquete reciben códigos distintos', () => {
    const store = seedStore()
    const id = at(store, 'A-5-03').id
    const first = done(moveStock(store, id, { type: 'auto' }, 5))
    const second = done(moveStock(first.store, id, { type: 'auto' }, 5))
    expect(second.unit.internalCode).not.toBe(first.unit.internalCode)
  })

  it('volver de máquina es un retorno, y salir saca el paquete del stock', () => {
    const store = seedStore()
    const back = done(moveStock(store, at(store, 'Láser 1').id, { type: 'physical', positionId: position(store, 'A-5-02') }, 10))
    expect(back.store.movements[0].movementType).toBe('Retorno')
    expect(back.unit.destinationName).toBeUndefined()
    const out = done(moveStock(back.store, back.unit.id, { type: 'exit', name: 'Expedición' }, 10))
    expect(out.unit.status).toBe('out')
    expect(searchUnits(out.store, back.unit.internalCode)).toHaveLength(0)
  })

  it.each([0, -3, 1.5, 9999, Number.NaN])('rechaza la cantidad %s', (quantity) => {
    const store = seedStore()
    expect(moveStock(store, at(store, 'A-5-03').id, { type: 'auto' }, quantity).ok).toBe(false)
  })

  it('rechaza destinos inexistentes, inactivos o iguales al origen', () => {
    const store = seedStore()
    const unit = at(store, 'A-5-03')
    expect(moveStock(store, unit.id, { type: 'physical', positionId: 'no-existe' }, 1).ok).toBe(false)
    expect(moveStock(store, unit.id, { type: 'physical', positionId: unit.positionId }, 1).ok).toBe(false)
    expect(moveStock(store, unit.id, { type: 'machine', name: 'No existe' }, 1).ok).toBe(false)
    const closed = { ...store, positions: store.positions.map((item) => ({ ...item, active: false })) }
    expect(moveStock(closed, unit.id, { type: 'physical', positionId: position(store, 'A-5-02') }, 1).ok).toBe(false)
  })
})

describe('terminar un trabajo de máquina', () => {
  const start = () => { const store = seedStore(); return { store, unit: at(store, 'Láser 1'), hole: position(store, 'A-5-02'), shelf: position(store, 'C-2-04') } }

  it('gastarlo todo lo saca del stock y conserva el historial', () => {
    const { store, unit } = start()
    const next = done(finishJob(store, unit.id, { used: 10 }))
    expect(next.unit).toMatchObject({ status: 'consumed', quantity: 0 })
    expect(total(next.store)).toBe(total(store) - 10)
    expect(unitHistory(next.store, unit.id)[0]).toMatchObject({ movementType: 'Consumo', quantity: 10, source: 'Láser 1' })
    expect(moveStock(next.store, unit.id, { type: 'auto' }, 1).ok).toBe(false)
  })
  it('lo que no se gasta vuelve con el mismo código, y el retal hereda la etiqueta', () => {
    const { store, unit, hole, shelf } = start()
    const next = done(finishJob(store, unit.id, { used: 7, restPositionId: hole, remnant: { length: 1200, width: 700, positionId: shelf } }))
    expect(next.unit).toMatchObject({ id: unit.id, internalCode: unit.internalCode, quantity: 3, positionId: hole, status: 'active' })
    const kept = next.store.stock[next.store.stock.length - 1]
    expect(kept).toMatchObject({ unitType: 'Sobrante', quantity: 1, remnantLength: 1200, parentId: unit.id, heat: unit.heat, positionId: shelf })
    expect(next.store.movements.slice(0, 3).map((item) => item.movementType)).toEqual(['Retal guardado', 'Retorno', 'Consumo'])
  })
  it('puede quedarse una parte en la máquina', () => {
    const { store, unit } = start()
    expect(done(finishJob(store, unit.id, { used: 4 })).unit).toMatchObject({ quantity: 6, locationType: 'machine', status: 'active' })
  })
  it('rechaza cierres imposibles', () => {
    const { store, unit, hole, shelf } = start()
    const fails = (job: Parameters<typeof finishJob>[2], id = unit.id) => expect(finishJob(store, id, job).ok).toBe(false)
    fails({ used: 11 }); fails({ used: -1 }); fails({ used: 1.5 }); fails({ used: 0 }); fails({ used: 3, restPositionId: '' })
    fails({ used: 10, remnant: { length: 4000, width: 100, positionId: shelf } })
    fails({ used: 10, remnant: { length: 0, width: 100, positionId: shelf } })
    fails({ used: 0, restPositionId: hole, remnant: { length: 100, width: 100, positionId: shelf } })
    fails({ used: 1 }, at(store, 'A-5-03').id)
  })
  it('una copia con material gastado se puede restaurar', () => {
    const { store, unit } = start()
    expect(() => validateBackup(JSON.parse(JSON.stringify(createBackup(done(finishJob(store, unit.id, { used: 10 })).store))))).not.toThrow()
  })
})

describe('registrar y corregir', () => {
  it('cambiar el material de un paquete no afecta a los demás', () => {
    const store = seedStore()
    const unit = at(store, 'A-5-03')
    const next = done(editUnit(store, unit.id, { newMaterial: { name: 'S275JR', thickness: 6, length: 3000, width: 1500, category: 'Hierro' } }, { quantity: 30, unitType: 'Paquete' }, ''))
    expect(searchUnits(next.store, 's275 6')).toHaveLength(1)
    expect(searchUnits(next.store, 's275 5')).toHaveLength(searchUnits(store, 's275 5').length - 1)
  })

  it('ajustar la cantidad exige un motivo y lo deja escrito', () => {
    const store = seedStore()
    const unit = at(store, 'A-5-03')
    const details = { quantity: 28, unitType: 'Paquete' as const }
    expect(editUnit(store, unit.id, { materialId: unit.materialId }, details, ' ').ok).toBe(false)
    const next = done(editUnit(store, unit.id, { materialId: unit.materialId }, details, 'Recuento'))
    expect(next.store.movements[0]).toMatchObject({ movementType: 'Ajuste de cantidad', quantity: 2, notes: 'De 30 a 28 (−2). Recuento' })
  })

  it('el lote y el proveedor son opcionales', () => {
    const store = seedStore()
    const next = done(addStock(store, position(store, 'A-5-02'), { materialId: 'mat-s275-5' }, { quantity: 4, unitType: 'Paquete' }))
    expect(new Set(next.store.stock.map((unit) => unit.internalCode)).size).toBe(next.store.stock.length)
  })

  it('un sobrante necesita sus medidas reales', () => {
    const store = seedStore()
    expect(addStock(store, position(store, 'C-1-04'), { materialId: 'mat-s275-5' }, { quantity: 1, unitType: 'Sobrante' }).ok).toBe(false)
  })
})

describe('datos de la etiqueta', () => {
  const label = { quantity: 10, unitType: 'Paquete' as const, batch: 'LT-1', heat: '900123', labelReference: 'R-77', entryDate: '2026-12-01' }
  it('se guardan, se buscan y se heredan al separar una parte', () => {
    const store = seedStore()
    const added = done(addStock(store, position(store, 'A-5-02'), { materialId: 'mat-s275-5' }, label))
    expect(searchUnits(added.store, '900123')).toHaveLength(1)
    expect(searchUnits(added.store, 'r-77')).toHaveLength(1)
    const part = done(moveStock(added.store, added.unit.id, { type: 'auto' }, 4))
    expect(part.unit).toMatchObject({ heat: '900123', batch: 'LT-1', entryDate: '2026-12-01' })
  })
  it('rechaza una fecha mal escrita', () => {
    const store = seedStore()
    expect(addStock(store, position(store, 'A-5-02'), { materialId: 'mat-s275-5' }, { ...label, entryDate: '1/12/26' }).ok).toBe(false)
  })
})

describe('buscar', () => {
  const store = seedStore()
  const thicknesses = (text: string) => [...new Set(searchUnits(store, text).map((unit) => store.materials.find((item) => item.id === unit.materialId)!.thickness))]

  it('un número suelto es el espesor, no la estantería', () => {
    expect(thicknesses('s275 5')).toEqual([5])
    expect(thicknesses('S275JR 5 mm')).toEqual([5])
    expect(thicknesses('s235 1,5')).toEqual([1.5])
  })
  it('entiende familia, formato y código', () => {
    expect(thicknesses('inox 2mm')).toEqual([2])
    expect(searchUnits(store, '1500x3000').length).toBe(searchUnits(store, '3000 x 1500').length)
    expect(searchUnits(store, 'aisi304').length).toBeGreaterThan(0)
    // El número del nombre de una máquina no es un espesor.
    const inLaser = store.stock.filter((unit) => unit.destinationName === 'Láser 1' && unit.status === 'active')
    expect(searchUnits(store, 'laser 1').map((unit) => unit.id)).toEqual(inLaser.map((unit) => unit.id))
    expect(inLaser.length).toBeGreaterThan(0)
    expect(searchUnits(store, 's275 5 láser 1')).toHaveLength(1)
    expect(searchUnits(store, 'L-25041').length).toBeGreaterThan(1)
    expect(searchUnits(store, '1120x640')).toHaveLength(1)
  })
  it('una ubicación devuelve solo ese hueco, aunque esté vacío', () => {
    expect(searchUnits(store, 'a-5-03')).toHaveLength(1)
    expect(searchUnits(store, 'A-5-02')).toHaveLength(0)
    expect(searchPositions(store, 'A-5-02')).toHaveLength(1)
    expect(searchPositions(store, 'A-5')).toHaveLength(5)
  })
  it('encuentra sobrantes que cubren una pieza, girándola si hace falta', () => {
    const remnants = store.stock.filter((unit) => unit.unitType === 'Sobrante')
    expect(remnantsFor(remnants, 400, 900).map((unit) => unit.remnantLength)).toEqual([980, 1120, 1250, 1480])
  })
})

describe('ayudas para el operario', () => {
  const store = seedStore()
  it('propone primero el hueco con el mismo material y luego libres de su familia', () => {
    const options = suggestPositions(store, 'mat-s275-5', 'rack-a5-3').map((item) => [positionCode(store, item.position.id), item.same])
    expect(options.slice(0, 2)).toEqual([['A-5-04', true], ['B-2-01', true]])
    expect(options[2]).toEqual(['A-5-02', false])
  })
  it('deduce la familia por la calidad, y respeta la elegida a mano', () => {
    expect(['S275JR DEC', 'DC01', 'AISI 304', '1.4301', 'Aluminio 5754', 'Latón CuZn37', 'xyz'].map(guessFamily)).toEqual(['hierro', 'hierro', 'inox', 'inox', 'aluminio', 'otros', undefined])
    expect(familyOf({ ...store.materials[0], category: 'Otros' })).toBe('otros')
  })
  it('al registrar ofrece el último material y el más usado, sin repetir', () => {
    const { last, most } = materialShortcuts(store)
    expect(last?.id).toBe('mat-aisi-5')
    expect(most).toBeDefined()
    expect(most?.id).not.toBe(last?.id)
    const next = done(addStock(store, position(store, 'A-5-02'), { materialId: 'mat-laton-2' }, { quantity: 1, unitType: 'Paquete' }))
    expect(materialShortcuts(next.store).last?.id).toBe('mat-laton-2')
    expect(materialShortcuts(emptyStore())).toEqual({ last: undefined, most: undefined })
  })
  it('el catálogo se filtra por familia, material, espesor y referencia', () => {
    expect(searchMaterials(store, '', { family: 'inox', thickness: 2 }).map((item) => item.id)).toEqual(['mat-aisi-2'])
    expect(searchMaterials(store, '', { name: 'S275JR' })).toHaveLength(2)
    expect(searchMaterials(store, 'REF-0001').map((item) => item.id)).toEqual(['mat-s275-8'])
  })
  it('el catálogo se busca igual que el stock', () => {
    expect(searchMaterials(store, 's275 5').map((item) => item.id)).toEqual(['mat-s275-5'])
  })
})

describe('datos guardados', () => {
  it('repara los paquetes que la primera versión renombraba al moverlos', () => {
    const store = seedStore()
    const old = store.stock[12]
    const legacy: Store = {
      ...store,
      stock: store.stock.map((unit) => unit.id === old.id ? { ...unit, id: `${old.id}-split-1-split-2`, internalCode: `${old.internalCode}-P1111-P2222`, parentId: `${old.id}-split-1` } : unit),
      movements: store.movements.map(({ unitCode: _code, materialName: _name, ...movement }) => movement),
    }
    const next = migrateStore(legacy)
    const unit = next.stock.find((item) => item.id === old.id)
    expect(unit?.internalCode).toBe(old.internalCode)
    expect(unit?.parentId).toBeUndefined()
    expect(next.movements.find((item) => item.stockUnitId === old.id)?.materialName).toBe('Aluminio 5754 4 mm')
    expect(migrateStore(next)).toEqual(next)
  })
  it('un taller sin nombre no hereda el de la demo', () => {
    expect(migrateStore({ ...seedStore(), name: undefined }).name).toBeUndefined()
  })
  it('«Acero al carbono» pasa a llamarse «Hierro» y se sigue encontrando', () => {
    const store = seedStore()
    const next = migrateStore({ ...store, materials: store.materials.map((item) => ({ ...item, category: item.category === 'Hierro' ? 'Acero al carbono' : item.category })) })
    expect(next.materials[0].category).toBe('Hierro')
    expect(searchUnits(next, 'carbono').length).toBe(searchUnits(next, 'hierro').length)
  })
  it('una copia exportada se puede volver a importar', () => {
    const store = seedStore()
    expect(validateBackup(JSON.parse(JSON.stringify(createBackup(store)))).data.stock).toHaveLength(store.stock.length)
  })
})

describe('crear un taller desde cero', () => {
  const answers = { zones: [{ code: 'ch', name: 'Chapa gorda', racks: 7, slots: 4 }, { code: 'B', name: '', racks: 1, slots: 24 }], machines: ['Láser', 'Plegadora', ' '], auto: true, exit: true }
  it('las respuestas dan un plano con códigos, nombres y destinos', () => {
    const result = generateLayout(emptyStore(), answers)
    if (!result.ok) throw new Error(result.error)
    const { store } = result
    expect(store.zones.map((zone) => [zone.code, zone.description])).toEqual([['CH', 'Chapa gorda'], ['B', 'Zona B']])
    expect(store.positions).toHaveLength(7 * 4 + 24)
    expect(positionCode(store, store.positions[0].id)).toBe('CH-1-01')
    expect(store.machines.map((machine) => machine.name)).toEqual(['Láser', 'Plegadora'])
    expect(store.mapElements.flatMap((element) => element.role ?? [])).toEqual(['auto', 'exit'])
  })
  it('las estanterías quedan dentro de su zona y nada se solapa', () => {
    const result = generateLayout(emptyStore(), answers)
    if (!result.ok) throw new Error(result.error)
    const { mapElements } = result.store
    const overlap = (a: (typeof mapElements)[number], b: (typeof mapElements)[number]) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    const racks = mapElements.filter((item) => item.type === 'rack')
    const blocks = mapElements.filter((item) => item.type !== 'rack')
    for (const group of [racks, blocks]) group.forEach((a, i) => group.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)))
    for (const rack of racks) {
      const zone = blocks.find((item) => item.type === 'zone' && item.zoneId === rack.zoneId)!
      expect(rack.x >= zone.x && rack.y >= zone.y && rack.x + rack.width <= zone.x + zone.width && rack.y + rack.height <= zone.y + zone.height).toBe(true)
    }
  })
  it('avisa si se repite un código o un nombre de máquina', () => {
    expect(generateLayout(emptyStore(), { ...answers, zones: [answers.zones[1], answers.zones[1]] }).ok).toBe(false)
    expect(generateLayout(emptyStore(), { ...answers, machines: ['Láser', 'láser'] }).ok).toBe(false)
  })
  it('la guía salta lo que ya está hecho', () => {
    const result = generateLayout(emptyStore(), answers)
    if (!result.ok) throw new Error(result.error)
    const context = { design: true, searching: false, panel: 'search' }
    expect(advance({ kind: 'create', step: 0, hidden: false }, { ...context, store: emptyStore() }).step).toBe(0)
    expect(advance({ kind: 'create', step: 2, hidden: false }, { ...context, store: result.store }).step).toBe(4)
  })
})
