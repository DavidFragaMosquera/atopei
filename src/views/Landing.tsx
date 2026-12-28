import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { APP_NAME, APP_WORD } from '../brand'
import { familyOf, findMaterial, isAvailable, packages, pileAt, positionCode, sheets, unitLocation, unitMaterialName } from '../data/labels'
import { remnantsFor, searchPositions, searchUnits } from '../data/search'
import { seedStore } from '../data/seed'
import { cleanName, NAME_LENGTH } from '../data/storage'
import MapCanvas, { type PlaceRef } from '../map/MapCanvas'
import { foundPlaces, hailOf, markOf } from '../map/places'
import { unitsAtElement } from '../map/shapes'
import { SearchBox } from '../panels/Filters'
import { BrandMark } from '../ui/Brand'
import Icon from '../ui/Icon'
import { Dialog, Plate } from '../ui/parts'
import RemnantShape, { remnantScale } from '../ui/RemnantShape'

const CounterDialog = lazy(() => import('../counter/CounterDialog'))
const CountShowcase = lazy(() => import('../counter/CountShowcase'))

type Props = {
  hasOwn: boolean; ownName?: string
  onOpenOwn: (guide: boolean) => void; onDemo: (guide: boolean) => void
  onDraw: (guide: boolean, name?: string) => void; onWizard: (guide: boolean, name?: string) => void
  /** Lleva a registrar en la demo lo que se acaba de contar. */
  onCounted: (count: number) => void
}
const samples: Array<[label: string, query: string]> = [['S275JR 5 mm', 's275 5'], ['Inox 2 mm', 'inox 2'], ['Aluminio', 'aluminio'], ['Latón', 'latón']]
const pieces: Array<[number, number]> = [[600, 300], [900, 400], [1200, 600]]

