import { test, expect } from '@playwright/test'
test('Open verified export with Ctrl or Command S', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Redact all 5')).toBeVisible()
  await page.keyboard.press('Control+s')
  await expect(page.getByText('Choose what to redact')).toBeVisible()
  await button('Back to editor').click()
  await button('Redact all 5').click()
  await page.keyboard.press('Meta+s')
  await expect(page.getByRole('link', { name: 'Download PDF' })).toBeVisible()
})
