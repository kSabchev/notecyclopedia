import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ApiToken } from '@nc/shared'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'personal access tokens: made and revoked when signed in; they read, and write only what they may',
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

    // A read token cannot save, and says how to get one that can.
    const append = (pageId: string, token: string) =>
      withToken(
        `/pages/${pageId}/append`,
        { method: 'POST', body: JSON.stringify({ heading: 'Why', markdown: 'Because $x = 1$.' }) },
        token,
      )
    const refused = await append(shared.id, made.token)
    assert.equal(refused.status, 403)
    assert.match(((await refused.json()) as { error: string }).error, /^This token can only read\./)

    // A token that may write makes only the listed changes, as its owner, and names itself in the page history.
    assert.equal((await send(owner, 'POST', '/tokens', { name: 'X', scope: 'admin' })).status, 400)
    const writer = await ok<ApiToken & { token: string }>(
      send(owner, 'POST', '/tokens', { name: 'Claude Code', scope: 'write' }),
      201,
    )
    assert.equal(writer.scope, 'write')
    const appended = await append(shared.id, writer.token)
    assert.equal(appended.status, 200)
    assert.equal(((await appended.json()) as { revision: number }).revision, 2)
    const history = await ok<{ revision: number; message: string; authorId: string }[]>(
      request(owner, `/pages/${shared.id}/revisions`),
    )
    assert.equal(history.find((r) => r.revision === 2)?.message, 'Added by Claude Code: Why')
    assert.equal((await append(hidden.id, writer.token)).status, 403)
    const created = await withToken(
      '/pages',
      {
        method: 'POST',
        body: JSON.stringify({ courseId: course.id, title: 'From Claude', aiVisible: false }),
      },
      writer.token,
    )
    assert.equal(created.status, 201)
    const createdPage = (await created.json()) as { id: string; aiVisible: boolean }
    assert.equal(createdPage.aiVisible, true, 'A page an AI made is one it may read back')
    const [first] = await ok<{ message: string }[]>(request(owner, `/pages/${createdPage.id}/revisions`))
    assert.equal(first?.message, 'Created by Claude Code')
    // It may change and archive a calculator, but not delete one.
    const spec = {
      version: 1,
      name: 'Speed',
      inputs: [{ key: 'r', label: 'Radius', default: 2 }],
      outputs: [{ key: 'v', label: 'Speed', expr: 'r * 2' }],
    }
    const calc = await ok<{ id: string }>(send(owner, 'POST', '/calculators', { spec }), 201)
    const changed = await withToken(
      `/calculators/${calc.id}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          spec: { ...spec, name: 'Circular speed' },
          courseId: course.id,
          lectureNumber: 1,
        }),
      },
      writer.token,
    )
    assert.equal(changed.status, 200)
    const renamed = (await changed.json()) as { name: string; createdAt: string; updatedAt: string }
    assert.equal(renamed.name, 'Circular speed')
    assert.notEqual(renamed.updatedAt, renamed.createdAt)
    const archived = await withToken(
      `/calculators/${calc.id}/archive`,
      { method: 'PATCH', body: '{"archived":true}' },
      writer.token,
    )
    assert.notEqual(((await archived.json()) as { archivedAt: string | null }).archivedAt, null)
    assert.equal((await withToken(`/calculators/${calc.id}`, { method: 'DELETE' }, writer.token)).status, 403)
    for (const [method, endpoint] of [
      ['PUT', `/pages/${shared.id}`],
      ['DELETE', `/pages/${shared.id}`],
      ['POST', `/pages/${shared.id}/move`],
      ['POST', `/pages/${shared.id}/revisions/1/restore`],
      ['POST', '/courses'],
      ['DELETE', `/courses/${course.id}`],
      ['POST', '/study/plans/import'],
      ['POST', '/tokens'],
    ] as const) {
      const response = await withToken(endpoint, { method, body: '{}' }, writer.token)
      assert.equal(response.status, 403, `${method} ${endpoint}`)
    }
    // Signed in, the same addition is yours.
    assert.equal(
      (await send(owner, 'POST', `/pages/${hidden.id}/append`, { heading: 'Mine', markdown: 'x' })).status,
      200,
    )
    const hiddenHistory = await ok<{ revision: number; message: string }[]>(
      request(owner, `/pages/${hidden.id}/revisions`),
    )
    assert.equal(hiddenHistory.find((r) => r.revision === 2)?.message, 'Added by you: Mine')

    // Revoked by its owner only; then it no longer works.
    assert.equal((await request(other, `/tokens/${made.id}`, { method: 'DELETE' })).status, 404)
    assert.equal((await request(owner, `/tokens/${made.id}`, { method: 'DELETE' })).status, 204)
    assert.equal((await withToken('/courses')).status, 401)
  },
)
