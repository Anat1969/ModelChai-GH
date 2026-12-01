import { useState } from 'react'
import { INTEGRAL_DEFAULTS } from '../../engine/export/integral'
import { PROFILE_INTEGRAL, profileShape } from '../../engine/tiling/patterns'
import { download } from '../download'
import { engine } from '../engine'
import { useStudio } from '../store'

interface Curve {
  pattern: string
  length: number
  peak: number
  base_height?: number
  profile: 'arch' | 'parabola' | 'ramp'
}

const nf = (v: number, d = 0) => v.toLocaleString('he-IL', { maximumFractionDigits: d })

/** The roof f(x) over the floor, drawn from the recipe: the space under it is filled with the integral color. */
function Section({ c, glyph = false }: { c: Curve; glyph?: boolean }) {
  const { widthMm: W, floorMm: F } = INTEGRAL_DEFAULTS
  const s = W / c.length
  const base = c.base_height ?? 0
  const f = (x: number) => F + s * (base + (c.peak - base) * profileShape(c.profile, x / c.length))
  const H = Math.max(f(0), f(c.length / 2), f(c.length), F + s * Math.max(base, c.peak))
  const pad = glyph ? 2 : 10
  const topX = c.profile === 'ramp' ? c.length * 0.85 : c.length / 2
  const vw = W + 2 * pad,
    vh = H + 2 * pad
  const pts = Array.from({ length: 61 }, (_, i) => {
    const x = (i / 60) * c.length
    return `${pad + x * s},${pad + H - f(x)}`
  })
  const area = `M${pad},${pad + H} L${pts.join(' L')} L${pad + W},${pad + H} Z`
  const roof = `M${pts.join(' L')}`
  return (
    <svg
      className={glyph ? 'integral-glyph' : 'integral-figure'}
      viewBox={`0 0 ${vw} ${vh}`}
      aria-hidden={glyph ? true : undefined}
      role={glyph ? undefined : 'img'}
      aria-label={glyph ? undefined : 'חתך המודל: רצפה, הגג f(x), והמרחב שביניהם'}
    >
      <path d={area} style={{ fill: 'var(--integral-fill)', stroke: 'none' }} />
      <rect x={pad} y={pad + H - F} width={W} height={F} style={{ fill: 'var(--integral)' }} />
      <path
        d={roof}
        style={{
          fill: 'none',
          stroke: 'var(--integral)',
          strokeWidth: glyph ? 4 : 1.6,
        }}
      />
      {!glyph && (
        <>
          <text x={pad + W / 2} y={pad + H - F - 12} textAnchor="middle" className="integral-label" direction="rtl">
            המרחב
          </text>
          <text x={pad + W / 2} y={pad + H - F - 4} textAnchor="middle" className="integral-label" direction="ltr">
            ∫ f(x) dx
          </text>
          <text x={pad + topX * s} y={pad + H - f(topX) - 3} textAnchor="middle" className="integral-label" direction="ltr">
            f(x)
          </text>
        </>
      )}
    </svg>
  )
}

/**
 * "הורד STL" of the integral (DECISIONS.md 154): only for the Riemann sum, the one model whose f(x) the user sets.
 * The walls on screen are the sum; the print is its limit, one solid under the same curve, 100 × 40 mm.
 */
export function IntegralExport() {
  const recipe = useStudio((s) => s.validRecipe)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const c = (recipe as { generator?: { type?: string; params?: Curve } } | undefined)?.generator
  if (!recipe || c?.type !== 'tiling' || c.params?.pattern !== 'riemann_walls') return null
  const curve = c.params

  const { widthMm: W, depthMm: D, floorMm: F } = INTEGRAL_DEFAULTS
  const s = W / curve.length
  const base = curve.base_height ?? 0
  const areaMm2 = (base * curve.length + (curve.peak - base) * curve.length * PROFILE_INTEGRAL[curve.profile]!) * s * s
  const topMm = F + s * Math.max(base, curve.peak)

  const run = async () => {
    setBusy(true)
    setMessage('')
    try {
      const f = await engine.integralFile(recipe)
      if ('error' in f) throw new Error(f.error)
      download(f.bytes as BlobPart, f.mime, f.filename)
      setMessage(
        `נשמר ${f.filename}: ${nf(f.facts.triangles)} משולשים, נפח ${nf(f.facts.volumeMm3 / 1000, 1)} סמ"ק. פותחים ב-Bambu Studio.`,
      )
    } catch (e) {
      setMessage(`הייצוא נכשל: ${e instanceof Error ? e.message : String(e)}.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel integral-panel" aria-labelledby="integral-title">
      <h2 id="integral-title">האינטגרל להדפסה</h2>
      <p className="integral-insight">
        הקירות על המסך הם <b>הסכום</b>. ההדפסה היא <b>הגבול שלו</b>: <mark>כל מה שבין הרצפה לגג הוא המרחב, והנפח שלו הוא האינטגרל.</mark>
      </p>
      <Section c={curve} />
      <dl className="integral-facts">
        <div>
          <dt>רוחב × עומק</dt>
          <dd>
            {W} × {D} <small>מ"מ</small>
          </dd>
        </div>
        <div>
          <dt>גובה הגג</dt>
          <dd>
            {nf(topMm, 1)} <small>מ"מ</small>
          </dd>
        </div>
        <div>
          <dt>השטח מתחת לגג</dt>
          <dd>
            <b>{nf(areaMm2)}</b> <small>מ"מ²</small>
          </dd>
        </div>
      </dl>
      <button type="button" className="integral-download" disabled={busy} onClick={run} data-testid="export-integral">
        <Section c={curve} glyph />
        <span>
          <strong>{busy ? 'מכין את הקובץ' : 'הורד STL'}</strong>
          <small>
            קובץ <bdi>integral_model.stl</bdi>, רצפה {F} מ"מ, ל-<bdi>Bambu Studio</bdi>
          </small>
        </span>
      </button>
      <p className="hint">x והגובה באותו קנה מידה, ולכן השטח המודפס הוא האינטגרל עצמו. שינוי בשיא, בבסיס או בעקומה משנה את הגג.</p>
      <p className="hint" role="status" data-testid="integral-status">
        {message}
      </p>
    </section>
  )
}
