import { test, expect } from '@playwright/test'
test('Jump directly to a PDF page from the page counter', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Redact all 5')).toBeVisible()
  const picker = page.getByLabel('Jump to page')
  await expect(picker).toHaveCount(0)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/records.pdf')
  await picker.selectOption({ label: 'Page 2' })
  await expect(button('Next page')).toBeDisabled()
  await button('Preview').click()
  await picker.selectOption({ label: 'Page 1' })
  await expect(button('Previous page')).toBeDisabled()
})
