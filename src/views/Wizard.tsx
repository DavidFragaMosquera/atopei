import { useMemo, useState } from 'react'
import { emptyStore } from '../data/storage'
import type { Store } from '../data/types'
import { generateLayout, type ZoneAnswer } from '../map/generate'
import MapCanvas from '../map/MapCanvas'
import Icon from '../ui/Icon'
import { Stepper } from '../ui/parts'

const nextCode = (zones: ZoneAnswer[]) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((letter) => !zones.some((zone) => zone.code.trim().toUpperCase() === letter)) ?? ''

export default function Wizard({ name, onBack, onCreate }: { name?: string; onBack: () => void; onCreate: (store: Store) => void }) {
  const [zones, setZones] = useState<ZoneAnswer[]>([{ code: 'A', name: '', racks: 2, slots: 5 }])
  const [machines, setMachines] = useState<string[]>([''])
  const [auto, setAuto] = useState(false)
  const [exit, setExit] = useState(true)
  const result = useMemo(() => generateLayout(emptyStore(), { zones, machines, auto, exit }), [zones, machines, auto, exit])
  const set = (index: number, patch: Partial<ZoneAnswer>) => setZones(zones.map((zone, i) => i === index ? { ...zone, ...patch } : zone))
  return <div className="wizard">
    <form onSubmit={(event) => { event.preventDefault(); if (result.ok) onCreate(result.store) }}>
      <header className="panel-head"><button type="button" className="icon-button" onClick={onBack} aria-label="Volver"><Icon name="back" /></button><h1>{name ?? 'Tu taller'}, en unas preguntas</h1></header>
      <div className="wizard-body">
        <section><h2>¿En qué zonas se divide?</h2>
          {zones.map((zone, index) => <fieldset key={index} className="zone-answer">
            <legend className="sr-only">Zona {index + 1}</legend>
            <div className="zone-answer-name"><label className="field">Código<input value={zone.code} maxLength={3} onChange={(event) => set(index, { code: event.target.value.toUpperCase() })} /></label><label className="field">Nombre<input value={zone.name} maxLength={40} placeholder="Chapa gorda, inoxidable…" onChange={(event) => set(index, { name: event.target.value })} /></label>
              {zones.length > 1 && <button type="button" className="icon-button" aria-label={`Quitar la zona ${zone.code}`} onClick={() => setZones(zones.filter((_, i) => i !== index))}><Icon name="trash" /></button>}</div>
            <div className="zone-answer-counts"><div className="field">Estanterías<Stepper label={`Estanterías de la zona ${zone.code}`} value={zone.racks} max={20} onChange={(racks) => set(index, { racks })} /></div><div className="field">Huecos en cada una<Stepper label={`Huecos por estantería en la zona ${zone.code}`} value={zone.slots} max={24} onChange={(slots) => set(index, { slots })} /></div></div>
          </fieldset>)}
          {zones.length < 20 && <button type="button" className="button" onClick={() => setZones([...zones, { code: nextCode(zones), name: '', racks: 2, slots: 5 }])}><Icon name="plus" size={18} />Añadir zona</button>}
        </section>
        <section><h2>¿Qué máquinas hay?</h2>
          {machines.map((name, index) => <div className="machine-answer" key={index}><input aria-label={`Máquina ${index + 1}`} value={name} maxLength={40} placeholder="Láser, plegadora…" onChange={(event) => setMachines(machines.map((item, i) => i === index ? event.target.value : item))} />{machines.length > 1 && <button type="button" className="icon-button" aria-label={`Quitar la máquina ${index + 1}`} onClick={() => setMachines(machines.filter((_, i) => i !== index))}><Icon name="trash" /></button>}</div>)}
          <button type="button" className="button" onClick={() => setMachines([...machines, ''])}><Icon name="plus" size={18} />Añadir máquina</button>
        </section>
        <section><h2>¿A dónde más va el material?</h2>
          <label className="check"><input type="checkbox" checked={exit} onChange={(event) => setExit(event.target.checked)} />Sale del taller: expedición o trabajo externo</label>
          <label className="check"><input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} />Hay un almacén automatizado</label>
        </section>
      </div>
      <footer className="panel-foot">{!result.ok && <p className="error" role="alert">{result.error}</p>}<button className="button button-primary button-wide" disabled={!result.ok}>Crear el plano</button><p className="hint">Después podrás mover, cambiar y añadir lo que quieras.</p></footer>
    </form>
    <div className="wizard-preview" aria-hidden="true" {...{ inert: '' }}>{result.ok && <MapCanvas still key={JSON.stringify([zones.map((zone) => [zone.racks, zone.slots]), machines.length, auto, exit])} store={result.store} marks={{}} onPick={() => {}} onDropUnit={() => {}} />}</div>
  </div>
}
