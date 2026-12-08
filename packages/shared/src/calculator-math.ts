import {
  type FactoryFunctionMap,
  UnitDependencies,
  absDependencies,
  acosDependencies,
  addDependencies,
  andDependencies,
  asinDependencies,
  atan2Dependencies,
  atanDependencies,
  ceilDependencies,
  cosDependencies,
  coshDependencies,
  create,
  divideDependencies,
  dotDivideDependencies,
  dotMultiplyDependencies,
  eDependencies,
  equalDependencies,
  evaluateDependencies,
  expDependencies,
  floorDependencies,
  largerDependencies,
  largerEqDependencies,
  log10Dependencies,
  logDependencies,
  maxDependencies,
  minDependencies,
  modDependencies,
  multiplyDependencies,
  notDependencies,
  orDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  roundDependencies,
  signDependencies,
  sinDependencies,
  sinhDependencies,
  smallerDependencies,
  smallerEqDependencies,
  sqrtDependencies,
  subtractDependencies,
  tanDependencies,
  tanhDependencies,
  unaryMinusDependencies,
  unaryPlusDependencies,
  unequalDependencies,
  unitDependencies,
  xorDependencies,
} from 'mathjs'

/**
 * The math.js instance every calculator module uses, built from only what calculators need: parsing and evaluating
 * expressions, units (for `theta deg` and the unit checks), the operators and the functions that the Python, HTML and
 * Excel exports support (see `calculator-code.ts`), and the constants pi and e. This is far smaller than
 * `create(all)`; a function that is not listed here is unknown in a formula, as it already is in the exports.
 * Internal to the package (not exported from index.ts).
 */
const factories = {
  evaluateDependencies,
  parseDependencies,
  UnitDependencies,
  unitDependencies,
  // Operators.
  addDependencies,
  subtractDependencies,
  multiplyDependencies,
  divideDependencies,
  dotMultiplyDependencies,
  dotDivideDependencies,
  powDependencies,
  modDependencies,
  unaryMinusDependencies,
  unaryPlusDependencies,
  equalDependencies,
  unequalDependencies,
  smallerDependencies,
  smallerEqDependencies,
  largerDependencies,
  largerEqDependencies,
  andDependencies,
  orDependencies,
  notDependencies,
  xorDependencies,
  // Functions.
  sinDependencies,
  cosDependencies,
  tanDependencies,
  asinDependencies,
  acosDependencies,
  atanDependencies,
  atan2Dependencies,
  sinhDependencies,
  coshDependencies,
  tanhDependencies,
  sqrtDependencies,
  expDependencies,
  logDependencies,
  log10Dependencies,
  absDependencies,
  signDependencies,
  floorDependencies,
  ceilDependencies,
  roundDependencies,
  minDependencies,
  maxDependencies,
  // Constants.
  piDependencies,
  eDependencies,
}
// The type definitions mark each dependency map as possibly undefined; they are all defined.
export const math = create(factories as Record<keyof typeof factories, FactoryFunctionMap>)
export const limitedEvaluate = math.evaluate
export const limitedParse = math.parse
// No importing, defining units, or evaluating and parsing inside expressions.
math.import(
  {
    import: () => {
      throw new Error('import is disabled')
    },
    createUnit: () => {
      throw new Error('createUnit is disabled')
    },
    evaluate: () => {
      throw new Error('evaluate is disabled')
    },
    parse: () => {
      throw new Error('parse is disabled')
    },
    simplify: () => {
      throw new Error('simplify is disabled')
    },
    derivative: () => {
      throw new Error('derivative is disabled')
    },
  },
  { override: true },
)
