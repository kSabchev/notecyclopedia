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
async function connect(baseUrl: string, token: string, appUrl?: string) {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair()
  await createMcpServer(createApi({ baseUrl, token }), { appUrl }).connect(serverSide)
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
  'MCP server: tools read with a token, hide what AI may not see, compute exactly, and write only when allowed',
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

    // The tools, read-only but for the four that save, and the instructions for Claude.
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
        'todays_revision',
        'find_calculators',
        'run_calculator',
        'practice_problem',
        'show_orbit',
        'show_transfer',
        'save_to_page',
        'create_page',
        'save_calculator',
        'update_calculator',
        'archive_calculator',
        'complete_task',
      ],
    )
    const writing = ['save_to_page', 'create_page', 'save_calculator', 'archive_calculator', 'complete_task']
    for (const tool of tools)
      assert.deepEqual(
        [tool.annotations?.readOnlyHint, tool.annotations?.destructiveHint],
        tool.name === 'update_calculator'
          ? [false, true]
          : writing.includes(tool.name)
            ? [false, false]
            : [true, undefined],
        tool.name,
      )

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
        `Plan "Astro final" \\(exam 2099-01-01, planId [\\w-]+\\):\\n- \\[ \\] Read about ellipses — page "Kepler orbits" \\(pageId ${kepler.id}\\) \\(itemId [\\w-]+\\)`,
      ),
    )
    assert.match(revision, /- \[ \] Formulas of lecture 1 · Lecture 1 \(itemId [\w-]+\)/)
    const planId = /planId ([\w-]+)/.exec(revision)?.[1]
    const itemId = /Read about ellipses.*\(itemId ([\w-]+)\)/.exec(revision)?.[1]

    // An orbit: its key numbers, computed here, and a link to the viewer.
    const molniya = (await call('show_orbit', { a: 26600, e: 0.74, i: 63.4, argp: 270 })).text
    assert.match(molniya, /^Orbit around Earth: a = 26600 km, e = 0\.74, i = 63\.4°/)
    assert.match(molniya, /Periapsis 6916\.0 km \(altitude 537\.9 km\), apoapsis 46284\.0 km/)
    assert.match(molniya, /Period 719\.\d\d min/)
    assert.match(
      molniya,
      /Open it in the app at \/orbit\?body=earth&a=26600&e=0\.74&i=63\.4&raan=0&argp=270&nu=0$/,
    )
    assert.match((await call('show_orbit', { a: 7000, e: 1.5 })).text, /cannot be shown: e /)
    assert.match(
      (await call('show_orbit', { body: 'moon', a: 1000, e: 0 })).text,
      /below the surface of Moon/,
    )

    // An Earth satellite from its TLE: the satellite and epoch, and a viewer link that carries them.
    const iss = (
      await call('show_orbit', {
        tle: [
          'ISS (ZARYA)',
          '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927',
          '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537',
        ].join('\n'),
      })
    ).text
    assert.match(iss, /^ISS \(ZARYA\) \(NORAD 25544\), elements of 2008-09-20 12:25:40 UTC/)
    assert.match(iss, /Orbit around Earth: a = 673[01]\.\d+ km, e = 0\.0006703, i = 51\.6416°/)
    assert.match(iss, /&name=ISS\+%28ZARYA%29&epoch=2008-09-20T12%3A25%3A40\.\d+Z$/)
    assert.match(
      (
        await call('show_orbit', {
          tle: '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927',
        })
      ).text,
      /cannot be read: No TLE found/,
    )
    assert.match((await call('show_orbit', { i: 10 })).text, /Give a TLE, or at least a and e/)

    // A Hohmann transfer: the numbers computed here, and a link to the transfer viewer.
    const geo = (await call('show_transfer', { r1: 6678, r2: 42164 })).text
    assert.match(geo, /total Δv = 3\.893 km\/s/)
    assert.match(geo, /100\.7° ahead/)
    assert.match(geo, /Open it in the app at \/transfer\?body=earth&r1=6678&r2=42164$/)
    assert.match(
      (await call('show_transfer', { r1: 3000, r2: 42164 })).text,
      /cannot be shown: r1 The orbit must be above/,
    )

    // A read-only token cannot save, and says how to get one that can.
    const readOnly = await call('save_to_page', { pageId: kepler.id, heading: 'X', markdown: 'Y' })
    assert.equal(readOnly.isError, true)
    assert.match(readOnly.text, /^This token can only read\. To let Claude save, make a token that may write/)

    // A token that may write: add to a page, create one, save a calculator, tick off a task.
    const writer = await ok<{ token: string; scope: string }>(
      send(student, 'POST', '/tokens', { name: 'Claude Desktop', scope: 'write' }),
      201,
    )
    assert.equal(writer.scope, 'write')
    const w = await connect(api.baseUrl, writer.token, 'http://app.test/')
    t.after(() => w.client.close())

    const added = await w.call('save_to_page', {
      pageId: kepler.id,
      heading: 'Why ellipses',
      markdown: 'Energy fixes $a$:\n\n$$\\varepsilon = -\\frac{\\mu}{2a}$$\n\n- one\n- two',
    })
    assert.equal(
      added.text,
      `Added "Why ellipses" to the end of "Kepler orbits" (now revision 2). To undo it, restore revision 1 from the page's history.\nOpen it: http://app.test/pages/${kepler.id}`,
    )
    const after = (await w.call('read_page', { pageId: kepler.id })).text
    assert.match(after, /- Why ellipses \(sectionId [\w-]+\)/)
    assert.match(after, /Energy fixes \$a\$:/)
    assert.match(after, /\$\\varepsilon = -\\frac\{\\mu\}\{2a\}\$/)
    const history = await ok<{ revision: number; message: string | null }[]>(
      api.request(student, `/pages/${kepler.id}/revisions`),
    )
    assert.equal(history.find((r) => r.revision === 2)?.message, 'Added by Claude Desktop: Why ellipses')
    assert.deepEqual(await w.call('save_to_page', { pageId: hidden.id, heading: 'X', markdown: 'Y' }), {
      text: 'This page is not shared with AI.',
      isError: true,
    })

    const created = (
      await w.call('create_page', {
        courseId: course.id,
        title: 'Hohmann summary',
        lecture: 2,
        markdown: '# Two burns\n\nThe transfer orbit touches both circles.',
      })
    ).text
    assert.match(
      created,
      /^Created the note page "Hohmann summary" in lecture 2 \(pageId ([\w-]+)\)\.\nOpen it: http:\/\/app\.test\/pages\//,
    )
    const newId = /pageId ([\w-]+)/.exec(created)?.[1]
    const newPage = (await w.call('read_page', { pageId: newId })).text
    assert.match(newPage, /^# Hohmann summary\nLecture 2 · note/)
    assert.match(newPage, /- Two burns \(sectionId/)

    const badSpec = await w.call('save_calculator', { spec: { version: 1, name: 'Broken' } })
    assert.equal(badSpec.isError, true)
    assert.match(badSpec.text, /^The spec is not valid: inputs: /)
    const noRun = await w.call('save_calculator', {
      spec: {
        version: 1,
        name: 'Divide',
        inputs: [{ key: 'x', label: 'X', default: 0 }],
        outputs: [{ key: 'y', label: 'Y', expr: '1 / x' }],
      },
    })
    assert.match(noRun.text, /^The calculator does not run with its defaults: /)
    const savedCalc = (
      await w.call('save_calculator', {
        courseId: course.id,
        spec: {
          version: 1,
          name: 'Escape speed',
          inputs: [
            { key: 'mu', label: 'Gravitational parameter', unit: 'km³/s²', default: 398600 },
            { key: 'r', label: 'Radius', unit: 'km', default: 7000 },
          ],
          outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(2 * mu / r)', precision: 3 }],
        },
      })
    ).text
    assert.match(
      savedCalc,
      /^Saved the calculator "Escape speed" \(calculatorId ([\w-]+)\)\. With its defaults:/,
    )
    assert.match(savedCalc, /= 10\.67\d? km\/s/)
    const calcId = /calculatorId ([\w-]+)/.exec(savedCalc)?.[1]
    const stored = await ok<{ origin: string; courseId: string; spec: Record<string, unknown> }>(
      api.request(student, `/calculators/${calcId}`),
    )
    assert.deepEqual([stored.origin, stored.courseId], ['ai', course.id])

    // Changed in place: renamed, with a new formula, still in its course; the old spec comes back to put it back.
    assert.match((await w.call('update_calculator', { calculatorId: calcId })).text, /^Nothing to change/)
    const changed = (
      await w.call('update_calculator', {
        calculatorId: calcId,
        name: 'Circular speed',
        spec: {
          ...stored.spec,
          outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)', precision: 3 }],
        },
      })
    ).text
    assert.match(
      changed,
      /^Changed the calculator "Circular speed" \(calculatorId [\w-]+\)\. With its defaults:/,
    )
    assert.match(changed, /= 7\.546? km\/s/)
    assert.match(
      changed,
      /Before the change it was "Escape speed", tagged course [\w-]+, with this spec:\n\{.*sqrt\(2 \* mu \/ r\)/,
    )
    const changedCalc = await ok<{ name: string; courseId: string; origin: string }>(
      api.request(student, `/calculators/${calcId}`),
    )
    assert.deepEqual([changedCalc.name, changedCalc.courseId], ['Circular speed', course.id])
    const findIt = async (archived: boolean) => {
      const text = (await w.call('find_calculators', { query: 'circular', archived })).text
      const found = text.startsWith('[') ? (JSON.parse(text) as { calculatorId: string }[]) : []
      return found.find((c) => c.calculatorId === calcId) as
        | { calculatorId: string; createdAt: string; modifiedAt: string }
        | undefined
    }
    const listed = await findIt(false)
    assert.ok(listed)
    assert.notEqual(listed.modifiedAt, listed.createdAt)

    // Archived (out of find_calculators, found with archived: true) and restored.
    assert.match(
      (await w.call('archive_calculator', { calculatorId: calcId })).text,
      /^Archived the calculator "Circular speed"/,
    )
    assert.equal(await findIt(false), undefined)
    assert.ok(await findIt(true))
    assert.match(
      (await w.call('archive_calculator', { calculatorId: calcId, archived: false })).text,
      /^Restored the calculator "Circular speed"/,
    )

    assert.match(
      (await w.call('complete_task', { planId, itemId })).text,
      /^Ticked off "Read about ellipses" in the plan "Astro final"\. Tasks left in the plan: 1\.$/,
    )
    assert.match((await w.call('todays_revision')).text, /- \[x\] Read about ellipses/)
    assert.match((await w.call('complete_task', { planId, itemId, done: false })).text, /^Unticked/)
    assert.equal((await w.call('complete_task', { planId, itemId: 'nope' })).text, 'Task not found')

    // A wrong token: every tool says what to do.
    const stranger = await connect(api.baseUrl, 'nc_wrong')
    t.after(() => stranger.client.close())
    const refused = await stranger.call('list_courses')
    assert.equal(refused.isError, true)
    assert.match(refused.text, /refused the token/)
  },
)
