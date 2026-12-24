import { sectionOf } from '@nc/doc'
import {
  type Course,
  type CourseOverviewData,
  type Formula,
  type Page,
  type PageSummary,
  type SearchHit,
  type TodaysRevision,
  docToText,
  pageConcepts,
} from '@nc/shared'
import { z } from 'zod'
import { MAX_PAGE_TEXT, byLecture, formulaLine, lectureLabel, overviewText } from '../format'
import type { ToolContext } from './context'

/** Tools that read: courses, pages, search, the course overview, formulas and today's revision. */
export function registerReadTools({ api, tool, open, id, lectureArg, calculator }: ToolContext) {
  tool(
    'list_courses',
    'List courses',
    'The courses the student belongs to, with their ids.',
    {},
    async () => {
      const courses = await api.get<Course[]>('/courses')
      if (!courses.length) return 'The student has no courses yet.'
      return courses.map((c) => `- ${c.name} (id ${c.id}, ${c.role})`).join('\n')
    },
  )

  tool(
    'list_pages',
    'List pages',
    "A course's pages (lectures, seminars, theory, notes, sources) by lecture, with their ids.",
    { courseId: id('From list_courses'), lecture: lectureArg },
    async ({ courseId, lecture }) => {
      const pages = (await api.get<PageSummary[]>('/pages', { courseId, limit: 500 }))
        .filter((p) => lecture === undefined || p.lectureNumber === lecture)
        .sort((a, b) => byLecture(a.lectureNumber, b.lectureNumber))
      if (!pages.length) return 'No pages found.'
      return pages
        .map((p) => `- ${lectureLabel(p.lectureNumber)} · ${p.type} · "${p.title}" (id ${p.id})`)
        .join('\n')
    },
  )

  tool(
    'search_notes',
    'Search notes',
    'Search all the student\'s notes by keywords: page sections ("term", with the section id), pages, files and calculators.',
    { query: z.string().trim().min(1).max(200).describe('A few keywords, in the language of the notes') },
    async ({ query }) => {
      const hits = await api.get<SearchHit[]>('/search', { q: query })
      if (!hits.length) return 'Nothing matches. Try other words, or list_pages.'
      return hits
        .slice(0, 25)
        .map((h) => {
          if (h.kind === 'term')
            return `- section "${h.title}" of "${h.snippet}" (pageId ${h.id}, sectionId ${h.anchor})`
          if (h.kind === 'page')
            return `- page "${h.title}" (pageId ${h.id}): ${h.snippet.replace(/\s+/g, ' ')}`
          if (h.kind === 'calculator') return `- calculator "${h.title}" (calculatorId ${h.id})`
          return `- file "${h.title}"`
        })
        .join('\n')
    },
  )

  tool(
    'read_page',
    'Read a page',
    'Read a page of notes as text (formulas as $LaTeX$), or only one of its sections. Lists the sections with their ids.',
    {
      pageId: id('From search_notes, list_pages or course_overview'),
      sectionId: z.string().max(100).optional().describe('Only this section (a heading id from the list)'),
    },
    async ({ pageId, sectionId }) => {
      const page = await api.get<Page>(`/pages/${pageId}`)
      const sections = pageConcepts(page.content)
      if (sectionId && !sections.some((s) => s.nodeId === sectionId))
        throw new Error(
          `No section ${sectionId} on this page. Its sections are listed by read_page without one.`,
        )
      let text = docToText(sectionId ? sectionOf(page.content, sectionId) : page.content)
      if (text.length > MAX_PAGE_TEXT)
        text = `${text.slice(0, MAX_PAGE_TEXT)}\n… (cut here: read one section at a time for the rest)`
      return [
        `# ${page.title}`,
        `${lectureLabel(page.lectureNumber)} · ${page.type} · course ${page.courseId}`,
        ...(sections.length
          ? [
              'Sections:',
              ...sections.map((s) => `${'  '.repeat(s.level - 1)}- ${s.text} (sectionId ${s.nodeId})`),
            ]
          : []),
        '',
        text || '(This page is empty.)',
      ].join('\n')
    },
  )

  tool(
    'course_overview',
    'Course overview',
    "A course at a glance, lecture by lecture: each page's concepts (headings with their first sentence), the formulas, and AI summaries where the student made them. Starred concepts and pinned formulas are the student's key ones.",
    { courseId: id('From list_courses'), lecture: lectureArg },
    async ({ courseId, lecture }) =>
      overviewText(await api.get<CourseOverviewData>(`/overview/${courseId}`), lecture),
  )

  tool(
    'list_formulas',
    'List formulas',
    "The formulas in the student's notes, with their labels and pages; optionally of one course or lecture, or only the pinned (key) ones.",
    {
      courseId: id('Only this course').optional(),
      lecture: lectureArg,
      pinnedOnly: z.boolean().optional().describe('Only the formulas the student pinned'),
    },
    async ({ courseId, lecture, pinnedOnly }) => {
      const formulas = (
        await api.get<Formula[]>('/formulas', { pinned: pinnedOnly ? '1' : undefined })
      ).filter(
        (f) =>
          (!courseId || f.courseId === courseId) && (lecture === undefined || f.lectureNumber === lecture),
      )
      if (!formulas.length) return 'No formulas found.'
      return formulas
        .map(
          (f) =>
            `- [${lectureLabel(f.lectureNumber)}] ${formulaLine(f)} — page "${f.pageTitle}" (pageId ${f.pageId})`,
        )
        .join('\n')
    },
  )

  tool(
    'todays_revision',
    "Today's revision",
    "Today's tasks from the student's exam revision plans, with their pages and lectures, and how many earlier tasks are unfinished.",
    {},
    async () => {
      const { today, plans } = await api.get<{ today: string; plans: TodaysRevision[] }>('/study/today')
      if (!plans.length) return `Nothing is planned for today (${today}).`
      const lines = [`Today is ${today}.`]
      for (const plan of plans) {
        lines.push('', `Plan "${plan.title}" (exam ${plan.examDate}, planId ${plan.planId}):`)
        for (const item of plan.items)
          lines.push(
            `- [${item.done ? 'x' : ' '}] ${item.focus}${item.pageId ? ` — page "${item.pageTitle}" (pageId ${item.pageId})` : ''}${item.lectureNumber ? ` · Lecture ${item.lectureNumber}` : ''} (itemId ${item.id})`,
          )
        if (plan.overdue) lines.push(`Unfinished from earlier days: ${plan.overdue}.`)
      }
      return lines.join('\n')
    },
  )
}
