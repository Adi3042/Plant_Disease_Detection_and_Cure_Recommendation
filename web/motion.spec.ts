import { expect, test } from '@playwright/test'

test('desktop pointer moves the glow within the Home card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const card = page.getByRole('link', { name: /Disease Library Search crops/ })
  await card.hover({ position: { x: 40, y: 25 } })
  const glow = await card.evaluate((element) => (element as HTMLElement).style.getPropertyValue('--pointer-x'))
  expect(glow).toMatch(/%$/)
  await expect(card).not.toHaveCSS('transform', 'none')
  await page.getByRole('heading', { name: 'Explore Leaf Lab' }).hover()
  await expect.poll(() => card.evaluate((element) =>
    (element as HTMLElement).style.getPropertyValue('--pointer-x'))).toBe('')

  await card.focus()
  await expect(card).toHaveCSS('outline-width', '2px')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 2, name: 'Disease Library' })).toBeVisible()
  await expect(page.locator('#disease-library')).toBeFocused()
})

test('reduced motion keeps the hero, cards and photo controls still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const heading = page.getByRole('heading', { level: 1 })
  const figure = page.locator('.leaf-figure')
  await expect(heading.locator('em')).toHaveCSS('animation-name', 'none')
  await expect(figure).toHaveCSS('animation-name', 'none')
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto')
  await expect(page.locator('body')).toHaveCSS('background-image', /radial-gradient/)
  await expect(page.locator('.reading-progress')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('#contact .page-heading')).toHaveCSS('animation-name', 'none')
  const card = page.getByRole('link', { name: /Disease Library Search crops/ })
  await card.hover()
  await expect(card).toHaveCSS('transform', 'none')
  await expect(card).toHaveCSS('transition-duration', '0s')
  await page.getByRole('button', { name: 'Try a sample' }).click()
  await expect(page.getByRole('img', { name: 'Illustrated sample leaf' })).toBeVisible()
})
