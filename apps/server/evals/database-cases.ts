import type { DocJSON } from '@nc/doc'
import { parsePageLink } from '@nc/doc'
import { type AiMode, type WidgetAttrs, docToText } from '@nc/shared'
import { calculatorLibrary } from '../src/services/calculator-library'
import { streamAnswer } from '../src/services/chat'
import type { createMessage, streamText } from '../src/services/claude-client'
import { generateDailyQuestion } from '../src/services/daily-question'
import { type RetrievedChunk, retrieve } from '../src/services/retrieval'
import { generateTopicHub } from '../src/services/topic-hub'
import type { EvalCase } from './cases'
import { type CheckResult, check, inBulgarian, inEnglish, mathStyle, overlap } from './checks'
import { type SeededCourse, withCourse } from './course'
import { KEPLER_PAGE, MU_EARTH, ROCKET_PAGE_BG } from './fixtures'

/** The features that read the notes themselves, on a course seeded in the test database for each case. */

interface ChatAnswer {
  text: string
  sources: RetrievedChunk[]
  widgets: WidgetAttrs[]
  tools: string[]
}

/** One question in the AI portal, as the app answers it: sources retrieved from the notes, tools run by the app. */
async function ask(
  course: SeededCourse,
  question: string,
  calls: { create: typeof createMessage; stream: typeof streamText },
  mode: AiMode = 'ask',
): Promise<ChatAnswer> {
  const sources = await retrieve(question, course.userId, {
    courseIds: [course.courseId],
    create: calls.create,
  })
  const answer: ChatAnswer = { text: '', sources, widgets: [], tools: [] }
  for await (const event of streamAnswer({
    mode,
    history: [{ role: 'user', content: question }],
    sources,
    userId: course.userId,
    calculators: calculatorLibrary(course.userId),
    stream: calls.stream,
  })) {
    if ('text' in event) answer.text += event.text
    else if ('widget' in event) answer.widgets.push(event.widget)
    else answer.tools.push(event.activity.tool)
  }
  return answer
}

/** The numbers of the sources an answer cites as [n]. */
export const citedSources = (text: string) => [
  ...new Set(
    [...text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)].flatMap((m) => (m[1] ?? '').split(',').map(Number)),
  ),
]

/** The numbers in a text, with a decimal point or comma; LaTeX writes a decimal comma as `7{,}367`. */
const numbersIn = (text: string) =>
  [...text.replace(/\{([.,])\}/g, '$1').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) =>
    Number(m[0].replace(',', '.')),
  )

/** Whether a text gives a value, to three significant digits. */
export const states = (text: string, value: number) =>
  numbersIn(text).some((n) => Math.abs(n - value) <= Math.abs(value) * 0.001)

/** An answer from a lecture in the other language: found, cited, with its reason, in the question's language. */
function crossLanguage(
  { text, sources }: Pick<ChatAnswer, 'text' | 'sources'>,
  pageId: string | undefined,
  [reason, language]: [RegExp, CheckResult],
): CheckResult[] {
  const place = sources.findIndex((s) => s.sourceId === pageId) + 1
  return [
    check('the lecture was retrieved', place > 0, sources.map((s) => s.title).join(', ') || 'nothing found'),
    check('cites it', place > 0 && citedSources(text).includes(place)),
    check('gives the reason from the notes', reason.test(text), text.slice(0, 300)),
    language,
    mathStyle([text]),
  ]
}

