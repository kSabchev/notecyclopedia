import type { ApiToken, TokenScope } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { keys } from '../lib/queryKeys'
import { useConfirm, useToast } from './FeedbackProvider'
import { Spinner } from './feedback'
import { Card, ErrorNote, SectionHeader, btn, inputCls } from './ui'

/**
 * Personal access tokens for the MCP server (apps/mcp), so Claude Desktop or Claude Code can read your notes as you,
 * and, if you let it, save to them. A new token is shown once, with the commands to connect it.
 */
export function AccessTokens() {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const toast = useToast()
  const tokens = useQuery({ queryKey: keys.tokens, queryFn: api.tokens.list })
  const [name, setName] = useState('Claude Desktop')
  const [scope, setScope] = useState<TokenScope>('read')
  const [made, setMade] = useState<(ApiToken & { token: string }) | null>(null)
  const create = useMutation({
    mutationFn: () => api.tokens.create(name.trim(), scope),
    onSuccess: (token) => {
      setMade(token)
      qc.invalidateQueries({ queryKey: keys.tokens })
    },
  })
  const revoke = useMutation({
    mutationFn: (id: string) => api.tokens.revoke(id),
    onSuccess: (_done, id) => {
      if (made?.id === id) setMade(null)
      qc.invalidateQueries({ queryKey: keys.tokens })
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim() && !create.isPending) create.mutate()
  }
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language)
  const command = made
    ? `claude mcp add notecyclopedia --env NC_TOKEN=${made.token} --env NC_API_URL=${window.location.origin} -- node /path/to/notecyclopedia/apps/mcp/dist/index.js`
    : ''
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    toast(t('tokens.copied'))
  }

  return (
    <section aria-labelledby="h-tokens">
      <Card className="flex flex-col gap-5 p-6">
        <SectionHeader id="h-tokens" title={t('tokens.title')} />
        <p className="m-0 max-w-[640px] text-sm text-muted">{t('tokens.intro')}</p>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex max-w-md flex-col gap-1.5 text-[13px] font-semibold text-muted">
            {t('tokens.name')}
            <input
              className={inputCls}
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-semibold text-muted">{t('tokens.access')}</legend>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              {(['read', 'write'] as const).map((s) => (
                <label key={s} className="flex items-center gap-2">
                  <input type="radio" name="token-scope" checked={scope === s} onChange={() => setScope(s)} />
                  {t(`tokens.${s}`)}
                </label>
              ))}
            </div>
            {scope === 'write' && (
              <p className="m-0 max-w-[640px] text-sm text-muted">{t('tokens.writeHint')}</p>
            )}
          </fieldset>
          <div>
            <button type="submit" className={btn('primary')} disabled={!name.trim() || create.isPending}>
              {create.isPending && <Spinner />}
              {t('tokens.make')}
            </button>
          </div>
        </form>
        <ErrorNote error={create.error ?? revoke.error} />

        {made && (
          <div
            role="status"
            className="flex min-w-0 flex-col gap-3 rounded-[10px] border border-note-line bg-note px-4 py-3 text-sm"
          >
            <strong>{t('tokens.once')}</strong>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <code aria-label={t('tokens.token')} className="min-w-0 [overflow-wrap:anywhere] font-mono">
                {made.token}
              </code>
              <button type="button" className={btn('secondary', 'sm')} onClick={() => copy(made.token)}>
                {t('tokens.copy')}
              </button>
            </div>
            <span>{t('tokens.claudeCode')}</span>
            <div className="flex min-w-0 items-start gap-2">
              <pre className="m-0 min-w-0 flex-1 overflow-x-auto rounded-lg bg-surface p-3 font-mono text-xs">
                {command}
              </pre>
              <button type="button" className={btn('secondary', 'sm')} onClick={() => copy(command)}>
                {t('tokens.copyCommand')}
              </button>
            </div>
            <span>{t('tokens.desktop')}</span>
          </div>
        )}

        {!!tokens.data?.length && (
          <ul className="m-0 flex list-none flex-col p-0" aria-label={t('tokens.list')}>
            {tokens.data.map((token) => (
              <li
                key={token.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-soft py-2.5 text-sm"
              >
                <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{token.name}</span>
                <code className="font-mono text-xs text-muted">{token.start}…</code>
                <span className="text-muted">
                  {t(`tokens.scope.${token.scope}`)} · {t('tokens.madeOn', { date: date(token.createdAt) })} ·{' '}
                  {token.lastUsedAt
                    ? t('tokens.lastUsed', { date: date(token.lastUsedAt) })
                    : t('tokens.neverUsed')}
                </span>
                <button
                  type="button"
                  className={btn('danger', 'sm')}
                  disabled={revoke.isPending}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('tokens.confirmRevoke', { name: token.name }),
                      confirmLabel: t('tokens.revoke'),
                      danger: true,
                    })
                    if (ok) revoke.mutate(token.id)
                  }}
                >
                  {t('tokens.revoke')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  )
}
