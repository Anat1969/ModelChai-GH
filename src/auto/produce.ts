/**
 * Automatic production (DECISIONS.md 153): from a built model to an exhibition package, with no clicks.
 * The steps run in a fixed order. Each one first looks at what the project already holds and skips what is
 * there, so running again (or "המשך" after a reload) never doubles anything. A step that fails is marked with
 * its reason; the others go on.
 *
 * It runs while the studio is open, because the stills, the visualizations and the clip are drawn by the
 * model window.
 */
import { create } from 'zustand'
import type { Built } from '../ui/params'
import { addItem, loadCollection } from '../data/collection'
import { addPost, addReading, loadLibrary, requestPost, requestReading, type LibraryItem } from '../data/library'
import { shareLink } from '../data/dossier'
import { loadWork, saveJourney } from '../data/work'
import { PRINT_DEFAULTS } from '../engine/export/print'
import { buildArticle } from '../journey/article'
import { figureGround } from '../prompt/figureGround'
import { visualPrompt } from '../prompt/visualPrompt'
import { asBuilt, parseRecipe } from '../recipe/schema'
import { cameraPose } from '../scene/cameras'
import { keepStill, takeStill } from '../capture/stills'
import { settle } from '../capture/settle'
import { makeClip, useClip } from '../ui/clipRun'
import { engine } from '../ui/engine'
import { num } from '../ui/format'
import { metricRows } from '../ui/panels/MetricsPanel'
import { anchorVersion } from '../ui/saveCurrent'
import { useStudio, type CameraPreset, type Level } from '../ui/store'

import { missing, PRESET_LABEL, PRESETS, STEPS, type Step, type StepId, type StepStatus } from './plan'
export { missing, PRESETS, RENDER_PRESETS, STEPS } from './plan'
export type { Step, StepId, StepStatus } from './plan'

interface ProduceState {
  running: boolean
  projectId: string | null
  steps: Step[]
  /** The step being worked on now, in words. */
  now: string | null
  finished: string | null
}

const fresh = (): Step[] => STEPS.map((s) => ({ ...s, status: 'waiting' as const }))
export const useProduce = create<ProduceState>(() => ({ running: false, projectId: null, steps: fresh(), now: null, finished: null }))

const mark = (id: StepId, status: StepStatus, detail?: string) =>
  useProduce.setState((s) => ({ steps: s.steps.map((x) => (x.id === id ? { ...x, status, detail } : x)) }))
const say = (now: string | null) => useProduce.setState({ now })

const built = (): Built | null => {
  const raw = useStudio.getState().validRecipe
  const p = raw ? parseRecipe(raw) : null
  return p?.ok ? asBuilt(p.recipe) : null
}

