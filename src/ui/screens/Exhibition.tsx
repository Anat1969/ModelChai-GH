/**
 * The exhibition (DECISIONS.md 158): every essay in one place, open to anyone with no account. The method first,
 * then the atlas's concepts by family, then the project articles that were published.
 */
import { useEffect, useState } from 'react'
import { listPublications, type Publication } from '../../data/publications'
import { ESSAYS, FAMILIES, METHOD_ESSAY, type Essay } from '../../essays'
import { MODELS } from '../../learn/atlas'
import { navigate } from '../router'
import { TopNav } from '../TopNav'
import { Line } from './Essay'

function Card({ e }: { e: Essay }) {
  return (
    <a
      className="ex-card"
      href={`#/essay?id=${e.id}`}
      onClick={(ev) => (ev.preventDefault(), navigate('essay', { id: e.id }))}
      data-testid="ex-card"
      data-id={e.id}
      data-status={e.status}
    >
      <Line id={e.id} className="ex-line" />
      <span className="ex-title">{e.title}</span>
      {e.latin && (
        <span className="ex-latin" lang="en">
          {e.latin}
        </span>
      )}
      <span className="ex-sub">{e.status === 'draft' ? 'טיוטה, ממתינה לאישור' : 'אושר'}</span>
    </a>
  )
}

export function Exhibition() {
  const concepts = ESSAYS.filter((e) => e.kind === 'concept')
  const drafts = ESSAYS.filter((e) => e.status === 'draft').length
  // The project articles that were published (DECISIONS.md 159). Read with no account; if the server cannot be
  // reached, the rest of the exhibition stands as it is.
  const [published, setPublished] = useState<Pick<Publication, 'id' | 'title' | 'article' | 'published_at'>[] | null>(null)
  useEffect(() => {
    listPublications().then(setPublished, () => setPublished([]))
  }, [])
  return (
    <div className="wrap">
      <TopNav crumbs={[{ label: 'התערוכה' }]} />
      <header className="screen">
        <span className="eyebrow">מתמטיקה הפוכה</span>
        <h1>התערוכה</h1>
        <p className="lead">
          מאמר על השיטה, ומאמר על כל אחד מ-{concepts.length} המושגים באטלס: מה הוא במתמטיקה, מה הוא עושה במרחב, מבנה אחד שנבנה ממנו, והמספרים
          שהמנוע מודד עליו. הכול פתוח לקריאה בלי חשבון.
        </p>
        {drafts > 0 && <p className="hint">{drafts} מאמרים הם טיוטה של Claude שממתינה לאישור. מה שאושר מסומן "אושר".</p>}
      </header>

      <section className="ex-method" aria-labelledby="ex-method-title">
        <h2 id="ex-method-title">השיטה</h2>
        <a className="ex-method-card" href="#/essay?id=method" onClick={(ev) => (ev.preventDefault(), navigate('essay', { id: 'method' }))} data-testid="ex-card" data-id="method">
          <span className="ex-title">{METHOD_ESSAY.title}</span>
          <span className="ex-sub">{METHOD_ESSAY.subtitle}</span>
          <span className="ex-lead">{METHOD_ESSAY.lead}</span>
        </a>
      </section>

      <section className="ex-family" aria-labelledby="ex-published-title" data-testid="ex-published">
        <h2 id="ex-published-title">מאמרים מפרויקטים</h2>
        {published === null ? (
          <p className="hint">טוען</p>
        ) : published.length === 0 ? (
          <p className="hint">עוד לא פורסם מאמר מפרויקט. במסך המאמר של פרויקט, "פרסום לתערוכה" מוסיף אותו לכאן.</p>
        ) : (
          <div className="ex-grid">
            {published.map((p) => (
              <a key={p.id} className="ex-card" href={`#/read?id=${p.id}`} onClick={(ev) => (ev.preventDefault(), navigate('read', { id: p.id }))} data-testid="ex-pub">
                {p.article.cover && <img className="snapshot ex-line" src={p.article.cover.src} alt="" loading="lazy" />}
                <span className="ex-title">{p.title}</span>
                <span className="ex-sub">פורסם {new Date(p.published_at).toLocaleDateString('he-IL')}</span>
              </a>
            ))}
          </div>
        )}
      </section>

      {FAMILIES.map((f) => (
        <section key={f} className="ex-family" aria-label={f}>
          <h2>{f}</h2>
          <div className="ex-grid">
            {MODELS.filter((m) => m.family === f).map((m) => (
              <Card key={m.id} e={concepts.find((e) => e.id === m.id)!} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
