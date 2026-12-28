import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { destinationLabel, pileAt, positionCode, unitLocation, unitMaterialName } from './data/labels'
import { searchPositions, searchUnits, type Filters } from './data/search'
import { seedStore } from './data/seed'
import { addStock, editUnit, finishJob, moveStock, sameLocation } from './data/stock'
import { APP_NAME } from './brand'
import { cleanName, EMERGENCY_KEY, emptyStore, isEmpty, lastWorkspace, loadStore, migrateStore, rememberWorkspace, saveStore, storeKeys, visit, type Workspace } from './data/storage'
import { advance, guides, loadGuide, saveGuide, type GuideKind, type GuideState, type GuideStep } from './guide'
import type { Destination, MapElementType, StockUnit, Store, UnitType } from './data/types'
import { DesignBar, DesignPanel } from './map/DesignPanel'
import * as layout from './map/layout'
import MapCanvas, { type PlaceRef, type Tool } from './map/MapCanvas'
import { foundPlaces, hailOf, markOf, placeOf as findPlace } from './map/places'
import type { MapMarks } from './map/shapes'
import { hasFilters } from './panels/Filters'
import FinishPanel, { type FinishTarget } from './panels/FinishPanel'
import MovePanel from './panels/MovePanel'
import PlacePanel from './panels/PlacePanel'
import RegisterPanel, { type RegisterDraft } from './panels/RegisterPanel'
import SearchPanel from './panels/SearchPanel'
import UnitDialog from './panels/UnitDialog'
import Icon, { type IconName } from './ui/Icon'
import { BrandMark } from './ui/Brand'
import GuideBar from './ui/GuideBar'
import { History, Inventory, Remnants } from './views/Lists'
import Settings from './views/Settings'
import Landing from './views/Landing'
import Wizard from './views/Wizard'

type View = 'map' | 'inventory' | 'remnants' | 'history' | 'settings'
type Panel =
  | { kind: 'search' }
  | { kind: 'place'; place: PlaceRef; focusId?: string; justAdded?: boolean }
  | { kind: 'move'; unitId: string; quantity: number; destination?: Destination }
  | { kind: 'finish'; unitId: string; restId?: string; remnantId?: string; target: FinishTarget }
  | { kind: 'register'; positionId?: string; unitType?: UnitType; quantity?: number; like?: StockUnit }
type Toast = { id: number; message: string; error?: boolean; undo?: Store }

const nav: Array<[View, string, IconName]> = [['map', 'Plano', 'map'], ['inventory', 'Inventario', 'list'], ['remnants', 'Sobrantes', 'offcut'], ['history', 'Historial', 'history']]

