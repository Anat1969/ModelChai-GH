/**
 * A local draft, offered openly (DECISIONS.md 160): when it was made, what it changed against the version it
 * started from, and three ways on: save it as a version, throw it away, or keep editing. A draft older than a
 * month is offered and not opened on its own. Nothing is deleted without a click.
 */
import { useEffect, useState } from 'react'
import { clearDraft, type Draft } from '../../data/offline'
import { getVersion } from '../../data/projects'
import { draftChanges, type Change } from '../draftChanges'
import { FIXTURES } from './RecipeLoader'
import { useStudio } from '../store'

export interface DraftOffer {
  draft: Draft
  /** Whether the draft is open in the studio now, or only offered. */
  loaded: boolean
}

const when = (at: number) => new Date(at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })

export function DraftNotice({ offer, onClose, onSave }: { offer: DraftOffer; onClose: () => void; onSave: () => void }) {
  const { draft, loaded } = offer
  const load = useStudio((s) => s.loadRecipe)
  const [changes, setChanges] = useState<Change[] | null>(null)
  const [base, setBase] = useState<Record<string, unknown> | null>(null)

  // What the draft changed: against its saved version when it has one, else against where it started.
  useEffect(() => {
    let live = true
    setChanges(null)
    const done = (from: Record<string, unknown> | null | undefined) => {
      if (!live) return
      setBase(from ?? null)
      setChanges(from ? draftChanges(from, draft.recipe) : [])
    }
    if (draft.versionId)
      getVersion(draft.versionId).then(
        (v) => done(v.recipe),
        () => done(draft.baseline),
      )
    else done(draft.baseline)
    return () => {
      live = false
    }
  }, [draft])

  // A draft identical to its version is not a draft: it goes quietly.
  useEffect(() => {
    if (base && changes && changes.length === 0) {
      clearDraft(draft.versionId)
      if (loaded) useStudio.setState({ dirty: false })
      onClose()
    }
  }, [base, changes]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = () => {
    load(draft.recipe, draft.sourceName, undefined, { project: draft.project, versionId: draft.versionId, view: draft.view, dirty: true, baseline: draft.baseline })
    onClose()
  }
  const discard = () => {
    clearDraft(draft.versionId)
    if (loaded) {
      if (base && draft.versionId) load(base, draft.project?.title_he ?? draft.sourceName, undefined, { project: draft.project, versionId: draft.versionId, view: draft.view, dirty: false })
      else load(structuredClone(FIXTURES[0]!.recipe), FIXTURES[0]!.id)
    }
    onClose()
  }

  return (
    <div className="notice info draft-notice" role="status" data-testid="draft-notice" data-loaded={loaded}>
      <p>
        <strong>
          {loaded ? 'נפתחה טיוטה מקומית' : 'יש טיוטה מקומית ישנה'} מ-{when(draft.at)}
          {draft.project ? `, בפרויקט ${draft.project.title_he}` : ''}
        </strong>
      </p>
      <p className="hint">שינויים שנשמרו רק בדפדפן הזה, ועוד לא נשמרו כגרסה.</p>
      {changes === null ? (
        <p className="hint">בודק מה השתנה</p>
      ) : changes.length > 0 ? (
        <ul className="draft-changes" data-testid="draft-changes">
          {changes.slice(0, 8).map((c) => (
            <li key={c.label}>
              <span className="field">{c.label}</span> {c.from ? <span className="num">{`${c.from} ← ${c.to}`}</span> : c.to}
            </li>
          ))}
          {changes.length > 8 && <li>ועוד {changes.length - 8} שינויים</li>}
        </ul>
      ) : (
        <p className="hint">לא ידוע ממה הטיוטה התחילה, ולכן אין רשימת שינויים.</p>
      )}
      <div className="toolbar compact">
        {loaded ? (
          <button type="button" className="primary" onClick={onSave} data-testid="draft-save">
            שמירה כגרסה
          </button>
        ) : (
          <button type="button" className="primary" onClick={open} data-testid="draft-open">
            פתיחת הטיוטה
          </button>
        )}
        <button type="button" onClick={discard} data-testid="draft-discard">
          ביטול הטיוטה
        </button>
        <button type="button" className="quiet" onClick={onClose} data-testid="draft-keep">
          {loaded ? 'להמשיך לערוך' : 'לא עכשיו'}
        </button>
      </div>
    </div>
  )
}
