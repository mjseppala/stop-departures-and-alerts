import { expect, test, type Page } from '@playwright/test'
import { expectAccessible } from '../support'

/** Presses Tab until the focused element matches, at most `max` times. */
async function tabTo(page: Page, matches: () => Promise<boolean>, max = 40): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await matches()) return
  }
  throw new Error('focus never reached the element')
}

const focusedText = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')

/** The focused element draws a visible focus indicator (outline or box shadow). */
async function expectFocusVisible(page: Page): Promise<void> {
  const style = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    const s = getComputedStyle(el)
    return { outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, shadow: s.boxShadow !== 'none', focusVisible: el.matches(':focus-visible') }
  })
  expect(style.focusVisible).toBe(true)
  expect(style.outline || style.shadow).toBe(true)
}

test('keyboard only: skip link, line link, a stop, its departures', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  expect(await focusedText(page)).toBe('Skip to content')
  await expectFocusVisible(page)
  await page.keyboard.press('Enter')
  await expect(page.locator('main#main')).toBeFocused()

  await tabTo(page, async () => (await focusedText(page)).startsWith('4 '))
  await expectFocusVisible(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toContainText('Line 4')

  await tabTo(page, async () => page.evaluate(() => Boolean(document.activeElement?.closest('ol.stop-list'))))
  await expectFocusVisible(page)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/stops\/[^/]+$/)

  await tabTo(page, async () => (await focusedText(page)) === 'Next departures')
  await expectFocusVisible(page)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/departures$/)
  await expect(page.getByRole('table').filter({ visible: true })).toBeVisible()
  await expectAccessible(page)
})
