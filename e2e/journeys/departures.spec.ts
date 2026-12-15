import { expect, test } from '@playwright/test'
import { expectAccessible, visible } from '../support'

test('home → line 4 → a stop (prerendered) → its departures (per request)', async ({ page }) => {
  await page.goto('/')
  await expect(visible(page.getByRole('heading', { level: 1 }))).toHaveText('Tram stop departures')
  await expectAccessible(page)

  await visible(page.getByRole('link', { name: /^4 Katajanokka/ })).click()
  await expect(visible(page.getByRole('heading', { level: 1 }))).toContainText('Line 4')
  await expectAccessible(page)

  await visible(page.locator('ol.stop-list')).first().getByRole('link').first().click()
  await expect(page).toHaveURL(/\/stops\/[^/]+$/)
  await expect(visible(page.getByText(/^Timetable generated at /))).toBeVisible()
  await expectAccessible(page)

  await visible(page.getByRole('link', { name: 'Next departures' })).click()
  await expect(page).toHaveURL(/\/stops\/[^/]+\/departures$/)
  await expect(visible(page.getByRole('heading', { level: 1 }))).toContainText('Departures from')

  const table = visible(page.getByRole('table'))
  await expect(table.getByRole('columnheader')).toHaveText(['Line', 'Destination', 'Departs', 'Status'])
  const statuses = await table.locator('tbody tr td:nth-child(4)').allTextContents()
  expect(statuses.length).toBeGreaterThan(0)
  for (const s of statuses) expect(s).toMatch(/^(scheduled|on time|\d+ min late|\d+ min early|cancelled)$/)

  await expect(visible(page.getByRole('status').filter({ hasText: 'Simulated real time, retrieved at' }))).toBeVisible()
  await expect(visible(page.getByRole('contentinfo'))).toContainText('Timetable data: © HSL 2026')
  await expect(visible(page.getByRole('contentinfo'))).toContainText('Not affiliated with any transport operator')
  await expectAccessible(page)
})
