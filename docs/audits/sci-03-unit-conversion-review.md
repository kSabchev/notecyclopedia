# SCI-03 unit conversion review

30 December 2026 · branch `feat/sci-03-conversions` on `80514c2` · math.js 15.3 · no AI calls

[SCI-03](../known-issues.md) was the gap the [unit scale follow-up](phase-1-scientific-audit.md#unit-scale) left
open: the scale check skipped every formula with a number in it, so a wrong explicit factor passed. `v_kmh / 3.6`
(right) and `v_kmh * 3.6` (wrong) looked the same to it. This review measured how often that matters, added a rule
for it, and checked the `%` change in math.js 15 on the same calculators.

## What was reviewed

- The two built-in calculators of the astrodynamics pack.
- The owner's own calculators in the local development database: 39 calculators with 356 formulas. No page has a
  calculator or plot block (counted by JSON path, without reading page text). The figures below are counts; no
  formula or name from them is reproduced here.

The scans were one-off, read-only scripts that ran the app's own `checkCalculator`.

## Findings

**No formula converts the wrong way, and none uses `%` followed by `+` or `-`.** The math.js 15 change of `%` (see
the [ADR-010 addendum](../decisions.md#adr-010-one-meaning-for-a-formula)) changes no saved value.

**Numeric factors were rare and correct.** Five formulas multiply units by a number: two are explicit conversions
(km to m, ×1000) and three need no conversion (the number is physics, as the 2 in −μ/(2a)). The built-in calculators
have one more of the second kind.

**The test fixtures had one.** A period written `2 * pi * r / v` gives seconds but was labelled `min`; the old check
skipped it because of the 2π. The fixture now divides by 60.

**Most formulas are not scale-checked at all, for want of units, not because of numbers:**

| Formulas | Why |
|---:|---|
| 22 | checked before this change |
| 5 | have numbers: checked only by the new rule |
| 145 | use a value without a usable unit (an input or an earlier result without one) |
| 133 | the result has no unit |
| 33 | use `+`, `−` or a function other than `sqrt`, which the check does not follow |
| 17 | the result's unit is one the app does not know |
| 1 | the result is a plain number or an angle |

Across the same calculators, 45 inputs and 133 results have no unit, and these units are unknown to the app: `d` (day,
×10), `GBq` (×6), `AU`, `µSv/h`, `Bq`, `Ci` (×3 each), `rev/day`, `s/d`, `GBq/Ci`, `Bq/GBq` (×2 each), `km/AU`,
`Bq/Ci` and `%`.

## The rule

The check now keeps a formula's numbers apart from its symbols' units. When the units need converting to give the
result's unit (×1000 for km to m):

- if some of the numbers multiply to exactly that conversion, it is a written-out conversion: accepted, and later
  formulas can rely on the result's unit (`a * 1000`, `v_kmh * 1000 / 3600`, `-mu / (2 * r) * 1000000`);
- if some multiply to exactly its inverse, the formula **converts the wrong way** (`v_kmh * 3.6`);
- otherwise it asks for a review: the units need a conversion that no number makes.

When no conversion is needed, numbers are the physics and are left alone. Formulas the check cannot follow are still
skipped rather than guessed. The third case is where a person must judge: a factor may combine physics and a
conversion in one number (`500000` for ½ × 10⁶), which the check cannot take apart. On the calculators above, the rule
adds no finding.

## Next steps

1. **Units on every result and input.** The largest gap: 278 of 356 formulas go unchecked for a missing unit. Ask
   for one in the calculators Claude drafts, and point out a missing one in the editor.
2. **Teach the unit parser the units in use:** day as `d`, becquerel and curie with their prefixes, sievert, the
   astronomical unit and revolutions. Only for reading units, so that formulas do not start reading a variable
   named `d` as a day.
3. Following `+` and `−` between quantities of the same unit would add 33 formulas.
