/** Past exams of a course: their problems, each tagged with the lecture it drew on. */

export interface PastExamProblem {
  id: string
  /** As numbered on the exam: "1", "2b". */
  label: string
  /** As it was asked, in Markdown; empty when only the lecture is noted. Mock exams can then ask it. */
  question: string
  /** Its solution or result, in Markdown; empty when there is none. */
  answer: string
  lectureNumber: number | null
  /** An example problem (or other page) of the course that solves one like it. */
  pageId: string | null
  pageTitle: string | null
  /** Your own calculator for it; calculators are personal, so each student links their own. */
  calculator: { id: string; name: string } | null
}

export interface PastExam {
  id: string
  courseId: string
  title: string
  /** YYYY-MM-DD, when known. */
  takenOn: string | null
  fileId: string | null
  fileName: string | null
  problems: PastExamProblem[]
  createdAt: string
}

/** A problem as an editor saves it: an `id` keeps an existing problem (and the calculators linked to it). */
export interface PastExamProblemInput {
  id?: string
  label: string
  /** Left out, a kept problem keeps its text. */
  question?: string
  answer?: string
  lectureNumber: number | null
  pageId: string | null
}

export interface PastExamInput {
  title: string
  takenOn: string | null
  fileId: string | null
  problems: PastExamProblemInput[]
}

export const MAX_EXAM_PROBLEMS = 100
/** Characters of a problem's text, and of its answer. */
export const MAX_PROBLEM_TEXT = 4000

export interface ExamLecture {
  lectureNumber: number
  /** Problems that drew on it, over all exams. */
  problems: number
  /** Exams with at least one such problem. */
  exams: number
}

/**
 * Which lectures past exams drew on, most first (then by lecture number), without AI. Problems not tagged with a
 * lecture are counted apart.
 */
export function examLectures(exams: { problems: { lectureNumber: number | null }[] }[]) {
  const byLecture = new Map<number, ExamLecture>()
  let untagged = 0
  for (const exam of exams) {
    const seen = new Set<number>()
    for (const p of exam.problems) {
      if (p.lectureNumber === null) {
        untagged++
        continue
      }
      const row = byLecture.get(p.lectureNumber) ?? { lectureNumber: p.lectureNumber, problems: 0, exams: 0 }
      row.problems++
      if (!seen.has(p.lectureNumber)) row.exams++
      seen.add(p.lectureNumber)
      byLecture.set(p.lectureNumber, row)
    }
  }
  const lectures = [...byLecture.values()].sort(
    (a, b) => b.problems - a.problems || b.exams - a.exams || a.lectureNumber - b.lectureNumber,
  )
  return { lectures, untagged }
}

/** One course's past exams at a glance, for the list over all courses: no problem texts. */
export interface PastExamsOfCourse {
  courseId: string
  /** Newest first. */
  exams: {
    id: string
    title: string
    takenOn: string | null
    fileId: string | null
    problems: number
    /** Problems whose text is saved, which mock exams can ask. */
    withText: number
  }[]
  /** What the exams drew on, most first, with the title of each lecture's page. */
  lectures: (ExamLecture & { title: string | null })[]
  untagged: number
}
