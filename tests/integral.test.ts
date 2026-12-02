/** The integral as a printable solid (DECISIONS.md 154): closed, outward, 100 × 40 mm, volume against the exact integral. */
import { describe, expect, it } from 'vitest'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { integralSolid, INTEGRAL_DEFAULTS } from '../src/engine/export/integral'
import { integralFile, INTEGRAL_BED_MM } from '../src/engine/export'
import { bounds, openEdges } from '../src/engine/export/print'
import { closedMeshVolume } from '../src/engine/sweep/closedMesh'
import { parseRecipe, type TilingParams } from '../src/recipe/schema'
import { readFileSync } from 'node:fs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const example = (id: string): any => JSON.parse(readFileSync(new URL(`../docs/examples/${id}.recipe.json`, import.meta.url), 'utf8'))

const riemann = () => example('riemann-accumulation-pavilion')
const paramsOf = (raw: unknown): TilingParams => {
  const p = parseRecipe(raw)
  if (!p.ok || p.recipe.generator.type !== 'tiling') throw new Error('not a tiling')
  return p.recipe.generator.params
}

describe('integral solid', () => {
  for (const profile of ['arch', 'parabola', 'ramp'] as const) {
    it(`${profile}: closed, outward, and its volume is the exact integral within 0.5%`, () => {
      const raw = riemann()
      raw.generator.params.profile = profile
      raw.generator.params.base_height = 3
      const { mesh, facts } = integralSolid(paramsOf(raw))
      expect(openEdges(mesh)).toBe(0)
      const v = closedMeshVolume(mesh)
      expect(v).toBeGreaterThan(0)
      expect(Math.abs(v - facts.volumeMm3) / facts.volumeMm3).toBeLessThan(0.005)
    })
  }

  it('is 100 × 40 mm, stands on the bed, and keeps the curve in proportion', () => {
    const { mesh, facts } = integralSolid(paramsOf(riemann()))
    const b = bounds(mesh.positions)
    expect(b.max[0] - b.min[0]).toBeCloseTo(100, 9)
    expect(b.max[2] - b.min[2]).toBeCloseTo(40, 9)
    expect(b.min[1]).toBe(0)
    // The pavilion: length 60, peak 30, arch. 100/60 mm per meter: the roof peaks at 4 + 50 mm, the ends at the slab.
    expect(facts.heightMaxMm).toBeCloseTo(54, 6)
    expect(facts.heightMinMm).toBeCloseTo(INTEGRAL_DEFAULTS.floorMm, 9)
    expect(facts.integralM2).toBeCloseTo((60 * 30 * 2) / Math.PI, 9)
  })

  it('writes integral_model.stl that a loader reads with the same triangles, in mm, Z up', () => {
    const f = integralFile(riemann())
    if ('error' in f) throw new Error(f.error)
    expect(f.filename).toBe('integral_model.stl')
    expect(f.bytes.length).toBe(84 + 50 * f.facts.triangles)
    const g = new STLLoader().parse(f.bytes.slice().buffer)
    expect(g.getAttribute('position').count).toBe(f.facts.triangles * 3)
    g.computeBoundingBox()
    const bb = g.boundingBox!
    expect(bb.max.z - bb.min.z).toBeCloseTo(54, 3)
    expect(bb.max.x - bb.min.x).toBeCloseTo(100, 3)
    expect(bb.max.y - bb.min.y).toBeCloseTo(40, 3)
  })

  it('refuses a pattern without a curve, and a roof taller than the printer, with a way out', () => {
    const ulam = example('ulam-prime-grove')
    const a = integralFile(ulam)
    expect('error' in a && a.error).toMatch(/סכום רימן/)
    const raw = riemann()
    raw.generator.params.length = 10
    raw.generator.params.peak = 40
    const b = integralFile(raw)
    expect('error' in b && b.error).toMatch(new RegExp(`${INTEGRAL_BED_MM}`))
  })
})
