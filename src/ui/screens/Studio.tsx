/**
 * Studio (PRODUCT.md "מסכים" 3): a workspace that fits the screen. The 3:2 model on the start side, the tools beside it,
 * metrics and the insight below the model.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { isStale, loadDraft, saveDraft } from '../../data/offline'
import { DraftNotice, type DraftOffer } from '../panels/DraftNotice'
import { getVersion, type View } from '../../data/projects'
import { cameraControl } from '../../scene/BareScene'
import { sectionCut } from '../../engine/sectionCut'
import { asBuilt, parseRecipe } from '../../recipe/schema'
import { Viewport } from '../../scene/Viewport'
import { meters, num } from '../format'
import { ExportPanel } from '../panels/ExportPanel'
import { MetricsPanel } from '../panels/MetricsPanel'
import { NoticeBox } from '../panels/NoticeBox'
import { ParamsPanel } from '../panels/ParamsPanel'
import { RealisticPanel } from '../panels/RealisticPanel'
import { FIXTURES, RecipeLoader } from '../panels/RecipeLoader'
import type { Built, Sweep } from '../params'
import { useStudio, type CameraPreset } from '../store'
import { TopNav } from '../TopNav'
import { ProjectBar } from '../ProjectBar'
import { NextStep } from '../ScreenIntro'
import { SavePanel } from '../panels/SavePanel'
import { DevicePanel } from '../panels/DevicePanel'
import { ReadingPanel } from '../panels/ReadingPanel'
import { LibraryPanel } from '../panels/LibraryPanel'
import { PrintPanel } from '../panels/PrintPanel'
import { PathBar } from '../panels/PathBar'
import { ProducePanel } from '../panels/ProducePanel'
import { produce } from '../../auto/produce'
import { NavControls } from '../panels/NavControls'
import { VideoPanel } from '../panels/VideoPanel'
import { useShots } from '../shots'
import { stopPreview } from '../clipRun'
import { navigate, useParam } from '../router'
import { stageOf } from '../../journey/stages'

const CAMERAS: { id: CameraPreset; label: string }[] = [
  { id: 'eye_level_oblique', label: 'גובה עיניים' },
  { id: 'aerial', label: 'מבט על' },
  { id: 'inside', label: 'בפנים' },
  { id: 'courtyard', label: 'מהחצר' },
]

type SideTab = 'shape' | 'scene' | 'video' | 'reading' | 'save' | 'print' | 'library'
const ALL_TABS: SideTab[] = ['shape', 'scene', 'video', 'reading', 'save', 'print', 'library']
/** Four tabs (DECISIONS.md 163); the outputs (clip, print, reading) share one, and the library sits under saving. */
const OUTPUTS: { id: SideTab; label: string }[] = [
  { id: 'video', label: 'סרטון' },
  { id: 'print', label: 'הדפסה' },
  { id: 'reading', label: 'פרשנות' },
]
const SIDE_TABS: { id: 'shape' | 'scene' | 'outputs' | 'save'; label: string; holds: SideTab[] }[] = [
  { id: 'shape', label: 'צורה', holds: ['shape'] },
  { id: 'scene', label: 'סביבה', holds: ['scene'] },
  { id: 'outputs', label: 'תוצרים', holds: ['video', 'print', 'reading'] },
  { id: 'save', label: 'שמירה', holds: ['save', 'library'] },
]

/** A view passed in the address, checked before it moves the camera. */
function parseView(raw: string | null): View | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as View
    const vec = (a: unknown) => Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n))
    return (v.level === 'bare' || v.level === 'realistic') && vec(v.camera?.position) && vec(v.camera?.target) ? v : null
  } catch {
    return null
  }
}

/** The recipe when the engine builds its generator: a sweep or a parametric surface (DECISIONS.md 139). */
function asBuiltRecipe(raw: unknown): Built | null {
  if (!raw) return null
  const p = parseRecipe(raw)
  return p.ok ? asBuilt(p.recipe) : null
}

