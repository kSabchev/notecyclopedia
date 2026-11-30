import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
// The API's own test harness: the real routes on the test database.
import { startTestApi } from '../../server/src/testing/api'
import { testDatabaseUrl } from '../../server/src/testing/database'
import { createApi } from './api'
import { INSTRUCTIONS, createMcpServer } from './tools'

/** An MCP client connected in-process to the server, reading the API with `token`. */
async function connect(baseUrl: string, token: string) {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair()
  await createMcpServer(createApi({ baseUrl, token })).connect(serverSide)
  const client = new Client({ name: 'test', version: '1.0.0' })
  await client.connect(clientSide)
  /** A tool's text, and whether it is an error. */
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = (await client.callTool({ name, arguments: args })) as {
      content: { type: string; text: string }[]
      isError?: boolean
    }
    return { text: result.content.map((c) => c.text).join('\n'), isError: !!result.isError }
  }
  return { client, call }
}

test(
  'MCP server: every tool reads the API with a token, hides what AI may not see, and computes exactly',
  { skip: !testDatabaseUrl, timeout: 90_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { send, ok } = api
    const student = await api.signup('student')
    const course = await api.createCourse(student, 'Astrodynamics')
    const text = (s: string) => ({ type: 'text', text: s })
    const kepler = await api.createPage(student, {
      courseId: course.id,
      title: 'Kepler orbits',
      lectureNumber: 1,
      content: [
        { type: 'heading', attrs: { id: 'h-ellipse', level: 2 }, content: [text('Ellipse')] },
        {
          type: 'paragraph',
          content: [text('An orbit is an ellipse with the body at a focus. More detail.')],
        },
        { type: 'formula', attrs: { id: 'f-r', latex: 'r = a(1 - e^2)', label: 'Orbit equation' } },
        { type: 'heading', attrs: { id: 'h-energy', level: 2 }, content: [text('Energy')] },
        { type: 'paragraph', content: [text('Specific energy is constant along the orbit.')] },
      ],
    })
    const hidden = await api.createPage(student, {
      courseId: course.id,
      title: 'Private diary',
      lectureNumber: 1,
      aiVisible: false,
      content: [{ type: 'paragraph', content: [text('Ellipse secrets')] }],
    })
    const calc = await api.createCalculator(student, 'Circular speed', { courseId: course.id })
    await api.createCalculator(student, 'Old speed', { archivedAt: null })
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Sofia' })
    await ok(
      send(student, 'POST', '/study/plans/import', {
        courseId: course.id,
        plan: {
          format: 'notecyclopedia-exam-plan',
          version: 1,
          title: 'Astro final',
          examDate: '2099-01-01',
          days: [
            {
              date: today,
              items: [
                { focus: 'Read about ellipses', page: { id: kepler.id, title: 'Kepler orbits' } },
                { focus: 'Formulas of lecture 1', lectureNumber: 1 },
              ],
            },
          ],
        },
      }),
      201,
    )
    const { token } = await ok<{ token: string }>(send(student, 'POST', '/tokens', { name: 'MCP test' }), 201)
    const { client, call } = await connect(api.baseUrl, token)
    t.after(() => client.close())

    // The tools, all read-only, and the instructions for Claude.
    assert.equal(client.getInstructions(), INSTRUCTIONS)
    const { tools } = await client.listTools()
    assert.deepEqual(
      tools.map((tool) => tool.name),
      [
        'list_courses',
        'list_pages',
        'search_notes',
        'read_page',
        'course_overview',
        'list_formulas',
        'find_calculators',
        'run_calculator',
        'practice_problem',
        'todays_revision',
      ],
    )
    assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint === true))

    assert.match((await call('list_courses')).text, new RegExp(`Astrodynamics \\(id ${course.id}, owner\\)`))
    const pages = (await call('list_pages', { courseId: course.id })).text
    assert.match(pages, /Lecture 1 · lecture · "Kepler orbits"/)
    assert.doesNotMatch(pages, /Private diary/)

    const found = (await call('search_notes', { query: 'Ellipse' })).text
    assert.match(
      found,
      new RegExp(`section "Ellipse" of "Kepler orbits" \\(pageId ${kepler.id}, sectionId h-ellipse\\)`),
    )
    assert.doesNotMatch(found, /Private diary|secrets/)

    const page = (await call('read_page', { pageId: kepler.id })).text
    assert.match(page, /^# Kepler orbits\nLecture 1 · lecture/)
    assert.match(page, /- Ellipse \(sectionId h-ellipse\)/)
    assert.match(page, /\$r = a\(1 - e\^2\)\$/)
    const section = (await call('read_page', { pageId: kepler.id, sectionId: 'h-energy' })).text
    assert.match(section, /Specific energy/)
    assert.doesNotMatch(section, /An orbit is an ellipse/)
    assert.equal((await call('read_page', { pageId: kepler.id, sectionId: 'nope' })).isError, true)
    const secret = await call('read_page', { pageId: hidden.id })
    assert.deepEqual(secret, { text: 'This page is not shared with AI.', isError: true })

    const overview = (await call('course_overview', { courseId: course.id })).text
    assert.match(overview, /## Lecture 1\nPage "Kepler orbits"/)
    assert.match(
      overview,
      /- Ellipse: An orbit is an ellipse with the body at a focus\. \(section h-ellipse\)/,
    )
    assert.match(overview, /Formulas:\n {2}- Orbit equation: \$r = a\(1 - e\^2\)\$/)
    assert.equal(
      (await call('course_overview', { courseId: course.id, lecture: 4 })).text,
      'No pages for this lecture.',
    )

    assert.match(
      (await call('list_formulas', { courseId: course.id })).text,
      new RegExp(`\\[Lecture 1\\] Orbit equation: .* — page "Kepler orbits" \\(pageId ${kepler.id}\\)`),
    )
    assert.equal((await call('list_formulas', { pinnedOnly: true })).text, 'No formulas found.')

    // Calculators: found by topic, and run exactly here.
    const calculators = JSON.parse((await call('find_calculators', { query: 'speed' })).text) as {
      calculatorId: string
    }[]
    assert.ok(calculators.some((c) => c.calculatorId === calc.id))
    assert.match((await call('find_calculators', { query: 'quantum' })).text, /^No calculator matches/)
    const run = (await call('run_calculator', { calculatorId: calc.id, inputs: [{ key: 'r', value: 7000 }] }))
      .text
    assert.match(run, /Calculator "Circular speed" with r = 7000 km\./)
    assert.match(run, /7\.546/)
    const wrong = await call('run_calculator', { calculatorId: calc.id, inputs: [{ key: 'x', value: 1 }] })
    assert.deepEqual(wrong, { text: 'Unknown input "x". The inputs are: r.', isError: true })

    // A practice problem: the same seed gives the same numbers, with the answer for the tutor.
    const problem = (await call('practice_problem', { calculatorId: calc.id, seed: 42 })).text
    assert.match(problem, /seed 42/)
    assert.match(problem, /Given: Radius r = [\d.]+ km\.\nFind: Speed v in km\/s\./)
    assert.match(problem, /For you only, until the student has answered/)
    assert.equal((await call('practice_problem', { calculatorId: calc.id, seed: 42 })).text, problem)
    assert.match((await call('practice_problem', { calculatorId: calc.id })).text, /seed \d+/)

    const revision = (await call('todays_revision')).text
    assert.match(
      revision,
      new RegExp(
        `Plan "Astro final" \\(exam 2099-01-01\\):\\n- \\[ \\] Read about ellipses — page "Kepler orbits" \\(pageId ${kepler.id}\\)`,
      ),
    )
    assert.match(revision, /- \[ \] Formulas of lecture 1 · Lecture 1/)

    // A wrong token: every tool says what to do.
    const stranger = await connect(api.baseUrl, 'nc_wrong')
    t.after(() => stranger.client.close())
    const refused = await stranger.call('list_courses')
    assert.equal(refused.isError, true)
    assert.match(refused.text, /refused the token/)
  },
)