export default function Landing(props: Props) {
  const [creating, setCreating] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [guide, setGuide] = useState(true)
  const [counting, setCounting] = useState(false)
  const store = useMemo(seedStore, [])
  const top = useRef<HTMLDivElement>(null)
  const own = props.ownName ?? 'mi taller'
  const create = () => { setCreating(true); top.current?.scrollTo({ top: 0 }) }
  const start = () => props.hasOwn ? props.onOpenOwn(guide) : create()

  return <div className="landing" ref={top}>
    <header className="landing-bar">
      <button className="landing-brand" onClick={() => { setCreating(false); top.current?.scrollTo({ top: 0, behavior: 'smooth' }) }}><BrandMark />{APP_NAME}</button>
      <button className="button" onClick={() => props.onDemo(guide)}>Ver la demo</button>
      <button className="button button-primary" onClick={start}>{props.hasOwn ? <>Abrir <span className="own-name">{own}</span></> : 'Crear mi taller'}</button>
    </header>

    <section className="hero-split">
      {creating ? <CreateForm guide={guide} onGuide={setGuide} onBack={() => setCreating(false)} onDraw={props.onDraw} onWizard={props.onWizard} /> : <div className="hero-text">
        <h1>Deja de buscar chapas. Mira dónde están.</h1>
        <p>{APP_WORD} es «encontré» en gallego. Dibuja tu taller de corte láser y mira, de un vistazo, en qué hueco está cada material y cuántas chapas quedan.</p>
        <div className="choices">
          <button className="is-main" onClick={start}><Icon name={props.hasOwn ? 'map' : 'plus'} size={26} /><span><strong>{props.hasOwn ? `Abrir ${own}` : 'Crear mi taller'}</strong><small>{props.hasOwn ? 'Sigue donde lo dejaste.' : 'Con tus zonas, tus estanterías y tus nombres.'}</small></span></button>
          <button onClick={() => props.onDemo(guide)}><Icon name="search" size={26} /><span><strong>Explorar la demo</strong><small>Un taller ficticio con material, para trastear sin miedo.</small></span></button>
        </div>
        <label className="check"><input type="checkbox" checked={guide} onChange={(event) => setGuide(event.target.checked)} />Enseñarme a usarla paso a paso</label>
        {props.hasOwn && <button className="text-button" onClick={() => setConfirm(true)}>Empezar otro taller desde cero</button>}
      </div>}
      <LivePlan />
    </section>

    <section className="landing-section steps">
      <h2>Del camión al láser, sin perder una chapa por el camino</h2>
      <ol>
        <li><b>1</b><div><h3>Dibuja tu taller</h3><p>Zonas, estanterías y máquinas, con los nombres que ya usáis. Unos minutos, y solo una vez.</p></div></li>
        <li><b>2</b><div><h3>Registra lo que llega</h3><p>Copia la etiqueta del palet y toca el hueco donde lo dejas. ¿Vienen tres iguales? El segundo ya está escrito.</p></div></li>
        <li><b>3</b><div><h3>Encuéntralo y muévelo</h3><p>Escribe «s275 5» y el plano se enciende. Toca el destino, confirma, y queda apuntado de dónde salió y a dónde fue.</p></div></li>
      </ol>
    </section>

    <section className="landing-section count-section">
      <div><h2>¿Cuántas quedan? Hazle una foto.</h2>
        <p>Toca la primera y la última chapa. {APP_WORD} cuenta la pila y te marca cada una, para que lo compruebes tú y no tengas que creértelo.</p>
        <p>La foto se analiza en tu dispositivo. No se envía a ningún sitio.</p>
        <button className="button button-primary button-large" onClick={() => setCounting(true)}><Icon name="camera" />Contar una pila ahora</button></div>
      <Suspense fallback={<div className="showcase" />}><CountShowcase /></Suspense>
    </section>

    <RemnantTry store={store} />

    <section className="landing-close">
      <h2>{props.hasOwn ? `${props.ownName ?? 'Tu taller'} te espera` : 'Tu próxima chapa ya tiene sitio'}</h2>
      <p>Sin registro y sin instalar nada. Tus datos se guardan en este navegador, y puedes descargar una copia cuando quieras.</p>
      <div className="button-row"><button className="button button-primary button-large" onClick={start}>{props.hasOwn ? `Abrir ${own}` : 'Crear mi taller'}</button><button className="button button-large" onClick={() => props.onDemo(guide)}>Explorar la demo</button></div>
    </section>

    <footer className="landing-foot">
      <p>© 2026 David Fraga Mosquera. Todos los derechos reservados.</p>
      <nav aria-label="Sobre el proyecto">
        <a href="https://github.com/DavidFragaMosquera/atopei" target="_blank" rel="noreferrer">Código en GitHub</a>
        <a href="https://github.com/DavidFragaMosquera/atopei/blob/main/LICENSE" target="_blank" rel="noreferrer">Licencia</a>
        <a href="./terceros.txt" target="_blank" rel="noreferrer">Componentes de terceros</a>
      </nav>
    </footer>

    {counting && <Suspense fallback={null}><CounterDialog autoExample useLabel={(count) => `Registrar ${sheets(count)} en la demo`} onClose={() => setCounting(false)} onUse={props.onCounted} /></Suspense>}
    {confirm && <Dialog title="¿Empezar otro taller?" onClose={() => setConfirm(false)}><p>El nuevo sustituirá a {own}, con su plano, su material y su historial. Si quieres conservarlo, ábrelo y descarga una copia desde Ajustes.</p><div className="button-row"><button className="button button-danger" onClick={() => { setConfirm(false); create() }}>Empezar otro</button><button className="button" onClick={() => setConfirm(false)}>Cancelar</button></div></Dialog>}
  </div>
}

function CreateForm({ guide, onGuide, onBack, onDraw, onWizard }: { guide: boolean; onGuide: (value: boolean) => void; onBack: () => void } & Pick<Props, 'onDraw' | 'onWizard'>) {
  const [name, setName] = useState('')
  return <div className="hero-text">
    <h1>Empecemos por tu taller</h1>
    <label className="field name-field">¿Cómo se llama?<input value={name} maxLength={NAME_LENGTH} autoFocus autoComplete="organization" placeholder="Mi taller" onChange={(event) => setName(event.target.value)} /></label>
    <h2>¿Cómo quieres crear el plano?</h2>
    <div className="choices">
      <button onClick={() => onDraw(guide, cleanName(name))}><Icon name="edit" size={26} /><span><strong>Dibujarlo yo</strong><small>Un plano en blanco y las herramientas para dibujar zonas, estanterías y máquinas.</small></span></button>
      <button onClick={() => onWizard(guide, cleanName(name))}><Icon name="list" size={26} /><span><strong>Responder unas preguntas</strong><small>Dices cuántas zonas y estanterías tienes, y sale un plano que luego recolocas.</small></span></button>
    </div>
    <label className="check"><input type="checkbox" checked={guide} onChange={(event) => onGuide(event.target.checked)} />Enseñarme a usarla paso a paso</label>
    <button className="text-button" onClick={onBack}>Volver</button>
  </div>
}