function SectionControl({ recipe }: { recipe: Sweep }) {
  const on = useStudio((s) => s.sectionOn)
  const t = useStudio((s) => s.sectionT)
  const set = useStudio((s) => s.set)
  const ring = recipe.generator.params.path.type === 'circle' || recipe.generator.params.path.type === 'ellipse'
  const cut = useMemo(() => (on ? sectionCut(recipe, recipe.generator.params, t) : null), [on, recipe, t])
  return (
    <div className={on ? 'sectionctl on' : 'sectionctl'}>
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => set('sectionOn', e.currentTarget.checked)} data-testid="section-toggle" />
        חתך נע
      </label>
      {on && (
        <div className="ctl">
          <label htmlFor="section-t">מיקום החתך לאורך המסלול</label>
          <output htmlFor="section-t" className="num">
            {ring ? `${num(t * 360, 0)}°` : `${num(t * 100, 0)}%`}
          </output>
          <input id="section-t" type="range" min={0} max={1} step={1 / 360} value={t} onChange={(e) => set('sectionT', Number(e.currentTarget.value))} />
          <span className="why">מישור שחותך את המודל ומראה את החתך החיצוני, את הפנימי ואת קו הרצפה במקום הזה.</span>
        </div>
      )}
      {cut && (
        <p className="section-readout" data-testid="section-readout">
          {cut.floor ? `בחתך הזה: רוחב רצפה ${meters(cut.floor.width, 2)}` : 'בחתך הזה אין רצפה'}
          {cut.clearHeight !== null && `, גובה חופשי ${meters(cut.clearHeight, 2)}`}
        </p>
      )}
    </div>
  )
}

