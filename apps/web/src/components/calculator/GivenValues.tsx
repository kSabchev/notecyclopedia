import type { CalculatorSpec } from '@nc/calc'
import { formatValue } from '@nc/format'

/**
 * The given values of a problem, as "label: value unit" lines. The list resets are forced (`!`) because inside a page
 * the reading styles would indent and bullet it.
 */
export function GivenValues({
  spec,
  inputs,
  label,
}: {
  spec: CalculatorSpec
  inputs: Record<string, number>
  /** The list's accessible name. */
  label: string
}) {
  return (
    <ul className="m-0 flex list-none! flex-col gap-1 p-0!" aria-label={label}>
      {spec.inputs.map((input) => (
        <li key={input.key} className="flex flex-wrap gap-x-2">
          <span>{input.label}:</span>
          <span className="font-mono font-semibold">
            {formatValue(inputs[input.key] ?? Number.NaN, 6)}
            {input.unit ? ` ${input.unit}` : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}
