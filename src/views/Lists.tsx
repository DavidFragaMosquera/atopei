import { useMemo, useState } from 'react'
import { familyOf, findMaterial, isAvailable, packages, sheets, unitFormat, unitMaterialName } from '../data/labels'
import { remnantsFor, type Filters } from '../data/search'
import type { MovementType, StockUnit, Store } from '../data/types'
import { FilterBar, SearchBox } from '../panels/Filters'
import Icon from '../ui/Icon'
import RemnantShape, { remnantScale } from '../ui/RemnantShape'
import { FamilyMark, movementTime, unitPlate } from '../ui/parts'

type Sort = 'place' | 'material' | 'quantity' | 'recent'
type InventoryProps = { store: Store; units: StockUnit[]; query: string; onQuery: (value: string) => void; filters: Filters; onFilters: (filters: Filters) => void; onOpen: (unit: StockUnit) => void }
export function Inventory({ store, units, query, onQuery, filters, onFilters, onOpen }: InventoryProps) {
  const [sort, setSort] = useState<Sort>('place')
  const rows = useMemo(() => {
    const thickness = (unit: StockUnit) => findMaterial(store, unit)?.thickness ?? 0
    if (sort === 'place') return units
    return [...units].sort((a, b) => sort === 'quantity' ? b.quantity - a.quantity
      : sort === 'recent' ? (b.placedAt ?? '').localeCompare(a.placedAt ?? '')
        : (findMaterial(store, a)?.name ?? '').localeCompare(findMaterial(store, b)?.name ?? '') || thickness(a) - thickness(b))
  }, [units, sort, store])
  return <div className="view">
    <h1>Inventario</h1>
    <div className="view-tools"><SearchBox value={query} onChange={onQuery} /><FilterBar store={store} filters={filters} onChange={onFilters} />
      <select aria-label="Ordenar" value={sort} onChange={(event) => setSort(event.target.value as Sort)}><option value="place">Ordenar por ubicación</option><option value="material">Ordenar por material</option><option value="quantity">Ordenar por cantidad</option><option value="recent">Ordenar por fecha</option></select></div>
    <p className="panel-count" role="status"><b>{sheets(units.reduce((sum, unit) => sum + unit.quantity, 0))}</b> en {packages(units.length)}</p>
    {rows.length ? <table className="table"><thead><tr><th>Ubicación</th><th>Material</th><th>Formato</th><th className="num">Cantidad</th><th>Lote</th><th>Tipo</th><th>Código</th></tr></thead>
      <tbody>{rows.map((unit) => <tr key={unit.id} onClick={() => onOpen(unit)}>
        <td data-cell="place">{unitPlate(store, unit)}</td>
        <td data-cell="main"><button className="row-button" onClick={(event) => { event.stopPropagation(); onOpen(unit) }}><FamilyMark family={familyOf(findMaterial(store, unit))} />{unitMaterialName(store, unit)}</button></td>
        <td data-cell="sub">{unitFormat(store, unit)}</td><td data-cell="qty" className="num"><b>{unit.quantity}</b></td><td data-cell="extra">{unit.batch}</td><td data-cell="hide">{unit.unitType === 'Cliente' ? 'De cliente' : unit.unitType}</td><td data-cell="hide">{unit.internalCode}</td>
      </tr>)}</tbody></table> : <div className="empty"><p>No hay material que coincida con la búsqueda.</p><button className="button" onClick={() => { onQuery(''); onFilters({}) }}>Quitar búsqueda y filtros</button></div>}
  </div>
}

