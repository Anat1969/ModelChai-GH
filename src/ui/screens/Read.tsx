/**
 * A published project article (DECISIONS.md 159), open to anyone with no account: the frozen copy the owner
 * published from the article screen, with its pictures from the public bucket.
 */
import { useEffect, useState } from 'react'
import { loadPublication, type Publication } from '../../data/publications'
import { navigate, useParam } from '../router'
import { TopNav } from '../TopNav'

type Load = { status: 'loading' } | { status: 'ready'; p: Publication } | { status: 'missing' } | { status: 'error'; message: string }

export function ReadScreen() {
  const id = useParam('id')
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  useEffect(() => {
    if (!id) return setLoad({ status: 'missing' })
    setLoad({ status: 'loading' })
    loadPublication(id).then(
      (p) => setLoad(p ? { status: 'ready', p } : { status: 'missing' }),
      (e: unknown) => setLoad({ status: 'error', message: e instanceof Error ? e.message : String(e) }),
    )
  }, [id])

  const a = load.status === 'ready' ? load.p.article : null
  return (
    <div className="wrap essay-wrap">
      <TopNav crumbs={[{ label: 'התערוכה', to: 'exhibition' }, { label: a?.title ?? 'מאמר' }]} />
      {load.status === 'loading' && (
        <p className="hint" role="status">
          טוען את המאמר
        </p>
      )}
      {(load.status === 'missing' || load.status === 'error') && (
        <div className="notice error" role="alert">
          <p>{load.status === 'error' ? `המאמר לא נטען: ${load.message}` : 'המאמר לא נמצא. אולי הוא הוסר מהתערוכה.'}</p>
          <button type="button" onClick={() => navigate('exhibition')}>
            לתערוכה
          </button>
        </div>
      )}
      {a && load.status === 'ready' && (
        <article className="essay" data-testid="published">
          <header className="essay-head">
            <span className="eyebrow">מאמר מפרויקט · פורסם {new Date(load.p.updated_at).toLocaleDateString('he-IL', { dateStyle: 'long' })}</span>
            <h1>{a.title}</h1>
            {a.subtitle && <p className="essay-sub">{a.subtitle}</p>}
            {a.byline && <p className="hint">{a.byline}</p>}
            {a.lead && <p className="essay-lead">{a.lead}</p>}
          </header>
          {a.cover && (
            <figure className="essay-photo">
              <img className="snapshot" src={a.cover.src} alt={a.cover.caption} />
              <figcaption>{a.cover.caption}</figcaption>
            </figure>
          )}
          {a.sections.map((s, i) => (
            <section key={i} className="essay-section">
              <h2>
                <span className="num">{s.num}</span> {s.heading}
              </h2>
              {s.paras.map((p, j) => (
                <p key={j}>{p}</p>
              ))}
              {s.quote && <blockquote className="essay-maxim">{s.quote}</blockquote>}
              {s.figures.length > 0 && (
                <div className="essay-photos">
                  {s.figures.map((f, j) => (
                    <figure key={j} className="essay-photo">
                      <img className="snapshot" src={f.src} alt={f.caption} loading="lazy" />
                      <figcaption>{f.caption}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {s.facts.length > 0 && (
                <div className="essay-metrics">
                  <dl>
                    {s.facts.map((f) => (
                      <div key={f.label}>
                        <dt>{f.label}</dt>
                        <dd className="num">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>
          ))}
          {a.colophon.length > 0 && (
            <footer className="essay-foot">
              {a.colophon.map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </footer>
          )}
        </article>
      )}
      <nav className="essay-nav">
        <button type="button" onClick={() => navigate('exhibition')}>
          לתערוכה
        </button>
        <button type="button" className="quiet" onClick={() => window.print()}>
          הדפסה או שמירה כ-PDF
        </button>
      </nav>
    </div>
  )
}
