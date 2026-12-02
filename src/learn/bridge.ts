/**
 * The bridge to "מושג מתמטי" (musag-matemati-gh.vercel.app), DECISIONS.md 143. Each app publishes a bridge.json
 * built from its own source of truth, and reads the other's. Nothing is copied: the atlas stays here, the
 * sourced knowledge (rule, precedent, city, haiku) stays there. Pure: no React, no DOM, so vite.config can build it.
 */
import { FIT_WORD, MODELS } from './atlas'
import { TRAITS } from './traits'
import { EXAMPLES } from '../data/examples'

export const SITE = 'https://math-creator.vercel.app'
export const MUSAG_SITE = 'https://musag-matemati-gh.vercel.app'

/** What this app publishes: every atlas model, with the traits that carry into space and what the engine builds. */
export function buildBridge() {
  return {
    app: 'math-creator',
    version: 1,
    url: SITE,
    exhibition: `${SITE}/#/exhibition`,
    method_essay: `${SITE}/#/essay?id=method`,
    models: MODELS.map((m) => ({
      id: m.id,
      name_he: m.name_he,
      name: m.name,
      family: m.family,
      plain: m.plain,
      traits: m.traits.map((t) => ({ id: t, label: TRAITS[t].label, space: TRAITS[t].space })),
      limits: m.limits,
      fit: { level: m.fit.level, word: FIT_WORD[m.fit.level], note: m.fit.note },
      url: `${SITE}/#/learn?m=${encodeURIComponent(m.id)}`,
      // The concept's essay in the exhibition, open with no account (DECISIONS.md 158).
      essay_url: `${SITE}/#/essay?id=${encodeURIComponent(m.id)}`,
      architecture: architectureOf(m.fit.example),
    })),
  }
}

/**
 * The architectural model of an atlas model: its ready example recipe, so a reader builds the same building with
 * the same numbers (DECISIONS.md 152). Only the shape and the bare level: the realistic level stays here.
 */
export function architectureOf(exampleId: string | undefined) {
  const ex = EXAMPLES.find((e) => e.id === exampleId)
  if (!ex) return null
  const r = ex.recipe as Record<string, any>
  return {
    example: ex.id,
    name_he: r.narrative.name_he as string,
    use: (r.concept.use ?? null) as string | null,
    context: (r.concept.context_hint ?? null) as string | null,
    maxim: (r.narrative.maxim ?? null) as string | null,
    insight: (r.narrative.insight ?? null) as string | null,
    generator: r.generator,
    bare: r.bare,
  }
}

interface Named {
  he: string
  latin: string
}
interface Source {
  label: string
  href?: string
}

/** What "מושג מתמטי" publishes: one concept, with knowledge that has a source, and the models it links to. */
export interface MusagConcept {
  slug: string
  name: string
  latin: string
  force: { id: string; name: string; question: string }
  architecturalName: string
  url: string
  image: string
  insight: string
  insightText: string
  rule: { text: string; formula: string; source: Source }
  precedent: { name: Named; by: string; year: string; text: string; source: Source }
  city: { name: Named; text: string }
  quote: { text: string; by: Named; work: string; year: string } | null
  haiku: { lines: string[]; note: string }
  models: { id: string; relation: 'same' | 'near'; why: string }[]
}

/** The concepts that link to a model, the same concept first. */
export function conceptsForModel(concepts: MusagConcept[], modelId: string) {
  return concepts
    .flatMap((c) => c.models.filter((l) => l.id === modelId).map((link) => ({ concept: c, link })))
    .sort((a, b) => (a.link.relation === b.link.relation ? 0 : a.link.relation === 'same' ? -1 : 1))
}

/** The server reads at most this much of the context it is given (concept-partner, `clip(context, 600)`). */
export const CONTEXT_LIMIT = 600

/**
 * The checked knowledge from "מושג מתמטי", as context for Claude's deeper look (DECISIONS.md 144): it builds on
 * precedents that have a source instead of inventing new ones. Most important first, inside the server's limit.
 * Undefined when no concept links to the model.
 */
export function verifiedContext(links: ReturnType<typeof conceptsForModel>): string | undefined {
  if (!links.length) return undefined
  const head = 'Verified by the app "מושג מתמטי", with sources. Cite as given; do not invent other precedents.'
  const parts = links.map(({ concept: c }) => {
    const p = c.precedent
    return `${c.name} (${c.rule.formula}). Precedent: ${p.name.he} (${p.name.latin}), ${p.by}, ${p.year} [${p.source.label}]. City: ${c.city.name.he} (${c.city.name.latin}).`
  })
  let out = head
  for (const part of parts) if ((out + ' ' + part).length <= CONTEXT_LIMIT) out += ' ' + part
  return out
}
