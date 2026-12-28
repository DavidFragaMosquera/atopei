import { useEffect, useState } from 'react'
import type { MapElement, Store } from '../data/types'
import Icon, { type IconName } from '../ui/Icon'
import * as layout from './layout'
import type { Tool } from './MapCanvas'
import { positionsOf } from './shapes'

const tools: Array<[Tool, string, IconName]> = [
  ['select', 'Seleccionar', 'pointer'], ['pan', 'Desplazar', 'hand'], ['zone', 'Zona', 'zone'], ['rack', 'Estantería', 'rack'], ['floor', 'Suelo', 'floor'],
  ['machine', 'Máquina', 'machine'], ['auto', 'Almacén', 'auto'], ['exit', 'Salida', 'exit'], ['area', 'Área', 'area'], ['door', 'Acceso', 'door'], ['line', 'Línea', 'line'], ['label', 'Texto', 'text'],
]

type BarProps = { tool: Tool; onTool: (tool: Tool) => void; canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; snap: boolean; onSnap: () => void; onClose: () => void }
export function DesignBar({ tool, onTool, canUndo, canRedo, onUndo, onRedo, snap, onSnap, onClose }: BarProps) {
  return <div className="design-bar">
    <strong>Editando el plano</strong>
    <div className="design-tools" role="toolbar" aria-label="Herramientas de dibujo">
      {tools.map(([id, label, icon]) => <button key={id} data-tool={id} aria-pressed={tool === id} onClick={() => onTool(id)}><Icon name={icon} /><span>{label}</span></button>)}
      <i className="bar-gap" />
      <button onClick={onUndo} disabled={!canUndo} title="Ctrl + Z"><Icon name="undo" /><span>Deshacer</span></button>
      <button onClick={onRedo} disabled={!canRedo} title="Ctrl + Y"><Icon name="redo" /><span>Rehacer</span></button>
      <button aria-pressed={snap} onClick={onSnap}><Icon name="grid" /><span>Cuadrícula</span></button>
    </div>
    <button className="button button-primary finish-design" onClick={onClose}>Terminar</button>
  </div>
}

/** Campo que guarda al salir o con Intro, y vuelve al valor anterior si no es válido. */
function CommitField({ label, value, onCommit, type = 'text', max }: { label: string; value: string; onCommit: (value: string) => boolean; type?: string; max?: number }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const save = () => { if (draft !== value && !onCommit(draft)) setDraft(value) }
  return <label className="field">{label}<input type={type} maxLength={max} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={save} onKeyDown={(event) => { if (event.key === 'Enter') save() }} /></label>
}

type PanelProps = { store: Store; selected: MapElement[]; apply: (result: layout.LayoutResult) => boolean; onDuplicate: () => void; onRemove: () => void }
export function DesignPanel({ store, selected, apply, onDuplicate, onRemove }: PanelProps) {
  if (!selected.length) return <div className="panel-pad">
    <h2>Editar el plano</h2>
    <p>{store.zones.length ? 'Elige una herramienta y arrastra sobre el plano para dibujar. Con un toque se coloca a su tamaño habitual.' : 'Empieza por una zona: elige «Zona» y arrastra sobre el plano. Las estanterías van dentro.'}</p>
    <p>Toca un elemento para moverlo, cambiar su tamaño o editar sus datos. Las cantidades de material no cambian aquí.</p>
    <p className="hint keyboard-hint">Ctrl + Z deshace, Ctrl + D duplica, Supr elimina y Mayús añade a la selección.</p>
  </div>
  const actions = <div className="button-row">
    {selected.length === 1 && selected[0].type !== 'line' && <button className="button" onClick={() => apply(layout.patchElement(store, selected[0].id, { rotation: ((selected[0].rotation ?? 0) + 90) % 360 }))}><Icon name="rotate" size={18} />Girar</button>}
    <button className="button" onClick={onDuplicate}><Icon name="copy" size={18} />Duplicar</button>
    <button className="button button-danger" onClick={onRemove}><Icon name="trash" size={18} />Eliminar</button>
  </div>
  if (selected.length > 1) return <div className="panel-pad"><h2>{selected.length} elementos</h2><p>Arrastra cualquiera de ellos para mover el grupo.</p>{actions}</div>

  const element = selected[0]
  const zone = store.zones.find((item) => item.id === element.zoneId)
  const rack = store.racks.find((item) => item.id === element.rackId)
  const positions = positionsOf(store, rack?.id)
  const title = { zone: 'Zona', rack: element.storageMode === 'floor' ? 'Suelo' : 'Estantería', machine: 'Máquina', area: 'Área', door: 'Acceso', line: 'Línea', label: 'Texto' }[element.type]
  return <div className="panel-pad" key={element.id}>
    <h2>{title}{rack && zone ? ` ${zone.code}-${rack.number}` : element.type === 'zone' ? ` ${zone?.code}` : ''}</h2>
    {element.type !== 'line' && <CommitField label={element.type === 'label' ? 'Texto' : 'Nombre'} value={element.title} max={40} onCommit={(value) => apply(layout.renameElement(store, element, value))} />}
    {element.type === 'zone' && zone && <CommitField label="Código de zona" value={zone.code} max={3} onCommit={(value) => apply(layout.setZoneCode(store, zone.id, value))} />}
    {(element.type === 'area' || element.type === 'door') && <label className="field">Uso como destino<select value={element.role ?? ''} onChange={(event) => apply(layout.setRole(store, element.id, (event.target.value || undefined) as MapElement['role']))}><option value="">Ninguno</option><option value="auto">Almacén automatizado</option><option value="exit">Salida de material</option></select></label>}
    {rack && <>
      <div className="field-row">
        <label className="field">Zona<select value={rack.zoneId} onChange={(event) => apply(layout.setRackPlace(store, rack.id, event.target.value, rack.number))}>{store.zones.map((item) => <option key={item.id} value={item.id}>{item.code}</option>)}</select></label>
        <CommitField label="Número" type="number" value={String(rack.number)} onCommit={(value) => apply(layout.setRackPlace(store, rack.id, rack.zoneId, Number(value)))} />
        <CommitField label="Huecos" type="number" value={String(positions.length)} onCommit={(value) => apply(layout.resizeRack(store, rack.id, Number(value)))} />
      </div>
      <div className="field-row">
        <label className="field">Tipo<select value={element.storageMode ?? 'rack'} onChange={(event) => apply(layout.patchElement(store, element.id, { storageMode: event.target.value as 'rack' | 'floor' }))}><option value="rack">Estantería</option><option value="floor">Suelo</option></select></label>
        <label className="field">Huecos en<select value={element.orientation ?? 'horizontal'} onChange={(event) => apply(layout.patchElement(store, element.id, { orientation: event.target.value as 'horizontal' | 'vertical' }))}><option value="vertical">Filas</option><option value="horizontal">Columnas</option></select></label>
      </div>
    </>}
    {actions}
    {rack && <details className="more"><summary>Nombres de los huecos</summary>{positions.map((position) => <CommitField key={position.id} label={`Hueco ${String(position.number).padStart(2, '0')}`} value={position.description} max={24} onCommit={(value) => apply(layout.renamePosition(store, position.id, value))} />)}</details>}
  </div>
}
