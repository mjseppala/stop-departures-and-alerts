import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.BASE_URL ?? 'http://127.0.0.1:3000'

// Tests only ever run against the local demo (no scan or load against any other host).
const host = new URL(baseURL).hostname
if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`BASE_URL must point at 127.0.0.1 or localhost, not ${host}`)

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  // One worker: the tests share three demo accounts, their saved stops and one sign-in limit.
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
