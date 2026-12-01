import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ApiToken } from '@nc/shared'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'personal access tokens: made and revoked when signed in, and only able to read',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { request, send, ok } = api
    const owner = await api.signup('owner')
    const other = await api.signup('other')
    const course = await api.createCourse(owner, 'Orbits')

    const made = await ok<ApiToken & { token: string }>(
      send(owner, 'POST', '/tokens', { name: 'Claude Desktop' }),
      201,
    )
    assert.match(made.token, /^nc_[\w-]{43}$/)
    assert.equal(made.start, made.token.slice(0, 7))
    assert.equal(made.scope, 'read')
    // Listed without the token, and only to its owner.
    const listed = await ok<Record<string, unknown>[]>(request(owner, '/tokens'))
    assert.deepEqual(Object.keys(listed[0] ?? {}).sort(), [
      'createdAt',
      'id',
      'lastUsedAt',
      'name',
      'scope',
      'start',
    ])
    assert.equal(listed[0]?.lastUsedAt, null)
    assert.deepEqual(await ok(request(other, '/tokens')), [])
    assert.equal((await send(owner, 'POST', '/tokens', { name: ' ' })).status, 400)

    const withToken = (endpoint: string, init: RequestInit = {}, token = made.token) =>
      fetch(`${api.baseUrl}/api${endpoint}`, {
        ...init,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      })
    // It reads as its owner...
    const courses = (await (await withToken('/courses')).json()) as { id: string }[]
    assert.deepEqual(
      courses.map((c) => c.id),
      [course.id],
    )
    assert.notEqual((await ok<ApiToken[]>(request(owner, '/tokens')))[0]?.lastUsedAt, null)
    // ...but cannot change anything, nor reach tokens, the backup, files, chats or the admin pages.
    assert.equal((await withToken('/courses', { method: 'POST', body: '{"name":"X"}' })).status, 403)
    for (const endpoint of ['/tokens', '/backup', '/files', '/ai/threads', '/admin/claude-usage'])
      assert.equal((await withToken(endpoint)).status, 403, endpoint)

    // A page hidden from AI is left out of everything a token reads; the owner still sees it.
    const page = (title: string, aiVisible: boolean) =>
      ok<{ id: string }>(
        send(owner, 'POST', '/pages', {
          courseId: course.id,
          title,
          type: 'lecture',
          lectureNumber: 1,
          aiVisible,
          content: {
            type: 'doc',
            content: [
              {
                type: 'heading',
                attrs: { id: `h-${title}`, level: 2 },
                content: [{ type: 'text', text: title }],
              },
              { type: 'formula', attrs: { id: `f-${title}`, latex: 'x = 1', label: `${title} formula` } },
            ],
          },
        }),
        201,
      )
    const shared = await page('Orbitshared', true)
    const hidden = await page('Orbitsecret', false)
    const read = async <T>(endpoint: string) => {
      const response = await withToken(endpoint)
      assert.equal(response.status, 200, endpoint)
      return (await response.json()) as T
    }
    const titles = (rows: { title?: string; label?: string | null }[]) => rows.map((r) => r.title ?? r.label)
    assert.deepEqual(titles(await read(`/pages?courseId=${course.id}`)), ['Orbitshared'])
    assert.equal((await withToken(`/pages/${shared.id}`)).status, 200)
    assert.equal((await withToken(`/pages/${hidden.id}`)).status, 403)
    assert.deepEqual([...new Set(titles(await read<{ title: string }[]>('/search?q=Orbit')))].sort(), [
      'Orbitshared',
    ])
    assert.deepEqual(titles(await read('/formulas')), ['Orbitshared formula'])
    const overview = await read<{ pages: { title: string }[]; formulas: unknown[] }>(`/overview/${course.id}`)
    assert.deepEqual(titles(overview.pages), ['Orbitshared'])
    assert.equal(overview.formulas.length, 1)
    assert.equal((await ok<unknown[]>(request(owner, `/pages?courseId=${course.id}`))).length, 2)
    assert.equal((await ok<unknown[]>(request(owner, '/formulas'))).length, 2)
    assert.equal((await withToken('/courses', {}, 'nc_not-a-real-token')).status, 401)
    assert.equal((await withToken('/courses', {}, 'not-even-the-format')).status, 401)

    // Revoked by its owner only; then it no longer works.
    assert.equal((await request(other, `/tokens/${made.id}`, { method: 'DELETE' })).status, 404)
    assert.equal((await request(owner, `/tokens/${made.id}`, { method: 'DELETE' })).status, 204)
    assert.equal((await withToken('/courses')).status, 401)
  },
)
