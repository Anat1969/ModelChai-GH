import { describe, expect, it } from 'vitest'
import { freeze, publicationId } from '../src/data/publications'
import type { Article } from '../src/journey/article'

describe('publications (DECISIONS.md 159)', () => {
  it('makes a readable, valid id from the title', () => {
    expect(publicationId('Sea Gate', () => 'abc123')).toBe('sea-gate-abc123')
    expect(publicationId('שער הים', () => 'abc123')).toBe('article-abc123')
    expect(publicationId('שער Gate 2!', () => 'x1')).toMatch(/^[a-z0-9-]+$/)
  })

  it('freezes only what a reader sees: no empty sections, no missing pictures', () => {
    const a = {
      title: 'שער הים',
      subtitle: null,
      byline: 'ענת',
      lead: 'פתיח.',
      cover: { id: 'c', caption: 'שער' },
      sections: [
        { num: '1', heading: 'המושג', paras: ['טקסט.'], figures: [{ id: 'f1', caption: 'א' }, { id: 'gone', caption: 'ב' }], facts: [] },
        { num: '2', heading: 'ריק', paras: [], figures: [], facts: [] },
      ],
      colophon: ['קולופון'],
      gaps: ['חסר: משהו'],
    } as unknown as Article
    const out = freeze(a, (id) => (id === 'gone' ? null : `https://x/${id}.jpg`))
    expect(out.cover?.src).toBe('https://x/c.jpg')
    expect(out.sections).toHaveLength(1)
    expect(out.sections[0]!.figures).toEqual([{ src: 'https://x/f1.jpg', caption: 'א' }])
    expect(JSON.stringify(out)).not.toContain('חסר')
  })
})
