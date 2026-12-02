/**
 * The exhibition essays' pictures (DECISIONS.md 158): for every atlas concept with an example building, the model
 * window photographed twice by the app itself, bare from above and realistic at eye level.
 * Writes public/essays/<concept>-bare.jpg and -realistic.jpg. Run after `vite build`: node scripts/build-essay-images.mjs
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = root + 'public/essays/'
mkdirSync(out, { recursive: true })
const PORT = 4193
const bridge = JSON.parse(readFileSync(root + 'dist/bridge.json', 'utf8'))
const models = bridge.models.filter((m) => m.architecture).map((m) => m.id)
const only = process.argv.slice(2)

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
try {
  for (const id of models.filter((m) => !only.length || only.includes(m))) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 })
    for (let i = 0; i < 40; i++) {
      try {
        await page.goto(`http://localhost:${PORT}/#/learn?m=${id}`)
        break
      } catch {
        await new Promise((r) => setTimeout(r, 500))
      }
    }
    await page.click('[data-testid=open-example]', { timeout: 30000 })
    await page.waitForFunction(() => Number(document.querySelector('[data-testid=stage]')?.dataset.modelVersion) > 0, null, { timeout: 120000 })
    const shot = async (level, camera, name) => {
      await page.click(`[data-testid=level-${level}]`)
      if (await page.$(`[data-testid=camera-${camera}]:not([disabled])`)) await page.click(`[data-testid=camera-${camera}]`)
      await page.waitForTimeout(level === 'realistic' ? 4000 : 1800)
      // The canvas's own pixels: the labels drawn over the window (3:2, north) stay out of the picture.
      const data = await page.$eval('[data-testid=stage] canvas', (c) => c.toDataURL('image/jpeg', 0.84))
      writeFileSync(out + `${id}-${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
    }
    await shot('bare', 'aerial', 'bare')
    await shot('realistic', 'eye_level_oblique', 'realistic')
    console.log('wrote', id)
    await page.close()
  }
} finally {
  await browser.close()
  server.kill()
}
