import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { authClient } from '../lib/auth'
import { forgetLesson, readLesson, saveLesson } from '../lib/offlineLesson'
import { useConfirm, useToast } from './FeedbackProvider'
import { Button } from './ui'

export function SaveOffline({ id }: { id: string }) {
  const { t, i18n } = useTranslation()
  const confirm = useConfirm()
  const toast = useToast()
  const [lesson, setLesson] = useState(readLesson)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.ready.then((reg) => {
        if (mounted.current && reg.active?.scriptURL === new URL('/offline.js', location.origin).href)
          setReady(true)
      })
    const update = () => setLesson(readLesson())
    window.addEventListener('storage', update)
    window.addEventListener('nc-lesson', update)
    return () => {
      mounted.current = false
      window.removeEventListener('storage', update)
      window.removeEventListener('nc-lesson', update)
    }
  }, [])
  useEffect(() => {
    if (!lesson) return
    const timer = setTimeout(() => setLesson(readLesson()), Math.max(0, lesson.expires - Date.now()) + 10)
    return () => clearTimeout(timer)
  }, [lesson])
  if (lesson?.id === id)
    return (
      <Button size="sm" onClick={() => forgetLesson(id)}>
        {t('connection.remove', {
          time: new Date(lesson.expires).toLocaleString(i18n.language, {
            dateStyle: 'short',
            timeStyle: 'short',
          }),
        })}
      </Button>
    )
  if (!ready) return null
  const save = async () => {
    if (
      !(await confirm({
        title: t('connection.trust'),
        body: t('connection.warning'),
        confirmLabel: t('connection.save'),
      }))
    )
      return
    setBusy(true)
    try {
      const { data } = await authClient.getSession()
      if (!data) throw new Error('Session unavailable')
      const page = await api.pages.get(id)
      if (mounted.current) saveLesson(page, data.user.id, new Date(data.session.expiresAt).getTime())
    } catch {
      toast(t('connection.failed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" disabled={busy} onClick={save}>
      {t('connection.save')}
    </Button>
  )
}
