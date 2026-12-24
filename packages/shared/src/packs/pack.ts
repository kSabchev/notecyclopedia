import type { ConstantRule } from '@nc/calc'
import type { ZodObject, ZodRawShape, z } from 'zod'
import type { BuiltInConstant } from '../constants'

/**
 * A subject pack: everything one field (astrodynamics, say) adds to the general study app, in one folder.
 *
 * It comes in two parts, because a page that only reads notes should not download schemas and tools:
 * - `SubjectPack` is plain data and text (constants, rules, links, prompt notes, how a block reads as text);
 * - `PackRuntime` validates the pack's blocks and runs its AI tools.
 *
 * What the blocks look like is in the web app (`apps/web/src/packs`).
 */
export interface SubjectPack {
  id: string
  /** Built-in constants, listed after the general ones. */
  constants: BuiltInConstant[]
  /** Quantities that are constants of nature in this field, so a calculator should not ask for them. */
  constantRules: ConstantRule[]
  /** Blocks this pack adds to pages: how each reads as text, for search, the AI and revision history. */
  widgets: { kind: string; describe: (attrs: Record<string, unknown>) => string }[]
  /** Useful links that come with the app; the web app translates their notes (`links.<key>`). */
  links: { key: string; title: string; url: string }[]
  prompts: {
    /** Added to the chat's instructions: when to use the pack's tools. */
    chat: string
    /** The field's constants with an example, inside the rule that constants are not inputs. */
    constants: string
    /** Well-known values that need no calculator, for the chat's rule on computing numbers. */
    wellKnown: string
  }
}

/** What a tool gives back: text for Claude, and a block to show the user. */
export interface PackToolOutcome {
  content: string
  isError?: boolean
  widget?: { kind: string }
}

/** A tool Claude may call in a chat. It only computes and draws: it has no access to notes or the database. */
export interface PackTool {
  name: string
  description: string
  /** JSON Schema of the input. */
  inputSchema: Record<string, unknown>
  /** Check the input (Claude is told what is wrong, and can retry) and run it. */
  run(input: unknown): PackToolOutcome
}

export interface PackRuntime {
  id: string
  /** One object schema per block kind, told apart by `kind`. */
  widgetSchemas: readonly ZodObject<ZodRawShape>[]
  /** What the plain shapes cannot check, across fields of a block. */
  checkWidget?(widget: { kind: string }, ctx: z.RefinementCtx): void
  tools: PackTool[]
}
