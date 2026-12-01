import { expect, type Page, test } from '@playwright/test'

import { logInAsDemoOwner } from './helpers.ts'

// The test server answers with a scripted stand-in for Claude (scripts/run_e2e_server.py): it
// looks the question up with the store's product search and says what it found. So these tests
// go through the panel, the API and the store's own report, without the real model.

const panel = (page: Page) => page.getByRole('dialog', { name: 'Ask Inventra' })

test.beforeEach(async ({ page }) => {
  await logInAsDemoOwner(page)
  await page.getByRole('button', { name: 'Ask Inventra a question' }).click()
  await expect(panel(page)).toBeVisible()
})

test('a question is answered from the store, with a link to where it is', async ({ page }) => {
  // The box has the focus at once, and Enter sends.
  await expect(panel(page).getByLabel('Ask something about the store…')).toBeFocused()
  await page.keyboard.type('Банани')
  await page.keyboard.press('Enter')

  await expect(panel(page).getByText('Банани', { exact: true }).last()).toBeVisible()
  await expect(panel(page).locator('strong', { hasText: 'Банани' })).toBeVisible()
  // Below the answer: the page its numbers came from, and the page it names in the text.
  const seeIn = panel(page).locator('p', { hasText: /^See in:/ })
  await expect(seeIn.getByRole('link')).toHaveText(['Products', 'Inventory'])
  await seeIn.getByRole('link', { name: 'Products' }).click()
  await expect(page).toHaveURL(/\/products$/)
  // The window stays open next to the page, with the conversation.
  await expect(panel(page).locator('strong', { hasText: 'Банани' })).toBeVisible()

  // A page named in the text is a link too.
  await panel(page).locator('p', { hasText: /^Found:/ }).getByRole('link', { name: 'Inventory' }).click()
  await expect(page).toHaveURL(/\/inventory$/)

  // Escape closes it, and the round button brings the same conversation back.
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await page.getByRole('button', { name: 'Ask Inventra a question' }).click()
  await expect(panel(page).locator('strong', { hasText: 'Банани' })).toBeVisible()
})

test('a suggestion asks at once, and a new conversation starts clean', async ({ page }) => {
  await panel(page).getByRole('button', { name: 'What expires by the end of the week?' }).click()
  await expect(panel(page).getByText('Found:')).toBeVisible()

  await panel(page).getByRole('button', { name: 'New conversation' }).click()
  await expect(panel(page).getByText('Found:')).toHaveCount(0)
  await expect(panel(page).getByRole('button', { name: 'What expires by the end of the week?' })).toBeVisible()
})
