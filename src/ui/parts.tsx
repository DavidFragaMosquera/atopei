import { useEffect, useRef, type ReactNode } from 'react'
import { families, familyOf, findMaterial, formatNumber, unitFormat, unitLocation, unitMaterialName, type Family } from '../data/labels'
import type { StockUnit, Store } from '../data/types'
import Icon from './Icon'

/** Placa de ubicación, como las rotuladas en la nave. */
export const Plate = ({ children, tone = 'dark' }: { children: ReactNode; tone?: 'dark' | 'found' | 'go' | 'quiet' }) => <span className={`plate plate-${tone}`}>{children}</span>

export const FamilyMark = ({ family }: { family: Family }) => <i className={`family-mark fam-${family}`} title={families[family]} />

export function UnitSummary({ store, unit }: { store: Store; unit: StockUnit }) {
  return <span className="unit-summary">
    <strong><FamilyMark family={familyOf(findMaterial(store, unit))} />{unitMaterialName(store, unit)}</strong>
    <small>{unitFormat(store, unit)}{unit.unitType === 'Sobrante' ? ', sobrante' : unit.unitType === 'Cliente' ? ', de cliente' : ''}{unit.batch && <>, <span>lote {unit.batch}</span></>}</small>
  </span>
}

export const Quantity = ({ value }: { value: number }) => <span className="quantity"><b>{formatNumber(value)}</b><small>{value === 1 ? 'chapa' : 'chapas'}</small></span>

export const unitPlate = (store: Store, unit: StockUnit, tone?: 'dark' | 'found') => <Plate tone={tone ?? (unit.locationType === 'physical' ? 'dark' : 'quiet')}>{unitLocation(store, unit)}</Plate>

export function Stepper({ value, min = 1, max, onChange, label }: { value: number; min?: number; max?: number; onChange: (value: number) => void; label: string }) {
  const clamp = (next: number) => Math.max(min, Math.min(max ?? 99999, next))
  return <div className="stepper">
    <button type="button" aria-label="Quitar una" disabled={value <= min} onClick={() => onChange(clamp((value || min) - 1))}><Icon name="minus" /></button>
    <input type="number" inputMode="numeric" aria-label={label} min={min} max={max} value={Number.isNaN(value) || (!value && min > 0) ? '' : value} onChange={(event) => onChange(event.target.value === '' ? NaN : Math.floor(Number(event.target.value)))} onFocus={(event) => event.target.select()} />
    <button type="button" aria-label="Añadir una" disabled={max !== undefined && value >= max} onClick={() => onChange(clamp((value || 0) + 1))}><Icon name="plus" /></button>
  </div>
}

export function Dialog({ title, onClose, children, side = false, wide = false }: { wide?: boolean; title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return <dialog ref={ref} className={`dialog ${side ? 'dialog-side' : ''} ${wide ? 'dialog-wide' : ''}`} aria-label={title} onCancel={(event) => { event.preventDefault(); onClose() }} onPointerDown={(event) => { if (event.target === ref.current) onClose() }}>
    <div className="dialog-body">
      <header className="dialog-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Cerrar"><Icon name="close" /></button></header>
      {children}
    </div>
  </dialog>
}

export const movementTime = (value: string) => new Date(value).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
