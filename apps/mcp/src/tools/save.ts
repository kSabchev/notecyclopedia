import { type Calculator, type ExamPlan, PAGE_TYPES, type Page } from '@nc/shared'
import { z } from 'zod'
import { checkSpec, markdownDoc } from '../format'
import type { ToolContext } from './context'

/** Tools that save, for a token that may write, and only when the student asks. None deletes anything. */
export function registerSaveTools({ api, tool, open, id, lectureArg, calculator }: ToolContext) {
  tool(
    'save_to_page',
    'Save to a page',
    "Add a section at the end of one of the student's pages: a heading and Markdown with LaTeX ($…$ inline, $$…$$ as a formula). Saved as a new revision that the student can undo from the page's history. Only when the student asks.",
    {
      pageId: id('The page to add to, from search_notes, list_pages or read_page'),
      heading: z.string().trim().min(1).max(200).describe('A short heading for the added section'),
      markdown: z
        .string()
        .trim()
        .min(1)
        .max(50_000)
        .describe('The text to add: paragraphs, lists, $math$ and $$formulas$$'),
    },
    async ({ pageId, heading, markdown }) => {
      const page = await api.send<Page>('POST', `/pages/${pageId}/append`, { heading, markdown })
      return [
        `Added "${heading}" to the end of "${page.title}" (now revision ${page.revision}). To undo it, restore revision ${page.revision - 1} from the page's history.`,
        open(`/pages/${page.id}`),
      ].join('\n')
    },
    { writes: true },
  )

  tool(
    'create_page',
    'Create a page',
    "Create a new page in one of the student's courses from Markdown with LaTeX ($…$ inline, $$…$$ as a formula, # headings, lists). Only when the student asks.",
    {
      courseId: id('From list_courses (a course the student can edit)'),
      title: z.string().trim().min(1).max(200),
      markdown: z.string().trim().min(1).max(50_000).describe('The page text'),
      type: z.enum(PAGE_TYPES).default('note').describe('The kind of page; usually note'),
      lecture: z.number().int().positive().optional().describe('The lecture it belongs to'),
      tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    },
    async ({ courseId, title, markdown, type, lecture, tags }) => {
      const page = await api.send<Page>('POST', '/pages', {
        courseId,
        title,
        type,
        lectureNumber: lecture ?? null,
        tags,
        content: markdownDoc(markdown),
      })
      return [
        `Created the ${page.type} page "${page.title}"${page.lectureNumber ? ` in lecture ${page.lectureNumber}` : ''} (pageId ${page.id}).`,
        open(`/pages/${page.id}`),
      ].join('\n')
    },
    { writes: true },
  )

  tool(
    'save_calculator',
    'Save a calculator',
    [
      "Save a new calculator to the student's library, checked and run once with its defaults first. Only when the student asks.",
      'The spec is JSON: { "version": 1, "name", "description"?, "inputs": [{ "key", "label", "unit"?, "default" }], "outputs": [{ "key", "label", "unit"?, "expr", "precision"? }], "theory"? }.',
      'Keys are identifiers; each output expr may use the inputs and earlier outputs (e.g. "sqrt(mu / r)").',
    ].join(' '),
    {
      spec: z.record(z.string(), z.unknown()).describe('The calculator spec (JSON object)'),
      courseId: z.string().uuid().optional().describe('Tag it with a course (from list_courses)'),
      lecture: z.number().int().positive().optional().describe('Tag it with a lecture of that course'),
    },
    async ({ spec, courseId, lecture }) => {
      const { checked, run } = checkSpec(spec)
      const saved = await api.send<Calculator>('POST', '/calculators', {
        spec: checked,
        courseId: courseId ?? null,
        lectureNumber: lecture ?? null,
      })
      return [
        `Saved the calculator "${saved.spec.name}" (calculatorId ${saved.id}). With its defaults:`,
        run.text,
        open(`/calculators/${saved.id}`),
      ].join('\n')
    },
    { writes: true },
  )

  tool(
    'update_calculator',
    'Change a calculator',
    [
      "Change one of the student's calculators in place: rename it, replace its spec, or change its course or lecture tag. Only when the student asks.",
      'Give only what changes. A new spec (same format as save_calculator, the whole spec) is checked and run with its defaults first.',
      'Calculators keep no history: the answer includes the spec as it was, so you can put it back if the student asks. Pages that embed the calculator keep their own copy.',
    ].join(' '),
    {
      calculatorId: id('From find_calculators'),
      name: z.string().trim().min(1).max(200).optional().describe('A new name'),
      spec: z.record(z.string(), z.unknown()).optional().describe('The whole new spec (JSON object)'),
      courseId: z.string().uuid().nullable().optional().describe('Tag it with this course; null for none'),
      lecture: z
        .number()
        .int()
        .positive()
        .nullable()
        .optional()
        .describe('Tag it with this lecture; null for none'),
    },
    async ({ calculatorId, name, spec, courseId, lecture }) => {
      const before = await calculator(calculatorId)
      if (!name && !spec && courseId === undefined && lecture === undefined)
        throw new Error('Nothing to change: give a name, a spec, a course or a lecture.')
      const { checked, run } = checkSpec({ ...(spec ?? before.spec), ...(name ? { name } : {}) })
      const nextCourse = courseId === undefined ? before.courseId : courseId
      // A lecture belongs to the course: moving to another course (or none) drops the old lecture tag.
      const nextLecture =
        lecture !== undefined ? lecture : nextCourse === before.courseId ? before.lectureNumber : null
      const saved = await api.send<Calculator>('PUT', `/calculators/${calculatorId}`, {
        spec: checked,
        courseId: nextCourse,
        lectureNumber: nextLecture,
      })
      return [
        `Changed the calculator "${saved.spec.name}" (calculatorId ${saved.id}). With its defaults:`,
        run.text,
        open(`/calculators/${saved.id}`),
        '',
        `Before the change it was${before.name !== saved.name ? ` "${before.name}"` : ''}, tagged ${before.courseId ? `course ${before.courseId}${before.lectureNumber ? `, lecture ${before.lectureNumber}` : ''}` : 'with no course'}, with this spec:`,
        JSON.stringify(before.spec),
      ].join('\n')
    },
    { writes: true, destructive: true },
  )

  tool(
    'archive_calculator',
    'Archive a calculator',
    "Archive one of the student's calculators (hide it from their list, the calculator picker and the tutor), or restore an archived one. Pages that embed it keep working. Use this when the student wants a calculator gone: you cannot delete one, and archiving can be undone.",
    {
      calculatorId: id('From find_calculators (archived: true to find archived ones)'),
      archived: z.boolean().default(true).describe('false to restore it'),
    },
    async ({ calculatorId, archived }) => {
      const saved = await api.send<Calculator>('PATCH', `/calculators/${calculatorId}/archive`, { archived })
      return [
        archived
          ? `Archived the calculator "${saved.name}". The student can restore it under Archived in Calculators.`
          : `Restored the calculator "${saved.name}" to the student's list.`,
        open(`/calculators/${saved.id}`),
      ].join('\n')
    },
    { writes: true },
  )

  tool(
    'complete_task',
    'Tick off a task',
    "Mark a task of the student's revision plan as done (or not done again). Only when the student says they did it.",
    {
      planId: id('From todays_revision'),
      itemId: z.string().min(1).max(100).describe('The task, from todays_revision'),
      done: z.boolean().default(true).describe('false to untick it'),
    },
    async ({ planId, itemId, done }) => {
      const plan = await api.send<ExamPlan>('PATCH', `/study/plans/${planId}/items/${itemId}`, { done })
      const item = plan.days.flatMap((d) => d.items).find((i) => i.id === itemId)
      const left = plan.days.flatMap((d) => d.items).filter((i) => !i.done).length
      return `${done ? 'Ticked off' : 'Unticked'} "${item?.focus ?? itemId}" in the plan "${plan.title}". Tasks left in the plan: ${left}.`
    },
    { writes: true },
  )
}
