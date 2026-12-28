import { APP_NAME } from '../brand'
import CountButton from '../counter/CountButton'
import { isAvailable, packages, pileAt, positionCode, sheets, unitLocation } from '../data/labels'
import type { Filters } from '../data/search'
import type { Movement, Position, StockUnit, Store } from '../data/types'
import Icon from '../ui/Icon'
import { movementTime, Plate, Quantity, unitPlate, UnitSummary } from '../ui/parts'
import { FilterBar, SearchBox } from './Filters'

type Props = {
  store: Store; demo: boolean; query: string; onQuery: (value: string) => void; filters: Filters; onFilters: (filters: Filters) => void
  active: boolean; results: StockUnit[]; emptyPositions: Position[]
  onOpen: (unit: StockUnit) => void; onOpenPosition: (id: string) => void; onMove: (unit: StockUnit) => void; onHistory: () => void; onClear: () => void; onCounted: (count: number) => void
}

export default function SearchPanel({ store, demo, query, onQuery, filters, onFilters, active, results, emptyPositions, onOpen, onOpenPosition, onMove, onHistory, onClear, onCounted }: Props) {
  const total = results.reduce((sum, unit) => sum + unit.quantity, 0)
  return <>
    <div className="panel-search">
      <SearchBox value={query} onChange={onQuery} onSubmit={() => { (document.activeElement as HTMLElement | null)?.blur(); if (results[0]) onOpen(results[0]); else if (emptyPositions[0]) onOpenPosition(emptyPositions[0].id) }} />
      <FilterBar store={store} filters={filters} onChange={onFilters} />
    </div>
    {active ? <>
      <p className="panel-count" role="status">{results.length ? <><em>{APP_NAME}</em> <b>{sheets(total)}</b> en {packages(results.length)}</> : emptyPositions.length ? 'Sin material en ese sitio' : 'No hay material que coincida'}</p>
      <ul className="results">
        {results.map((unit) => <li key={unit.id}>
          <button className="result" onClick={() => onOpen(unit)}>{unitPlate(store, unit)}<UnitSummary store={store} unit={unit} /><Quantity value={unit.quantity} /></button>
          <button className="result-move" onClick={() => onMove(unit)} aria-label={`Mover ${unit.internalCode} desde ${unitLocation(store, unit)}`}><Icon name="move" /><span>Mover</span></button>
        </li>)}
        {emptyPositions.map((position) => <li key={position.id}><button className="result" onClick={() => onOpenPosition(position.id)}><Plate tone="quiet">{positionCode(store, position.id)}</Plate><span className="unit-summary"><strong>Hueco vacío</strong></span></button></li>)}
      </ul>
      {!results.length && !emptyPositions.length && <div className="panel-pad empty"><p>Prueba con menos palabras. Un número suelto se lee como espesor: «s275 5».</p><button className="button" onClick={onClear}>Quitar búsqueda y filtros</button></div>}
    </> : <Overview store={store} demo={demo} onCounted={onCounted} onHistory={onHistory} onOpen={onOpen} />}
  </>
}

function Overview({ store, demo, onHistory, onOpen, onCounted }: { onCounted: (count: number) => void; store: Store; demo: boolean; onHistory: () => void; onOpen: (unit: StockUnit) => void }) {
  const zones = store.zones.map((zone) => {
    const racks = new Set(store.racks.filter((rack) => rack.zoneId === zone.id).map((rack) => rack.id))
    const positions = store.positions.filter((position) => racks.has(position.rackId))
    return { zone, total: positions.length, free: positions.filter((position) => !pileAt(store, position.id).length).length }
  })
  return <div className="overview">
    <CountButton className="button-wide" useLabel={(count) => `Registrar ${sheets(count)}`} onUse={onCounted} />
    {zones.length > 0 && <section><h2>Huecos libres</h2>
      <ul className="zone-list">{zones.map(({ zone, total, free }) => <li key={zone.id}><b>{zone.code}</b><span>{zone.description}</span><meter min={0} max={total || 1} value={total - free} aria-label={`${total - free} de ${total} ocupados`} /><strong>{free} <small>de {total}</small></strong></li>)}</ul>
    </section>}
    {store.movements.length > 0 && <section><div className="section-head"><h2>Últimos movimientos</h2><button className="text-button" onClick={onHistory}>Ver historial</button></div>
      <ul className="recent">{store.movements.slice(0, 5).map((movement) => { const unit = store.stock.find((item) => item.id === movement.stockUnitId && isAvailable(item)); return <li key={movement.id}><button disabled={!unit} onClick={() => unit && onOpen(unit)}><MovementLine movement={movement} /></button></li> })}</ul>
    </section>}
    <p className="hint">{demo ? 'Demo con datos ficticios. Lo que cambies aquí no afecta a tu taller.' : 'Tu taller se guarda en este navegador.'}</p>
  </div>
}

export function MovementLine({ movement }: { movement: Movement }) {
  const verb = { 'Entrada': 'Entra en', 'Reubicación': 'Pasa a', 'Retorno': 'Vuelve a', 'Envío a máquina': 'A máquina:', 'Envío al almacén': 'Enviado a', 'Salida': 'Sale:', 'División de stock': 'Se separa a', 'Ajuste de cantidad': 'Ajuste en', 'Consumo': 'Gastado en', 'Retal guardado': 'Retal en' }[movement.movementType]
  return <><span><strong>{movement.quantity} × {movement.materialName}</strong><small>{verb} {movement.movementType === 'Consumo' ? movement.source : movement.destination}</small></span><time dateTime={movement.createdAt}>{movementTime(movement.createdAt)}</time></>
}
