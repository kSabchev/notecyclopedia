import { expect, test } from '@playwright/test'

// Access tokens for the MCP server: made in Profile, shown once with the command to connect, used, then revoked.
test('an access token is made, shown once, reads as you, and is revoked', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Token maker')
  await page.getByLabel('Email').fill(`tokens-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  await page.request.post('/api/courses', { data: { name: 'Orbits' } })

  await page.goto('/profile')
  const card = page.getByRole('region', { name: 'Access tokens' })
  await card.getByLabel('Name').fill('Claude Code')
  await card.getByRole('button', { name: 'Make a token' }).click()
  await expect(card.getByText('Copy the token now: it is shown only once.')).toBeVisible()
  const token = (await card.getByLabel('New token').textContent()) ?? ''
  expect(token).toMatch(/^nc_[\w-]{43}$/)
  await expect(card.getByText(`claude mcp add notecyclopedia --env NC_TOKEN=${token}`)).toBeVisible()
  await card.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(page.getByText('Copied.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(token)
  await card.getByRole('button', { name: 'Copy command' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `claude mcp add notecyclopedia --env NC_TOKEN=${token} --env NC_API_URL=${new URL(page.url()).origin} -- node /path/to/notecyclopedia/apps/mcp/dist/index.js`,
  )
  const listed = card.getByRole('listitem').filter({ hasText: 'Claude Code' })
  await expect(listed).toContainText(`${token.slice(0, 7)}…`)
  await expect(listed).toContainText('never used')

  // It reads as you, and only reads.
  const withToken = { headers: { authorization: `Bearer ${token}` } }
  const courses = await page.request.get('/api/courses', withToken)
  expect(courses.status()).toBe(200)
  expect(((await courses.json()) as { name: string }[]).map((c) => c.name)).toEqual(['Orbits'])
  expect((await page.request.post('/api/courses', { ...withToken, data: { name: 'X' } })).status()).toBe(403)

  // Shown once: after a reload only its start is listed, now with when it was used.
  await page.reload()
  await expect(card.getByText('Copy the token now')).toHaveCount(0)
  await expect(page.getByText(token)).toHaveCount(0)
  await expect(listed).toContainText('last used')

  await listed.getByRole('button', { name: 'Revoke' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click()
  await expect(listed).toHaveCount(0)
  expect((await page.request.get('/api/courses', withToken)).status()).toBe(401)
})

test('a token that may save adds a section to a page', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Saver')
  await page.getByLabel('Email').fill(`saver-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  const notes = (await (
    await page.request.post('/api/pages', { data: { courseId: course.id, title: 'Kepler notes' } })
  ).json()) as { id: string }

  await page.goto('/profile')
  const card = page.getByRole('region', { name: 'Access tokens' })
  await card.getByLabel('Name').fill('Claude Desktop')
  await expect(card.getByLabel('Read only')).toBeChecked()
  await card.getByLabel('Read and save').check()
  await expect(card.getByText('It cannot delete, move or share anything')).toBeVisible()
  await card.getByRole('button', { name: 'Make a token' }).click()
  const token = (await card.getByLabel('New token').textContent()) ?? ''
  await expect(card.getByRole('listitem').filter({ hasText: 'Claude Desktop' })).toContainText(
    'reads and saves',
  )

  const saved = await page.request.post(`/api/pages/${notes.id}/append`, {
    headers: { authorization: `Bearer ${token}` },
    data: { heading: 'Why ellipses', markdown: 'Because energy fixes $a$.' },
  })
  expect(saved.status()).toBe(200)
  await page.goto(`/pages/${notes.id}`)
  await expect(page.getByRole('heading', { name: 'Why ellipses' })).toBeVisible()
  await expect(page.getByText('Because energy fixes')).toBeVisible()
})
