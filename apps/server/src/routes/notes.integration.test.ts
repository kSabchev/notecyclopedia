import assert from 'node:assert/strict'
import { test } from 'node:test'
import unzipper from 'unzipper'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'readable ZIP contains current courses and only referenced images',
  { skip: !testDatabaseUrl },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const owner = await api.signup('owner')
    const reader = await api.signup('reader')
    const shared = await api.courseWith(owner, '../Mechanics', [[reader, 'viewer']])
    const hidden = await api.createCourse(owner, 'Private')
    await api.createPage(owner, { courseId: hidden.id, title: 'Not shared' })
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    )
    const [image] = await api.ok<{ id: string }[]>(
      api.upload(owner, shared.id, [
        { name: 'diagram.png', body: png, type: 'image/png' },
        { name: 'unused.png', body: png, type: 'image/png' },
      ]),
      201,
    )
    assert.ok(image)
    const imageNode = { type: 'image', attrs: { fileId: image.id, caption: 'Sketch' } }
    await api.createPage(owner, { courseId: shared.id, title: '../Сила', content: [imageNode, imageNode] })
    await api.createPage(owner, { courseId: shared.id, title: '../Сила' })
    const read = async () => {
      const response = await api.request(reader, '/backup/notes?locale=bg')
      assert.equal(response.status, 200)
      return unzipper.Open.buffer(Buffer.from(await response.arrayBuffer()))
    }
    const zip = await read()
    const paths = zip.files.map((f) => f.path)
    assert.equal(new Set(paths).size, 4)
    assert.equal(paths.length, 4)
    assert.ok(paths.every((p) => !p.includes('..') && !p.includes('Private')))
    const pages = zip.files.filter((f) => f.path.endsWith('Сила.md'))
    assert.equal(pages.length, 2)
    const texts = await Promise.all(pages.map(async (f) => (await f.buffer()).toString()))
    assert.ok(texts.join('').includes(`![Sketch](<../images/${image.id}.png>)`))
    assert.deepEqual(await zip.files.find((f) => f.path.endsWith('.png'))?.buffer(), png)
    assert.equal(
      (await api.request(owner, `/courses/${shared.id}/members/${reader.id}`, { method: 'DELETE' })).status,
      204,
    )
    assert.deepEqual(
      (await read()).files.map((f) => f.path),
      ['README.md'],
    )
  },
)
