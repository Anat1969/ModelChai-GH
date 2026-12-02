/**
 * Two steps of the path that keep one 3600 × 2400 image on the collection, with the camera that made it:
 * - "הקפאת מבט": the view on screen, at the level on screen (DECISIONS.md 84–86).
 * - "הדמיה": the same view drawn at the realistic level with deeper shadows and ambient occlusion
 *   (DECISIONS.md 91). The level switches for the draw and back, without a build.
 * A view belongs to a saved version, so an unsaved model is saved first. Without a connection the image still
 * reaches the device.
 */
import { useState } from 'react'
import { capture, STILL_TYPE, type Frame } from '../../capture/frame'
import { keepStill, takeStill, type Taken } from '../../capture/stills'
import { download } from '../download'
import { navigate } from '../router'
import { useStudio } from '../store'
import { PathStatus } from './pathSlot'
import { stageOf } from '../../journey/stages'

type State =
  | { status: 'idle' }
  | { status: 'busy'; step: string }
  | { status: 'done'; frame: Frame; name: string; projectId: string; savedVersion: boolean; stage: string }
  | { status: 'local'; frame: Frame; message: string }
  | { status: 'failed'; message: string }

const STAGE_LABEL: Record<string, string> = { bare: 'ערום', realistic: 'ריאליסטי', render: 'הדמיה' }

const MODES = {
  freeze: { label: 'הקפאת מבט', busy: 'מקפיא את המבט', note: 'נשמרה עם הקפאת מבט', what: 'המבט', title: 'שומר את המבט שעל המסך כתמונה של 3600 על 2400, בשלב שלו בקולקציה' },
  render: { label: 'הדמיה', busy: 'מרנדר הדמיה', note: 'נשמרה עם הדמיה', what: 'ההדמיה', title: 'רינדור מלא של המבט ברמה הריאליסטית: צל עמוק, חסימת אור והחלקת קצוות. 3600 על 2400' },
} as const

export function FreezeControl({ mode = 'freeze' }: { mode?: keyof typeof MODES }) {
  const m = MODES[mode]
  const id = mode === 'freeze' ? 'freeze' : 'render'
  const ready = useStudio((s) => !!s.result && !s.building && !s.recording)
  const [state, setState] = useState<State>({ status: 'idle' })

  const run = async () => {
    if (!(mode === 'freeze' ? capture.render : capture.beauty)) return setState({ status: 'failed', message: 'חלון המודל עדיין לא מוכן. אפשר לנסות שוב בעוד רגע.' })
    setState({ status: 'busy', step: m.busy })
    if (mode === 'render') useStudio.setState({ recording: 'מרנדר הדמיה' })
    let t: Taken
    try {
      t = await takeStill(mode)
    } catch (e) {
      return setState({ status: 'failed', message: `${mode === 'render' ? 'הרינדור' : 'הצילום'} נכשל: ${e instanceof Error ? e.message : String(e)}. אפשר לנסות שוב.` })
    } finally {
      if (mode === 'render') useStudio.setState({ recording: null })
    }
    setState({ status: 'busy', step: 'שומר את הגרסה' })
    const kept = await keepStill(t, m.note)
    if (!kept.ok) {
      download(t.frame.blob, STILL_TYPE, t.name)
      return setState({ status: 'local', frame: t.frame, message: `${kept.message} התמונה ירדה למכשיר.` })
    }
    setState({ status: 'done', frame: t.frame, name: t.name, projectId: kept.projectId, savedVersion: kept.savedVersion, stage: STAGE_LABEL[t.stage] ?? t.stage })
  }

  const busy = state.status === 'busy'
  return (
    <div className="step-control" data-testid={id} data-status={state.status}>
      <button type="button" onClick={run} disabled={!ready || busy} data-testid={`${id}-view`} title={m.title}>
        <span className="step-num">{stageOf(mode === 'freeze' ? 'freeze' : 'render').num}</span> {busy ? state.step : m.label}
      </button>
      {state.status !== 'idle' && !busy && (
        <PathStatus>
          <p className="path-message" role="status" data-testid={`${id}-status`}>
            {state.status === 'done' && (
              <>
                {m.what} נשמר{mode === 'render' ? 'ה' : ''} בקולקציה, בשלב {state.stage}, ‏{state.frame.width} × {state.frame.height}.
                {state.savedVersion ? ' נשמרה גם גרסה, כי התמונה שייכת לצורה שעל המסך.' : ''}{' '}
                <button type="button" onClick={() => download(state.frame.blob, STILL_TYPE, state.name)} data-testid={`${id}-download`}>
                  הורדה
                </button>{' '}
                <button type="button" onClick={() => navigate('collection', { p: state.projectId })} data-testid="open-collection">
                  לקולקציה
                </button>
              </>
            )}
            {state.status === 'local' && state.message}
            {state.status === 'failed' && state.message}
          </p>
        </PathStatus>
      )}
    </div>
  )
}
