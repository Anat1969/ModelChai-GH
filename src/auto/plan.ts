/**
 * The automatic production's plan (DECISIONS.md 153): its steps, and what is still missing for a version.
 * Pure: no React, no three.js, no network.
 */
import type { LibraryItem } from '../data/library'
import type { CameraPreset, Level } from '../ui/store'

export type StepId = 'version' | 'reading' | 'post' | 'stills' | 'renders' | 'clip' | 'print' | 'article'
export type StepStatus = 'waiting' | 'running' | 'done' | 'skipped' | 'failed'

export interface Step {
  id: StepId
  label: string
  /** One sentence: what this step makes. */
  what: string
  status: StepStatus
  /** What came out, or why it failed. */
  detail?: string
}

export const STEPS: Omit<Step, 'status'>[] = [
  { id: 'version', label: 'גרסה', what: 'שומרת את המודל שעל המסך כגרסה, שכל התוצרים נתלים עליה.' },
  { id: 'reading', label: 'פרשנות', what: 'Claude קורא את המושג: לוגיקה, מרחב, פוזיטיב ונגטיב, ומשפט מסכם.' },
  { id: 'post', label: 'פוסט', what: 'Claude כותב פוסט קצר שקורא את המושג כמבנה במקום.' },
  { id: 'stills', label: 'מבטים', what: 'ארבע נקודות מבט, כל אחת בערום ובריאליסטי, 3600 על 2400.' },
  { id: 'renders', label: 'הדמיות', what: 'הדמיה מגובה העיניים וממבט על.' },
  { id: 'clip', label: 'סרטון', what: 'סרטון של ארבע שניות, וקישור שיתוף שהופך לקוד QR בפלייר.' },
  { id: 'print', label: 'הדפסה', what: 'קובץ 3MF אטום ב-15 ס"מ, עם דופן של 2 מ"מ לפחות.' },
  { id: 'article', label: 'מסמכים', what: 'המאמר, הפלייר והמסמך מורכבים מהחומרים, ומה שעוד חסר מסומן.' },
]

export const PRESETS: CameraPreset[] = ['eye_level_oblique', 'aerial', 'inside', 'courtyard']
export const RENDER_PRESETS: CameraPreset[] = ['eye_level_oblique', 'aerial']
export const LEVELS: Level[] = ['bare', 'realistic']
export const PRESET_LABEL: Record<CameraPreset, string> = { eye_level_oblique: 'גובה עיניים', aerial: 'מבט על', inside: 'בפנים', courtyard: 'מהחצר' }

/** A still of this version already on this step, from this camera preset. */
export function hasStill(items: LibraryItem[], versionId: string, stage: string, preset: CameraPreset): boolean {
  return items.some((i) => i.kind === 'still' && i.version_id === versionId && i.stage === stage && i.view?.camera.preset === preset)
}

/** Which stills, renders, clip and print are still missing for this version. */
export function missing(items: LibraryItem[], versionId: string, available: CameraPreset[]) {
  return {
    stills: available.flatMap((p) => LEVELS.filter((l) => !hasStill(items, versionId, l, p)).map((l) => ({ preset: p, level: l }))),
    renders: RENDER_PRESETS.filter((p) => available.includes(p) && !hasStill(items, versionId, 'render', p)),
    clip: !items.some((i) => i.kind === 'clip' && i.version_id === versionId),
    print: !items.some((i) => i.kind === 'print' && i.version_id === versionId),
  }
}
