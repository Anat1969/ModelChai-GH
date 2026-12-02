/**
 * One essay of the exhibition (DECISIONS.md 158): a concept from the atlas, or the method. Open to anyone, with no
 * account: everything it shows is in the app. A concept's numbers are measured now, by building its example.
 */
import { useEffect, useState } from 'react'
import { EXAMPLES } from '../../data/examples'
import { ESSAYS, essayById, wordCount, type Essay } from '../../essays'
import { FIGURES, pathOf } from '../../learn/figures'
import { asBuilt, parseRecipe } from '../../recipe/schema'
import { engine } from '../engine'
import { metricRows } from '../panels/MetricsPanel'
import { navigate, useParam } from '../router'
import { TopNav } from '../TopNav'

type Row = { label: string; value: string }

export function Line({ id, className }: { id: string; className?: string }) {
  const f = FIGURES[id]?.()
  if (!f) return null
  return (
    <svg className={className ?? 'essay-line'} viewBox="0 0 240 160" preserveAspectRatio="xMidYMid meet" role="img" aria-label="הקו של המושג, מחושב מהמשוואה שלו">
      {f.lines.map((l, i) => (
        <path
          key={i}
          d={pathOf(l.pts, l.closed)}
          fill={l.role === 'fill' ? 'currentColor' : 'none'}
          fillOpacity={l.role === 'fill' ? 0.08 : undefined}
          stroke="currentColor"
          strokeOpacity={l.role === 'main' ? 1 : 0.45}
          strokeWidth={l.role === 'main' ? 2 : 1}
          strokeDasharray={l.role === 'guide' ? '4 4' : undefined}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}

function Photo({ id, kind }: { id: string; kind: 'bare' | 'realistic' }) {
  const [ok, setOk] = useState(true)
  if (!ok) return null
  return (
    <figure className="essay-photo">
      <img className="snapshot" src={`/essays/${id}-${kind}.jpg`} alt={kind === 'bare' ? 'המבנה לדוגמה, ערום, ממבט על' : 'המבנה לדוגמה, ריאליסטי, מגובה העיניים'} loading="lazy" onError={() => setOk(false)} />
      <figcaption>{kind === 'bare' ? 'ערום: הגאומטריה לבדה' : 'ריאליסטי: אותה צורה בחומר ובאור'}</figcaption>
    </figure>
  )
}

/** The example building's numbers, measured by the engine on the same recipe the studio opens. */
function useMetrics(example: string | null) {
  const [rows, setRows] = useState<Row[] | null>(null)
  useEffect(() => {
    setRows(null)
    const ex = EXAMPLES.find((e) => e.id === example)
    if (!ex) return
    const p = parseRecipe(ex.recipe)
    const built = p.ok ? asBuilt(p.recipe) : null
    if (!built) return
    let live = true
    engine.build(ex.recipe).then(
      (o) => live && o.status === 'done' && o.result.ok && setRows(metricRows(o.result.metrics, built).map((r) => ({ label: r.label, value: r.value }))),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [example])
  return rows
}

export function EssayBody({ e }: { e: Essay }) {
  const metrics = useMetrics(e.example)
  return (
    <article className="essay" data-testid="essay" data-status={e.status}>
      <header className="essay-head">
        <span className="eyebrow">{e.kind === 'method' ? 'על השיטה' : e.subtitle}</span>
        <h1>
          {e.title}
          {e.latin && (
            <span className="essay-latin" lang="en">
              {' '}
              {e.latin}
            </span>
          )}
        </h1>
        {e.kind === 'method' && <p className="essay-sub">{e.subtitle}</p>}
        {e.status === 'draft' && (
          <p className="essay-draft" data-testid="essay-draft">
            טיוטה של Claude, ממתינה לאישור של ענת שטיבלמן.
          </p>
        )}
        <p className="essay-lead">{e.lead}</p>
        {e.maxim && <blockquote className="essay-maxim">{e.maxim}</blockquote>}
      </header>

      {e.sections.map((s, i) => (
        <section key={i} className="essay-section">
          <h2>{s.heading}</h2>
          {s.figures?.includes('line') && <Line id={e.id} />}
          {s.paras.map((p, j) => (
            <p key={j}>{p}</p>
          ))}
          {s.points && (
            <dl className="essay-points">
              {s.points.map((p, j) => (
                <div key={j}>
                  <dt>{p.head}</dt>
                  <dd>{p.text}</dd>
                </div>
              ))}
            </dl>
          )}
          {s.figures?.some((f) => f !== 'line') && (
            <div className="essay-photos">
              {s.figures.includes('bare') && <Photo id={e.id} kind="bare" />}
              {s.figures.includes('realistic') && <Photo id={e.id} kind="realistic" />}
            </div>
          )}
          {s.metrics && (
            <div className="essay-metrics" data-testid="essay-metrics">
              <h3>המספרים, כפי שהמנוע מודד אותם עכשיו</h3>
              {metrics ? (
                <dl>
                  {metrics.slice(0, 9).map((r) => (
                    <div key={r.label}>
                      <dt>{r.label}</dt>
                      <dd className="num">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="hint">בונה את המבנה ומודד</p>
              )}
            </div>
          )}
        </section>
      ))}

      <p className="essay-question">{e.question}</p>
      <footer className="essay-foot">
        <span>{wordCount(e).toLocaleString('he-IL')} מילים</span>
        <span>מקורות: {e.sources.join(' · ')}</span>
      </footer>
    </article>
  )
}

export function EssayScreen() {
  const id = useParam('id')
  const e = essayById(id)
  const at = e ? ESSAYS.indexOf(e) : -1
  const prev = at > 0 ? ESSAYS[at - 1] : null
  const next = at >= 0 && at < ESSAYS.length - 1 ? ESSAYS[at + 1] : null
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [id])

  return (
    <div className="wrap essay-wrap">
      <TopNav crumbs={[{ label: 'התערוכה', to: 'exhibition' }, { label: e?.title ?? 'מאמר' }]} />
      {!e ? (
        <div className="notice error" role="alert">
          <p>המאמר לא נמצא. אולי הקישור ישן.</p>
          <button type="button" onClick={() => navigate('exhibition')}>
            לתערוכה
          </button>
        </div>
      ) : (
        <>
          <EssayBody e={e} />
          <nav className="essay-nav" aria-label="מאמרים">
            {prev ? (
              <button type="button" onClick={() => navigate('essay', { id: prev.id })} data-testid="essay-prev">
                הקודם: {prev.title}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="quiet" onClick={() => window.print()} data-testid="essay-print">
              הדפסה או שמירה כ-PDF
            </button>
            {next ? (
              <button type="button" onClick={() => navigate('essay', { id: next.id })} data-testid="essay-next">
                הבא: {next.title}
              </button>
            ) : (
              <span />
            )}
          </nav>
        </>
      )}
    </div>
  )
}
