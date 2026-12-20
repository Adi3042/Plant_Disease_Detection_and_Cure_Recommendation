import type { Page } from '@playwright/test'

export const authUser = {
  id: 'leaf-test-account',
  email: 'leaf@example.test',
  profile: { full_name: 'Ada Grower' },
}

export function mockAccountSession(page: Page, initial: typeof authUser | null = authUser) {
  let account = initial
  return {
    ready: page.route('**/api/v1/account/session', route =>
      route.fulfill({ json: { available: true, google: true, account } })),
    update(user: typeof authUser | null) { account = user },
  }
}

export async function signInFixture(page: Page) {
  await mockAccountSession(page).ready
}
