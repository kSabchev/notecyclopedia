import type Anthropic from '@anthropic-ai/sdk'
import { type CalculatorSpec, describeCalculator, runCalculator } from '@nc/calc'
import { PACK_TOOLS, type PackTool, type WidgetAttrs } from '@nc/shared'

/** The tools Claude may call in a chat: find the user’s calculators and run one, and each
 * subject pack's own (astrodynamics: show an orbit or a transfer). */

/** A saved calculator the user can use. */
export interface LibraryCalculator {
  id: string
  name: string
  spec: CalculatorSpec
}

/** The user's calculators, as the chat tools see them. */
export interface CalculatorLibrary {
  find(query: string): Promise<LibraryCalculator[]>
  get(id: string): Promise<LibraryCalculator | null>
}

export interface ToolOutcome {
  content: string
  isError?: boolean
  widget?: WidgetAttrs
}

/** Run one chat tool call. Errors are returned to Claude as text so it can retry or explain. */
export async function runChatTool(
  name: string,
  input: unknown,
  calculators: CalculatorLibrary,
): Promise<ToolOutcome> {
  const own = PACK_TOOLS.find((tool) => tool.name === name)
  if (own) return own.run(input) as ToolOutcome
  if (name === 'find_calculators') {
    const query = String((input as { query?: unknown } | null)?.query ?? '').trim()
    const found = query ? await calculators.find(query) : []
    if (!found.length)
      return {
        content:
          'No saved calculator matches. Calculate carefully yourself, or suggest that the user builds a calculator for this.',
      }
    return { content: JSON.stringify(found.map(describeCalculator)) }
  }
  if (name === 'run_calculator') return runCalculatorTool(input, calculators)
  return { content: `Unknown tool ${name}`, isError: true }
}

async function runCalculatorTool(input: unknown, calculators: CalculatorLibrary): Promise<ToolOutcome> {
  const { calculatorId, inputs } = (input ?? {}) as { calculatorId?: unknown; inputs?: unknown }
  const calc = typeof calculatorId === 'string' ? await calculators.get(calculatorId) : null
  if (!calc) return { content: 'Unknown calculatorId. Use one returned by find_calculators.', isError: true }
  const run = runCalculator(calc.spec, inputs)
  if (!run.ok) return { content: run.error, isError: true }
  // The run is shown as a calculator block whose defaults are the values used.
  const shown: CalculatorSpec = {
    ...calc.spec,
    inputs: calc.spec.inputs.map((i) => ({ ...i, default: run.inputs[i.key] })),
  }
  return {
    content: `${run.text}\nThe user now sees this run and can change its inputs.`,
    widget: { kind: 'calculator', spec: shown, sourceCalculatorId: calc.id },
  }
}

const findCalculatorsTool = {
  name: 'find_calculators',
  description:
    'Search the user\'s saved calculators by topic or quantity, e.g. "orbital period" or "vis-viva". Returns up to five matches with their calculatorId, input keys (with units and defaults) and outputs. Use it before run_calculator.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['query'],
    properties: {
      query: { type: 'string', description: 'A few keywords in the language of the calculators' },
    },
  },
} as Anthropic.Tool

const runCalculatorToolDef = {
  name: 'run_calculator',
  description:
    "Run one of the user's saved calculators and get every output with its step-by-step working. Give the values in the units the calculator expects (convert first if needed); inputs you leave out use the calculator's defaults. The user sees the run.",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['calculatorId', 'inputs'],
    properties: {
      calculatorId: { type: 'string', description: 'From find_calculators' },
      inputs: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['key', 'value'],
          properties: {
            key: { type: 'string', description: 'Input key' },
            value: { type: 'number' },
          },
        },
      },
    },
  },
} as Anthropic.Tool

/** A subject pack's tool as Claude is given it. */
const packTool = ({ name, description, inputSchema }: PackTool) =>
  ({
    name,
    description,
    strict: true,
    // Small inputs, but stream them as they are generated; they are validated before use.
    eager_input_streaming: true,
    input_schema: inputSchema,
  }) as Anthropic.Tool

/** In a fixed order, so the tool definitions stay in the prompt cache. */
export const CHAT_TOOLS: Anthropic.Tool[] = [
  findCalculatorsTool,
  runCalculatorToolDef,
  ...PACK_TOOLS.map(packTool),
]
