import { useMemo, useState } from 'react'
import { familyList, familyOf, families, familyShort, formatNumber, guessFamily, materialName, today } from '../data/labels'
import { materialShortcuts, parseQuery, searchMaterials, type MaterialFilters } from '../data/search'
import { suggestReference } from '../data/stock'
import type { Material, MaterialChoice, StockUnit, Store, UnitDetails, UnitType } from '../data/types'
import { FamilyMark } from './parts'

export type MaterialDraft = { mode: 'pick'; materialId?: string } | { mode: 'new'; name: string; category: string; familyChosen?: boolean; thickness: string; length: string; width: string }
/** Una lista de más de seis ya no se lee de un vistazo. */
const MAX_OPTIONS = 6
type NewDraft = Extract<MaterialDraft, { mode: 'new' }>
export const newMaterialDraft = (): NewDraft => ({ mode: 'new', name: '', category: families.hierro, thickness: '', length: '', width: '' })
export const toChoice = (draft: MaterialDraft): MaterialChoice => draft.mode === 'pick'
  ? { materialId: draft.materialId ?? '' }
  : { newMaterial: { name: draft.name, category: draft.category, thickness: Number(draft.thickness.replace(',', '.')), length: Number(draft.length), width: Number(draft.width) } }

export function FamilyPicker({ value, onChange }: { value: string; onChange: (category: string) => void }) {
  return <div className="chips chips-family" role="group" aria-label="Familia">{familyList.map((family) => <button type="button" key={family} aria-pressed={value === families[family]} onClick={() => onChange(families[family])}><FamilyMark family={family} />{familyShort[family]}</button>)}</div>
}

export function MaterialPicker({ store, draft, onChange }: { store: Store; draft: MaterialDraft; onChange: (draft: MaterialDraft) => void }) {
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<MaterialFilters>({})
  const [open, setOpen] = useState(draft.mode === 'pick' && !draft.materialId)
  const searching = Boolean(search.trim() || filters.family || filters.name || filters.thickness !== undefined)
  const shortcuts = useMemo(() => materialShortcuts(store), [store])
  const options = useMemo(() => searchMaterials(store, search, filters).sort((a, b) => a.name.localeCompare(b.name) || a.thickness - b.thickness || a.length - b.length), [store, search, filters])

  if (draft.mode === 'new') {
    const set = (patch: Partial<Extract<MaterialDraft, { mode: 'new' }>>) => onChange({ ...draft, ...patch })
    const filled = draft.name && draft.thickness && draft.length && draft.width
    return <fieldset className="material-new">
      <legend>Material nuevo</legend>
      <label className="field">Calidad<input value={draft.name} maxLength={60} onChange={(event) => { const guess = guessFamily(event.target.value); set({ name: event.target.value, ...(guess && !draft.familyChosen ? { category: families[guess] } : {}) }) }} placeholder="S275JR DEC, como en la etiqueta" /></label>
      <div className="field">Familia<FamilyPicker value={draft.category} onChange={(category) => set({ category, familyChosen: true })} /></div>
      <div className="field-row">
        <label className="field">Espesor (mm)<input inputMode="decimal" value={draft.thickness} onChange={(event) => set({ thickness: event.target.value })} /></label>
        <label className="field">Largo (mm)<input inputMode="numeric" value={draft.length} onChange={(event) => set({ length: event.target.value })} /></label>
        <label className="field">Ancho (mm)<input inputMode="numeric" value={draft.width} onChange={(event) => set({ width: event.target.value })} /></label>
      </div>
      {filled && <p className="hint">Referencia: {suggestReference({ name: draft.name, thickness: Number(draft.thickness.replace(',', '.')), length: Number(draft.length), width: Number(draft.width) })}</p>}
      {store.materials.length > 0 && <button type="button" className="text-button" onClick={() => { onChange({ mode: 'pick' }); setOpen(true) }}>Elegir uno del catálogo</button>}
    </fieldset>
  }

  const chosen = store.materials.find((item) => item.id === draft.materialId)
  if (chosen && !open) return <div className="field">Material
    <button type="button" className="material-chosen" onClick={() => setOpen(true)}>
      <span><strong><FamilyMark family={familyOf(chosen)} />{materialName(chosen)}</strong><small>{chosen.length} × {chosen.width}</small></span><em>Cambiar</em>
    </button>
  </div>
  const choose = (item: Material) => { onChange({ mode: 'pick', materialId: item.id }); setOpen(false); setSearch(''); setFilters({}) }
  const inFamily = store.materials.filter((item) => item.active && (!filters.family || familyOf(item) === filters.family))
  const names = [...new Set(inFamily.map((item) => item.name))].sort()
  const thicknesses = [...new Set(inFamily.filter((item) => !filters.name || item.name === filters.name).map((item) => item.thickness))].sort((a, b) => a - b)
  const row = (item: Material, note?: string) => <button type="button" key={item.id} onClick={() => choose(item)}><span>{note && <small>{note}</small>}<strong><FamilyMark family={familyOf(item)} />{materialName(item)}</strong></span><small>{item.length} × {item.width}</small></button>
  return <div className="material-pick">
    <h3>Material</h3>
    {!searching && (shortcuts.last || shortcuts.most) && <div className="material-options shortcuts">{shortcuts.last && row(shortcuts.last, 'El último que entró')}{shortcuts.most && row(shortcuts.most, 'El que más usas')}</div>}
    <div className="material-search">
      <label className="field">Buscar otro<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="s275 5, 3000x1500 o referencia" autoComplete="off" onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (searching && options.length === 1) choose(options[0]) } }} /></label>
      <div className="chips chips-family" role="group" aria-label="Filtrar por familia">{familyList.map((family) => <button type="button" key={family} disabled={!store.materials.some((item) => familyOf(item) === family)} aria-pressed={filters.family === family} onClick={() => setFilters({ family: filters.family === family ? undefined : family })}><FamilyMark family={family} />{familyShort[family]}</button>)}</div>
      <div className="filter-selects">
        <select aria-label="Filtrar por material" value={filters.name ?? ''} onChange={(event) => setFilters({ ...filters, name: event.target.value || undefined, thickness: undefined })}><option value="">Material</option>{names.map((name) => <option key={name}>{name}</option>)}</select>
        <select aria-label="Filtrar por espesor" value={filters.thickness ?? ''} onChange={(event) => setFilters({ ...filters, thickness: event.target.value ? Number(event.target.value) : undefined })}><option value="">Espesor</option>{thicknesses.map((value) => <option key={value} value={value}>{formatNumber(value)} mm</option>)}</select>
      </div>
      {searching && <div className="material-options" aria-label="Materiales encontrados">
        {options.slice(0, MAX_OPTIONS).map((item) => row(item))}
        {options.length > MAX_OPTIONS && <p className="hint">Y {options.length - MAX_OPTIONS} más. Afina con el espesor o el material.</p>}
        {!options.length && <p className="hint">No está en el catálogo. Créalo y la próxima vez saldrá aquí.</p>}
      </div>}
    </div>
    <button type="button" className="text-button" onClick={() => { const { sizes, thickness } = parseQuery(search, store); onChange({ ...newMaterialDraft(), ...(filters.family ? { category: families[filters.family], familyChosen: true } : {}), name: filters.name ?? '', thickness: String(filters.thickness ?? thickness[0] ?? '').replace('.', ','), length: String(sizes[0]?.[0] ?? ''), width: String(sizes[0]?.[1] ?? '') }) }}>Crear un material nuevo</button>
  </div>
}

