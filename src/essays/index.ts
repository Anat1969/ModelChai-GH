/**
 * The exhibition's essays (DECISIONS.md 158): one for every concept in the atlas, and one on the method.
 * A concept essay is composed from what the app holds: the atlas entry (what it is, its DNA, how it moves people,
 * what it serves, where it falls short), the traits it carries, the example building's narrative, and the numbers
 * the engine measures on that building. Claude wrote only the opening and the closing question (leads.ts).
 */
import { FIT_WORD, MODELS, type Model } from '../learn/atlas'
import { architectureOf } from '../learn/bridge'
import { TRAITS, usesFor } from '../learn/traits'
import { LEADS } from './leads'
import { METHOD } from './method'
import type { Essay, EssaySection } from './types'

export type { Essay, EssaySection } from './types'

/** The families in the atlas's order, for the exhibition's sections. */
export const FAMILIES = [...new Set(MODELS.map((m) => m.family))]

const sentence = (s: string) => (/[.!?:]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`)

export function conceptEssay(m: Model): Essay {
  const lead = LEADS[m.id]
  const a = architectureOf(m.fit.example)
  const uses = usesFor(m.traits, 3)
  const sections: EssaySection[] = [
    {
      heading: 'המושג',
      paras: [m.plain, m.dna.map(sentence).join(' ')],
      figures: ['line'],
    },
    {
      heading: 'מה הוא עושה במרחב',
      paras: [m.flow],
      points: m.traits.map((t) => ({ head: TRAITS[t].label, text: `${TRAITS[t].math} ${TRAITS[t].space}` })),
    },
  ]
  if (a) {
    sections.push({
      heading: `מבנה אחד: ${a.name_he}`,
      paras: [
        [a.use && `${a.use}`, a.context && `ב${a.context}`].filter(Boolean).join(', ') + '.',
        ...(a.insight ? [a.insight] : []),
      ],
      figures: ['bare', 'realistic'],
      metrics: true,
    })
  } else {
    sections.push({
      heading: 'למה אין כאן מבנה',
      paras: [m.fit.note],
    })
  }
  sections.push({
    heading: 'מה הוא משרת, ומה לא',
    paras: [m.program],
    points: [
      ...uses.map((u) => ({ head: u.use.label, text: u.reasons.map((r) => sentence(r.why)).join(' ') })),
      ...m.limits.map((l) => ({ head: 'מגבלה', text: l })),
    ],
  })
  if (a) sections.push({ heading: 'מה המנוע בונה היום', paras: [`${FIT_WORD[m.fit.level]}. ${m.fit.note}`] })

  return {
    id: m.id,
    kind: 'concept',
    title: m.name_he,
    latin: m.name,
    subtitle: `${m.family} · ${FIT_WORD[m.fit.level]}`,
    status: lead?.status ?? 'draft',
    lead: lead?.lead ?? m.plain,
    maxim: a?.maxim ?? null,
    sections,
    question: lead?.question ?? '',
    example: a ? a.example : null,
    sources: ['אטלס המושגים של האפליקציה', ...(a ? [`המתכון לדוגמה "${a.name_he}", והמדדים שהמנוע מודד עליו`] : []), 'הפתיחה והשאלה: טיוטה של Claude'],
  }
}

export const METHOD_ESSAY: Essay = {
  id: METHOD.id,
  kind: 'method',
  title: METHOD.title,
  subtitle: METHOD.subtitle,
  status: METHOD.status,
  lead: METHOD.lead,
  maxim: METHOD.maxim,
  sections: METHOD.sections,
  question: METHOD.question,
  example: null,
  sources: ['docs/DNA.md, docs/PRODUCT.md, docs/GENERATORS.md ויומן ההחלטות של האפליקציה', 'הניסוח: טיוטה של Claude'],
}

export const ESSAYS: Essay[] = [METHOD_ESSAY, ...MODELS.map(conceptEssay)]

export const essayById = (id: string | null): Essay | null => ESSAYS.find((e) => e.id === id) ?? null

/** Plain word count of an essay's prose, for the tests and the reader. */
export function wordCount(e: Essay): number {
  const text = [e.lead, ...e.sections.flatMap((s) => [...s.paras, ...(s.points ?? []).map((p) => p.text)]), e.question].join(' ')
  return text.split(/\s+/).filter(Boolean).length
}
