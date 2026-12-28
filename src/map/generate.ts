/** Dibuja un primer plano a partir de respuestas sencillas. El usuario lo recoloca después en el editor. */
import { addElement, patchElement, renameElement, resizeRack, setRole, setZoneCode, type LayoutResult } from './layout'
import type { Store } from '../data/types'

export type ZoneAnswer = { code: string; name: string; racks: number; slots: number }
export type Answers = { zones: ZoneAnswer[]; machines: string[]; auto: boolean; exit: boolean }

const RACK = 190
const GAP = 12
const MARGIN = 30
const MAX_WIDTH = 1240

export function generateLayout(empty: Store, answers: Answers): LayoutResult {
  if (!answers.zones.length) return { ok: false, error: 'Añade al menos una zona.' }
  let store = empty
  let error = ''
  const run = (result: LayoutResult) => { if (result.ok) store = result.store; else error ||= result.error; return result.ok ? result.ids?.[0] : undefined }
  const element = (id?: string) => store.mapElements.find((item) => item.id === id)!

  let x = 0
  let y = 0
  let rowHeight = 0
  const place = (width: number, height: number) => {
    if (x && x + width > MAX_WIDTH) { x = 0; y += rowHeight + MARGIN; rowHeight = 0 }
    const spot = { x, y, width, height }
    x += width + MARGIN
    rowHeight = Math.max(rowHeight, height)
    return spot
  }
  const newRow = () => { if (x) { x = 0; y += rowHeight + MARGIN; rowHeight = 0 } }

  for (const zone of answers.zones) {
    if (!Number.isInteger(zone.racks) || zone.racks < 1 || zone.racks > 20) return { ok: false, error: `La zona ${zone.code || 'sin código'} necesita entre 1 y 20 estanterías.` }
    const columns = zone.racks > 5 ? Math.ceil(zone.racks / Math.ceil(zone.racks / 5)) : zone.racks
    const rackHeight = Math.min(480, 40 + Math.max(2, zone.slots) * 36)
    const rows = Math.ceil(zone.racks / columns)
    const spot = place(Math.max(240, columns * (RACK + GAP) - GAP + 40), 50 + rows * (rackHeight + GAP) + 8)
    const zoneId = run(addElement(store, 'zone', spot))
    if (error) break
    const drawn = element(zoneId)
    run(setZoneCode(store, drawn.zoneId!, zone.code))
    run(renameElement(store, drawn, zone.name.trim() || `Zona ${zone.code.trim().toUpperCase()}`))
    for (let i = 0; i < zone.racks && !error; i += 1) {
      const rackId = run(addElement(store, 'rack', { x: spot.x + 20 + (i % columns) * (RACK + GAP), y: spot.y + 50 + Math.floor(i / columns) * (rackHeight + GAP), width: RACK, height: rackHeight }))
      if (!error) run(resizeRack(store, element(rackId).rackId!, zone.slots))
      if (!error) run(patchElement(store, rackId!, { orientation: 'vertical' }))
    }
    if (error) break
  }
  newRow()
  for (const name of answers.machines.map((item) => item.trim()).filter(Boolean)) {
    if (error) break
    const id = run(addElement(store, 'machine', place(210, 120)))
    if (!error) run(renameElement(store, element(id), name))
  }
  const destination = (type: 'area' | 'door', role: 'auto' | 'exit', title: string) => {
    if (error) return
    const id = run(addElement(store, type, place(170, 120)))
    if (!error) run(renameElement(store, element(id), title))
    if (!error) run(setRole(store, id!, role))
  }
  if (answers.auto) destination('area', 'auto', 'Almacén automatizado')
  if (answers.exit) destination('door', 'exit', 'Salida')
  return error ? { ok: false, error } : { ok: true, store }
}
