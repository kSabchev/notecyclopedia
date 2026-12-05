import { Suspense, lazy } from 'react'

// The renderer (react-markdown, remark-math, rehype-katex: about 380 kB) loads only once there is an answer to show,
// so Home, the tutor and Help open without it.
const MarkdownRenderer = lazy(() => import('./MarkdownRenderer'))

/** Markdown with $math$ — used for AI answers. Raw HTML is not rendered. Shows the plain text while it loads. */
export function Markdown({ text }: { text: string }) {
  return (
    <Suspense fallback={<div className="answer whitespace-pre-wrap">{text}</div>}>
      <MarkdownRenderer text={text} />
    </Suspense>
  )
}
