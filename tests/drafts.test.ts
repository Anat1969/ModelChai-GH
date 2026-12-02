import { beforeEach, describe, expect, it } from 'vitest'
import { DRAFT_STALE_MS, clearDraft, isStale, loadDraft, saveDraft, type Draft } from '../src/data/offline'
import { EXAMPLES } from '../src/data/examples'
import { draftChanges } from '../src/ui/draftChanges'

const store = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
}

const recipe = () => structuredClone(EXAMPLES[0]!.recipe) as unknown as Record<string, unknown>
const draft = (versionId: string | null, at: number): Draft => ({ recipe: recipe(), sourceName: 'x', project: null, versionId, view: null, baseline: null, at })

describe('local drafts (DECISIONS.md 160)', () => {
  beforeEach(() => store.clear())

  it('keeps one draft for each version, so one project does not open over another', () => {
    saveDraft(draft('a', 1))
    saveDraft(draft('b', 2))
    saveDraft(draft(null, 3))
    expect(loadDraft('a')?.at).toBe(1)
    expect(loadDraft('b')?.at).toBe(2)
    expect(loadDraft(null)?.at).toBe(3)
    expect(loadDraft()?.at).toBe(3)
    clearDraft('b')
    expect(loadDraft('b')).toBeNull()
    expect(loadDraft('a')?.at).toBe(1)
  })

  it('moves the older single draft into its version slot', () => {
    store.set('mathcreator-draft', JSON.stringify(draft('old', 5)))
    expect(loadDraft('old')?.at).toBe(5)
    expect(store.has('mathcreator-draft')).toBe(false)
  })

  it('a draft older than a month is stale', () => {
    const now = Date.parse('2026-12-02T00:00:00Z')
    expect(isStale(draft(null, now - DRAFT_STALE_MS - 1), now)).toBe(true)
    expect(isStale(draft(null, now - 1000), now)).toBe(false)
  })

  it('lists what changed, in the words of the shape panel', () => {
    const a = recipe()
    const b = recipe()
    expect(draftChanges(a, b)).toEqual([])
    const g = b.generator as { type: string; params: Record<string, unknown> }
    expect(g.type).toBe('sweep')
    const path = g.params.path as { R: number }
    path.R = path.R + 1
    const out = draftChanges(a, b)
    expect(out).toHaveLength(1)
    expect(out[0]!.label).toMatch(/רדיוס/)
    expect(out[0]!.from).not.toBe(out[0]!.to)
    ;(b.realistic as Record<string, unknown>).season = 'winter'
    expect(draftChanges(a, b).map((c) => c.label)).toContain('הסביבה והחומרים')
  })
})
