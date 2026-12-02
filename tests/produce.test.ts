/** The automatic production's plan (DECISIONS.md 153): only what is missing for this version is made. */
import { describe, expect, it } from 'vitest'
import { missing, PRESETS, RENDER_PRESETS, STEPS } from '../src/auto/plan'
import type { LibraryItem } from '../src/data/library'

const still = (version: string, stage: string, preset: string): LibraryItem =>
  ({
    id: `${version}-${stage}-${preset}`,
    project_id: 'p',
    version_id: version,
    kind: 'still',
    stage,
    view: { level: stage === 'bare' ? 'bare' : 'realistic', camera: { preset, position: [0, 0, 0], target: [0, 0, 0] } },
    image_path: 'x.jpg',
    created_at: '2026-12-01',
  }) as unknown as LibraryItem

describe('the production plan', () => {
  it('on an empty project: every view at both levels, two renders, a clip and a print', () => {
    const m = missing([], 'v1', PRESETS)
    expect(m.stills).toHaveLength(8)
    expect(m.renders).toEqual(RENDER_PRESETS)
    expect(m.clip).toBe(true)
    expect(m.print).toBe(true)
  })

  it('skips what this version already has, and redoes what an older version had', () => {
    const items = [still('v1', 'bare', 'aerial'), still('v1', 'render', 'aerial'), still('v0', 'realistic', 'aerial'), { kind: 'clip', version_id: 'v1' } as LibraryItem]
    const m = missing(items, 'v1', PRESETS)
    expect(m.stills).toHaveLength(7)
    expect(m.stills).not.toContainEqual({ preset: 'aerial', level: 'bare' })
    expect(m.stills).toContainEqual({ preset: 'aerial', level: 'realistic' })
    expect(m.renders).toEqual(['eye_level_oblique'])
    expect(m.clip).toBe(false)
    expect(m.print).toBe(true)
  })

  it('leaves out a viewpoint the model does not have', () => {
    const m = missing([], 'v1', ['eye_level_oblique', 'aerial'])
    expect(m.stills).toHaveLength(4)
    expect(m.stills.every((s) => s.preset === 'eye_level_oblique' || s.preset === 'aerial')).toBe(true)
  })

  it('names every step in Hebrew, with one sentence on what it makes', () => {
    expect(STEPS.map((s) => s.id)).toEqual(['version', 'reading', 'post', 'stills', 'renders', 'clip', 'print', 'article'])
    expect(STEPS.every((s) => s.label && s.what.endsWith('.'))).toBe(true)
  })
})
