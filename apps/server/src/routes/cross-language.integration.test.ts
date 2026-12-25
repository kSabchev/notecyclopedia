import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AiStreamEvent } from '@nc/shared'
import { startTestApi } from '../testing/api'
import type { FakeReply } from '../testing/claude'
import { claudeEnv, fakeClaude } from '../testing/claude'
import { testDatabaseUrl } from '../testing/database'

test(
  'a question in one language finds notes in the other',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    let words: FakeReply = {}
    const fake = await fakeClaude(t, (request) => {
      const tools = (request.tools ?? []) as { name: string }[]
      if (tools.some((tool) => tool.name === 'search_words')) return words
      if (tools.some((tool) => tool.name === 'draft_topic_hub'))
        return {
          tools: [
            {
              name: 'draft_topic_hub',
              input: {
                overview: 'Преглед.',
                formulasHeading: 'Формули',
                formulas: [],
                coveredHeading: 'Къде е',
                covered: [{ ref: 'R1', note: 'Лекцията' }],
              },
            },
          ],
        }
      return { text: 'Done' }
    })
    const api = await startTestApi(t, testDatabaseUrl, { env: { ...claudeEnv(fake), VOYAGE_API_KEY: '' } })
    const student = await api.signup('student')
    const outsider = await api.signup('outsider')
    const paragraph = (text: string) => [{ type: 'paragraph', content: [{ type: 'text', text }] }]
    const lecture = (actor: typeof student, courseId: string, title: string, text: string, extra = {}) =>
      api.createPage(actor, { courseId, title, lectureNumber: 1, content: paragraph(text), ...extra })
    const english = await api.createCourse(student, 'English')
    const kepler = await lecture(
      student,
      english.id,
      'Orbital periods',
      'The orbital period grows with the semi-major axis of the ellipse.',
    )
    await lecture(student, english.id, 'Hidden', 'A hidden note about the orbital period of the exam.', {
      aiVisible: false,
    })
    const bulgarian = await api.createCourse(student, 'Bulgarian')
    await lecture(student, bulgarian.id, 'Преход', 'Преходът на Хоман използва два импулса между орбити.')
    const elsewhere = await api.createCourse(outsider, 'Elsewhere')
    await lecture(outsider, elsewhere.id, 'Theirs', 'The orbital period in the notes of another student.')

    const wordCalls = () =>
      fake.requests.filter((r) => ((r.tools ?? []) as { name: string }[])[0]?.name === 'search_words')
    const ask = async (message: string, courseIds: string[]) => {
      const response = await api.send(student, 'POST', '/ai/chat', { mode: 'ask', message, courseIds })
      assert.equal(response.status, 200)
      const events = (await response.text())
        .split('\n\n')
        .filter((line) => line.startsWith('data: '))
        .map((line) => JSON.parse(line.slice(6)) as AiStreamEvent)
      const cited = events.find((e) => e.type === 'citations')
      const usage = events.find((e) => e.type === 'usage')
      return {
        titles: cited?.type === 'citations' ? cited.citations.map((c) => c.title) : [],
        models: usage?.type === 'usage' ? usage.usage.models : [],
        prompt: JSON.stringify(fake.requests.at(-1)),
      }
    }
    const say = (...list: string[]) => {
      words = { tools: [{ name: 'search_words', input: { words: list } }] }
    }

    await t.test('a Bulgarian question finds the English lecture, and only what you may read', async () => {
      say('orbit', 'period')
      const { titles, models, prompt } = await ask('От какво зависи времето за една обиколка?', [
        english.id,
        // Not a course of this student.
        elsewhere.id,
      ])
      assert.deepEqual(titles, ['Orbital periods'])
      assert.ok(!prompt.includes('hidden note') && !prompt.includes('another student'))
      assert.equal(wordCalls().length, 1)
      assert.match(JSON.stringify(wordCalls()[0]), /English words/)
      assert.ok(models.includes('claude-haiku-5-5'), 'its cost is part of the answer’s')
    })

    await t.test('an English question finds the Bulgarian lecture', async () => {
      say('преход', 'импулс')
      const { titles, prompt } = await ask('How many burns does it take?', [bulgarian.id])
      // Beside the question, after the Bulgarian sources: they once pulled the answer into Bulgarian.
      assert.match(prompt, /<\/sources>.*The user writes in English: reply in English.*How many burns/)
      assert.deepEqual(titles, ['Преход'])
      assert.match(JSON.stringify(wordCalls().at(-1)), /Bulgarian words/)
    })

    await t.test('nothing is asked when the notes are in the language of the question', async () => {
      const before = wordCalls().length
      assert.deepEqual((await ask('What does the orbital period depend on?', [english.id])).titles, [
        'Orbital periods',
      ])
      assert.deepEqual((await ask('Колко импулса използва преходът?', [bulgarian.id])).titles, ['Преход'])
      assert.equal(wordCalls().length, before)
    })

    await t.test('a failed or useless answer leaves the search as it was', async () => {
      words = { text: 'I would rather not.' }
      assert.deepEqual((await ask('Какво е период по Кеплер?', [english.id])).titles, [])
      say('&', '!', '(')
      assert.deepEqual((await ask('Какво е период по Кеплер?', [english.id])).titles, [])
    })

    await t.test('a topic hub in Bulgarian links to the English lecture', async () => {
      say('orbital', 'period')
      const before = wordCalls().length
      const hub = await api.ok<{ content: unknown; targets: number }>(
        api.send(student, 'POST', '/ai/topic-hub', { courseId: english.id, topic: 'Период', locale: 'bg' }),
      )
      assert.equal(hub.targets, 1)
      assert.ok(JSON.stringify(hub.content).includes(kepler.id))
      assert.equal(wordCalls().length, before + 1, 'asked once for both searches')
    })
  },
)
