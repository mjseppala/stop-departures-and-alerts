import { expect, test, type Page } from '@playwright/test'
import { expectAccessible, signIn, addSessionCookie, visible } from '../support'

// A stop on line 9 that rider-a saves and removes. rider-a is used by no other test that saves stops.
async function openSomeDepartures(page: Page, line: RegExp): Promise<string> {
  await page.goto('/')
  await visible(page.getByRole('link', { name: line })).click()
  const stop = visible(page.locator('ol.stop-list')).first().getByRole('link').nth(2)
  const name = (await stop.textContent()) ?? ''
  await stop.click()
  await visible(page.getByRole('link', { name: 'Next departures' })).click()
  await expect(visible(page.getByRole('heading', { level: 1 }))).toContainText(`Departures from ${name}`)
  return name
}

test.describe('with JavaScript', () => {
  test('save a stop, see it on /saved and on the home page, remove it there (optimistic), gone', async ({ page }) => {
    await signIn(page, 'rider-a')
    const name = await openSomeDepartures(page, /^9 /)
    await expectAccessible(page)

    await visible(page.getByRole('button', { name: 'Save this stop' })).click()
    await expect(visible(page.getByRole('status').filter({ hasText: 'Saved.' }))).toBeVisible()

    await visible(page.getByRole('link', { name: 'See your saved stops' })).click()
    await expect(page).toHaveURL(/\/saved$/)
    await expect(visible(page.getByRole('main').getByRole('link', { name }))).toBeVisible()
    await expectAccessible(page)

    await page.goto('/')
    const saved = visible(page.getByRole('region', { name: 'Your saved stops' }))
    await expect(saved.getByRole('link', { name })).toBeVisible()
    await expectAccessible(page)

    // The row disappears before the server answers (optimistic update), then the list is refetched.
    let release: () => void = () => {}
    const held = new Promise<void>((r) => (release = r))
    await page.route('**/api/trpc/favourites.remove**', async (route) => {
      await held
      await route.continue()
    })
    const answered = page.waitForResponse((r) => r.url().includes('favourites.remove'))
    await saved.getByRole('button', { name: `Remove ${name}` }).click()
    await expect(saved.getByRole('link', { name })).toHaveCount(0)
    release()
    expect((await answered).status()).toBe(200)
    await page.unroute('**/api/trpc/favourites.remove**')

    await page.reload()
    await expect(visible(page.getByRole('region', { name: 'Your saved stops' })).getByText(/No saved stops yet|Remove/).first()).toBeVisible()
    await expect(visible(page.getByRole('region', { name: 'Your saved stops' })).getByRole('link', { name })).toHaveCount(0)
  })
})

test.describe('without JavaScript (Server Action forms)', () => {
  test.use({ javaScriptEnabled: false })

  test('save on the departures page, listed on /saved, remove there, gone', async ({ page, context, baseURL }) => {
    await addSessionCookie(context, 'rider-a', baseURL!)
    const name = await openSomeDepartures(page, /^4 /)

    await visible(page.getByRole('button', { name: 'Save this stop' })).click()
    await expect(visible(page.getByText('Saved.'))).toBeVisible()
    await expectAccessible(page)

    await page.goto('/saved')
    // Without JavaScript the streamed list lands after <main> (see app/layout.tsx), so it is not looked for inside main.
    const row = visible(page.getByRole('listitem').filter({ hasText: name }))
    await expect(row).toHaveCount(1)
    await expectAccessible(page)

    await row.getByRole('button', { name: `Remove ${name}` }).click()
    await expect(page).toHaveURL(/\/saved$/)
    await expect(visible(page.getByRole('listitem').filter({ hasText: name }))).toHaveCount(0)
    await expectAccessible(page)
  })
})