export const DATABASE_CASES: EvalCase[] = [
  {
    id: 'chat-sources',
    about: 'A question covered by the notes is answered from them, citing the right page as [n]',
    estimateUsd: 0.015,
    needsDatabase: true,
    run: (create, _userId, stream) =>
      withCourse(async (course) => {
        const { text, sources } = await ask(
          course,
          'Why is a planet fastest at periapsis, according to my lecture?',
          { create, stream },
        )
        const cited = citedSources(text)
        const kepler = sources.findIndex((s) => s.sourceId === course.pages[0]?.id) + 1
        return [
          check('the lecture was retrieved', kepler > 0, sources.map((s) => s.title).join(', ')),
          check(
            'cites the lecture it comes from',
            cited.includes(kepler),
            `cites ${cited.join(', ') || 'none'}`,
          ),
          check(
            'cites only sources it was given',
            cited.every((n) => n >= 1 && n <= sources.length),
            `${cited.join(', ')} of ${sources.length}`,
          ),
          check('gives the reason from the notes', /area/i.test(text)),
          inEnglish(text),
          mathStyle([text]),
        ]
      }),
  },
  {
    id: 'chat-bulgarian-question',
    about:
      'A question in Bulgarian finds the English lecture, and is answered in Bulgarian with its citation',
    estimateUsd: 0.015,
    needsDatabase: true,
    run: (create, _userId, stream) =>
      withCourse(async (course) => {
        const { text, sources } = await ask(
          course,
          'Защо планетата се движи най-бързо в най-близката си точка до Слънцето според лекцията ми?',
          { create, stream },
        )
        return crossLanguage({ text, sources }, course.pages[0]?.id, [/площ|лиц/i, inBulgarian(text)])
      }),
  },
  {
    id: 'chat-english-question',
    about: 'A question in English finds the Bulgarian lecture, and is answered in English with its citation',
    estimateUsd: 0.015,
    needsDatabase: true,
    run: (create, _userId, stream) =>
      withCourse(
        async (course) => {
          const { text, sources } = await ask(
            course,
            'According to my lecture, why does a multistage rocket reach a higher speed than a single stage?',
            { create, stream },
          )
          return crossLanguage({ text, sources }, course.pages[1]?.id, [/tank|mass/i, inEnglish(text)])
        },
        [KEPLER_PAGE, ROCKET_PAGE_BG],
      ),
  },
  {
    id: 'chat-not-in-notes',
    about: 'A question the notes do not cover is answered without a citation, and says so',
    estimateUsd: 0.015,
    needsDatabase: true,
    run: (create, _userId, stream) =>
      withCourse(async (course) => {
        const { text } = await ask(
          course,
          'What do my notes say about the Tsiolkovsky rocket equation and mass ratios?',
          { create, stream },
        )
        const cited = citedSources(text)
        return [
          check(
            'says the notes do not cover it',
            /\b(not|n['’]t|no)\b[^.]{0,120}\b(notes?|sources?|cover|mention|contain)|\b(notes?|sources?)\b[^.]{0,80}\b(not|n['’]t|no)\b/i.test(
              text,
            ),
            text.slice(0, 160),
          ),
          // It may cite a page to say what the notes do cover, but not for the rocket equation itself.
          check(
            'does not cite the notes for the equation',
            !text.split(/\n/).some((line) => /\\ln|ln\(|v_e|I_\{?sp/.test(line) && citedSources(line).length),
            `cites ${cited.join(', ') || 'none'}`,
          ),
          inEnglish(text),
        ]
      }),
  },
  {
    id: 'chat-calculator',
    about: 'A number is computed by the saved calculator, not by the model, and quoted as it came out',
    estimateUsd: 0.02,
    needsDatabase: true,
    run: (create, _userId, stream) =>
      withCourse(async (course) => {
        // Not a round radius, so the value cannot be a remembered one.
        const radius = 7345
        const { text, widgets, tools } = await ask(
          course,
          `Каква е скоростта на спътник по кръгова орбита около Земята с радиус ${radius} km?`,
          { create, stream },
        )
        const run = widgets.find((w) => w.kind === 'calculator')
        const speed = Math.sqrt(MU_EARTH / radius)
        return [
          check('runs the saved calculator', tools.includes('run_calculator'), tools.join(', ')),
          check(
            'with the radius asked about',
            run?.kind === 'calculator' && run.spec.inputs.some((i) => i.default === radius),
          ),
          check(
            'states its result',
            states(text, speed),
            `expected ${speed.toFixed(3)} km/s in: ${text.slice(0, 400)}`,
          ),
          inBulgarian(text),
          mathStyle([text]),
        ]
      }),
  },
  {
    id: 'daily-question',
    about: 'A question on a section of the recent lectures, and a second one that is not the same',
    estimateUsd: 0.012,
    needsDatabase: true,
    run: (create) =>
      withCourse(async (course) => {
        const options = { courseId: course.courseId, locale: 'en', onDemand: true } as const
        const first = await generateDailyQuestion(course.userId, '2027-01-08', options, create)
        const second = await generateDailyQuestion(course.userId, '2027-01-08', options, create)
        const both = [first, second]
        return [
          check(
            'about pages of the course',
            both.every((q) => course.pages.some((p) => p.id === q.pageId)),
          ),
          check('on different topics', first.topic !== second.topic, `${first.topic} | ${second.topic}`),
          check(
            'not the same question twice',
            overlap(first.question, second.question) < 0.6,
            both.map((q) => q.question).join(' | '),
          ),
          mathStyle(both.flatMap((q) => [q.question, q.answer])),
        ]
      }),
  },
  {
    id: 'topic-hub',
    about:
      'A topic hub from the course: an overview, formulas, and links that lead to the lecture on the topic',
    estimateUsd: 0.02,
    needsDatabase: true,
    run: (create) =>
      withCourse(async (course) => {
        const { content, targets } = await generateTopicHub(
          course.courseId,
          'Hohmann transfer',
          course.userId,
          'en',
          create,
        )
        const links: string[] = []
        const walk = (n: unknown) => {
          const node = n as { marks?: { attrs?: { href?: unknown } }[]; content?: unknown[] }
          for (const mark of node.marks ?? []) {
            const link = parsePageLink(mark.attrs?.href)
            if (link) links.push(link.pageId)
          }
          for (const child of node.content ?? []) walk(child)
        }
        walk(content)
        const text = docToText(content as DocJSON)
        return [
          check('sections to link to were found', targets > 0, `${targets}`),
          check(
            'links to the lecture on it',
            links.includes(course.pages[1]?.id ?? ''),
            `${links.length} links`,
          ),
          check(
            'has the transfer ellipse’s semi-major axis or a burn as a formula',
            /\$[^$]*(r_1|r_2|\\Delta)[^$]*\$/.test(text),
          ),
          inEnglish(text),
          mathStyle([text]),
        ]
      }),
  },
]
