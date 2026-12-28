import { guides, type GuideState, type GuideStep } from '../guide'

type Props = { guide: GuideState; onNext: () => void; onAction: (action: NonNullable<GuideStep['action']>) => void; onHide: () => void; onFinish: () => void; onCreate: () => void }
export default function GuideBar({ guide, onNext, onAction, onHide, onFinish, onCreate }: Props) {
  const steps = guides[guide.kind]
  const step = steps[guide.step]
  const last = guide.step === steps.length - 1
  return <section className="guide" aria-label="Guía" aria-live="polite">
    <span className="guide-count" aria-label={`Paso ${guide.step + 1} de ${steps.length}`}><b>{guide.step + 1}</b>/{steps.length}</span>
    <div className="guide-text"><strong>{step.title}</strong><p>{step.text}</p></div>
    <div className="guide-actions">
      {last ? <>
        {guide.kind === 'demo' && <button className="button button-primary" onClick={onCreate}>Crear mi taller</button>}
        <button className="button" onClick={onFinish}>{guide.kind === 'demo' ? 'Seguir en la demo' : 'Cerrar la guía'}</button>
      </> : <>
        {step.action && <button className="button button-primary" onClick={() => onAction(step.action!)}>{step.actionLabel}</button>}
        <button className="button" onClick={onNext}>Siguiente</button>
        <button className="text-button" onClick={onHide}>Ocultar guía</button>
      </>}
    </div>
  </section>
}
