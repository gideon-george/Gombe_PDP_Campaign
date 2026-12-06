import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3000'
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  use: {
    ...devices['Desktop Chrome'], baseURL,
    launchOptions: process.env.TEST_CHROMIUM ? { executablePath: process.env.TEST_CHROMIUM } : {},
  },
  webServer: process.env.TEST_BASE_URL ? undefined : {
    command: 'npm start -- --hostname 127.0.0.1 --port 3000', url: baseURL, reuseExistingServer: false,
  },
})
