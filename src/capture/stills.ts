/**
 * One 3600 × 2400 image from the model window, kept on its step of the collection (DECISIONS.md 84–86, 91).
 * Shared by the path's "הקפאת מבט" and "הדמיה" buttons and by the automatic production (DECISIONS.md 155), so a
 * frozen view is made the same way whoever asks for it.
 */
import { addItem, stageOfView, type Stage } from '../data/collection'
import type { LibraryItem } from '../data/library'
import type { View } from '../data/projects'
import { anchorVersion, currentView } from '../ui/saveCurrent'
import { useStudio } from '../ui/store'
import { capture, frameName, STILL, STILL_QUALITY, STILL_TYPE, type Frame } from './frame'
import { paint, settle } from './settle'

export type StillMode = 'freeze' | 'render'

export interface Taken {
  frame: Frame
  view: View
  stage: Stage
  name: string
}

/**
 * Draws the view on screen. "freeze" keeps the level on screen; "render" draws the realistic level through
 * the visualization passes, switching the level for the draw and back without a build.
 */
export async function takeStill(mode: StillMode): Promise<Taken> {
  const draw = mode === 'freeze' ? capture.render : capture.beauty
  if (!draw) throw new Error('חלון המודל עדיין לא מוכן')
  // The view first, before anything can move the camera; then one painted frame, so a busy button shows
  // before the large draw holds the page.
  const onScreen = currentView()
  const levelBefore = useStudio.getState().level
  const view: View = mode === 'render' ? { ...onScreen, level: 'realistic' } : onScreen
  const stage: Stage = mode === 'render' ? 'render' : stageOfView(view)
  await paint()
  let frame: Frame
  try {
    if (mode === 'render' && levelBefore !== 'realistic') {
      useStudio.getState().set('level', 'realistic')
      await settle()
    }
    frame = await draw({ ...STILL, type: STILL_TYPE, quality: STILL_QUALITY })
  } finally {
    if (mode === 'render' && levelBefore !== 'realistic') useStudio.getState().set('level', levelBefore)
  }
  const recipeId = ((useStudio.getState().validRecipe?.meta as { id?: string } | undefined)?.id ?? 'model').replace(/[^a-z0-9-]/g, '')
  return { frame, view, stage, name: frameName(recipeId, mode === 'render' ? 'render' : view.level, new Date(), 'jpg') }
}

export type Kept = { ok: true; item: LibraryItem; projectId: string; savedVersion: boolean } | { ok: false; message: string }

/** Keeps a still on the collection, on the version it belongs to; an unsaved model is saved first. */
export async function keepStill(t: Taken, note: string): Promise<Kept> {
  const anchor = await anchorVersion(note)
  if (!anchor.ok) return { ok: false, message: anchor.message }
  try {
    const item = await addItem({ kind: 'still', projectId: anchor.projectId, versionId: anchor.versionId, stage: t.stage, view: t.view, blob: t.frame.blob, ext: 'jpg' })
    return { ok: true, item, projectId: anchor.projectId, savedVersion: anchor.savedVersion }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
}

export { STILL_TYPE }
