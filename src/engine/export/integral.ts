/**
 * The integral as a printable solid (DECISIONS.md 154): the limit of the Riemann walls. Where the walls stand
 * apart, here the space under f(x) is one body: a flat floor, a roof at f(x), two side walls, a front and a back.
 * f is the recipe's own curve (`base + (peak − base)·g(x/L)`, RECIPE_SCHEMA.md), so the print is the model on
 * screen. x and height share one scale, so the area under the roof is the integral at that scale. The solid stands
 * on a floor slab, so the ends of an arch, where f = 0, still close. Pure: millimeters, Y up as in the engine.
 */
import type { TilingParams } from '../../recipe/schema'
import { PROFILE_INTEGRAL, profileShape } from '../tiling/patterns'
import type { SolidMesh } from '../types'

export interface IntegralOptions {
  /** Width along x, mm. */
  widthMm: number
  /** Depth front to back, mm. */
  depthMm: number
  /** The floor slab under the space, mm. */
  floorMm: number
  /** Points along x on the roof. */
  samples: number
}

/** The exhibition piece: 100 × 40 mm, as in generate_integral.py and cards/integral.md (MozeonTlatMemad-GH). */
export const INTEGRAL_DEFAULTS: IntegralOptions = {
  widthMm: 100,
  depthMm: 40,
  floorMm: 4,
  samples: 241,
}

export interface IntegralFacts {
  /** ∫₀ᴸ f(x) dx in the recipe's meters, exact. */
  integralM2: number
  /** The same area at print scale, mm². */
  areaMm2: number
  /** Exact volume of the printed solid, slab included, mm³. */
  volumeMm3: number
  /** mm per meter: the scale of x and of height. */
  mmPerM: number
  heightMinMm: number
  heightMaxMm: number
  triangles: number
}

export function integralSolid(p: TilingParams, opts: IntegralOptions = INTEGRAL_DEFAULTS): { mesh: SolidMesh; facts: IntegralFacts } {
  if (p.pattern !== 'riemann_walls') throw new Error('האינטגרל נבנה מהעקומה של סכום רימן, ובדפוס הזה אין עקומה')
  const L = p.length!,
    base = p.base_height ?? 0,
    peak = p.peak!,
    profile = p.profile!
  const { widthMm: W, depthMm: D, floorMm: F, samples: N } = opts
  const s = W / L
  const f = (x: number) => base + (peak - base) * profileShape(profile, x / L)

  // Four vertices per sample: floor front, floor back, roof front, roof back.
  const positions = new Float64Array(N * 4 * 3)
  let hMin = Infinity,
    hMax = -Infinity
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * L
    const X = x * s - W / 2
    const h = F + s * f(x)
    hMin = Math.min(hMin, h)
    hMax = Math.max(hMax, h)
    const put = (k: number, y: number, z: number) => positions.set([X, y, z], (4 * i + k) * 3)
    put(0, 0, -D / 2)
    put(1, 0, D / 2)
    put(2, h, -D / 2)
    put(3, h, D / 2)
  }
  const fF = (i: number) => 4 * i,
    fB = (i: number) => 4 * i + 1,
    rF = (i: number) => 4 * i + 2,
    rB = (i: number) => 4 * i + 3

  // Each quad is wound counterclockwise seen from outside (right hand, Y up), checked by the signed volume.
  const idx: number[] = []
  const quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d)
  for (let i = 0; i < N - 1; i++) {
    const j = i + 1
    quad(fF(i), rF(i), rF(j), fF(j)) // front, −z
    quad(fB(i), fB(j), rB(j), rB(i)) // back, +z
    quad(rF(i), rB(i), rB(j), rF(j)) // roof, up
    quad(fF(i), fF(j), fB(j), fB(i)) // floor, down
  }
  quad(fF(0), fB(0), rB(0), rF(0)) // left wall, −x
  const n = N - 1
  quad(fF(n), rF(n), rB(n), fB(n)) // right wall, +x

  const integralM2 = base * L + (peak - base) * L * PROFILE_INTEGRAL[profile]!
  const areaMm2 = integralM2 * s * s
  return {
    mesh: { positions, indices: new Uint32Array(idx) },
    facts: {
      integralM2,
      areaMm2,
      volumeMm3: (areaMm2 + F * W) * D,
      mmPerM: s,
      heightMinMm: hMin,
      heightMaxMm: hMax,
      triangles: idx.length / 3,
    },
  }
}