/** El plano de la demo, buscable desde la portada. Enseña solo un par de búsquedas hasta que alguien lo toca. */
function LivePlan() {
  const store = useMemo(seedStore, [])
  const [query, setQuery] = useState(samples[0][1])
  const [place, setPlace] = useState<PlaceRef>()
  const [touched, setTouched] = useState(false)
  useEffect(() => {
    if (touched || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setQuery((now) => samples[(samples.findIndex(([, value]) => value === now) + 1) % samples.length][1]), 3600)
    return () => clearInterval(timer)
  }, [touched])
  const search = (value: string) => { setTouched(true); setPlace(undefined); setQuery(value) }
  const results = useMemo(() => query.trim() ? searchUnits(store, query) : [], [store, query])
  const empty = useMemo(() => query.trim() ? searchPositions(store, query).filter((item) => !pileAt(store, item.id).length) : [], [store, query])
  const element = store.mapElements.find((item) => item.id === place?.elementId)
  const units = place?.positionId ? pileAt(store, place.positionId) : element ? unitsAtElement(store, element) : []
  return <div className="live-plan">
    <div className="live-search" onFocus={() => setTouched(true)}>
      <SearchBox value={query} onChange={search} placeholder="Prueba: s275 5" />
      <div className="chips">{samples.map(([label, value]) => <button key={value} aria-pressed={query === value} onClick={() => search(value)}>{label}</button>)}</div>
    </div>
    <MapCanvas still store={store} marks={{ found: query.trim() ? new Set([...foundPlaces(store, results), ...empty.map((item) => item.id)]) : undefined, hail: hailOf(store, results, query), selected: markOf(place) }} onPick={(next) => { setTouched(true); if (next.positionId || store.mapElements.find((item) => item.id === next.elementId && (item.machineId || item.role))) setPlace(next) }} onDropUnit={() => {}} />
    <p className="live-answer" aria-live={touched ? 'polite' : 'off'}>{place
      ? <><Plate tone="found">{place.positionId ? positionCode(store, place.positionId) : element?.title}</Plate><span>{units.length ? units.map((unit) => `${unit.quantity} × ${unitMaterialName(store, unit)}`).join(', ') : 'Libre'}</span></>
      : results.length ? <><strong>{sheets(results.reduce((sum, unit) => sum + unit.quantity, 0))}</strong><span>en {packages(results.length)}: {results.slice(0, 3).map((unit) => unitLocation(store, unit)).join(', ')}{results.length > 3 ? '…' : ''}</span></>
        : <span>{empty.length ? 'Ese hueco está libre.' : query.trim() ? 'En este taller no hay. En el tuyo, quién sabe.' : 'Escribe un material o toca un hueco.'}</span>}</p>
  </div>
}

function RemnantTry({ store }: { store: ReturnType<typeof seedStore> }) {
  const [piece, setPiece] = useState<[number, number]>(pieces[1])
  const all = store.stock.filter((unit) => isAvailable(unit) && unit.unitType === 'Sobrante')
  const good = remnantsFor(all, ...piece)
  const scale = remnantScale(all.flatMap((unit) => [unit.remnantLength ?? 0, unit.remnantWidth ?? 0]))
  return <section className="landing-section remnant-section">
    <div className="remnant-ask"><h2>Ese retal que guardaste, sirve</h2><p>Di qué pieza necesitas y aparecen los sobrantes de los que sale, girándola si hace falta. El más ajustado, primero.</p>
      <div className="chips" role="group" aria-label="Medidas de la pieza">{pieces.map((item) => <button key={item.join()} aria-pressed={item === piece} onClick={() => setPiece(item)}>{item[0]} × {item[1]}</button>)}</div></div>
    <ul>{good.slice(0, 3).map((unit, index) => <li key={unit.id}>
      <RemnantShape family={familyOf(findMaterial(store, unit))} size={[unit.remnantLength ?? 0, unit.remnantWidth ?? 0]} piece={piece} scale={scale} />
      <strong>{unit.remnantLength} × {unit.remnantWidth}</strong><span>{unitMaterialName(store, unit)}</span><Plate tone={index === 0 ? 'found' : 'dark'}>{unitLocation(store, unit)}</Plate>
    </li>)}</ul>
  </section>
}
