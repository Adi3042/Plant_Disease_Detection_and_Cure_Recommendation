import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJV0AAAAASUVORK5CYII=', 'base64')
const route = '**/api/v1/predictions'
const matching = {
  model_version: 'legacy-test',
  leaf_class: { id: 'class-42', label: 'Tomato Early Blight' },
  crop: { id: 'tomato', label: 'Tomato' },
  guide_id: null,
}

async function selectPhoto(page: Page, name = 'private-original.png') {
  await page.locator('input[type="file"]:not([capture])').setInputFiles({ name, mimeType: 'image/png', buffer: png })
  await expect(page.getByRole('button', { name: 'Analyze leaf' })).toBeEnabled()
}

test('illustrated sample works without a prediction request', async ({ page }) => {
  let requests = 0
  await page.route(route, (req) => { requests += 1; return req.abort() })
  await page.goto('/detect')
  await page.getByRole('button', { name: 'Try a sample' }).click()
  await page.getByRole('button', { name: 'Show sample result' }).click()
  await expect(page.getByText('Sample result · Illustration')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'This is what a healthy match looks like' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Upload my photo' })).toBeVisible()
  expect(requests).toBe(0)
})

test('sends a single local upload with crop and a neutral filename', async ({ page }) => {
  let requests = 0
  let release: () => void = () => {}
  const responseGate = new Promise<void>((resolve) => { release = resolve })
  await page.route(route, async (req) => {
    requests += 1
    const upload = req.request().postDataBuffer()?.toString() ?? ''
    expect(upload).toContain('name="crop_id"')
    expect(upload).toContain('tomato')
    expect(upload).toContain('filename="leaf.png"')
    expect(upload).not.toContain('private-original.png')
    await responseGate
    await req.fulfill({ json: { ...matching, status: 'likely', guide_id: 'tomato-early-blight' } })
  })
  await page.goto('/detect')
  await selectPhoto(page)
  await page.getByLabel('Crop (optional)').selectOption('tomato')
  await page.getByRole('button', { name: 'Analyze leaf' }).click()
  await expect(page.getByRole('region', { name: 'Preview a leaf photo' }).getByRole('status')).toHaveText('Analyzing your leaf…')
  await expect(page.locator('.photo-preview')).toHaveAttribute('data-processing', 'true')
  await expect(page.locator('.leaf-figure')).toHaveAttribute('data-scanned', 'false')
  await expect(page.getByRole('button', { name: 'Analyzing…' })).toBeDisabled()
  release()
  await expect(page.getByRole('heading', { name: 'Tomato Early Blight' })).toBeVisible()
  await expect(page.locator('.photo-preview')).toHaveAttribute('data-processing', 'false')
  await expect(page.getByRole('img', { name: 'Your selected leaf photo' })).toBeVisible()
  const analyzed = page.locator('.leaf-figure img')
  const selected = page.getByRole('img', { name: 'Your selected leaf photo' })
  await expect(analyzed).toHaveAttribute('src', (await selected.getAttribute('src')) ?? '')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contact Us' }).click()
  await expect(page).toHaveURL(/#contact$/)
  await expect(page.locator('.leaf-figure')).toHaveAttribute('data-scanned', 'true')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Detect' }).click()
  const guide = page.getByRole('link', { name: 'Open guide preview' })
  await expect(guide).toHaveAttribute('href', '/?entry=tomato-early-blight#disease-library')
  await guide.click()
  await expect(page.getByRole('dialog', { name: 'Tomato early blight' })).toBeVisible()
  await expect(page.getByText(/Agronomic approval is pending/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toBeFocused()
  await page.getByRole('button', { name: 'Remove photo' }).click()
  await expect(page.locator('.leaf-figure')).toHaveAttribute('data-scanned', 'false')
  await expect(analyzed).toHaveAttribute('src', /leaf-example/)
  expect(requests).toBe(1)
})

for (const reason of ['weak_match', 'crop_mismatch'] as const) {
  test('describes an uncertain ' + reason + ' result safely', async ({ page }) => {
    await page.route(route, (req) => req.fulfill({ json: { status: 'uncertain', reason, model_version: 'legacy-test' } }))
    await page.goto('/detect')
    await selectPhoto(page)
    await page.getByRole('button', { name: 'Analyze leaf' }).click()
    await expect(page.getByRole('heading', { name: 'We couldn’t identify this leaf confidently' })).toBeVisible()
    await expect(page.getByText(reason === 'weak_match' ? /Try a clearer photo/ : /best match differs/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Browse the library' })).toBeVisible()
    await expect(page.getByText(/reviewed guide for this result/)).toHaveCount(0)
  })
}

for (const error of [400, 413, 415, 429, 503, 'offline'] as const) {
  test('keeps the photo available for retry after ' + error, async ({ page }) => {
    let calls = 0
    await page.route(route, (req) => {
      calls += 1
      if (calls === 2) return req.fulfill({ json: { ...matching, status: 'healthy' } })
      if (error === 'offline') return req.abort('internetdisconnected')
      return req.fulfill({ status: error, json: {} })
    })
    await page.goto('/detect')
    await selectPhoto(page)
    await page.getByRole('button', { name: 'Analyze leaf' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('img', { name: 'Your selected leaf photo' })).toBeVisible()
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText(/matches a healthy leaf class/)).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(calls).toBe(2)
  })
}

test('replacement during processing ignores the previous photo result', async ({ page }) => {
  let release: () => void = () => {}
  let tookRequest: () => void = () => {}
  const responseGate = new Promise<void>((resolve) => { release = resolve })
  const requestStarted = new Promise<void>((resolve) => { tookRequest = resolve })
  await page.route(route, async (req) => {
    tookRequest()
    await responseGate
    await req.fulfill({ json: { ...matching, status: 'likely' } }).catch(() => {})
  })
  await page.goto('/detect')
  await selectPhoto(page)
  await page.getByRole('button', { name: 'Analyze leaf' }).click()
  await requestStarted
  await selectPhoto(page, 'replacement.png')
  release()
  await expect(page.getByText('replacement.png')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tomato Early Blight' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Preview a leaf photo' }).getByRole('status')).toHaveText('Photo ready. Choose Analyze leaf to continue.')
})

test.describe('touch input', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('shows camera and regular file picker controls on a touch device', async ({ page }) => {
    await page.goto('/detect')
    await expect(page.getByRole('button', { name: 'Use camera' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Choose photo' })).toBeVisible()
    await expect(page.locator('input[capture]')).toHaveAttribute('capture', 'environment')
  })
})

test('falls back to the library when a guide belongs to a different class', async ({ page }) => {
  await page.route(route, (req) => req.fulfill({ json: { ...matching, status: 'likely', guide_id: 'apple-scab' } }))
  await page.goto('/detect')
  await selectPhoto(page)
  await page.getByRole('button', { name: 'Analyze leaf' }).click()
  await expect(page.getByRole('link', { name: 'Browse the library' })).toHaveAttribute('href', '/#disease-library')
  await expect(page.getByRole('link', { name: 'Open guide preview' })).toHaveCount(0)
})