const metricsOf = (recipe: Built) => {
  const r = useStudio.getState().result
  return r ? Object.fromEntries(metricRows(r.metrics, recipe).map((m) => [m.label, m.value.replace(/[⁦⁩]/g, '')])) : undefined
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

async function viewFrom(preset: CameraPreset, level: Level) {
  const st = useStudio.getState()
  if (st.level !== level) st.set('level', level)
  st.setCamera(preset)
  await settle()
}

/** Runs the whole production. Safe to call again: what exists is skipped. */
export async function produce(): Promise<void> {
  if (useProduce.getState().running) return
  useProduce.setState({ running: true, steps: fresh(), now: null, finished: null, projectId: useStudio.getState().project?.id ?? null })
  const st0 = useStudio.getState()
  const levelBefore = st0.level
  const presetBefore = st0.camera
  let made = { stills: 0, renders: 0, clip: false, print: false }

  try {
    // 1. The version everything hangs on.
    mark('version', 'running')
    say('שומרת גרסה')
    const anchor = await anchorVersion('נשמרה בהפקה האוטומטית')
    if (!anchor.ok) {
      mark('version', 'failed', anchor.message)
      for (const s of STEPS.slice(1)) mark(s.id, 'skipped', 'אין גרסה שמורה, ולכן אין למה לתלות את התוצרים.')
      return
    }
    useProduce.setState({ projectId: anchor.projectId })
    mark('version', anchor.savedVersion ? 'done' : 'skipped', anchor.savedVersion ? 'נשמרה גרסה חדשה.' : 'הגרסה שעל המסך כבר שמורה.')
    const { projectId, versionId } = anchor
    const recipe = built()
    if (!recipe) throw new Error('המתכון לא תקין')

    // 2–3. Claude's reading and post, in parallel; the drawing goes on meanwhile.
    const lib = await loadLibrary(projectId)
    const metrics = metricsOf(recipe)
    const words = (async () => {
      if (lib.readings.length) mark('reading', 'skipped', 'כבר יש פרשנות בפרויקט.')
      else {
        mark('reading', 'running')
        const r = useStudio.getState().result
        const fg = r ? figureGround(r.metrics, recipe.bare.mode === 'shell') : []
        const out = await requestReading({ recipe, metrics, figureGround: Object.fromEntries(fg.map((x) => [x.label, x.value])) })
        if (!out.ok) mark('reading', 'failed', out.error)
        else {
          await addReading({ projectId, versionId, reading: out.reading })
          mark('reading', 'done', out.reading.synthesis)
        }
      }
      if (lib.posts.length) mark('post', 'skipped', 'כבר יש פוסט בפרויקט.')
      else {
        mark('post', 'running')
        const out = await requestPost({ recipe, prompt: visualPrompt(recipe).prompt, metrics })
        if (!out.ok) mark('post', 'failed', out.error)
        else {
          await addPost({ projectId, versionId, short: out.short, post: out.post })
          mark('post', 'done', out.short)
        }
      }
    })().catch((e) => {
      for (const id of ['reading', 'post'] as const) if (useProduce.getState().steps.find((s) => s.id === id)?.status === 'running') mark(id, 'failed', errText(e))
    })

    // 4. Stills from the fixed viewpoints, at both levels.
    const col = await loadCollection(projectId)
    const available = PRESETS.filter((p) => !('unavailable' in cameraPose(recipe, p)))
    const plan = missing(col.stills, versionId, available)
    mark('stills', 'running')
    let stillFail = ''
    for (const [i, s] of plan.stills.entries()) {
      say(`מבט ${i + 1} מתוך ${plan.stills.length}: ${PRESET_LABEL[s.preset]}, ${s.level === 'bare' ? 'ערום' : 'ריאליסטי'}`)
      useStudio.setState({ recording: `הפקה אוטומטית: מבט ${i + 1} מתוך ${plan.stills.length}` })
      try {
        await viewFrom(s.preset, s.level)
        const kept = await keepStill(await takeStill('freeze'), 'נשמרה בהפקה האוטומטית')
        if (kept.ok) made.stills++
        else stillFail = kept.message
      } catch (e) {
        stillFail = errText(e)
      }
    }
    const skippedViews = PRESETS.filter((p) => !available.includes(p)).map((p) => PRESET_LABEL[p])
    mark(
      'stills',
      stillFail && !made.stills ? 'failed' : plan.stills.length ? 'done' : 'skipped',
      [plan.stills.length ? `נשמרו ${made.stills} מבטים.` : 'כל המבטים כבר שמורים.', skippedViews.length ? `לא זמין במודל הזה: ${skippedViews.join(', ')}.` : '', stillFail].filter(Boolean).join(' '),
    )

    // 5. Visualizations.
    mark('renders', 'running')
    let renderFail = ''
    for (const [i, p] of plan.renders.entries()) {
      say(`הדמיה ${i + 1} מתוך ${plan.renders.length}: ${PRESET_LABEL[p]}`)
      useStudio.setState({ recording: `הפקה אוטומטית: הדמיה ${i + 1} מתוך ${plan.renders.length}` })
      try {
        await viewFrom(p, 'realistic')
        const kept = await keepStill(await takeStill('render'), 'נשמרה בהפקה האוטומטית')
        if (kept.ok) made.renders++
        else renderFail = kept.message
      } catch (e) {
        renderFail = errText(e)
      }
    }
    mark('renders', renderFail && !made.renders ? 'failed' : plan.renders.length ? 'done' : 'skipped', plan.renders.length ? `נשמרו ${made.renders} הדמיות. ${renderFail}`.trim() : 'ההדמיות כבר שמורות.')
    useStudio.setState({ recording: null })

    // 6. The clip, from the eye-level view, and a share link for the flyer's code.
    if (!plan.clip) mark('clip', 'skipped', 'כבר יש סרטון לגרסה הזאת.')
    else {
      mark('clip', 'running')
      say('מצלמת סרטון')
      await viewFrom('eye_level_oblique', levelBefore)
      await makeClip()
      const cs = useClip.getState().state
      if (cs.status === 'done' && cs.projectId) {
        made.clip = true
        mark('clip', 'done', cs.message)
      } else mark('clip', 'failed', 'message' in cs && cs.message ? cs.message : 'הסרטון לא נשמר.')
    }
    try {
      const work = await loadWork(projectId)
      const clip = [...work.collection.stills].reverse().find((i) => i.kind === 'clip')
      if (clip && !work.row.journey.production?.link) {
        const link = await shareLink(clip)
        await saveJourney(projectId, { ...work.row.journey, production: { ...work.row.journey.production, link } })
      }
    } catch {
      // The link is a convenience; the clip itself is kept.
    }

    // 7. The print file.
    if (!plan.print) mark('print', 'skipped', 'כבר יש קובץ הדפסה לגרסה הזאת.')
    else {
      mark('print', 'running')
      say('מכינה קובץ הדפסה')
      const files = await engine.printFiles(useStudio.getState().validRecipe, PRINT_DEFAULTS).catch((e: unknown) => ({ error: errText(e) }))
      if ('error' in files) mark('print', 'failed', files.error)
      else {
        const r = files.report
        const distill = `1:${r.scale}, ${r.sizeMm.map((v) => num(v / 10, 1)).join(' × ')} ס"מ, ${num(r.grams, 0)} גרם PLA${r.groundCut ? ', חתוך במפלס הקרקע' : ''}`
        try {
          await addItem({ kind: 'print', projectId, versionId, stage: 'print', view: null, blob: new Blob([files.threeMf.bytes as BlobPart], { type: 'model/3mf' }), ext: '3mf', distill })
          made.print = true
          const failing = r.checks.filter((c) => !c.ok).map((c) => c.label)
          mark('print', 'done', failing.length ? `${distill}. לבדיקה: ${failing.join(', ')}.` : `${distill}. כל הבדיקות עברו.`)
        } catch (e) {
          mark('print', 'failed', errText(e))
        }
      }
    }

    await words

    // 8. The documents. They compose themselves from everything the project holds, every time they open, so
    // nothing is written here; Claude's draft stays a button for the end of the path, when the steps are full.
    mark('article', 'running')
    try {
      const work = await loadWork(projectId)
      const gaps = buildArticle(work.state, work.row.article ?? {}).gaps
      mark('article', 'done', gaps.length ? `המאמר, הפלייר והמסמך מורכבים מהחומרים. חסרים ${gaps.length}: ${gaps.slice(0, 3).map((g) => g.text).join('; ')}${gaps.length > 3 ? '…' : ''}` : 'המאמר, הפלייר והמסמך מורכבים מהחומרים, בלי חסרים.')
    } catch (e) {
      mark('article', 'failed', errText(e))
    }

    const parts = [made.stills && `${made.stills} מבטים`, made.renders && `${made.renders} הדמיות`, made.clip && 'סרטון', made.print && 'קובץ הדפסה'].filter(Boolean)
    const failed = useProduce.getState().steps.filter((s) => s.status === 'failed').length
    useProduce.setState({
      finished: `${parts.length ? `נוצרו: ${parts.join(', ')}.` : 'לא היה מה להוסיף: הכול כבר בפרויקט.'} המאמר, הפלייר והמסמך מורכבים מהם.${failed ? ` ${failed} צעדים לא הושלמו, וכל אחד מסביר למה.` : ''}`,
    })
  } catch (e) {
    useProduce.setState({ finished: `ההפקה נעצרה: ${errText(e)}. "המשך" ממשיכה מאיפה שעצרה.` })
  } finally {
    useStudio.setState({ recording: null })
    const st = useStudio.getState()
    if (st.level !== levelBefore) st.set('level', levelBefore)
    if (st.camera !== presetBefore) st.setCamera(presetBefore)
    say(null)
    useProduce.setState({ running: false })
  }
}

export type { LibraryItem }
