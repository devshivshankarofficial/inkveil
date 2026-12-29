import { test, expect } from '@playwright/test'
test('Hide the original filename during preview', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Redact all 5')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/records.pdf')
  await expect(page.locator('.filename')).toContainText('records.pdf')
  await button('Preview').click()
  await expect(page.locator('.filename')).toContainText('Redacted preview')
  await expect(page.locator('[title="records.pdf"]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.filename')).toContainText('records.pdf')
})
