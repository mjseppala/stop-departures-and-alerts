import { expect, test } from '@playwright/test'
import { endSoon, headingAppears, testHeadline, addSessionCookie, visible } from '../support'

// The demo's own instance of the threat: one notice whose text carries markup. Not a payload list.
const IMG = '<img src=x onerror=alert(1)>'
const SCRIPT = '<script>alert(2)</script>'

test('TM-I-02: markup in a notice published by an operator renders as visible text and no dialog opens', async ({ page, context, baseURL }) => {
  const dialogs: string[] = []
  page.on('dialog', async (d) => {
    dialogs.push(d.message())
    await d.dismiss()
  })
  await addSessionCookie(context, 'operator', baseURL!)
  const marker = testHeadline('Markup')
  const headline = `${marker} ${IMG}`

  await page.goto('/operator/notices')
  await visible(page.getByRole('checkbox', { name: /^Line 4/ })).check()
  await visible(page.getByLabel('Headline')).fill(headline)
  await visible(page.getByLabel('Description (optional)')).fill(`Shown as text: ${SCRIPT}`)
  await endSoon(page)
  await visible(page.getByRole('button', { name: 'Publish notice' })).click()
  await expect(visible(page.getByText('Notice queued; it appears within a few seconds.'))).toBeVisible()

  await headingAppears(page, '/notices', marker)
  const item = visible(page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: marker }) }))
  await expect(item.getByRole('heading')).toContainText(IMG)
  await expect(item).toContainText(`Shown as text: ${SCRIPT}`)
  expect(await page.locator('img[src="x"]').count()).toBe(0)
  expect(await page.locator('script').evaluateAll((s) => s.filter((el) => el.textContent === 'alert(2)').length)).toBe(0)
  await page.waitForTimeout(500)
  expect(dialogs).toEqual([])
})
