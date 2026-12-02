/**
 * The project bar (DECISIONS.md 162): one strip under the top bar on every screen of a project, with the four
 * parts of the path, each named with the stages it holds. The part you are in is marked, and its screens are a
 * second row. It replaces the one-off links each screen had to the others.
 */
import { useState } from 'react'
import { projectWithLatest } from '../data/library'
import { STAGES } from '../journey/stages'
import { navigate, useRoute, type Route } from './router'

type Part = 'concept' | 'model' | 'outputs' | 'publish'

const span = (from: number, to: number) => (from === to ? STAGES[from]!.num : `${STAGES[from]!.num}–${STAGES[to]!.num}`)

const PARTS: { id: Part; label: string; stages: string; why: string; routes: Route[] }[] = [
  { id: 'concept', label: 'מושג', stages: span(0, 3), why: 'למידה, בחירת מושג, הקשר וקונספט', routes: ['project'] },
  { id: 'model', label: 'מודל', stages: span(4, 5), why: 'פיתוח המודל, חומרים וסביבה', routes: ['studio', 'library', 'compare'] },
  { id: 'outputs', label: 'תוצרים', stages: span(6, 7), why: 'המחשה, הכנה לייצור ולהצגה', routes: ['collection', 'poster', 'dossier'] },
  { id: 'publish', label: 'פרסום', stages: span(8, 8), why: 'המאמר והתערוכה', routes: ['article'] },
]

const SCREENS: Partial<Record<Part, { route: Route; label: string }[]>> = {
  model: [
    { route: 'studio', label: 'סטודיו' },
    { route: 'library', label: 'ספרייה' },
  ],
  outputs: [
    { route: 'collection', label: 'קולקציה' },
    { route: 'poster', label: 'פלייר' },
    { route: 'dossier', label: 'מסמך הפרויקט' },
  ],
  publish: [
    { route: 'article', label: 'המאמר' },
    { route: 'exhibition', label: 'התערוכה' },
  ],
}

export const partOf = (route: Route): Part | null => PARTS.find((p) => p.routes.includes(route))?.id ?? null

/**
 * `beforeLeave` lets a screen keep what is typed before moving (the project page flushes its fields).
 * The studio opens on the project's latest version; a project with none opens on its page.
 */
export function ProjectBar({ projectId, beforeLeave }: { projectId: string | null | undefined; beforeLeave?: () => unknown }) {
  const route = useRoute()
  const active = partOf(route)
  const [busy, setBusy] = useState(false)
  if (!projectId) return null

  const go = async (to: Route) => {
    await beforeLeave?.()
    if (to === 'exhibition') return navigate('exhibition')
    if (to !== 'studio') return navigate(to, { p: projectId })
    setBusy(true)
    try {
      const { latest } = await projectWithLatest(projectId)
      if (latest) navigate('studio', { v: latest.id })
      else navigate('project', { p: projectId })
    } catch {
      navigate('project', { p: projectId })
    } finally {
      setBusy(false)
    }
  }
  const first = (p: Part): Route => SCREENS[p]?.[0]?.route ?? 'project'
  const screens = active ? SCREENS[active] : undefined

  return (
    <nav className="projectbar" aria-label="חלקי הפרויקט" data-testid="projectbar" data-active={active ?? ''}>
      <ol className="pb-parts">
        {PARTS.map((p) => (
          <li key={p.id}>
            <a
              href={`#/${first(p.id)}?p=${projectId}`}
              aria-current={active === p.id ? 'page' : undefined}
              title={p.why}
              data-testid={`pb-${p.id}`}
              onClick={(e) => (e.preventDefault(), void go(first(p.id)))}
            >
              <span className="num">{p.stages}</span> {p.label}
            </a>
          </li>
        ))}
      </ol>
      {screens && (
        <ul className="pb-screens">
          {screens.map((s) => (
            <li key={s.route}>
              <a
                href={`#/${s.route}?p=${projectId}`}
                aria-current={route === s.route ? 'page' : undefined}
                data-testid={`pb-screen-${s.route}`}
                onClick={(e) => (e.preventDefault(), void go(s.route))}
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      )}
      {busy && (
        <span className="hint" role="status">
          פותח את הגרסה האחרונה
        </span>
      )}
    </nav>
  )
}
