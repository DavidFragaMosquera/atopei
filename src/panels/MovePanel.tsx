import CountButton from '../counter/CountButton'
import { destinationLabel, pileAt, sheets, unitLocation } from '../data/labels'
import { suggestPositions } from '../data/search'
import { sameLocation } from '../data/stock'
import type { Destination, StockUnit, Store } from '../data/types'
import Suggestions from './Suggestions'
import Icon from '../ui/Icon'
import { Plate, Stepper, UnitSummary } from '../ui/parts'

const exits = ['Expedición', 'Trabajo externo', 'Chatarra']
type Props = { store: Store; unit: StockUnit; quantity: number; onQuantity: (value: number) => void; destination?: Destination; onDestination: (destination: Destination) => void; onCancel: () => void; onConfirm: () => void }

export default function MovePanel({ store, unit, quantity, onQuantity, destination, onDestination, onCancel, onConfirm }: Props) {
  const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= unit.quantity
  const half = Math.floor(unit.quantity / 2)
  const above = unit.locationType === 'physical' && unit.positionId ? pileAt(store, unit.positionId).findIndex((item) => item.id === unit.id) : 0
  const below = destination?.type === 'physical' ? pileAt(store, destination.positionId!).filter((item) => item.id !== unit.id).length : 0
  const others: Array<{ label: string; destination: Destination }> = [
    ...store.machines.filter((item) => item.active).map((item) => ({ label: item.name, destination: { type: 'machine' as const, name: item.name } })),
    ...(store.mapElements.some((item) => item.role === 'auto') ? [{ label: 'Almacén automatizado', destination: { type: 'auto' as const, name: 'Almacén automatizado' } }] : []),
    ...(unit.status === 'out' ? [] : [{ label: 'Salida', destination: { type: 'exit' as const, name: exits[0] } }]),
  ].filter((item) => !sameLocation(unit, item.destination))
  const isChosen = (item: Destination) => destination?.type === item.type && (item.type !== 'machine' || destination.name === item.name)
  return <form className="move-panel" onSubmit={(event) => { event.preventDefault(); if (valid && destination) onConfirm() }}>
    <header className="panel-head"><h2>Mover</h2><button type="button" className="button button-small" onClick={onCancel}>Cancelar</button></header>
    <div className="move-scroll">
      <div className="move-unit"><UnitSummary store={store} unit={unit} /></div>
      {above > 0 && <p className="notice">Tiene {above === 1 ? '1 paquete' : `${above} paquetes`} encima.</p>}
      <div className="route"><span><small>Desde</small><Plate>{unitLocation(store, unit)}</Plate></span><Icon name="move" /><span><small>A</small>{destination ? <Plate tone="go">{destinationLabel(store, destination)}</Plate> : <em>Toca el destino en el plano</em>}</span></div>
      {below > 0 && <p className="notice">Quedará encima de {below === 1 ? 'otro paquete' : `otros ${below} paquetes`}.</p>}
      <Suggestions store={store} options={suggestPositions(store, unit.materialId, unit.status === 'active' ? unit.positionId : undefined)} chosen={destination?.positionId} onPick={(positionId) => onDestination({ type: 'physical', positionId })} />
      {destination?.type === 'exit' && <div className="field">Motivo de la salida<div className="segmented">{exits.map((name) => <button type="button" key={name} aria-pressed={destination.name === name} onClick={() => onDestination({ type: 'exit', name })}>{name}</button>)}</div></div>}
      <div className="field">Cantidad
        <div className="quantity-row">
          <Stepper value={quantity} max={unit.quantity} onChange={onQuantity} label="Cantidad a mover" />
          {unit.quantity > 1 && <div className="segmented"><button type="button" aria-pressed={quantity === unit.quantity} onClick={() => onQuantity(unit.quantity)}>Todo, {unit.quantity}</button>{half > 0 && <button type="button" aria-pressed={quantity === half} onClick={() => onQuantity(half)}>Mitad, {half}</button>}</div>}
          {unit.quantity > 1 && <CountButton className="grow" useLabel={(count) => `Mover ${count}`} onUse={onQuantity} />}
        </div>
        {!valid && <p className="error" role="alert">{quantity > unit.quantity ? `En este paquete solo constan ${unit.quantity}. Si hay más, corrige antes su cantidad en la ficha.` : `Escribe una cantidad entre 1 y ${unit.quantity}.`}</p>}
      </div>
      <div className="field">Otros destinos<div className="chips">{others.map((item) => <button type="button" key={item.label} aria-pressed={isChosen(item.destination)} onClick={() => onDestination(item.destination)}>{item.label}</button>)}</div></div>
    </div>
    <footer className="panel-foot"><button className="button button-primary button-wide" disabled={!valid || !destination}>{destination && valid ? `Mover ${sheets(quantity)} a ${destinationLabel(store, destination)}` : 'Elige un destino'}</button></footer>
  </form>
}
