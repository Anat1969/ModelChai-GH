/** Export entry point; runs in the Worker. The PNG snapshot is taken from the canvas on the main thread. */
import { build } from '../build'
import { buildClosedMesh } from '../sweep/closedMesh'
import { parseRecipe } from '../../recipe/schema'
import { writeGlb } from './glb'
import { writeObj } from './obj'
import { writeStl } from './stl'
import { preparePrint, type PrintOptions, type PrintReport } from './print'
import { write3mf } from './threeMf'
import { prepareSurfacePrint } from './printSurface'
import { buildSurface, buildSurfaceClosedMesh } from '../surface/build'
import { buildTiling, buildTilingClosedMesh } from '../tiling/build'
import { prepareTilingPrint } from './printTiling'
import { validateRecipe } from '../../recipe/rules'
import { INTEGRAL_DEFAULTS, integralSolid, type IntegralFacts } from './integral'

export type ExportFormat = 'obj' | 'stl' | 'glb' | 'json'

export interface ExportFile {
  filename: string
  mime: string
  bytes: Uint8Array
}

export const EXPORT_MIME: Record<ExportFormat, string> = {
  obj: 'model/obj',
  stl: 'model/stl',
  glb: 'model/gltf-binary',
  json: 'application/json',
}

export function exportFile(input: unknown, format: ExportFormat): ExportFile | { error: string } {
  const parsed = parseRecipe(input)
  if (!parsed.ok) return { error: 'המתכון לא עומד בסכמה, ולכן אי אפשר לייצא אותו' }
  const recipe = parsed.recipe
  const filename = `${recipe.meta.id}.${format}`
  const title = `${recipe.narrative.name_he} | ${recipe.concept.name}`
  if (format === 'json') {
    return { filename, mime: EXPORT_MIME.json, bytes: new TextEncoder().encode(JSON.stringify(input, null, 2) + '\n') }
  }
  if (recipe.generator.type === 'parametric_surface') {
    const params = recipe.generator.params
    if (format === 'stl') return { filename, mime: EXPORT_MIME.stl, bytes: writeStl(buildSurfaceClosedMesh(recipe, params), `${recipe.concept.name}, meters, Z up`) }
    // OBJ and glTF take the display meshes at export resolution: twice the segments each way.
    const v = validateRecipe(input)
    if (!v.ok) return { error: 'המודל לא נבנה, ולכן אין מה לייצא' }
    const r = buildSurface(recipe, params, v.issues, 2)
    if (format === 'obj') return { filename, mime: EXPORT_MIME.obj, bytes: new TextEncoder().encode(writeObj(r, title)) }
    return { filename, mime: EXPORT_MIME.glb, bytes: writeGlb(r, recipe, title) }
  }
  if (recipe.generator.type === 'tiling') {
    const params = recipe.generator.params
    if (format === 'stl') return { filename, mime: EXPORT_MIME.stl, bytes: writeStl(buildTilingClosedMesh(recipe, params), `${recipe.concept.name}, meters, Z up`) }
    const v = validateRecipe(input)
    if (!v.ok) return { error: 'המודל לא נבנה, ולכן אין מה לייצא' }
    const r = buildTiling(recipe, params, v.issues)
    if (format === 'obj') return { filename, mime: EXPORT_MIME.obj, bytes: new TextEncoder().encode(writeObj(r, title)) }
    return { filename, mime: EXPORT_MIME.glb, bytes: writeGlb(r, recipe, title) }
  }
  if (recipe.generator.type !== 'sweep') return { error: 'המחולל הזה עוד לא נבנה, ולכן אין מה לייצא' }
  if (format === 'stl') {
    const mesh = buildClosedMesh(recipe, recipe.generator.params)
    return { filename, mime: EXPORT_MIME.stl, bytes: writeStl(mesh, `${recipe.concept.name}, meters, Z up`) }
  }
  // OBJ and glTF take the display meshes at export resolution: path samples doubled (GENERATORS.md 1.4).
  const res = recipe.generator.params.resolution
  const r = build(input, {
    pathSegments: (res?.path_segments ?? 360) * 2,
    sectionSegments: res?.section_segments ?? 144,
  })
  if (!r.ok) return { error: 'המודל לא נבנה, ולכן אין מה לייצא' }
  if (format === 'obj') return { filename, mime: EXPORT_MIME.obj, bytes: new TextEncoder().encode(writeObj(r, title)) }
  return { filename, mime: EXPORT_MIME.glb, bytes: writeGlb(r, recipe, title) }
}

export interface PrintFiles {
  report: PrintReport
  stl: ExportFile
  threeMf: ExportFile
}

/** The model ready for a home printer: closed, in millimeters at the chosen size, with a printable wall. */
export async function printFiles(input: unknown, opts: PrintOptions): Promise<PrintFiles | { error: string }> {
  const parsed = parseRecipe(input)
  if (!parsed.ok) return { error: 'המתכון לא עומד בסכמה, ולכן אי אפשר להכין אותו להדפסה' }
  const recipe = parsed.recipe
  if (recipe.generator.type === 'sdf') return { error: 'המחולל הזה עוד לא נבנה, ולכן אין מה להדפיס' }
  let prepared: ReturnType<typeof preparePrint>
  try {
    prepared =
      recipe.generator.type === 'parametric_surface'
        ? prepareSurfacePrint(recipe, recipe.generator.params, opts)
        : recipe.generator.type === 'tiling'
          ? prepareTilingPrint(recipe, recipe.generator.params, opts)
          : preparePrint(recipe, opts)
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
  const { mesh, report } = prepared
  const base = `${recipe.meta.id}-${Math.round(opts.sizeMm)}mm-1to${report.scale}`
  const title = `${recipe.concept.name}, 1:${report.scale}, mm, Z up`
  return {
    report,
    stl: { filename: `${base}.stl`, mime: EXPORT_MIME.stl, bytes: writeStl(mesh, title) },
    threeMf: { filename: `${base}.3mf`, mime: 'model/3mf', bytes: await write3mf(mesh, title) },
  }
}

/** Bambu Lab P2S build volume, mm: the exhibition printer (MozeonTlatMemad-GH). */
export const INTEGRAL_BED_MM = 256

export interface IntegralFile extends ExportFile {
  facts: IntegralFacts
}

/** The integral under the Riemann curve as one closed solid, 100 × 40 mm, ready for Bambu Studio (DECISIONS.md 154). */
export function integralFile(input: unknown): IntegralFile | { error: string } {
  const parsed = parseRecipe(input)
  if (!parsed.ok) return { error: 'המתכון לא עומד בסכמה, ולכן אי אפשר לייצא אותו' }
  const g = parsed.recipe.generator
  if (g.type !== 'tiling' || g.params.pattern !== 'riemann_walls')
    return { error: 'האינטגרל נבנה מהעקומה של סכום רימן. פתחו מודל של סכום רימן ונסו שוב' }
  const { mesh, facts } = integralSolid(g.params, INTEGRAL_DEFAULTS)
  if (facts.heightMaxMm > INTEGRAL_BED_MM)
    return {
      error: `הגג מגיע ל-${Math.round(facts.heightMaxMm)} מ"מ, גבוה מ-${INTEGRAL_BED_MM} מ"מ של המדפסת. הורידו את גובה השיא או האריכו את השורה`,
    }
  return { filename: 'integral_model.stl', mime: EXPORT_MIME.stl, bytes: writeStl(mesh, 'Integral under f(x), mm, Z up, 100 x 40'), facts }
}
