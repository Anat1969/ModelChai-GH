/**
 * Published project articles (DECISIONS.md 159). Publishing freezes the project's exhibition article as the reader
 * sees it, without its gaps, copies its pictures to a public bucket, and keeps it at a fixed link that opens with no
 * account. Publishing again updates the same link; removing it deletes the copy and the pictures.
 */
import type { LoadedImage } from '../dossier/images'
import type { Article } from '../journey/article'
import { fail, userId } from './library'
import { supabase } from './supabase'

export const PUBLIC_BUCKET = 'mathcreator-public'

export interface PubFigure {
  src: string
  caption: string
}

export interface PubSection {
  num: string
  heading: string
  paras: string[]
  quote?: string
  figures: PubFigure[]
  facts: { label: string; value: string }[]
}

/** The article as frozen for readers: text and public pictures, nothing private. */
export interface PubArticle {
  title: string
  subtitle: string | null
  byline: string | null
  lead: string | null
  cover: PubFigure | null
  sections: PubSection[]
  colophon: string[]
}

export interface Publication {
  id: string
  project_id: string
  title: string
  article: PubArticle
  published_at: string
  updated_at: string
}

/** The fixed address of a publication. */
export const publicationUrl = (id: string) => `${typeof location !== 'undefined' ? location.origin : 'https://math-creator.vercel.app'}/#/read?id=${id}`

/** A readable, stable id: the title's Latin letters and digits if any, then a short random tail. */
export function publicationId(title: string, random = () => Math.random().toString(36).slice(2, 8)): string {
  const base = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `${base ? `${base}-` : 'article-'}${random()}`.replace(/-+/g, '-')
}

/** The frozen article: only what a reader sees. Gaps and edit history stay in the project. */
export function freeze(a: Article, picture: (id: string) => string | null): PubArticle {
  const fig = (f: { id: string; caption: string }): PubFigure | null => {
    const src = picture(f.id)
    return src ? { src, caption: f.caption } : null
  }
  return {
    title: a.title,
    subtitle: a.subtitle,
    byline: a.byline,
    lead: a.lead,
    cover: a.cover ? fig(a.cover) : null,
    sections: a.sections
      .filter((s) => s.paras.length || s.figures.length || s.facts.length)
      .map((s) => ({
        num: s.num,
        heading: s.heading,
        paras: s.paras,
        ...(s.quote ? { quote: s.quote } : {}),
        figures: s.figures.map(fig).filter((f): f is PubFigure => !!f),
        facts: s.facts,
      })),
    colophon: a.colophon,
  }
}

const blobOf = async (dataUrl: string) => (await fetch(dataUrl)).blob()

export async function publicationOf(projectId: string): Promise<Publication | null> {
  const res = await supabase.from('mathcreator_publications').select('*').eq('project_id', projectId).limit(1)
  if (res.error) fail(res.error, 'טעינת הפרסום')
  return ((res.data as Publication[] | null) ?? [])[0] ?? null
}

/** Publishes or updates a project's article. Returns its fixed link. */
export async function publishArticle(projectId: string, a: Article, loaded: Map<string, LoadedImage>): Promise<{ id: string; url: string }> {
  const uid = await userId()
  const existing = await publicationOf(projectId)
  const id = existing?.id ?? publicationId(a.title)
  // The pictures first, so the row never points to a file that is not there.
  const ids = [a.cover?.id, ...a.sections.flatMap((s) => s.figures.map((f) => f.id))].filter((x): x is string => !!x)
  const urls = new Map<string, string>()
  for (const imgId of [...new Set(ids)]) {
    const img = loaded.get(imgId)
    if (!img) continue
    const path = `${uid}/${id}/${imgId}.jpg`
    const up = await supabase.storage.from(PUBLIC_BUCKET).upload(path, await blobOf(img.dataUrl), { contentType: 'image/jpeg', upsert: true })
    if (up.error) fail(up.error, 'העלאת תמונה לתערוכה')
    urls.set(imgId, supabase.storage.from(PUBLIC_BUCKET).getPublicUrl(path).data.publicUrl)
  }
  const article = freeze(a, (imgId) => urls.get(imgId) ?? null)
  const row = { id, project_id: projectId, title: a.title.slice(0, 200), article, updated_at: new Date().toISOString() }
  const res = existing ? await supabase.from('mathcreator_publications').update(row).eq('id', id) : await supabase.from('mathcreator_publications').insert(row)
  if (res.error) fail(res.error, 'הפרסום')
  return { id, url: publicationUrl(id) }
}

/** Takes a project's article out of the exhibition, with its pictures. */
export async function unpublish(projectId: string): Promise<void> {
  const p = await publicationOf(projectId)
  if (!p) return
  // The pictures are the ones the frozen article points to: their paths follow the bucket's name in the link.
  const marker = `/${PUBLIC_BUCKET}/`
  const srcs = [p.article.cover?.src, ...p.article.sections.flatMap((s) => s.figures.map((f) => f.src))].filter((x): x is string => !!x)
  const paths = [...new Set(srcs.map((s) => decodeURIComponent(s.slice(s.indexOf(marker) + marker.length).split('?')[0]!)))]
  if (paths.length) {
    const rm = await supabase.storage.from(PUBLIC_BUCKET).remove(paths)
    if (rm.error) fail(rm.error, 'מחיקת התמונות מהתערוכה')
  }
  const res = await supabase.from('mathcreator_publications').delete().eq('id', p.id)
  if (res.error) fail(res.error, 'ההסרה מהתערוכה')
}

/** For readers, with no account. */
export async function loadPublication(id: string): Promise<Publication | null> {
  const res = await supabase.from('mathcreator_publications').select('*').eq('id', id).limit(1)
  if (res.error) fail(res.error, 'טעינת המאמר')
  return ((res.data as Publication[] | null) ?? [])[0] ?? null
}

export async function listPublications(): Promise<Pick<Publication, 'id' | 'title' | 'article' | 'published_at'>[]> {
  const res = await supabase.from('mathcreator_publications').select('id,title,article,published_at').order('published_at', { ascending: false }).limit(60)
  if (res.error) fail(res.error, 'טעינת המאמרים שפורסמו')
  return res.data as Pick<Publication, 'id' | 'title' | 'article' | 'published_at'>[]
}
