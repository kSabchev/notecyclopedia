import { astrodynamicsRuntime } from './astrodynamics/runtime'
import type { PackRuntime, PackTool } from './pack'

/** The schemas and AI tools of the packs in `SUBJECT_PACKS`. */
export const PACK_RUNTIMES: readonly PackRuntime[] = [astrodynamicsRuntime]

/** The packs' block schemas, as a tuple: zod needs each one's type to tell blocks apart. */
export const PACK_WIDGET_SCHEMAS = [...astrodynamicsRuntime.widgetSchemas] as const

export const PACK_TOOLS: readonly PackTool[] = PACK_RUNTIMES.flatMap((pack) => pack.tools)
