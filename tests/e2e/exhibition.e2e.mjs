/**
 * The exhibition (DECISIONS.md 158), in Chromium: open to anyone, with no account and no call to the server.
 * The method and 25 concept essays are listed; an essay opens with its line, its building's pictures and the
 * numbers the engine measures now; the atlas links to it; at 400 px nothing scrolls sideways.
 */
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../..', import.meta.url))
const shots = root + 'docs/screenshots/'
mkdirSync(shots, { recursive: true })
const PORT = 4194
const BASE = `http://localhost:${PORT}/`
let failed = 0
const check = (name, ok, detail) => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Every request to the server is recorded. The only one allowed is reading the published articles, with no
  // account; nothing signs in. Here it answers with one published article.
  const server_calls = []
  await page.route('**/*supabase.co/**', (r) => {
    const url = r.request().url()
    server_calls.push(url)
    if (url.includes('/rest/v1/mathcreator_publications'))
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ id: 'sea-gate-abc123', title: 'שער הים', article: { cover: null }, published_at: '2026-12-01T10:00:00Z' }]) })
    return r.abort()
  })
  for (let i = 0; i < 60; i++) {
    try {
      await page.goto(BASE + '#/exhibition')
      break
    } catch {
      await new Promise((r) => setTimeout(r, 500))
    }
  }
  await page.waitForSelector('[data-testid=ex-card]', { timeout: 30000 })
  const cards = await page.$$eval('[data-testid=ex-card]', (els) => els.map((e) => e.dataset.id))
  check('the exhibition lists the method and the 25 concepts', cards.length === 26 && cards[0] === 'method', `${cards.length} cards`)
  check('every concept card draws its line', (await page.$$('.ex-card svg path')).length >= 25)
  await page.waitForSelector('[data-testid=ex-pub]', { timeout: 15000 }).catch(() => null)
  check('the published project articles are listed', (await page.$$('[data-testid=ex-pub]')).length === 1)
  await page.screenshot({ path: shots + 'exhibition.png', fullPage: true })

  await page.click('[data-testid=ex-card][data-id=method]')
  await page.waitForSelector('[data-testid=essay]')
  const method = await page.evaluate(() => ({ h1: document.querySelector('.essay-head h1')?.textContent, sections: document.querySelectorAll('.essay-section').length, draft: !!document.querySelector('[data-testid=essay-draft]') }))
  check('the method essay opens, marked as a draft until approved', method.h1 === 'מתמטיקה הפוכה' && method.sections >= 8 && method.draft, JSON.stringify(method))
  await page.screenshot({ path: shots + 'essay-method.png', fullPage: true })

  await page.click('[data-testid=essay-next]')
  await page.waitForFunction(() => document.querySelector('.essay-head h1')?.textContent.startsWith('טורוס טבורי'))
  await page.waitForSelector('[data-testid=essay-metrics] dl', { timeout: 120000 })
  const concept = await page.evaluate(() => ({
    line: document.querySelectorAll('.essay-line path').length,
    photos: [...document.querySelectorAll('.essay-photo img')].filter((i) => i.naturalWidth > 0).length,
    metrics: [...document.querySelectorAll('[data-testid=essay-metrics] dd')].map((d) => d.textContent),
    question: document.querySelector('.essay-question')?.textContent,
  }))
  check('a concept essay shows its line, two pictures of its building and the measured numbers', concept.line > 0 && concept.photos === 2 && concept.metrics.length >= 6 && concept.question?.endsWith('?'), `${concept.photos} pictures, ${concept.metrics.length} numbers: ${concept.metrics.slice(0, 3).join(', ')}`)
  await page.screenshot({ path: shots + 'essay-concept.png', fullPage: true })

  await page.goto(BASE + '#/essay?id=cycloid')
  await page.waitForFunction(() => document.querySelector('.essay-head h1')?.textContent.startsWith('ציקלואידה'))
  const none = await page.evaluate(() => ({ photos: document.querySelectorAll('.essay-photo').length, why: [...document.querySelectorAll('.essay-section h2')].some((h) => h.textContent === 'למה אין כאן מבנה') }))
  check('a concept the engine does not build says why, with no invented building', none.photos === 0 && none.why, JSON.stringify(none))

  await page.goto(BASE + '#/learn?m=helix')
  await page.click('[data-testid=open-essay]')
  await page.waitForFunction(() => location.hash === '#/essay?id=helix')
  check('the atlas links each concept to its essay', true)
  check(
    'the exhibition needs no account: nothing signs in, only the published list is read',
    // The shared A&I menu reads its own list of apps; of this app's tables only the published list is read.
    server_calls.filter((u) => /\/rest\/v1\/mathcreator_/.test(u)).every((u) => u.includes('/rest/v1/mathcreator_publications')) && !server_calls.some((u) => /\/auth\/|\/functions\//.test(u)),
    server_calls.map((u) => new URL(u).pathname).join(', ') || 'none',
  )

  const narrow = await browser.newPage({ viewport: { width: 400, height: 900 }, isMobile: true, hasTouch: true })
  await narrow.route('**/*supabase.co/**', (r) => r.abort())
  for (const hash of ['#/exhibition', '#/essay?id=method', '#/essay?id=catenary']) {
    await narrow.goto(BASE + hash)
    await narrow.waitForSelector('[data-testid=ex-card], [data-testid=essay]')
    const w = await narrow.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(`${hash}: no sideways scroll at 400 px`, w <= 0, `${w}px`)
  }
  check('no page errors', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  server.kill()
}
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
