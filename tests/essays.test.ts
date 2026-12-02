/** The exhibition's essays (DECISIONS.md 158): one per atlas concept and one on the method, built from the app's own facts. */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ESSAYS, essayById, METHOD_ESSAY, wordCount } from '../src/essays'
import { LEADS } from '../src/essays/leads'
import { MODELS } from '../src/learn/atlas'
import { architectureOf } from '../src/learn/bridge'
import { build } from '../src/engine/build'
import { EXAMPLES } from '../src/data/examples'

const root = fileURLToPath(new URL('..', import.meta.url))

describe('the exhibition essays', () => {
  it('has the method and one essay for every concept in the atlas', () => {
    expect(ESSAYS[0]).toBe(METHOD_ESSAY)
    expect(ESSAYS.filter((e) => e.kind === 'concept').map((e) => e.id).sort()).toEqual(MODELS.map((m) => m.id).sort())
  })

  it('gives every concept an opening and a closing question written for it', () => {
    for (const m of MODELS) {
      const l = LEADS[m.id]
      expect(l, m.id).toBeTruthy()
      expect(l!.lead.length, m.id).toBeGreaterThan(120)
      expect(l!.question.endsWith('?'), m.id).toBe(true)
    }
  })

  it('composes each concept essay from the atlas: what it is, its DNA, space, uses and limits', () => {
    for (const m of MODELS) {
      const e = essayById(m.id)!
      const text = e.sections.flatMap((s) => [...s.paras, ...(s.points ?? []).map((p) => `${p.head} ${p.text}`)]).join(' ')
      expect(text, m.id).toContain(m.plain)
      expect(text, m.id).toContain(m.flow)
      expect(text, m.id).toContain(m.program)
      for (const l of m.limits) expect(text, m.id).toContain(l)
      expect(wordCount(e), m.id).toBeGreaterThan(170)
    }
  })

  it('shows a building only when the engine builds one, and says why otherwise', () => {
    for (const m of MODELS) {
      const e = essayById(m.id)!
      const a = architectureOf(m.fit.example)
      expect(e.example, m.id).toBe(a ? a.example : null)
      if (!a) expect(e.sections.some((s) => s.heading === 'למה אין כאן מבנה' && s.paras.includes(m.fit.note)), m.id).toBe(true)
    }
  })

  it('has a picture of the building, bare and realistic, for every concept with an example', () => {
    for (const e of ESSAYS.filter((x) => x.example)) {
      expect(existsSync(`${root}public/essays/${e.id}-bare.jpg`), e.id).toBe(true)
      expect(existsSync(`${root}public/essays/${e.id}-realistic.jpg`), e.id).toBe(true)
    }
  })

  it('takes its numbers from the engine: every example builds', { timeout: 120000 }, () => {
    for (const e of ESSAYS.filter((x) => x.example)) {
      const ex = EXAMPLES.find((x) => x.id === e.example)!
      const r = build(ex.recipe)
      expect(r.ok, e.id).toBe(true)
    }
  })

  it('marks every essay a draft until Anat approves it', () => {
    expect(ESSAYS.every((e) => e.status === 'draft' || e.status === 'approved')).toBe(true)
    expect(ESSAYS.every((e) => e.sources.some((s) => /Claude/.test(s)))).toBe(true)
  })

  it('tells the method in some eight hundred words, ending on a question', () => {
    expect(wordCount(METHOD_ESSAY)).toBeGreaterThan(750)
    expect(METHOD_ESSAY.question.endsWith('?')).toBe(true)
    expect(METHOD_ESSAY.sections.map((s) => s.heading)).toContain('ההדפסה היא הבדיקה האמיתית')
  })
})

it('reports the essays\' lengths', () => {
  const w = ESSAYS.map((e) => [e.id, wordCount(e)] as const).sort((a, b) => a[1] - b[1])
  console.info(`[essays] ${w.length} essays, ${w[0]![1]}–${w.at(-1)![1]} words; method ${wordCount(METHOD_ESSAY)}`)
})
