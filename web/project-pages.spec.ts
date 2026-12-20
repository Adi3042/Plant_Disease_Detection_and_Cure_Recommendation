import { expect, test } from '@playwright/test'

const paperTitle = 'Plant Disease Detection Using CNN and Keras Tuner: A Deep Learning-Based Approach'

test('separates paper citation, project roles, and serving model evidence', async ({ page }) => {
  await page.goto('/research')
  await expect(page.getByRole('heading', { name: paperTitle, exact: true })).toBeVisible()
  await expect(page.getByText('Aditya Yadav, Adnan Riyaz and Snehlata', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'View paper on IEEE Xplore' })).toHaveAttribute(
    'href', 'https://doi.org/10.1109/INDISCON66021.2025.11252071',
  )
  await expect(page.getByRole('heading', { name: 'Local model evidence' })).toBeVisible()
  await expect(page.locator('#research')).not.toContainText(/99\.37%|99\.39%|under review/i)
  await expect(page.locator('main iframe, main embed, main object')).toHaveCount(0)

  await page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: 'About' }).click()
  await expect(page.getByText('Academic mentor', { exact: true })).toBeVisible()
  await expect(page.getByText('Dr. Snehlata', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'See the paper citation' }).click()
  await expect(page).toHaveURL(/#research$/)
})

test('links public support and FAQ without asking for contact details', async ({ page }) => {
  await page.goto('/support')
  await expect(page.getByText('public project tracker', { exact: false })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open GitHub issues' })).toHaveAttribute(
    'href', 'https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/issues',
  )
  await expect(page.locator('#contact form')).toHaveCount(0)
  await page.getByRole('link', { name: 'Read the FAQ' }).click()
  await page.getByText('Why is analysis unavailable?', { exact: true }).press('Enter')
  await expect(page.getByRole('link', { name: 'Local API setup' })).toBeVisible()
  await page.getByText('What happens to the photo I choose?', { exact: true }).click()
  await page.getByRole('link', { name: 'Read about photo privacy' }).click()
  await expect(page.getByRole('heading', { name: 'Your leaf photo' })).toBeVisible()
  await expect(page.getByText(/Photo storage is disabled/)).toBeVisible()
})

test('project pages reflow at 320 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 })
  for (const path of ['/research', '/about', '/faq', '/privacy', '/support']) {
    await page.goto(path)
    await expect(page.locator('main h1')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320)
  }
})
