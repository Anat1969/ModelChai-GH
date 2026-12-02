/**
 * What a local draft changed (DECISIONS.md 160): each slider and choice whose value differs, in the words of the
 * shape panel, and one line for the scene when the realistic level changed.
 */
import { asBuilt, parseRecipe, type BuiltRecipe } from '../recipe/schema'
import { GROUPS, SURFACE_GROUPS, TILING_GROUPS, type ParamDef, type ParamGroup } from './params'
import type { RawRecipe } from './store'

export interface Change {
  label: string
  from: string
  to: string
}

const built = (r: RawRecipe): BuiltRecipe | null => {
  const p = parseRecipe(r)
  return p.ok ? asBuilt(p.recipe) : null
}

const groupsOf = (r: BuiltRecipe) => (r.generator.type === 'sweep' ? GROUPS : r.generator.type === 'tiling' ? TILING_GROUPS : SURFACE_GROUPS) as ParamGroup<BuiltRecipe>[]

const shown = (p: ParamDef<BuiltRecipe>, r: BuiltRecipe) => {
  try {
    return p.show ? p.show(r) : true
  } catch {
    return false
  }
}

const text = (p: ParamDef<BuiltRecipe>, r: BuiltRecipe): string | null => {
  try {
    if (p.kind === 'choice') {
      const v = p.value(r)
      return p.options.find((o) => o.value === v)?.label ?? v
    }
    return p.format(p.value(r))
  } catch {
    return null
  }
}

export function draftChanges(from: RawRecipe | null | undefined, to: RawRecipe): Change[] {
  if (!from) return []
  const a = built(from)
  const b = built(to)
  const out: Change[] = []
  if (a && b && a.generator.type === b.generator.type) {
    for (const g of groupsOf(b))
      for (const p of g.params) {
        if (!shown(p, a) && !shown(p, b)) continue
        const x = text(p, a)
        const y = text(p, b)
        if (x !== y) out.push({ label: p.label, from: x ?? '—', to: y ?? '—' })
      }
  } else if (JSON.stringify(from.generator) !== JSON.stringify(to.generator)) out.push({ label: 'המודל', from: 'אחר', to: 'הוחלף' })
  if (JSON.stringify(from.bare) !== JSON.stringify(to.bare) && !out.length) out.push({ label: 'הגימור הערום', from: '', to: 'שונה' })
  if (JSON.stringify(from.realistic) !== JSON.stringify(to.realistic)) out.push({ label: 'הסביבה והחומרים', from: '', to: 'שונו' })
  return out
}
