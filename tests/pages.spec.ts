import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

test('Pages build runs from a subdirectory with no extra HTTP requests', async ({ page }) => {
  const url = 'https://example.invalid/inkveil/'
  const requests: string[] = []
  await page.route(/^https?:/, async (route) => {
    const request = route.request()
    requests.push(request.method() + ' ' + request.url())
    if (request.url() === url && request.isNavigationRequest())
      await route.fulfill({ path: resolve('release/Inkveil.html'), contentType: 'text/html' })
    else await route.abort()
  })
  await page.goto(url)
  await expect(page.locator('.hit')).toHaveCount(5)
  await page.getByRole('button', { name: 'Try rail ticket' }).click()
  await expect(page.getByRole('button', { name: 'Redact Name', exact: true })).toHaveCount(2)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/profile.pdf')
  await page.getByRole('button', { name: 'Redact Possible photo', exact: true }).click()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Download PDF' })).toBeVisible()
  expect(requests).toEqual(['GET ' + url])
})