export function Remnants({ store, onOpen, onRegister }: { store: Store; onOpen: (unit: StockUnit) => void; onRegister: () => void }) {
  const [length, setLength] = useState('')
  const [width, setWidth] = useState('')
  const [filters, setFilters] = useState<{ material: string; thickness: string }>({ material: '', thickness: '' })
  const all = store.stock.filter((unit) => isAvailable(unit) && unit.unitType === 'Sobrante')
  const materials = [...new Set(all.map((unit) => findMaterial(store, unit)?.name ?? ''))].sort()
  const thicknesses = [...new Set(all.map((unit) => findMaterial(store, unit)?.thickness ?? 0))].sort((a, b) => a - b)
  const units = remnantsFor(all, Number(length), Number(width)).filter((unit) => {
    const material = findMaterial(store, unit)
    return (!filters.material || material?.name === filters.material) && (!filters.thickness || material?.thickness === Number(filters.thickness))
  })
  const scale = remnantScale(all.flatMap((unit) => [unit.remnantLength ?? 0, unit.remnantWidth ?? 0]))
  const piece = [Number(length) || 0, Number(width) || 0].sort((a, b) => b - a)
  return <div className="view">
    <div className="view-head"><h1>Sobrantes</h1><button className="button button-primary" onClick={onRegister}><Icon name="plus" size={18} />Registrar sobrante</button></div>
    <div className="view-tools piece-tools">
      <label className="field">Material<select value={filters.material} onChange={(event) => setFilters({ ...filters, material: event.target.value })}><option value="">Todos</option>{materials.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="field">Espesor<select value={filters.thickness} onChange={(event) => setFilters({ ...filters, thickness: event.target.value })}><option value="">Todos</option>{thicknesses.map((item) => <option key={item} value={item}>{item} mm</option>)}</select></label>
      <label className="field">Pieza, largo (mm)<input inputMode="numeric" value={length} onChange={(event) => setLength(event.target.value.replace(/\D/g, ''))} /></label>
      <label className="field">Pieza, ancho (mm)<input inputMode="numeric" value={width} onChange={(event) => setWidth(event.target.value.replace(/\D/g, ''))} /></label>
    </div>
    <p className="panel-count" role="status">{units.length === 0 ? 'Ningún sobrante cubre esa pieza' : piece[0] ? `${units.length} de ${all.length} sobrantes cubren esa pieza, el más ajustado primero` : `${all.length} sobrantes, de menor a mayor`}</p>
    <ul className="remnants">{units.map((unit) => {
      return <li key={unit.id}><button onClick={() => onOpen(unit)}>
        <RemnantShape family={familyOf(findMaterial(store, unit))} size={[unit.remnantLength ?? 0, unit.remnantWidth ?? 0]} piece={[piece[0], piece[1]]} scale={scale} />
        <strong>{unit.remnantLength} × {unit.remnantWidth}</strong><span><FamilyMark family={familyOf(findMaterial(store, unit))} />{unitMaterialName(store, unit)}{unit.quantity > 1 ? `, ${unit.quantity} chapas` : ''}</span>{unitPlate(store, unit)}
      </button></li>
    })}</ul>
  </div>
}

const types: MovementType[] = ['Entrada', 'Reubicación', 'Envío a máquina', 'Envío al almacén', 'Consumo', 'Retorno', 'Retal guardado', 'Salida', 'Ajuste de cantidad']
export function History({ store, onOpen }: { store: Store; onOpen: (unit: StockUnit) => void }) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [days, setDays] = useState('30')
  const since = days ? Date.now() - Number(days) * 86400000 : 0
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = store.movements.filter((item) => (!type || item.movementType === type) && Date.parse(item.createdAt) >= since
    && words.every((word) => `${item.materialName} ${item.unitCode} ${item.source} ${item.destination} ${item.notes ?? ''}`.toLowerCase().includes(word)))
  return <div className="view">
    <h1>Historial</h1>
    <div className="view-tools"><SearchBox value={query} onChange={setQuery} placeholder="Material, código o ubicación" /><div className="filter-selects"><select aria-label="Tipo de movimiento" value={type} onChange={(event) => setType(event.target.value)}><option value="">Todos los movimientos</option>{types.map((item) => <option key={item}>{item}</option>)}</select>
      <select aria-label="Periodo" value={days} onChange={(event) => setDays(event.target.value)}><option value="1">Últimas 24 horas</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="">Desde el principio</option></select></div></div>
    <p className="panel-count" role="status">{rows.length === 1 ? '1 movimiento' : `${rows.length} movimientos`}</p>
    {rows.length ? <table className="table table-history"><thead><tr><th>Fecha</th><th>Movimiento</th><th>Material</th><th className="num">Cantidad</th><th>Desde</th><th>A</th><th>Código</th></tr></thead>
      <tbody>{rows.map((item) => { const unit = store.stock.find((entry) => entry.id === item.stockUnitId); return <tr key={item.id} onClick={() => unit && onOpen(unit)}>
        <td data-cell="extra">{movementTime(item.createdAt)}</td><td data-cell="sub">{item.movementType}{item.partial ? ' parcial' : ''}{item.movementType === 'Ajuste de cantidad' && <small>{item.notes}</small>}</td>
        <td data-cell="main"><button className="row-button" disabled={!unit} onClick={(event) => { event.stopPropagation(); if (unit) onOpen(unit) }}>{item.materialName}</button></td>
        <td data-cell="qty" className="num"><b>{item.quantity}</b></td><td data-cell="from">{item.source}</td><td data-cell="to">{item.destination}</td><td data-cell="hide">{item.unitCode}</td>
      </tr> })}</tbody></table> : <div className="empty"><p>No hay movimientos con esos filtros.</p></div>}
  </div>
}
