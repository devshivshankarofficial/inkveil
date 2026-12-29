import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'

test('standalone HTML works from disk without a server, including OCR', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  await page.goto(pathToFileURL('release/Inkveil.html').href)
  await expect(page.locator('.hit')).toHaveCount(5)
  await page.getByRole('button', { name: 'Try rail ticket' }).click()
  await expect(page.getByRole('button', { name: 'Redact Name', exact: true })).toHaveCount(2)
  await page.getByRole('button', { name: 'Try flight sample' }).click()
  await expect(page.locator('.hit')).toHaveCount(5)
  await page.getByRole('button', { name: 'Scan text with OCR' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Scan page' }).click()
  await expect(page.getByText('Rescan')).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('Email address', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Redact all/ }).click()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Download PDF' })).toBeVisible()
  expect(requests).toEqual([])
})

test('bilingual scan reads a Hindi label and all ten digits from the embedded models', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  await page.goto(pathToFileURL('release/Inkveil.html').href)
  await expect(page.locator('.hit')).toHaveCount(5)
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/bilingual.png')
  await expect(page.locator('.filename')).toContainText('bilingual.png')
  await page.getByRole('button', { name: 'Scan text with OCR' }).click()
  await page.getByRole('combobox').selectOption('hin')
  await page.getByRole('dialog').getByRole('button', { name: 'Scan page' }).click()
  await expect(page.getByText('किरण शर्मा', { exact: true })).toBeVisible({ timeout: 25000 })
  await expect(page.locator('.entry').filter({ hasText: 'PNR' })).toContainText('9876543210')
  expect(requests).toEqual([])
})
