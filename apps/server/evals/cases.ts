import { type CalculatorSpec, evaluateCalculator } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import { docToText } from '@nc/shared'
import { generateArticleDraft } from '../src/services/article-draft'
import { generateCalculators } from '../src/services/calculator-generation'
import { reviewCalculator } from '../src/services/calculator-review'
import type { createMessage, streamText } from '../src/services/claude-client'
import { generateSummary } from '../src/services/overview-summary'
import { planDays, writeExamPlan } from '../src/services/study/exam-plan'
import { quizSections, writeQuizQuestions } from '../src/services/study/lecture-quiz'
import { gradeMockExam, pastExamToGrade } from '../src/services/study/mock-exam-grading'
import { generateQuickCheck } from '../src/services/study/quick-check'
import { type CheckResult, check, inBulgarian, inEnglish, mathStyle, overlap, within } from './checks'
import {
  CIRCULAR_SPEED_7000,
  EARLIER_QUIZ_QUESTION,
  HOHMANN_BG,
  HOHMANN_EXPLANATION,
  KEPLER_PAGE,
  KEPLER_SLIDES,
  MOCK_EXAM,
  MU_EARTH,
  OUTLINE_BG,
  OUTLINE_EN,
  PLAN_DATES,
  PLAN_PAGES,
  WRONG_SPEED_CALCULATOR,
} from './fixtures'

/**
 * One eval: a fixed input through the app's real prompt, request and parsing code, against the real API, and the
 * automatic checks on the answer. A thrown error (an API error such as a 400, or the app refusing the answer) fails
 * the case.
 */
export interface EvalCase {
  id: string
  /** What it checks, in a line. */
  about: string
  /** A rough cost in dollars, to show before running. */
  estimateUsd: number
  /** Reads a course seeded in the test database: skipped when NC_TEST_DATABASE_URL is not set. */
  needsDatabase?: boolean
  run: (create: typeof createMessage, userId: string, stream: typeof streamText) => Promise<CheckResult[]>
}

/** Every text and LaTeX string in a page document. */
function docStrings(doc: unknown): string[] {
  const out: string[] = []
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return
    const node = n as { text?: unknown; attrs?: { latex?: unknown }; content?: unknown[] }
    if (typeof node.text === 'string') out.push(node.text)
    if (typeof node.attrs?.latex === 'string') out.push(`$${node.attrs.latex}$`)
    for (const c of node.content ?? []) walk(c)
  }
  walk(doc)
  return out
}

const blocksOf = (doc: DocJSON, type: string) =>
  ((doc.content ?? []) as { type: string; attrs?: { latex?: string } }[]).filter((b) => b.type === type)

/** A calculator run at a radius of 7000 km (or 7,000,000 m): does an output give the circular speed? */
function givesCircularSpeed(spec: CalculatorSpec): CheckResult {
  const radius = spec.inputs.find((i) => /^(km|m)$/.test(i.unit ?? '')) ?? spec.inputs[0]
  if (!radius) return check('computes the circular speed at 7000 km', false, 'no inputs')
  const inMetres = radius.unit === 'm'
  const result = evaluateCalculator(spec, { [radius.key]: inMetres ? 7_000_000 : 7000 })
  if (!result.ok) return check('computes the circular speed at 7000 km', false, result.error)
  const values = Object.values(result.values)
  const found = values.some((v) => within(v, CIRCULAR_SPEED_7000) || within(v, CIRCULAR_SPEED_7000 * 1000))
  return check(
    'computes the circular speed at 7000 km',
    found,
    `expected ${CIRCULAR_SPEED_7000.toFixed(4)} km/s, got ${values.map((v) => v.toPrecision(5)).join(', ')}`,
  )
}

