import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Calculator, CourseOverviewData } from '@nc/shared'
import { ApiError, createApi } from './api'
import {
  calculatorMatches,
  checkSpec,
  markdownDoc,
  orbitViewerPath,
  overviewText,
  transferViewerPath,
} from './format'

const overview: CourseOverviewData = {
  pages: [
    {
      id: 'p1',
      title: 'Kepler orbits',
      type: 'lecture',
      lectureNumber: 1,
      concepts: [
        { nodeId: 'h1', text: 'Ellipse', level: 2, definition: 'An orbit is an ellipse.', starred: true },
        { nodeId: 'h2', text: 'Foci', level: 3, definition: null, starred: false },
      ],
    },
    { id: 'p2', title: 'Constants', type: 'note', lectureNumber: null, concepts: [] },
  ],
  formulas: [
    {
      id: 'f1',
      pageId: 'p1',
      nodeId: 'f1',
      pageTitle: 'Kepler orbits',
      courseId: 'c',
      lectureNumber: 1,
      pageType: 'lecture',
      label: null,
      latex: 'T = 2\\pi',
      description: 'one orbit',
      pinned: true,
    },
  ],
  summaries: {
    course: { gist: 'Orbits.', points: ['Kepler'], outdated: false, createdAt: '', usage: null },
    'lecture:1': { gist: 'Ellipses.', points: [], outdated: true, createdAt: '', usage: null },
  },
}

test('the overview as text: summaries, concepts by level, formulas, lectures in order', () => {
  assert.equal(
    overviewText(overview),
    [
      'Course (AI summary): Orbits.',
      '  - Kepler',
      '',
      '## Lecture 1',
      'Summary (AI summary, out of date: the pages have changed since): Ellipses.',
      'Page "Kepler orbits" (lecture, id p1)',
      '  - Ellipse [key concept]: An orbit is an ellipse. (section h1)',
      '    - Foci (section h2)',
      'Formulas:',
      '  - $T = 2\\pi$ (one orbit) [pinned]',
      '',
      '## no lecture',
      'Page "Constants" (note, id p2)',
    ].join('\n'),
  )
  // One lecture leaves out the course summary.
  assert.match(overviewText(overview, 1), /^## Lecture 1/)
  assert.equal(overviewText({ pages: [], formulas: [], summaries: {} }), 'This course has no pages yet.')
})

test('calculators match any word of a query in their name, description, inputs or outputs', () => {
  const calc = {
    spec: {
      version: 1,
      name: 'Vis-viva',
      description: 'Orbital speed at a radius',
      inputs: [{ key: 'r', label: 'Radius', default: 1 }],
      outputs: [{ key: 'v', label: 'Speed', expr: 'r' }],
    },
  } as unknown as Calculator
  assert.ok(calculatorMatches(calc, 'VIS-VIVA'))
  assert.ok(calculatorMatches(calc, 'period radius'))
  assert.ok(calculatorMatches(calc, 'orbital'))
  assert.ok(!calculatorMatches(calc, 'quantum tunnelling'))
})

test('the API client: query strings, the token, and errors the user can act on', async () => {
  const seen: { url: string; auth: string | null }[] = []
  const answer = (status: number, body: unknown) =>
    (async (url: string, init?: RequestInit) => {
      seen.push({ url, auth: new Headers(init?.headers).get('authorization') })
      return new Response(JSON.stringify(body), { status })
    }) as typeof fetch
  const ok = createApi({ baseUrl: 'http://app/', token: 'nc_t', fetch: answer(200, [1]) })
  assert.deepEqual(await ok.get('/formulas', { pinned: '1', courseId: undefined }), [1])
  assert.deepEqual(seen.at(-1), { url: 'http://app/api/formulas?pinned=1', auth: 'Bearer nc_t' })
  await ok.get('/courses')
  assert.equal(seen.at(-1)?.url, 'http://app/api/courses')
  let sent: RequestInit | undefined
  const post = createApi({
    baseUrl: 'http://app',
    token: 'nc_t',
    fetch: (async (_url: string, init?: RequestInit) => {
      sent = init
      return new Response('{"id":"p"}', { status: 201 })
    }) as typeof fetch,
  })
  assert.deepEqual(await post.send('POST', '/pages', { title: 'T' }), { id: 'p' })
  assert.equal(sent?.method, 'POST')
  assert.equal(sent?.body, '{"title":"T"}')
  assert.equal(new Headers(sent?.headers).get('content-type'), 'application/json')
  assert.equal(new Headers(sent?.headers).get('authorization'), 'Bearer nc_t')

  const failing = (status: number, body: unknown) =>
    createApi({ baseUrl: 'http://app', token: 't', fetch: answer(status, body) }).get('/x')
  await assert.rejects(failing(403, { error: 'This page is not shared with AI.' }), {
    message: 'This page is not shared with AI.',
    status: 403,
  })
  await assert.rejects(failing(500, 'oops'), { message: 'Notecyclopedia answered 500.' })
  await assert.rejects(failing(401, {}), /refused the token/)
  const down = createApi({
    baseUrl: 'http://localhost:1',
    token: 't',
    fetch: (async () => {
      throw new TypeError('fetch failed')
    }) as typeof fetch,
  })
  await assert.rejects(down.get('/courses'), (error) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.message, 'Could not reach Notecyclopedia at http://localhost:1. Is the app running?')
    return true
  })
})

test('links to the orbit viewer, and pages from Markdown', () => {
  assert.equal(
    orbitViewerPath('mars', { a: 9000, e: 0.1, i: 30, raan: 10, argp: 20, nu: 5 }),
    '/orbit?body=mars&a=9000&e=0.1&i=30&raan=10&argp=20&nu=5',
  )
  assert.equal(transferViewerPath('earth', 6678, 42164), '/transfer?body=earth&r1=6678&r2=42164')
  assert.deepEqual(markdownDoc('Speed $v$.\n\n$$v = \\sqrt{\\mu/r}$$'), {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Speed ' },
          { type: 'mathInline', attrs: { latex: 'v' } },
          { type: 'text', text: '.' },
        ],
      },
      { type: 'formula', attrs: { latex: 'v = \\sqrt{\\mu/r}', pinned: false } },
    ],
  })
})

test('a calculator spec from Claude is checked and run with its defaults before it is saved', () => {
  const spec = {
    version: 1,
    name: 'Double',
    inputs: [{ key: 'x', label: 'X', default: 2 }],
    outputs: [{ key: 'y', label: 'Y', expr: '2 * x' }],
  }
  const { checked, run } = checkSpec(spec)
  assert.equal(checked.name, 'Double')
  assert.ok(run.ok)
  assert.throws(() => checkSpec({ ...spec, inputs: 'none' }), /^Error: The spec is not valid: inputs/)
  assert.throws(
    () => checkSpec({ ...spec, outputs: [{ key: 'y', label: 'Y', expr: 'nope(' }] }),
    /The (spec is not valid|calculator does not run with its defaults)/,
  )
})
