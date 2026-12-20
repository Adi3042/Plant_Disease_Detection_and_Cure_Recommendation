import { expect, test } from '@playwright/test'
import { authUser, mockAccountSession } from './account-test-fixture'

const endpoint = '**/api/v1/account/'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJV0AAAAASUVORK5CYII=', 'base64')

test('sign-in resumes the queued upload and temporarily replaces the Home photo', async ({ page }) => {
  let uploads = 0
  const auth = mockAccountSession(page, null)
  await auth.ready
  await page.route(endpoint + 'login', (route) => {
    auth.update(authUser)
    return route.fulfill({ json: authUser })
  })
  await page.route('**/api/v1/predictions', route => {
    uploads++
    return route.fulfill({ json: {
      status: 'healthy', model_version: 'test-model', leaf_class: { id: 'class-43', label: 'Tomato Healthy' },
      crop: { id: 'tomato', label: 'Tomato' }, guide_id: null,
    } })
  })
  await page.goto('/')
  const figure = page.locator('figure.leaf-figure')
  await expect(figure.getByText('Framing example')).toBeVisible()
  await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png })
  const dialog = page.getByRole('dialog', { name: 'Sign in to get insights' })
  await expect(dialog).toBeVisible()
  expect(uploads).toBe(0)
  await dialog.getByLabel('Email').fill(authUser.email)
  await dialog.getByLabel('Password').fill('test example password')
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Tomato Healthy' })).toBeVisible()
  await expect(figure.getByRole('img', { name: 'Your analyzed leaf photo' })).toHaveAttribute('src', /^blob:/)
  expect(uploads).toBe(1)
  await page.getByRole('button', { name: 'Remove photo' }).click()
  await expect(figure.getByText('Framing example')).toBeVisible()
})

test('profile saves and deletion requires confirmation', async ({ page }) => {
  const auth = mockAccountSession(page)
  await auth.ready
  await page.route(endpoint + 'profile', route => {
    const profile = route.request().postDataJSON()
    expect(profile.full_name).toBe('Leaf Lab User')
    const user = { ...authUser, profile }
    auth.update(user)
    return route.fulfill({ json: user })
  })
  await page.route(endpoint + 'deletion', route => {
    expect(route.request().postDataJSON()).toEqual({ password: 'fake confirmation' })
    return route.fulfill({ status: 403, json: {} })
  })
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Leaf Lab User')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('heading', { name: 'Leaf Lab User' })).toBeVisible()
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByText('Delete account', { exact: true }).click()
  await page.getByLabel('Current password', { exact: true }).last().fill('fake confirmation')
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(page.getByRole('alert')).toContainText('did not confirm')
})

test('contact and reset password are available without an account', async ({ page }) => {
  await mockAccountSession(page, null).ready
  await page.route(endpoint + 'request-reset', route => route.fulfill({ json: { status: 'check_email' } }))
  await page.goto('/')
  await page.getByRole('link', { name: 'Contact options' }).click()
  await expect(page.getByRole('heading', { name: 'Contact Us', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: 'Reset your password' }).click()
  await page.getByLabel('Email').fill(authUser.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('check your email')
})

test('signup and password changes reach the account routes', async ({ page }) => {
  const auth = mockAccountSession(page, null)
  await auth.ready
  await page.route(endpoint + 'signup', (route) => {
    expect(route.request().postDataJSON().email).toBe(authUser.email)
    return route.fulfill({ json: { status: 'check_email' }, status: 202 })
  })
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(authUser.email)
  await page.getByLabel('Password', { exact: true }).fill('fixture signup password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('status')).toContainText('confirm your account')

  auth.update(authUser)
  await page.route(endpoint + 'change-password', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      password: 'fixture old password', new_password: 'fixture new password',
    })
    return route.fulfill({ json: { status: 'updated' } })
  })
  await page.goto('/reset-password')
  await page.getByLabel('Current password', { exact: true }).fill('fixture old password')
  await page.getByLabel('New password', { exact: true }).fill('fixture new password')
  await page.getByLabel('Repeat new password', { exact: true }).fill('fixture new password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('status')).toContainText('Password updated')
})

test('Google callback refreshes the original tab and resumes only the queued photo', async ({ page, context }) => {
  const auth = mockAccountSession(page, null)
  await auth.ready
  await context.route(endpoint + 'google', route => {
    auth.update(authUser)
    return route.fulfill({ status: 302, headers: { location: '/auth/callback?google=ok' } })
  })
  await context.route(endpoint + 'session', route => {
    if (route.request().frame().page() === page) return route.fallback()
    return route.fulfill({ json: { available: true, google: true, account: authUser } })
  })
  let requests = 0
  await page.route('**/api/v1/predictions', route => {
    requests++
    return route.fulfill({ json: { status: 'uncertain', reason: 'weak_match', model_version: 'test-model' } })
  })
  await page.goto('/detect')
  await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: 'queued.png', mimeType: 'image/png', buffer: png })
  const popupOpened = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  const popup = await popupOpened
  await expect(popup.getByRole('heading', { name: 'Account confirmation' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'We couldn’t identify this leaf confidently' })).toBeVisible()
  expect(requests).toBe(1)
})
