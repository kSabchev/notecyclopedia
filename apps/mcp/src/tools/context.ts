import type { Calculator } from '@nc/shared'
import type { z } from 'zod'
import type { Api } from '../api'

/** Registers a tool whose answer is text. `writes` marks one that saves; `destructive` one that replaces what was there. */
export type ToolFn = <S extends z.ZodRawShape>(
  name: string,
  title: string,
  description: string,
  shape: S,
  run: (args: z.objectOutputType<S, z.ZodTypeAny>) => Promise<string>,
  options?: { writes?: boolean; destructive?: boolean },
) => void

/** What every group of tools is given. */
export interface ToolContext {
  api: Api
  tool: ToolFn
  /** Where to open something in the app, for Claude to give the student. */
  open: (path: string) => string
  /** A UUID argument, described. */
  id: (what: string) => z.ZodString
  /** An optional lecture number argument. */
  lectureArg: z.ZodOptional<z.ZodNumber>
  /** One of the student's calculators. */
  calculator: (calcId: string) => Promise<Calculator>
}
