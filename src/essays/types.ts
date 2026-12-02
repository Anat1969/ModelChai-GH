/** An essay of the exhibition (DECISIONS.md 158). Plain data: the screens render it, the tests read it. */
export interface EssaySection {
  heading: string
  paras: string[]
  /** Short labelled lines under the paragraphs, e.g. a trait and what it does in space. */
  points?: { head: string; text: string }[]
  /** Images that belong to this section. */
  figures?: ('line' | 'bare' | 'realistic')[]
  /** The example building's measured numbers go here. */
  metrics?: boolean
}

export interface Essay {
  id: string
  kind: 'concept' | 'method'
  title: string
  /** The Latin name, for a concept. */
  latin?: string
  subtitle: string
  status: 'draft' | 'approved'
  lead: string
  maxim: string | null
  sections: EssaySection[]
  question: string
  /** The example recipe whose building and numbers the essay shows, if the engine builds it. */
  example: string | null
  /** Where each fact in the essay comes from, for the reader and for the tests. */
  sources: string[]
}