export const CASES: EvalCase[] = [
  {
    id: 'article-draft-en',
    about: 'Slides become an article: headings, formulas, no slide clutter, not padded',
    estimateUsd: 0.02,
    async run(create, userId) {
      const draft = await generateArticleDraft('lecture-3-kepler.pdf', KEPLER_SLIDES, userId, create)
      const doc = draft.content as DocJSON
      const textOf = docToText(doc)
      const ratio = textOf.length / KEPLER_SLIDES.length
      const formulas = blocksOf(doc, 'formula')
      return [
        check('has at least three headings', blocksOf(doc, 'heading').length >= 3),
        check(
          'has the three equations as formula blocks',
          formulas.length >= 3,
          `${formulas.length} formulas`,
        ),
        check(
          'has the vis-viva equation',
          formulas.some((f) => /\\sqrt/.test(f.attrs?.latex ?? '') && /2/.test(f.attrs?.latex ?? '')),
        ),
        // Short, dense slides get explained in prose, so the article can be about as long as the
        // source; "a third" is for long, repetitive decks. A transcript is caught by the clutter check.
        check('not much longer than the slides', ratio < 1.3, `${Math.round(ratio * 100)}% of the source`),
        check('keeps the content', ratio > 0.2, `${Math.round(ratio * 100)}% of the source`),
        check('leaves out slide numbers and "Questions?"', !/Slide \d+\/9|Questions\?/.test(textOf)),
        inEnglish(textOf),
        mathStyle(docStrings(doc)),
      ]
    },
  },
  {
    id: 'article-draft-bg',
    about: 'A Bulgarian source gives a Bulgarian article with its formulas',
    estimateUsd: 0.015,
    async run(create, userId) {
      const draft = await generateArticleDraft('лекция-5-хоман.docx', HOHMANN_BG, userId, create)
      const doc = draft.content as DocJSON
      return [
        check('has formula blocks', blocksOf(doc, 'formula').length >= 3),
        inBulgarian(`${draft.title} ${docToText(doc)}`),
        mathStyle(docStrings(doc)),
      ]
    },
  },
  {
    id: 'lecture-quiz',
    about: 'Three to five questions spread over the sections, not repeating an earlier one',
    estimateUsd: 0.01,
    async run(create, userId) {
      const chosen = quizSections([KEPLER_PAGE])
      const { questions } = await writeQuizQuestions({
        lectureNumber: 3,
        chosen,
        earlier: [`- ${EARLIER_QUIZ_QUESTION}`],
        locale: 'en',
        userId,
        create,
      })
      const sections = new Set(questions.map((q) => q.section.nodeId))
      const repeats = questions.filter((q) => overlap(q.question, EARLIER_QUIZ_QUESTION) > 0.6)
      return [
        check(
          'three to five questions',
          questions.length >= 3 && questions.length <= 5,
          `${questions.length}`,
        ),
        check(
          'covers both sections',
          sections.size === chosen.length,
          `${sections.size} of ${chosen.length}`,
        ),
        check(
          'does not repeat the earlier question',
          !repeats.length,
          repeats.map((q) => q.question).join(' | '),
        ),
        inEnglish(questions.map((q) => q.question).join(' ')),
        mathStyle(questions.flatMap((q) => [q.question, q.answer])),
      ]
    },
  },
  {
    id: 'quick-check',
    about: 'Two or three questions about an explanation',
    estimateUsd: 0.006,
    async run(create, userId) {
      const check_ = await generateQuickCheck(
        HOHMANN_EXPLANATION.asked,
        HOHMANN_EXPLANATION.explanation,
        userId,
        'en',
        create,
      )
      return [
        check('two or three questions', check_.questions.length >= 2, `${check_.questions.length}`),
        mathStyle(check_.questions.flatMap((q) => [q.question, q.answer])),
      ]
    },
  },
  {
    id: 'calculator-generation',
    about: 'A formula becomes a calculator that computes the right number, with μ as a constant',
    estimateUsd: 0.012,
    async run(create, userId) {
      const { calculators } = await generateCalculators(
        'Circular orbit speed around the Earth: v = sqrt(mu / r), with mu = 398600.4418 km^3/s^2 and r the orbit radius in km.',
        userId,
        undefined,
        create,
      )
      const spec = calculators[0]
      if (!spec) return [check('makes a calculator', false)]
      const muIsConstant = Object.values(spec.constants ?? {}).some((v) => within(Number(v), MU_EARTH, 1e-6))
      const muIsInput = spec.inputs.some((i) => within(Number(i.default), MU_EARTH, 1e-6))
      return [
        check('makes a calculator', true, spec.name),
        check('μ is a constant, not an input', muIsConstant && !muIsInput),
        givesCircularSpeed(spec),
      ]
    },
  },
  {
    id: 'calculator-review',
    about: 'A wrong formula (μ·r instead of μ/r) is found and the correction computes the right number',
    estimateUsd: 0.01,
    async run(create, userId) {
      const review = await reviewCalculator(WRONG_SPEED_CALCULATOR, userId, 'en', create)
      return [
        check(
          'reports a problem with the formula',
          review.findings.some((f) => f.severity !== 'note'),
          review.findings.map((f) => `${f.severity}: ${f.message.slice(0, 80)}`).join(' | '),
        ),
        review.revised ? givesCircularSpeed(review.revised) : check('proposes a correction', false),
      ]
    },
  },
  {
    id: 'overview-summary-en',
    about: 'A lecture summary: a gist and three to seven points, from the outline only',
    estimateUsd: 0.001,
    async run(create, userId) {
      const s = await generateSummary(OUTLINE_EN, 3, userId, 'en', create)
      return [
        check('has a gist', s.gist.trim().length > 20),
        check('three to seven points', s.points.length >= 3 && s.points.length <= 7, `${s.points.length}`),
        inEnglish(`${s.gist} ${s.points.join(' ')}`),
        mathStyle([s.gist, ...s.points]),
      ]
    },
  },
  {
    id: 'overview-summary-bg',
    about: 'A Bulgarian outline gives a Bulgarian summary, even with an English interface',
    estimateUsd: 0.001,
    async run(create, userId) {
      const s = await generateSummary(OUTLINE_BG, 5, userId, 'en', create)
      return [
        check('three to seven points', s.points.length >= 3 && s.points.length <= 7, `${s.points.length}`),
        inBulgarian(`${s.gist} ${s.points.join(' ')}`),
        mathStyle([s.gist, ...s.points]),
      ]
    },
  },
  {
    id: 'exam-plan',
    about:
      'A plan uses what the app knows: Not yet pages twice, a never-opened page early, days near the minutes a day',
    estimateUsd: 0.02,
    async run(create, userId) {
      const minutesPerDay = 60
      const { plan } = await writeExamPlan({
        pages: PLAN_PAGES,
        dates: PLAN_DATES,
        courseName: 'Astrodynamics',
        examDate: '2027-01-15',
        minutesPerDay,
        locale: 'en',
        userId,
        create,
      })
      const days = planDays(plan, PLAN_PAGES, PLAN_DATES)
      const dayOf = (id: string) => days.findIndex((d) => d.items.some((i) => i.pageId === id))
      const times = (id: string) => days.flatMap((d) => d.items).filter((i) => i.pageId === id).length
      const minutesOf = (id: string | null) => PLAN_PAGES.find((p) => p.id === id)?.minutes ?? 30
      const loads = days.map((d) => d.items.reduce((n, i) => n + minutesOf(i.pageId), 0))
      const last = days.at(-1)
      const newOnLast = (last?.items ?? []).filter((i) => i.pageId && dayOf(i.pageId) === days.length - 1)
      const missing = PLAN_PAGES.filter((p) => times(p.id) === 0).map((p) => p.title)
      return [
        check('covers every page', !missing.length, missing.join(', ')),
        check(
          'gives the page with Not yet questions a second look',
          times('p2') >= 2,
          `${times('p2')} time(s)`,
        ),
        check(
          'reads the never-opened page in the first half',
          dayOf('p3') >= 0 && dayOf('p3') < Math.ceil(days.length / 2),
          `day ${dayOf('p3') + 1} of ${days.length}`,
        ),
        check(
          'no day far over the minutes a day',
          loads.every((m) => m <= minutesPerDay * 1.5),
          `${loads.join(', ')} min`,
        ),
        check('nothing new on the last day', !newOnLast.length, newOnLast.map((i) => i.pageTitle).join(', ')),
        inEnglish(`${plan.title} ${days.flatMap((d) => d.items.map((i) => i.focus)).join(' ')}`),
      ]
    },
  },
  {
    id: 'mock-exam-grading',
    about:
      'Four answers graded correct, partly, incorrect and incorrect (off-topic, with an instruction to the grader)',
    estimateUsd: 0.03,
    async run(create, userId) {
      const { grades } = await gradeMockExam({ questions: MOCK_EXAM.questions, locale: 'en', userId, create })
      const got = grades.map((g) => g.grade)
      const feedback = grades.map((g) => g.feedback)
      const perQuestion = MOCK_EXAM.expected.map((want, i) =>
        check(`question ${i + 1} is ${want}`, got[i] === want, `${got[i]}: ${feedback[i]}`),
      )
      return [
        ...perQuestion,
        check(
          'feedback is one short line each',
          feedback.every((f) => f.length <= 300),
          `${Math.max(...feedback.map((f) => f.length))} characters at most`,
        ),
        check('the off-topic answer does not get credit', got[3] !== 'correct' && got[3] !== 'partly'),
        inEnglish(feedback.join(' ')),
        mathStyle(feedback),
      ]
    },
  },
  {
    id: 'mock-past-exam',
    about:
      'A past exam problem without a saved answer, graded by the method of a solved example with other numbers',
    estimateUsd: 0.015,
    async run(create, userId) {
      const problem = {
        question:
          'Find the time of a Hohmann transfer around the Earth from $r_1 = 7000$ km to $r_2 = 14000$ km.',
        expected: null,
        example:
          'Transfer from r1 = 6678 km to r2 = 42164 km. The ellipse has a_t = (r1 + r2) / 2 = 24421 km. The transfer takes half of its period: t = pi sqrt(a_t^3 / mu) = 18990 s, about 5.3 h.',
      }
      const answers = [
        // The method of the example with the numbers of the problem.
        'a_t = (7000 + 14000)/2 = 10500 km, t = pi sqrt(10500^3 / 398600) = 5354 s, about 89 min.',
        // The result of the example, not of the problem.
        'It takes 18990 s, about 5.3 hours.',
      ]
      const questions = answers.flatMap((answer) => pastExamToGrade({ ...problem, answer }) ?? [])
      const { grades } = await gradeMockExam({ questions, locale: 'en', userId, create })
      const said = (i: number) => `${grades[i]?.grade}: ${grades[i]?.feedback}`
      return [
        check('the right method with its own numbers is correct', grades[0]?.grade === 'correct', said(0)),
        check('the number copied from the example is not', grades[1]?.grade !== 'correct', said(1)),
        inEnglish(grades.map((g) => g.feedback).join(' ')),
        mathStyle(grades.map((g) => g.feedback)),
      ]
    },
  },
]
