import type { FileAsset } from '@nc/shared'
import { useTranslation } from 'react-i18next'

/**
 * How far an upload has been read. An upload read without finding any text (a scanned PDF, a photo of slides) says
 * so, instead of looking indexed: search, the AI and article drafts cannot use it.
 */
export function FileStatusLabel({
  file,
  className = 'text-xs text-muted',
}: {
  file: Pick<FileAsset, 'status' | 'noText'>
  className?: string
}) {
  const { t } = useTranslation()
  if (file.noText)
    return (
      <span
        className={`${className.replace(/\btext-(ok|muted|danger|ink)\b/g, '')} font-semibold text-danger`}
        title={t('files.noTextHint')}
      >
        {t('files.noText')}
      </span>
    )
  return <span className={className}>{t(`files.status.${file.status}`)}</span>
}
