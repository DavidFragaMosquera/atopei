import { familyList, familyOf, familyShort, findMaterial, formatNumber, isAvailable } from '../data/labels'
import { formatKey, type Filters } from '../data/search'
import type { Store } from '../data/types'
import Icon from '../ui/Icon'
import { FamilyMark } from '../ui/parts'

export function SearchBox({ value, onChange, onSubmit, placeholder = 'Material, espesor, lote o hueco' }: { placeholder?: string; value: string; onChange: (value: string) => void; onSubmit?: () => void }) {
  return <form className="search-box" role="search" onSubmit={(event) => { event.preventDefault(); onSubmit?.() }}>
    <Icon name="search" size={22} />
    <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label="Buscar" autoComplete="off" enterKeyHint="search" />
    {value && <button type="button" className="icon-button" onClick={() => onChange('')} aria-label="Borrar la búsqueda"><Icon name="close" /></button>}
  </form>
}

/** Solo ofrece valores que existen en el stock actual. */
export function FilterBar({ store, filters, onChange }: { store: Store; filters: Filters; onChange: (filters: Filters) => void }) {
  const materials = store.stock.filter(isAvailable).map((unit) => findMaterial(store, unit)).filter((item) => item !== undefined)
  const inFamily = materials.filter((item) => !filters.family || familyOf(item) === filters.family)
  const present = new Set(materials.map(familyOf))
  const thicknesses = [...new Set(inFamily.map((item) => item.thickness))].sort((a, b) => a - b)
  const formats = [...new Set(inFamily.map((item) => formatKey(item.length, item.width)))].sort()
  return <div className="filters">
    <div className="chips chips-family" role="group" aria-label="Familia">
      {familyList.map((family) => <button key={family} disabled={!present.has(family)} aria-pressed={filters.family === family} onClick={() => onChange({ family: filters.family === family ? undefined : family })}><FamilyMark family={family} />{familyShort[family]}</button>)}
    </div>
    <div className="filter-selects">
      <select aria-label="Espesor" value={filters.thickness ?? ''} onChange={(event) => onChange({ ...filters, thickness: event.target.value ? Number(event.target.value) : undefined })}><option value="">Espesor</option>{thicknesses.map((item) => <option key={item} value={item}>{formatNumber(item)} mm</option>)}</select>
      <select aria-label="Formato" value={filters.format ?? ''} onChange={(event) => onChange({ ...filters, format: event.target.value || undefined })}><option value="">Formato</option>{formats.map((item) => <option key={item}>{item}</option>)}</select>
    </div>
  </div>
}
export const hasFilters = (filters: Filters) => Boolean(filters.family || filters.thickness !== undefined || filters.format)
