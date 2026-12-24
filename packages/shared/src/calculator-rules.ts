import {
  type CalculatorIssue,
  type CalculatorSpec,
  findIssues,
  matchesConstant,
  moveInputToConstants,
} from '@nc/calc'
import { SUBJECT_PACKS } from './packs'

/** The calculator checks with the constants each subject pack knows, such as μ. */
const rules = SUBJECT_PACKS.flatMap((pack) => pack.constantRules)

/** Problems found without AI: units that do not add up, unused inputs, constants given as inputs. */
export const checkCalculator = (spec: CalculatorSpec): CalculatorIssue[] => findIssues(spec, rules)

/** Whether an input is really a physical constant such as μ. */
export const isConstantInput = (input: { key: string; label: string }): boolean =>
  matchesConstant(input, rules)

/** The calculator with an input turned into a constant of the same key, so its formulas stay as they are. */
export const inputToConstant = (spec: CalculatorSpec, key: string): CalculatorSpec =>
  moveInputToConstants(spec, key, rules)
