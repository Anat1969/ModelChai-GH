/**
 * The automatic production's card (DECISIONS.md 157): one line per step, with its state and what came out.
 * It runs by itself after a concept is built in a project; "הפקה אוטומטית" runs it again and fills only what is
 * missing. The card can be closed; the work goes on.
 */
import { useState } from 'react'
import { produce, useProduce, type StepStatus } from '../../auto/produce'
import { navigate } from '../router'

const STATUS: Record<StepStatus, string> = { waiting: 'ממתין', running: 'עובד', done: 'מוכן', skipped: 'קיים', failed: 'לא הושלם' }

export function ProducePanel() {
  const { running, steps, now, finished, projectId } = useProduce()
  const [open, setOpen] = useState(true)
  const started = running || !!finished

  return (
    <section className="produce" data-testid="produce" data-running={running} aria-labelledby="produce-title">
      <div className="produce-head">
        <h2 id="produce-title">הפקה אוטומטית</h2>
        <p className="hint">
          {running
            ? `עובדת: ${now ?? 'מתחילה'}. אפשר לסגור את הכרטיס, והעבודה ממשיכה.`
            : finished
              ? finished
              : 'מכל מודל: פרשנות, פוסט, שמונה מבטים, שתי הדמיות, סרטון וקובץ הדפסה, ומהם המאמר, הפלייר והמסמך. מה שכבר קיים לא נעשה שוב.'}
        </p>
        <div className="toolbar compact">
          <button type="button" className="primary" onClick={() => void produce()} disabled={running} data-testid="produce-run">
            {running ? 'מפיקה' : finished ? 'הפקה שוב: להשלים את מה שחסר' : 'הפקה אוטומטית'}
          </button>
          {started && (
            <button type="button" className="quiet" onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? 'הסתרת הפירוט' : 'פירוט'}
            </button>
          )}
          {finished && projectId && (
            <button type="button" onClick={() => navigate('collection', { p: projectId })} data-testid="produce-collection">
              לתוצרים
            </button>
          )}
          {finished && projectId && (
            <button type="button" onClick={() => navigate('article', { p: projectId })}>
              למאמר
            </button>
          )}
        </div>
      </div>
      {started && open && (
        <ol className="produce-steps">
          {steps.map((s) => (
            <li key={s.id} data-step={s.id} data-status={s.status}>
              <span className="produce-status">{STATUS[s.status]}</span>
              <strong>{s.label}</strong>
              <span className="hint">{s.detail ?? s.what}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
