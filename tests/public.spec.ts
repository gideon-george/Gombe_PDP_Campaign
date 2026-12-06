import { expect, test } from '@playwright/test'

test('six seeded events render on a narrow phone without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const res = await page.goto('/')
  expect(res?.ok()).toBe(true)
  await expect(page.getByRole('heading', { name: 'Gombe State PDP Campaign Check-in' })).toBeVisible()
  const rows = page.locator('#schedule li')
  const initial = ['Kaltungo East', 'Billiri West', 'Yamaltu West', 'Yamaltu West', 'Akko Central', 'Billiri East']
  const dates = ['07', '11', '12', '14', '15', '16']
  for (let i = 0; i < initial.length; i++) {
    await expect(rows.filter({ has: page.locator('time[datetime="2026-12-' + dates[i] + '"]') })).toContainText(initial[i])
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('staff dashboard and aggregate exports require authentication', async ({ page }) => {
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Staff sign-in' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Event overview' })).toHaveCount(0)
  expect((await page.goto('/admin/export'))?.status()).toBe(403)
})

test('final QR downloads stay disabled until release', async ({ page }) => {
  test.skip(process.env.TEST_QR_RELEASED === '1', 'Production QR is released.')
  for (const format of ['png', 'svg', 'pdf']) expect((await page.goto('/qr/' + format))?.status()).toBe(404)
})

test('admins can add and edit a staging event, verify totals and export them', async ({ page, request }) => {
  const email = process.env.TEST_ADMIN_EMAIL
  const password = process.env.TEST_ADMIN_PASSWORD
  test.skip(!email || !password || process.env.TEST_ALLOW_WRITES !== '1' || !process.env.TEST_BASE_URL, 'Requires an explicitly enabled staging database and administrator.')
  await page.goto('/admin')
  await page.getByLabel('Email address').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Event overview' })).toBeVisible()

  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', dateStyle: 'short' }).format(new Date())
  const location = 'QA location ' + crypto.randomUUID().slice(0, 8)
  await page.getByText('Add an event', { exact: true }).click()
  const add = page.locator('.add-event')
  await add.getByLabel('Event name').fill('Staging check-in')
  await add.getByLabel('Location').fill(location)
  await add.getByLabel('Date (WAT)').fill(date)
  await add.getByRole('button', { name: 'Add event' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Event changes saved.' })).toBeVisible()

  const event = page.locator('details').filter({ hasText: location })
  await event.locator('summary').click()
  await event.getByLabel('Event name').fill('Staging check-in edited')
  await event.getByLabel('Queue status').selectOption('short')
  await event.getByRole('button', { name: 'Save changes' }).click()
  await expect(event.locator('summary')).toContainText('Staging check-in edited')

  const publicPage = await page.context().newPage()
  await publicPage.goto('/')
  const card = publicPage.locator('.active-card').filter({ hasText: 'Staging check-in edited' })
  await expect(card).toContainText('Short queue')
  await card.getByRole('button', { name: 'Check in anonymously' }).click()
  await expect(card).toContainText('Your check-in has been recorded.')
  await publicPage.reload()
  await card.getByRole('button', { name: 'Check in anonymously' }).click()
  await expect(card).toContainText('already checked in')
  const invalid = await request.post('/api/check-in', { data: { eventId: 'invalid' } })
  expect(invalid.status()).toBe(400)

  await page.goto('/admin?location=' + encodeURIComponent(location))
  await expect(page.locator('.stat').filter({ hasText: 'Recorded check-ins' }).locator('strong')).toHaveText('1')
  await expect(page.locator('.stat').filter({ hasText: 'Duplicate attempts' }).locator('strong')).toHaveText('1')
  const csv = await page.request.get('/admin/export?location=' + encodeURIComponent(location))
  expect(csv.ok()).toBe(true)
  expect(csv.headers()['content-type']).toContain('text/csv')
  expect(await csv.text()).toContain('"' + location + '",1,1,"short"')

  await event.locator('summary').click()
  await event.getByLabel('Publish and enable').uncheck()
  await event.getByRole('button', { name: 'Save changes' }).click()
  await expect(event.locator('summary')).toContainText('Inactive')
  await publicPage.reload()
  await expect(card).toHaveCount(0)
  await event.locator('summary').click()
  const previousDay = new Date(date + 'T00:00:00Z')
  previousDay.setUTCDate(previousDay.getUTCDate() - 1)
  await event.getByLabel('Date (WAT)').fill(previousDay.toISOString().slice(0, 10))
  await event.getByRole('button', { name: 'Save changes' }).click()
  await expect(event.locator('summary')).toContainText('Completed')
  await event.locator('summary').click()
  await event.getByRole('button', { name: 'Archive completed event' }).click()
  await expect(event.locator('summary')).toContainText('Archived')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Staff sign-in' })).toBeVisible()
})
