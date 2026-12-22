import { type Page, docToText } from '@nc/shared'

// One explicit snapshot per browser profile. Keep this key in sync with public/offline.js.
const key = 'nc.offlineLesson.v1'
type Lesson = { id: string; courseId: string; owner: string; title: string; text: string; expires: number }
export function readLesson(): Lesson | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const lesson: Lesson = JSON.parse(raw)
    if (Number.isFinite(lesson.expires) && lesson.expires > Date.now()) return lesson
    localStorage.removeItem(key)
  } catch {}
  return null
}

export function forgetLesson(id?: string) {
  if (id && readLesson()?.id !== id) return
  try {
    localStorage.removeItem(key)
  } catch {
    return
  }
  window.dispatchEvent(new Event('nc-lesson'))
}

export function saveLesson(page: Page, owner: string, sessionEnd: number) {
  const expires = Math.min(Date.now() + 86400000, sessionEnd)
  if (!Number.isFinite(expires) || expires <= Date.now()) throw new Error('Session expired')
  const { id, courseId, title } = page
  const lesson: Lesson = { id, courseId, title, owner, expires, text: docToText(page.content) }
  localStorage.setItem(key, JSON.stringify(lesson))
  window.dispatchEvent(new Event('nc-lesson'))
}