export default function App() {
  const [workspace, setWorkspace] = useState<Workspace>(() => lastWorkspace() ?? 'demo')
  const [screen, setScreen] = useState<'welcome' | 'wizard' | 'app'>(() => visit.isOpen() && lastWorkspace() ? 'app' : 'welcome')
  const [guide, setGuideState] = useState<GuideState | null>(loadGuide)
  const [wantsGuide, setWantsGuide] = useState(true)
  const [newName, setNewName] = useState<string>()
  const [store, setStore] = useState<Store>(() => loadStore(lastWorkspace() ?? 'demo'))
  const [view, setView] = useState<View>('map')
  const [panel, setPanel] = useState<Panel>({ kind: 'search' })
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Filters>({})
  const [detailId, setDetailId] = useState<string>()
  /** Resultado de contar un paquete desde el plano: abre su ficha con la corrección preparada. */
  const [counted, setCounted] = useState<number>()
  const [toast, setToast] = useState<Toast>()
  const [fitSignal, setFitSignal] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [design, setDesign] = useState(false)
  const [tool, setTool] = useState<Tool>('select')
  const [snap, setSnap] = useState(true)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [past, setPast] = useState<layout.Layout[]>([])
  const [future, setFuture] = useState<layout.Layout[]>([])
  const toastId = useRef(0)
  /** Registro a medias: sobrevive a cambiar de pantalla, no a cancelar. */
  const draft = useRef<RegisterDraft>()

  const notify = useCallback((message: string, options: Partial<Toast> = {}) => { toastId.current += 1; setToast({ id: toastId.current, message, ...options }) }, [])
  const commit = useCallback((next: Store, message?: string, undo?: Store) => {
    setStore(next)
    if (!saveStore(workspace, next)) notify('No se ha podido guardar en este navegador. Descarga una copia desde Ajustes.', { error: true })
    else if (message) notify(message, { undo })
    else setToast(undefined)
  }, [notify, workspace])
  const setGuide = useCallback((next: GuideState | null) => { setGuideState(next); saveGuide(next) }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(undefined), toast.undo ? 9000 : 5000)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => { document.title = screen === 'app' ? `${store.name ?? 'Mi taller'} · ${APP_NAME}` : `${APP_NAME} El material de tu taller de corte láser, a la vista` }, [screen, store.name])
  // Otra pestaña ha guardado cambios: se muestran aquí también.
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === storeKeys[workspace]) { setStore(loadStore(workspace)); setToast(undefined) } }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [workspace])

  const searching = Boolean(query.trim()) || hasFilters(filters)
  const results = useMemo(() => searchUnits(store, query, filters), [store, query, filters])
  const emptyPositions = useMemo(() => hasFilters(filters) ? [] : searchPositions(store, query).filter((item) => !pileAt(store, item.id).length), [store, query, filters])

  const placeOf = (unit: StockUnit): PlaceRef => findPlace(store, unit)

  const go = (next: View) => { setView(next); setExpanded(false); if (next !== 'map') { setDesign(false); setPanel((now) => now.kind === 'register' ? now : { kind: 'search' }) } }
  const toMap = (next: Panel) => { setView('map'); setDesign(false); setDetailId(undefined); setCounted(undefined); setExpanded(false); setPanel(next) }
  const openUnit = (unit: StockUnit) => {
    const place = placeOf(unit)
    if (markOf(place)) toMap({ kind: 'place', place, focusId: unit.id })
    else notify(`${unitLocation(store, unit)} no está dibujado en el plano.`, { error: true })
  }
  const startMove = (unit: StockUnit, destination?: Destination) => {
    toMap({ kind: 'move', unitId: unit.id, quantity: unit.quantity, destination })
    if (!destination) setFitSignal((value) => value + 1)
  }
  const startFinish = (unit: StockUnit) => { toMap({ kind: 'finish', unitId: unit.id, target: 'rest' }); setFitSignal((value) => value + 1) }
  const startRegister = (positionId?: string, unitType?: UnitType, quantity?: number) => {
    if (!store.positions.length) { startDesign(); notify('Antes necesitas un hueco: dibuja una zona y una estantería.'); return }
    draft.current = undefined
    toMap({ kind: 'register', positionId, unitType, quantity }); if (!positionId) setFitSignal((value) => value + 1) }

  const destinationOf = (place: PlaceRef): Destination | null => {
    if (place.positionId) return { type: 'physical', positionId: place.positionId }
    const element = store.mapElements.find((item) => item.id === place.elementId)
    const machine = store.machines.find((item) => item.id === element?.machineId)
    if (machine) return { type: 'machine', name: machine.name }
    if (element?.role === 'auto') return { type: 'auto', name: 'Almacén automatizado' }
    return element?.role === 'exit' ? { type: 'exit', name: 'Expedición' } : null
  }

  const pick = (place: PlaceRef) => {
    const destination = destinationOf(place)
    if (!destination) return
    if (panel.kind === 'move') {
      const unit = store.stock.find((item) => item.id === panel.unitId)
      if (unit && sameLocation(unit, destination)) { notify('El material ya está en ese sitio.'); return }
      setPanel({ ...panel, destination })
    } else if (panel.kind === 'finish') {
      if (destination.type === 'physical') setPanel({ ...panel, [panel.target === 'rest' ? 'restId' : 'remnantId']: destination.positionId })
      else notify('Elige un hueco. Para llevarlo a otra máquina, usa «Mover».')
    } else if (panel.kind === 'register') {
      if (destination.type === 'physical') setPanel({ ...panel, positionId: destination.positionId })
      else notify('El material se registra en un hueco. Después puedes moverlo.')
    } else { setPanel({ kind: 'place', place }); setExpanded(false) }
  }
  const dropUnit = (unitId: string, place: PlaceRef) => {
    const unit = store.stock.find((item) => item.id === unitId)
    const destination = destinationOf(place)
    if (unit && destination && !sameLocation(unit, destination)) startMove(unit, destination)
  }
  const confirmMove = () => {
    if (panel.kind !== 'move' || !panel.destination) return
    const result = moveStock(store, panel.unitId, panel.destination, panel.quantity)
    if (!result.ok) { notify(result.error, { error: true }); return }
    commit(result.store, `${panel.quantity} × ${unitMaterialName(result.store, result.unit)} en ${destinationLabel(store, panel.destination)}`, store)
    const element = panel.destination.type === 'physical' ? { positionId: panel.destination.positionId } : findPlace(result.store, result.unit)
    setExpanded(false)
    setPanel(markOf(element) ? { kind: 'place', place: element, focusId: result.unit.id } : { kind: 'search' })
  }
  const undoToast = () => { if (toast?.undo) { commit(toast.undo, 'Cambio deshecho'); setPanel({ kind: 'search' }) } }

  // ---- Edición del plano ----
  const applyLayout = useCallback((result: layout.LayoutResult) => {
    if (!result.ok) { notify(result.error, { error: true }); return false }
    setPast((items) => [...items.slice(-49), layout.layoutOf(store)])
    setFuture([])
    commit(result.store)
    if (result.ids) setSelectedIds(result.ids)
    return true
  }, [store, commit, notify])
  const travel = useCallback((from: layout.Layout[], setFrom: typeof setPast, setTo: typeof setPast) => {
    const target = from[from.length - 1]
    if (!target) return
    const result = layout.restoreLayout(store, target)
    if (!result.ok) { notify(result.error, { error: true }); return }
    setFrom((items) => items.slice(0, -1))
    setTo((items) => [...items, layout.layoutOf(store)])
    commit(result.store)
  }, [store, commit, notify])
  const undo = useCallback(() => travel(past, setPast, setFuture), [travel, past])
  const redo = useCallback(() => travel(future, setFuture, setPast), [travel, future])
  const duplicate = useCallback(() => { if (selectedIds.length) applyLayout(layout.duplicateElements(store, selectedIds)) }, [applyLayout, store, selectedIds])
  const remove = useCallback(() => { if (selectedIds.length && applyLayout(layout.removeElements(store, selectedIds))) setSelectedIds([]) }, [applyLayout, store, selectedIds])
  const startDesign = () => { setView('map'); setPanel({ kind: 'search' }); setExpanded(false); setSelectedIds([]); setTool('select'); setPast([]); setFuture([]); setDesign(true) }

  // ---- Taller propio, demo y guía ----
  const enter = (next: Workspace, content: Store, options: { guide?: GuideKind; design?: boolean } = {}) => {
    draft.current = undefined; setWorkspace(next); rememberWorkspace(next); setStore(content)
    setQuery(''); setFilters({}); setDetailId(undefined); setToast(undefined); setPanel({ kind: 'search' }); setView('map'); setExpanded(false)
    setSelectedIds([]); setTool('select'); setPast([]); setFuture([]); setDesign(Boolean(options.design))
    // Con el plano ya generado, la guía empieza por recolocarlo.
    setGuide(options.guide ? { kind: options.guide, step: options.guide === 'create' && content.racks.length ? 4 : 0, hidden: false, lastMovement: content.movements[0]?.id } : null)
    visit.set(true)
    setScreen('app')
  }
  const goHome = () => { visit.set(false); setScreen('welcome') }
  const createOwn = (content: Store, showGuide: boolean) => {
    const previous = loadStore('mine')
    if (!isEmpty(previous)) try { localStorage.setItem(EMERGENCY_KEY, JSON.stringify(previous)) } catch { /* Sin espacio para la copia de emergencia. */ }
    enter('mine', content, { guide: showGuide ? 'create' : undefined, design: true })
    if (!saveStore('mine', content)) notify('No se ha podido guardar en este navegador.', { error: true })
  }
  const openDemo = (showGuide: boolean) => enter('demo', loadStore('demo'), { guide: showGuide ? 'demo' : undefined })
  const openOwn = (showGuide: boolean) => { const own = loadStore('mine'); enter('mine', own, { guide: showGuide && isEmpty(own) ? 'create' : undefined, design: isEmpty(own) }) }
  const toggleGuide = () => {
    if (guide) { setGuide({ ...guide, hidden: !guide.hidden }); return }
    if (workspace === 'demo') { go('map'); setQuery(''); setFilters({}) }
    setGuide({ kind: workspace === 'demo' ? 'demo' : 'create', step: 0, hidden: false, lastMovement: store.movements[0]?.id })
  }
  const guideAction = (action: NonNullable<GuideStep['action']>) => {
    if (action === 'search') { toMap({ kind: 'search' }); setQuery('s275 5') }
    else if (action === 'register') startRegister()
    else if (action !== 'design') { if (!design) startDesign(); setSelectedIds([]); setTool(action) }
  }
  useEffect(() => {
    if (!guide || guide.hidden || screen !== 'app') return
    const next = advance(guide, { store, design, searching, panel: panel.kind })
    if (next !== guide) setGuide(next)
  }, [guide, screen, store, design, searching, panel.kind, setGuide])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (screen !== 'app' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || document.querySelector('dialog[open]')) return
      const key = event.key.toLowerCase()
      const command = event.ctrlKey || event.metaKey
      if (!design) {
        if (key === '/') { event.preventDefault(); document.querySelector<HTMLInputElement>('.search-box input')?.focus() }
        if (key === 'escape' && view === 'map') setPanel({ kind: 'search' })
        return
      }
      if (command && key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo() }
      else if (command && key === 'y') { event.preventDefault(); redo() }
      else if (command && key === 'd') { event.preventDefault(); duplicate() }
      else if (key === 'delete' || key === 'backspace') { event.preventDefault(); remove() }
      else if (key === 'escape') { setSelectedIds([]); setTool('select') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, design, view, undo, redo, duplicate, remove])

  const finishingUnit = panel.kind === 'finish' ? store.stock.find((item) => item.id === panel.unitId && item.status === 'active') : undefined
  const movingUnit = panel.kind === 'move' ? store.stock.find((item) => item.id === panel.unitId) : undefined
  const marks: MapMarks = design ? {} : movingUnit && panel.kind === 'move'
    ? { targeting: 'any', origin: markOf(placeOf(movingUnit)), target: panel.destination ? markOf(placeOf({ ...movingUnit, locationType: panel.destination.type, positionId: panel.destination.positionId, destinationName: panel.destination.name })) : undefined }
    : panel.kind === 'finish' ? { targeting: 'position', target: panel.target === 'rest' ? panel.restId : panel.remnantId }
    : panel.kind === 'register' ? { targeting: 'position', target: panel.positionId }
      : { found: searching ? new Set([...foundPlaces(store, results), ...emptyPositions.map((item) => item.id)]) : undefined, hail: searching ? hailOf(store, results, `${query}${JSON.stringify(filters)}`) : undefined, selected: panel.kind === 'place' ? markOf(panel.place) : undefined }
  const detail = store.stock.find((item) => item.id === detailId)
  const selected = store.mapElements.filter((item) => selectedIds.includes(item.id))

  if (screen === 'welcome') return <Landing onCounted={(count) => { enter('demo', loadStore('demo')); setPanel({ kind: 'register', quantity: count }) }} hasOwn={!isEmpty(loadStore('mine'))} onOpenOwn={openOwn} onDemo={openDemo} ownName={loadStore('mine').name} onDraw={(showGuide, name) => createOwn({ ...emptyStore(), name }, showGuide)} onWizard={(showGuide, name) => { setWantsGuide(showGuide); setNewName(name); setScreen('wizard') }} />
  if (screen === 'wizard') return <Wizard onBack={() => setScreen('welcome')} name={newName} onCreate={(content) => createOwn({ ...content, name: newName }, wantsGuide)} />

  const visibleGuide = guide && !guide.hidden ? guide : null
  const canvasEmpty = !store.mapElements.length && !design
  return <div className={`app view-${view} ${design ? 'app-design' : ''}`} data-guide={visibleGuide ? guides[visibleGuide.kind][visibleGuide.step].target : undefined}>
    <header className="topbar">
      <button className="brand" onClick={() => { go('map'); setPanel({ kind: 'search' }) }}><BrandMark /><span className="brand-text"><b>{store.name ?? 'Mi taller'}</b><small>{APP_NAME}</small></span>{workspace === 'demo' && <em>Demo</em>}</button>
      <nav className="nav" aria-label="Secciones">{nav.map(([id, label, icon]) => <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}><Icon name={icon} />{label}</button>)}</nav>
      {view === 'map' && !design && <button className="button edit-button" onClick={startDesign}><Icon name="edit" size={18} /><span>Editar plano</span></button>}
      <button className="button button-primary register-button" onClick={() => startRegister()}><Icon name="plus" size={18} /><span>Registrar<span className="wide-only"> material</span></span></button>
      <button className="icon-button help-button" aria-label={visibleGuide ? 'Ocultar la guía' : 'Ver la guía'} title="Guía" aria-pressed={Boolean(visibleGuide)} onClick={toggleGuide}><Icon name="help" size={22} /></button>
      <button className="icon-button" aria-label="Ajustes" aria-current={view === 'settings' ? 'page' : undefined} onClick={() => go('settings')}><Icon name="settings" size={22} /></button>
    </header>
    <main>
      {visibleGuide && <GuideBar guide={visibleGuide} onNext={() => setGuide({ ...visibleGuide, step: visibleGuide.step + 1 })} onAction={guideAction} onHide={() => { setGuide({ ...visibleGuide, hidden: true }); notify('Guía oculta. Vuelve a ella con el botón «?».') }} onFinish={() => setGuide(null)} onCreate={() => { setGuide(null); goHome() }} />}
      {view === 'map' && <div className={`map-view mode-${design ? 'design' : panel.kind} ${searching ? 'is-searching' : ''} ${expanded ? 'is-expanded' : ''}`}>
        {design && <DesignBar tool={tool} onTool={(next) => { setTool(next); if (next !== 'select') setSelectedIds([]) }} canUndo={past.length > 0} canRedo={future.length > 0} onUndo={undo} onRedo={redo} snap={snap} onSnap={() => setSnap(!snap)} onClose={() => setDesign(false)} />}
        <MapCanvas store={store} marks={marks} reveal={marks.target ?? marks.selected} fitSignal={fitSignal} onPick={pick} onDropUnit={dropUnit} onEdit={design ? undefined : startDesign}
          design={design ? { tool, snap, selectedIds, onSelect: setSelectedIds, onDraw: (type: MapElementType, rect) => { applyLayout(layout.addElement(store, type, rect, tool === 'floor' ? 'floor' : 'rack', tool === 'auto' ? 'auto' : tool === 'exit' ? 'exit' : undefined)); setTool('select') }, onChange: (mapElements) => applyLayout({ ok: true, store: { ...store, mapElements } }) } : undefined} />
        <aside className="panel" aria-label="Panel">
          <button className="sheet-handle" onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Ver más plano' : 'Ampliar el panel'}><Icon name={expanded ? 'down' : 'up'} /></button>
          {design ? <DesignPanel store={store} selected={selected} apply={applyLayout} onDuplicate={duplicate} onRemove={remove} />
            : canvasEmpty ? <div className="panel-pad"><h2>{store.name ?? 'Tu taller'} está vacío</h2><p>Dibuja primero una zona y, dentro, sus estanterías. Después podrás registrar material.</p><button className="button button-primary" onClick={startDesign}><Icon name="edit" size={18} />Dibujar el plano</button><button className="button" onClick={() => { setWantsGuide(Boolean(guide)); setNewName(store.name); setScreen('wizard') }}>Crearlo con preguntas</button></div>
            : panel.kind === 'place' ? <PlacePanel store={store} place={panel.place} focusId={panel.focusId} justAdded={panel.justAdded} backLabel={searching ? 'Volver a los resultados' : 'Volver a buscar'} onBack={() => setPanel({ kind: 'search' })} onMove={(unit) => startMove(unit)} onDetails={(unit) => setDetailId(unit.id)} onCounted={(unit, count) => { setCounted(count); setDetailId(unit.id) }} onFinish={startFinish} onRegister={(id) => startRegister(id)} onRepeat={(unit) => { draft.current = undefined; toMap({ kind: 'register', like: unit }); setFitSignal((value) => value + 1) }} />
              : panel.kind === 'move' && movingUnit ? <MovePanel store={store} unit={movingUnit} quantity={panel.quantity} onQuantity={(quantity) => setPanel({ ...panel, quantity })} destination={panel.destination} onDestination={(destination) => setPanel({ ...panel, destination })} onCancel={() => setPanel({ kind: 'search' })} onConfirm={confirmMove} />
                : panel.kind === 'finish' && finishingUnit ? <FinishPanel key={panel.unitId} store={store} unit={finishingUnit} restId={panel.restId} remnantId={panel.remnantId} target={panel.target} onTarget={(target) => setPanel({ ...panel, target })} onPlace={(target, id) => setPanel({ ...panel, target, [target === 'rest' ? 'restId' : 'remnantId']: id })} onCancel={() => setPanel({ kind: 'search' })} onConfirm={(job) => {
                  const result = finishJob(store, panel.unitId, job)
                  if (!result.ok) return result.error
                  commit(result.store, `Trabajo cerrado: ${job.used} ${job.used === 1 ? 'gastada' : 'gastadas'}${job.restPositionId ? `, ${finishingUnit.quantity - job.used} de vuelta` : ''}${job.remnant ? ', retal guardado' : ''}`, store)
                  setPanel(job.remnant ? { kind: 'place', place: { positionId: job.remnant.positionId } } : job.restPositionId ? { kind: 'place', place: { positionId: job.restPositionId }, focusId: panel.unitId } : { kind: 'search' })
                  return null
                }} />
                : panel.kind === 'register' ? <RegisterPanel draft={draft} key={`${panel.unitType}-${panel.like?.id}`} like={panel.like} onPosition={(positionId) => setPanel({ ...panel, positionId })} store={store} positionId={panel.positionId} initialType={panel.unitType} initialQuantity={panel.quantity} onCancel={() => { draft.current = undefined; setPanel({ kind: 'search' }) }} onSubmit={(choice, details) => {
                  const result = addStock(store, panel.positionId!, choice, details)
                  if (!result.ok) return result.error
                  draft.current = undefined
                  commit(result.store, `${details.quantity} × ${unitMaterialName(result.store, result.unit)} en ${positionCode(store, panel.positionId)}`, store)
                  setPanel({ kind: 'place', place: { positionId: panel.positionId }, focusId: result.unit.id, justAdded: true })
                  return null
                }} />
                  : <SearchPanel store={store} demo={workspace === 'demo'} query={query} onQuery={setQuery} filters={filters} onFilters={setFilters} active={searching} results={results} emptyPositions={emptyPositions} onOpen={openUnit} onOpenPosition={(positionId) => setPanel({ kind: 'place', place: { positionId } })} onMove={(unit) => startMove(unit)} onCounted={(count) => startRegister(undefined, undefined, count)} onHistory={() => go('history')} onClear={() => { setQuery(''); setFilters({}) }} />}
        </aside>
      </div>}
      {view === 'inventory' && <Inventory store={store} units={results} query={query} onQuery={setQuery} filters={filters} onFilters={setFilters} onOpen={(unit) => setDetailId(unit.id)} />}
      {view === 'remnants' && <Remnants store={store} onOpen={(unit) => setDetailId(unit.id)} onRegister={() => startRegister(undefined, 'Sobrante')} />}
      {view === 'history' && <History store={store} onOpen={(unit) => setDetailId(unit.id)} />}
      {view === 'settings' && <Settings store={store} demo={workspace === 'demo'} onHome={goHome} onRename={(name) => commit({ ...store, name: cleanName(name) }, 'Nombre guardado')} onDesign={startDesign} onNotify={notify} onChange={(next, message) => commit(next, message)}
        onRestore={(next) => { try { localStorage.setItem(EMERGENCY_KEY, JSON.stringify(store)) } catch { /* Sin espacio para la copia de emergencia. */ } commit(migrateStore(next), 'Copia restaurada', store); setQuery(''); setFilters({}) }}
        onResetDemo={() => { commit(seedStore(), 'Demo restaurada', store); setQuery(''); setFilters({}) }} />}
    </main>
    {detail && <UnitDialog key={detail.id} store={store} unit={detail} initialCount={counted} onClose={() => { setDetailId(undefined); setCounted(undefined) }} onMove={() => startMove(detail)} onFinish={() => startFinish(detail)} onLocate={() => openUnit(detail)} onSave={(choice, details, reason) => { const result = editUnit(store, detail.id, choice, details, reason); if (!result.ok) return result.error; commit(result.store, 'Paquete corregido', store); return null }} />}
    {toast && <div key={toast.id} className={`toast ${toast.error ? 'toast-error' : ''}`} role={toast.error ? 'alert' : 'status'}><Icon name={toast.error ? 'close' : 'check'} /><span>{toast.message}</span>{toast.undo && <button onClick={undoToast}>Deshacer</button>}</div>}
  </div>
}
