/**
 * "What you do here" and "the next step" (DECISIONS.md 164): one sentence at the top of a screen, and a link to
 * the screen that comes after it on the project's path, with that step's stage number.
 */
import { STAGES, stageOf, type StepKey } from '../journey/stages'
import { navigate, useRoute, type Route } from './router'

interface Next {
  to: Route
  label: string
  step?: StepKey
  /** Needs an open project; without one there is no next step to show. */
  project: boolean
}

/** The path, screen by screen. The project page has its own next step, by stage. */
const NEXT: Partial<Record<Route, Next>> = {
  projects: { to: 'new', label: 'מושג חדש', project: false },
  studio: { to: 'collection', label: 'המחשה: הקולקציה', step: 'render', project: true },
  library: { to: 'collection', label: 'המחשה: הקולקציה', step: 'render', project: true },
  compare: { to: 'collection', label: 'המחשה: הקולקציה', step: 'render', project: true },
  collection: { to: 'poster', label: 'הכנה להצגה: הפלייר', step: 'print', project: true },
  poster: { to: 'dossier', label: 'הכנה להצגה: מסמך הפרויקט', step: 'print', project: true },
  dossier: { to: 'article', label: 'תיעוד לתערוכה: המאמר', project: true },
  article: { to: 'exhibition', label: 'התערוכה', project: false },
}

export const nextOf = (route: Route, projectId: string | null | undefined): Next | null => {
  const n = NEXT[route]
  return n && (!n.project || projectId) ? n : null
}

export function NextStep({ projectId }: { projectId?: string | null }) {
  const route = useRoute()
  const n = nextOf(route, projectId)
  if (!n) return null
  const num = n.to === 'article' ? STAGES[STAGES.length - 1]!.num : n.step ? stageOf(n.step).num : null
  const params = n.project && projectId ? { p: projectId } : undefined
  return (
    <p className="next-step" data-testid="next-step">
      <span>הצעד הבא:</span>{' '}
      <a href={`#/${n.to}`} onClick={(e) => (e.preventDefault(), navigate(n.to, params))} data-testid="next-step-link">
        {num && <span className="num">{num} </span>}
        {n.label}
      </a>
    </p>
  )
}

export function ScreenIntro({ text, projectId }: { text: React.ReactNode; projectId?: string | null }) {
  return (
    <div className="screen-intro" data-testid="screen-intro">
      <p className="lead">{text}</p>
      <NextStep projectId={projectId} />
    </div>
  )
}