export type DetailsDraft = { unitType: UnitType; batch: string; supplier: string; labelReference: string; heat: string; entryDate: string; observations: string; remnantLength: string; remnantWidth: string }
export const detailsOf = (unit: StockUnit): DetailsDraft => ({
  unitType: unit.unitType, batch: unit.batch ?? '', supplier: unit.supplier ?? '', labelReference: unit.labelReference ?? '', heat: unit.heat ?? '', entryDate: unit.entryDate ?? '',
  observations: unit.observations ?? '', remnantLength: String(unit.remnantLength ?? ''), remnantWidth: String(unit.remnantWidth ?? ''),
})
export const emptyDetails = (unitType: UnitType = 'Paquete'): DetailsDraft => ({ unitType, batch: '', supplier: '', labelReference: '', heat: '', entryDate: today(), observations: '', remnantLength: '', remnantWidth: '' })
export const toDetails = (draft: DetailsDraft, quantity: number): UnitDetails => ({
  quantity, unitType: draft.unitType, batch: draft.batch, supplier: draft.supplier, labelReference: draft.labelReference, heat: draft.heat, entryDate: draft.entryDate, observations: draft.observations,
  remnantLength: Number(draft.remnantLength) || undefined, remnantWidth: Number(draft.remnantWidth) || undefined,
})

const types: Array<[UnitType, string]> = [['Paquete', 'Paquete'], ['Chapa individual', 'Chapa suelta'], ['Cliente', 'De cliente'], ['Sobrante', 'Sobrante']]
export function TypePicker({ draft, onChange }: { draft: DetailsDraft; onChange: (draft: DetailsDraft) => void }) {
  return <>
    <div className="field">Tipo<div className="segmented segmented-grid">{types.map(([value, label]) => <button type="button" key={value} aria-pressed={draft.unitType === value} onClick={() => onChange({ ...draft, unitType: value })}>{label}</button>)}</div></div>
    {draft.unitType === 'Sobrante' && <div className="field-row">
      <label className="field">Largo real (mm)<input inputMode="numeric" value={draft.remnantLength} onChange={(event) => onChange({ ...draft, remnantLength: event.target.value })} /></label>
      <label className="field">Ancho real (mm)<input inputMode="numeric" value={draft.remnantWidth} onChange={(event) => onChange({ ...draft, remnantWidth: event.target.value })} /></label>
    </div>}
  </>
}
/** Los datos de la etiqueta del paquete, para copiarlos tal como vienen impresos. */
export function LabelFields({ store, draft, onChange }: { store: Store; draft: DetailsDraft; onChange: (draft: DetailsDraft) => void }) {
  const suppliers = [...new Set(store.stock.flatMap((unit) => unit.supplier ?? []))].sort()
  const field = (key: 'batch' | 'supplier' | 'labelReference' | 'heat', label: string, list?: string) =>
    <label className="field">{label}<input maxLength={60} autoComplete="off" list={list} value={draft[key]} onChange={(event) => onChange({ ...draft, [key]: event.target.value })} /></label>
  return <>
    {field('batch', 'Lote')}
    {field('supplier', 'Proveedor', 'proveedores')}<datalist id="proveedores">{suppliers.map((item) => <option key={item} value={item} />)}</datalist>
    <label className="field">Fecha de entrada<input type="date" max={today()} value={draft.entryDate} onChange={(event) => onChange({ ...draft, entryDate: event.target.value })} /></label>
    <div className="field-row">{field('labelReference', 'Referencia')}{field('heat', 'Colada')}</div>
    <label className="field">Observaciones<textarea rows={2} maxLength={240} value={draft.observations} onChange={(event) => onChange({ ...draft, observations: event.target.value })} /></label>
  </>
}
