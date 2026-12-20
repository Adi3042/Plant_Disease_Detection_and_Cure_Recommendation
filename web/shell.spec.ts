import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('single-page sections work on direct entry and old links redirect locally', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.goto('/detect')
  await expect(page).toHaveURL(/\/#detect$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Analyze a leaf.')
  for (const name of ['Disease Library', 'Research', 'About', 'FAQ', 'Contact Us', 'Privacy']) {
    await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
  }
  await page.goto('/disease-library/apple')
  await expect(page).toHaveURL(/\?crop=apple#disease-library$/)
  await expect(page.getByLabel('Crop', { exact: true })).toHaveValue('apple')
  await page.goto('/support')
  await expect(page).toHaveURL(/#contact$/)
  expect(pageErrors).toEqual([])
})

test('system theme updates and an explicit theme applies before React runs', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  const root = page.locator('html')
  const selector = page.getByRole('combobox', { name: 'Color theme' })
  await expect(selector).toHaveValue('system')
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(root).toHaveCSS('color-scheme', 'light')
  await selector.selectOption('dark')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Research' }).click()
  await expect(selector).toHaveValue('dark')
  await page.reload()
  await expect(selector).toHaveValue('dark')
  await selector.selectOption('light')

  // Abort the app entry so this check observes the head script and HTML alone.
  await page.route(/\/main\.tsx(?:\?.*)?$/, (route) => route.abort())
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'light')
  await expect(selector).toHaveCount(0)
})

test('keyboard skip link, mobile navigation, Escape and active route work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()

  const navigation = page.getByRole('navigation', { name: 'Main' })
  await page.getByRole('button', { name: 'Open navigation' }).focus()
  await page.keyboard.press('Enter')
  await expect(navigation.getByRole('link', { name: 'Detect' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused()
  await expect(navigation).toBeHidden()
  await page.keyboard.press('Enter')
  await navigation.getByRole('link', { name: 'Disease Library' }).press('Enter')
  await expect(page.locator('#disease-library')).toBeFocused()
  await expect(page.getByRole('heading', { level: 2, name: 'Disease Library' })).toBeVisible()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(navigation.getByRole('link', { name: 'Disease Library' })).toHaveAttribute('aria-current', 'location')
})

test('example dialog traps focus and Escape returns focus to the enlarger', async ({ page }) => {
  await page.goto('/')
  const opener = page.getByRole('button', { name: 'Enlarge example photo' })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Framing example' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Close example' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Close example' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('preview stays local and supports invalid, dropped, replaced, and removed photos', async ({ page }) => {
  await page.goto('/detect')
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET') writes.push(request.url())
  })
  const input = page.locator('input[type=file]:not([capture])')
  await input.setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('test') })
  await expect(page.getByRole('alert')).toHaveText('Choose a JPEG, PNG, or WebP photo.')

  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2
    canvas.height = 2
    return canvas.toDataURL().split(',')[1] ?? ''
  })
  const png = Buffer.from(image, 'base64')
  await input.setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByRole('region', { name: 'Preview a leaf photo' }).getByRole('status')).toHaveText('Photo ready. Choose Analyze leaf to continue.')
  await expect(page.getByRole('img', { name: 'Your selected leaf photo' })).toHaveAttribute('src', /^blob:/)
  await expect(page.getByRole('button', { name: 'Replace photo' })).toBeVisible()
  const transfer = await page.evaluateHandle((bytes) => {
    const data = new DataTransfer()
    data.items.add(new File([new Uint8Array(bytes)], 'replacement.png', { type: 'image/png' }))
    return data
  }, [...png])
  await page.locator('.drop-zone').dispatchEvent('drop', { dataTransfer: transfer })
  await expect(page.getByText('replacement.png', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remove photo' }).click()
  await expect(page.getByRole('region', { name: 'Preview a leaf photo' }).getByRole('status')).toHaveText('Photo removed.')
  await expect(page.getByRole('button', { name: 'Choose photo' })).toBeFocused()
  expect(writes).toEqual([])
})

for (const [width, columns] of [[320, 1], [768, 2], [1440, 3]] as const) {
  test('reflow and library columns at ' + width + ' CSS pixels', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/', '/disease-library/tomato-early-blight']) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    await page.goto('/disease-library')
    const tracks = await page.locator('.condition-grid').first().evaluate((grid) => getComputedStyle(grid).gridTemplateColumns)
    expect(tracks.split(' ')).toHaveLength(columns)
  })
}

test('reduced motion suppresses lift and keeps a visible focus treatment', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/disease-library')
  const apple = page.getByRole('region', { name: 'Apple', exact: true })
  const cards = apple.getByRole('listitem').getByRole('link')
  const card = cards.first()
  await card.hover()
  await expect(card).toHaveCSS('transform', 'none')
  await expect(card).toHaveCSS('transition-duration', '0s')
  await card.focus()
  await page.keyboard.press('Tab')
  await expect(cards.nth(1)).toBeFocused()
  await expect(cards.nth(1)).toHaveCSS('outline-width', '2px')
})

for (const theme of ['light', 'dark'] as const) {
  test('axe accessibility checks in ' + theme + ' mode', async ({ page }) => {
    test.slow()
    await page.addInitScript((mode) => localStorage.setItem('leaf-lab-theme', mode), theme)
    for (const path of ['/', '/disease-library/tomato-early-blight']) {
      await page.goto(path)
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(result.violations, path).toEqual([])
    }
  })
}
