import { expect, test } from '@playwright/test'

test('searches by an alias and preserves filters in direct links', async ({ page }) => {
  await page.goto('/disease-library')
  await expect(page.getByRole('status')).toHaveText('51 entries')
  await page.getByRole('searchbox', { name: 'Search conditions' }).fill('grey leaf spot')
  await expect(page.getByRole('status')).toHaveText('1 entry')
  await expect(page.getByRole('link', { name: /Corn gray leaf spot/ })).toBeVisible()
  await expect(page).toHaveURL(/q=grey\+leaf\+spot/)
  await page.reload()
  await expect(page.getByRole('status')).toHaveText('1 entry')

  await page.getByLabel('Crop', { exact: true }).selectOption('tomato')
  await expect(page.getByRole('heading', { name: 'No matching entries' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('status')).toHaveText('51 entries')
})

test('filters healthy and disease labels within a crop', async ({ page }) => {
  await page.goto('/disease-library?crop=tomato&status=healthy')
  await expect(page.getByRole('status')).toHaveText('1 entry')
  await expect(page.getByRole('link', { name: /Healthy tomato/ })).toBeVisible()
  await page.getByLabel('Label type').selectOption('disease')
  await expect(page.getByRole('link', { name: /Healthy tomato/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Tomato', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tomato', level: 1 })).toBeVisible()
  await expect(page.getByLabel('Crop', { exact: true })).toHaveCount(0)
})

test('opens a guide preview and returns focus when the gallery closes', async ({ page }) => {
  await page.goto('/disease-library/tomato-early-blight')
  await expect(page).toHaveTitle('Tomato early blight · Leaf Lab')
  await expect(page.getByRole('heading', { name: 'Symptoms' })).toBeVisible()
  const gallery = page.getByRole('region', { name: 'Reference photo gallery' })
  await expect(gallery.getByRole('link', { name: 'Image source' })).toHaveCount(2)
  const opener = gallery.getByRole('button', { name: 'Enlarge photo 2' })
  await expect(opener.locator('img')).toHaveAttribute('loading', 'lazy')
  await opener.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Reference photo' })
  await expect(dialog.getByRole('button', { name: 'Close photo' })).toBeFocused()
  await expect.poll(() => dialog.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('handles a pending entry and an unknown slug', async ({ page }) => {
  await page.goto('/disease-library/apple-black-rot')
  await expect(page.getByRole('heading', { name: 'Reviewed guide pending' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Prevention' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Reference photo gallery' })).toHaveCount(0)
  await page.goto('/disease-library/not-a-real-entry')
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
})
