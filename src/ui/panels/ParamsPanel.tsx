import { Choice } from '../controls/Choice'
import { Slider } from '../controls/Slider'
import { GROUPS, SURFACE_GROUPS, TILING_GROUPS, twistFormat, type Built, type ParamGroup, type Sweep } from '../params'
import { draftChanges } from '../draftChanges'
import { useStudio } from '../store'

export function ParamsPanel({ recipe }: { recipe: Built }) {
  const setParam = useStudio((s) => s.setParam)
  const setParams = useStudio((s) => s.setParams)
  const raw = useStudio((s) => s.recipe)
  const baseline = useStudio((s) => s.baseline)
  // What differs from the state the concept arrived in, by name, to count it on a closed group (DECISIONS.md 163).
  const changed = new Set(raw && baseline ? draftChanges(baseline, raw).map((c) => c.label) : [])

  const onMode = (mode: string) => {
    if (recipe.generator.type === 'sweep' && mode === 'shell' && !recipe.bare.shell) {
      const t = Math.min(0.3, Math.round(recipe.generator.params.section.a * 0.3 * 100) / 100)
      setParams([
        ['bare.shell', { thickness: t, inner_method: 'scaled_section' }],
        ['bare.mode', 'shell'],
      ])
    } else setParam('bare.mode', mode)
  }

  // Each generator has its own sliders, read through the same definitions (DECISIONS.md 139).
  const groups = (recipe.generator.type === 'sweep' ? GROUPS : recipe.generator.type === 'tiling' ? TILING_GROUPS : SURFACE_GROUPS) as ParamGroup<Built>[]
  const display = (id: string, v: number, format: (v: number) => string) =>
    id === 'twist' && recipe.generator.type === 'sweep' ? twistFormat(recipe as Sweep, v) : format(v)

  return (
    <>
      {groups.map((g, gi) => {
        const visible = g.params.filter((p) => !p.show || p.show(recipe))
        if (!visible.length) return null
        const body = (
          <fieldset key={g.title}>
            <legend>
              <h3>{g.title}</h3>
            </legend>
            {visible.map((p) =>
              p.kind === 'choice' ? (
                <Choice
                  key={p.id}
                  testId={`param-${p.id}`}
                  label={p.label}
                  why={p.why}
                  value={p.value(recipe)}
                  options={p.options}
                  onChange={(v) => (p.id === 'mode' ? onMode(v) : setParam(p.path, v))}
                />
              ) : (
                <Slider
                  key={p.id}
                  testId={`param-${p.id}`}
                  label={p.label}
                  why={p.why}
                  value={p.value(recipe)}
                  min={p.min(recipe)}
                  max={p.max(recipe)}
                  step={p.step}
                  display={display(p.id, p.value(recipe), p.format)}
                  onChange={(v) => setParam(p.path, p.write ? p.write(v, recipe) : v)}
                />
              ),
            )}
          </fieldset>
        )
        // The first group is the shape itself and stays open; the others open on a click (DECISIONS.md 163).
        if (gi === 0) return body
        const n = visible.filter((p) => changed.has(p.label)).length
        return (
          <details key={g.title} className="pgroup" data-testid={`pgroup-${gi}`}>
            <summary>
              {g.title}
              {n > 0 && <span className="num"> ({n} שונו)</span>}
            </summary>
            {body}
          </details>
        )
      })}
    </>
  )
}