export function Studio() {
  const raw = useStudio((s) => s.recipe)
  const validRaw = useStudio((s) => s.validRecipe)
  const result = useStudio((s) => s.result)
  const camera = useStudio((s) => s.camera)
  const setCamera = useStudio((s) => s.setCamera)
  const showEdges = useStudio((s) => s.showEdges)
  const showPeople = useStudio((s) => s.showPeople)
  const tracing = useStudio((s) => s.tracing)
  const set = useStudio((s) => s.set)
  const load = useStudio((s) => s.loadRecipe)
  const level = useStudio((s) => s.level)
  const [tab, setTab] = useState<SideTab>(() => (useStudio.getState().level === 'realistic' ? 'scene' : 'shape'))
  const project = useStudio((s) => s.project)
  const bare = level === 'bare'
  const fileInput = useRef<HTMLDivElement>(null)

  const versionParam = useParam('v')
  // A view from the collection: the version opens looked at exactly as it was frozen.
  const viewParam = useParam('view')
  const [opening, setOpening] = useState<string | null>(null)
  const [draftOffer, setDraftOffer] = useState<DraftOffer | null>(null)

  // Opening order: a version named in the address, then what is already open, then a local draft, then the reference model.
  useEffect(() => {
    const st = useStudio.getState()
    const frozen = parseView(viewParam)
    if (versionParam && versionParam === st.versionId && frozen) {
      useStudio.setState((s) => ({ level: frozen.level, camera: frozen.camera.preset, pendingView: frozen, cameraNonce: s.cameraNonce + 1 }))
      return
    }
    if (versionParam && versionParam !== st.versionId) {
      setOpening('פותח את הגרסה')
      getVersion(versionParam).then(
        (v) => {
          setOpening(null)
          load(v.recipe, v.project.title_he, undefined, { project: { id: v.project.id, concept: v.project.concept, title_he: v.project.title_he }, versionId: v.id, view: frozen ?? v.view, dirty: false })
          // Unsaved changes made to this version on this device are offered, not opened over it.
          const d = loadDraft(v.id)
          setDraftOffer(d ? { draft: d, loaded: false } : null)
        },
        (e: unknown) => {
          setOpening(null)
          st.set('notice', {
            tone: 'error',
            title: 'הגרסה לא נפתחה',
            lines: [{ text: e instanceof Error ? e.message : String(e) }],
            action: 'חזרה לפרויקטים',
          })
        },
      )
      return
    }
    if (st.recipe) return
    const draft = loadDraft()
    if (draft && !isStale(draft)) {
      load(draft.recipe, draft.sourceName, undefined, { project: draft.project, versionId: draft.versionId, view: draft.view, dirty: true, baseline: draft.baseline })
      setDraftOffer({ draft, loaded: true })
      return
    }
    // A draft older than a month is offered; the reference model opens meanwhile.
    if (draft) setDraftOffer({ draft, loaded: false })
    load(structuredClone(FIXTURES[0]!.recipe), FIXTURES[0]!.id)
  }, [load, versionParam, viewParam])

  // Every unsaved change is kept on the device, so closing the tab loses nothing.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsub = useStudio.subscribe((s, prev) => {
      if (!s.dirty || !s.recipe || (s.recipe === prev.recipe && s.dirty === prev.dirty)) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        const cur = useStudio.getState()
        if (!cur.dirty || !cur.recipe) return
        const pose = cameraControl.get?.()
        saveDraft({
          recipe: cur.recipe,
          sourceName: cur.sourceName,
          project: cur.project,
          versionId: cur.versionId,
          view: pose ? { level: cur.level, camera: { preset: cur.camera, ...pose } } : null,
          baseline: cur.baseline,
          at: Date.now(),
        })
      }, 600)
    })
    return () => {
      clearTimeout(timer)
      unsub()
    }
  }, [])

  // The views chosen for the clip belong to the project open now (DECISIONS.md 116).
  const projectId = project?.id ?? null
  useEffect(() => useShots.getState().switchProject(projectId), [projectId])
  // A preview does not outlive the studio.
  useEffect(() => () => stopPreview(), [])

  const recipe = useMemo(() => asBuiltRecipe(raw), [raw])
  // The scene follows the last built recipe, so figures and the section plane always match the mesh on screen.
  const built = useMemo(() => asBuiltRecipe(validRaw), [validRaw])
  const shown = built ?? recipe
  const edges = result?.metrics.edgeCount ?? 0

  // The level and the side panel follow each other: the realistic level brings its tools, the bare one the shape.
  useEffect(() => {
    setTab((t) => (level === 'realistic' && t === 'shape' ? 'scene' : level === 'bare' && t === 'scene' ? 'shape' : t))
  }, [level])

  // Each side tab shows one task. "סביבה" dresses the model, so it also shows the realistic level.
  // The outputs tab reopens on the output last looked at.
  const lastOutput = useRef<SideTab>('video')
  const openTab = (t: SideTab) => {
    if (OUTPUTS.some((o) => o.id === t)) lastOutput.current = t
    setTab(t)
    if (t === 'scene') set('level', 'realistic')
  }
  // A step of the work path can open the studio on its tool, e.g. ?tab=print (DECISIONS.md 103).
  // "?produce=1": the automatic production starts once the model is on screen (DECISIONS.md 157).
  const produceParam = useParam('produce')
  const ready = !!result && !!project
  useEffect(() => {
    if (produceParam !== '1' || !ready) return
    history.replaceState(null, '', location.hash.replace(/[?&]produce=1/, '').replace(/\?$/, ''))
    void produce()
  }, [produceParam, ready])
  const tabParam = useParam('tab')
  useEffect(() => {
    if (tabParam && ALL_TABS.includes(tabParam as SideTab)) openTab(tabParam as SideTab)
  }, [tabParam]) // eslint-disable-line react-hooks/exhaustive-deps
  const title = recipe?.narrative.name_he ?? 'יוצר: מתמטיקה'

  const baseline = useStudio((s) => s.baseline)
  const reset = useStudio((s) => s.reset)
  const changed = (keys: string[]) => !!raw && !!baseline && keys.some((k) => JSON.stringify(raw[k]) !== JSON.stringify(baseline[k]))
  const anyChange = changed(['generator', 'bare', 'realistic'])

  return (
    <div className="studio">
      <TopNav
        crumbs={[
          { label: 'פרויקטים', to: 'projects' },
          project ? { label: project.title_he, to: 'project', params: { p: project.id } } : { label: recipe?.concept.name_he ?? 'מתכון' },
          { label: 'סטודיו' },
        ]}
      />
      <ProjectBar projectId={project?.id} />

      <section className="titleband" aria-label="המושג">
        <div className="titleband-main">
          <span className="eyebrow">{recipe ? [recipe.concept.name_he, recipe.concept.name, recipe.concept.use].filter(Boolean).join(' · ') : 'טוען מתכון'}</span>
          <h1>{title}</h1>
        </div>
        {recipe?.narrative.maxim && <p className="titleband-maxim">{recipe.narrative.maxim}</p>}
        <button
          type="button"
          className="reset"
          disabled={!anyChange}
          title={anyChange ? 'מחזיר את הצורה ואת הסביבה למצב שבו המושג הגיע: המאוזן, בקנה מידה אנושי' : 'אין שינויים מהמצב המקורי'}
          onClick={() => reset('all')}
          data-testid="reset-all"
        >
          איפוס למצב המקורי
        </button>
        <NextStep projectId={project?.id} />
      </section>

      <main className="work">
        <div className="work-metrics" aria-label="מדדים">
          {result && built && <MetricsPanel metrics={result.metrics} issues={result.issues} recipe={built} />}
        </div>

        <div className="work-center">
          <div className="work-center-inner">
            <div className="work-stage">
              <Viewport recipe={recipe ?? shown} built={shown} />
            </div>
            <div className="viewbar" role="toolbar" aria-label="תצוגה">
              <div className="seg cams" role="group" aria-label="נקודות מבט">
                {CAMERAS.map((c) => (
                  <button key={c.id} type="button" aria-pressed={camera === c.id} onClick={() => setCamera(c.id)} data-testid={`camera-${c.id}`}>
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="viewbar-checks">
                <label className="check">
                  <input type="checkbox" checked={showPeople} onChange={(e) => set('showPeople', e.currentTarget.checked)} />
                  אנשים
                </label>
              </div>
            </div>
            {/* The view's finer tools, folded so the path stays in front (DECISIONS.md 163). */}
            <details className="viewmore" data-testid="view-more">
              <summary>{bare ? 'עוד כלי תצוגה: הקצה, חתך וניווט' : 'עוד כלי תצוגה: ניווט'}</summary>
              <div className="viewmore-body">
                {bare && (
                  <div className="viewmore-row">
                    <button
                      type="button"
                      disabled={!edges}
                      title={edges ? undefined : 'לחתך הזה אין קצוות חדים'}
                      onClick={() => {
                        set('showEdges', true)
                        set('traceStatus', null)
                        set('tracing', !tracing)
                      }}
                    >
                      {tracing ? 'עצירת המעקב' : 'מעקב אחרי הקצה'}
                    </button>
                    <label className="check">
                      <input type="checkbox" checked={showEdges} onChange={(e) => set('showEdges', e.currentTarget.checked)} />
                      הקצה
                    </label>
                  </div>
                )}
                {shown && bare && shown.generator.type === 'sweep' && <SectionControl recipe={shown as Sweep} />}
                <NavControls />
              </div>
            </details>
            <PathBar onPrint={() => openTab('print')} onVideo={() => openTab('video')} />
            {project && <ProducePanel />}
          </div>
        </div>

        <aside className="work-side" aria-label="כלים">
          <div className="sidetabs" role="tablist" aria-label="כלים">
            {SIDE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.holds.includes(tab)}
                onClick={() => openTab(t.id === 'outputs' ? lastOutput.current : t.id === 'save' ? 'save' : t.id)}
                data-testid={`tab-${t.id}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {OUTPUTS.some((o) => o.id === tab) && (
            <div className="subtabs" role="tablist" aria-label="תוצרים">
              {OUTPUTS.map((o) => (
                <button key={o.id} type="button" role="tab" aria-selected={tab === o.id} onClick={() => openTab(o.id)} data-testid={`tab-${o.id}`}>
                  {stageOf(o.id === 'video' ? 'clip' : o.id === 'print' ? 'print' : 'render').num} {o.label}
                </button>
              ))}
            </div>
          )}
          <div className="side-scroll">
            {draftOffer && (
              <DraftNotice
                key={`${draftOffer.draft.at}-${draftOffer.loaded}`}
                offer={draftOffer}
                onClose={() => setDraftOffer(null)}
                onSave={() => {
                  setDraftOffer(null)
                  openTab('save')
                }}
              />
            )}
            <NoticeBox
              onAction={() =>
                useStudio.getState().notice?.action === 'חזרה לפרויקטים'
                  ? navigate('projects')
                  : (setTab('save'), setTimeout(() => fileInput.current?.querySelector<HTMLInputElement>('input[type=file]')?.focus()))
              }
            />
            {opening && (
              <p className="notice info" role="status">
                {opening}
              </p>
            )}
            {tab === 'shape' && recipe && (
              <>
                <div className="tabhead">
                  <button type="button" className="reset" disabled={!changed(['generator', 'bare'])} onClick={() => reset('shape')} data-testid="reset-shape">
                    איפוס הצורה
                  </button>
                </div>
                <ParamsPanel recipe={recipe} />
              </>
            )}
            {tab === 'scene' && recipe && shown && (
              <>
                <div className="tabhead">
                  <button type="button" className="reset" disabled={!changed(['realistic'])} onClick={() => reset('scene')} data-testid="reset-scene">
                    איפוס הסביבה
                  </button>
                </div>
                <RealisticPanel recipe={recipe} built={shown} />
              </>
            )}
            {tab === 'video' && <VideoPanel built={shown} />}
            {tab === 'reading' && recipe && <ReadingPanel recipe={recipe} />}
            {tab === 'save' && (
              <>
                <SavePanel />
                <ExportPanel />
                <DevicePanel />
                <section className="panel" aria-label="מתכון מקובץ">
                  <h2>מתכון מקובץ</h2>
                  <div ref={fileInput}>
                    <RecipeLoader />
                  </div>
                </section>
                <LibraryPanel onNeedSave={() => setTab('save')} />
              </>
            )}
            {tab === 'print' && <PrintPanel />}
            {tab === 'library' && (
              <>
                <SavePanel />
                <LibraryPanel onNeedSave={() => setTab('save')} />
              </>
            )}
          </div>
        </aside>
      </main>
    </div>
  )
}
