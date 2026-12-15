import { expect, test, type Page } from '@playwright/test'
import { endSoon, expectAccessible, headingAppears, signIn, testHeadline, addSessionCookie, visible } from '../support'

/** Fills and sends the operator form for line 9; returns the headline. */
async function publishForLine9(page: Page, headline: string): Promise<void> {
  await page.goto('/operator/notices')
  await expect(visible(page.getByRole('heading', { level: 1 }))).toHaveText('Publish a disruption notice')
  await expectAccessible(page)
  await visible(page.getByRole('checkbox', { name: /^Line 9/ })).check()
  await visible(page.getByLabel('Headline')).fill(headline)
  await visible(page.getByLabel('Description (optional)')).fill('Trams run every 15 minutes. End-to-end test.')
  await endSoon(page)
  await visible(page.getByRole('button', { name: 'Publish notice' })).click()
  await expect(visible(page.getByText('Notice queued; it appears within a few seconds.'))).toBeVisible()
}

/** Queue → function → table → page: reloads the per-request pages until the notice is there. */
async function expectPublished(page: Page, headline: string): Promise<void> {
  await headingAppears(page, '/notices', headline)
  await expectAccessible(page)

  await page.goto('/')
  await visible(page.getByRole('link', { name: /^9 / })).click()
  await visible(page.locator('ol.stop-list')).first().getByRole('link').first().click()
  await visible(page.getByRole('link', { name: 'Next departures' })).click()
  await expect(page).toHaveURL(/\/departures$/)
  await headingAppears(page, page.url(), headline)
  await expectAccessible(page)
}

test('an operator publishes a notice for line 9 and it reaches /notices and a line-9 departures page', async ({ page }) => {
  await signIn(page, 'operator', undefined)
  const headline = testHeadline('Line 9 diverted')
  await publishForLine9(page, headline)
  await expectPublished(page, headline)
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the same form works as a plain HTML form', async ({ page, context, baseURL }) => {
    await addSessionCookie(context, 'operator', baseURL!)
    const headline = testHeadline('Line 9 short-turned')
    await publishForLine9(page, headline)
    await expectPublished(page, headline)
  })
})
