# Phase 1 scientific audit — circular speed

23 December 2026 · baseline `616dfb2` · synthetic [lecture](../images/phase-1-ux/1366-lesson.png)
and [practice fixture](../../apps/web/tests/e2e/practice.spec.ts).

## Assumptions and reference

The lecture models a circular orbit with gravity as the only acceleration. Equating
centripetal and gravitational acceleration gives $v^2 r = \mu$. The distance $r$ is
measured from the centre. If given altitude, first add the reference body's radius.
The exercise supplies $\mu = 398600.4418$ km³/s². This checks the calculation using
that value, not the physical accuracy of the constant or a real trajectory.

Independent reference with Python Decimal at 42 significant digits in SI units,
using the fixture's exact decimal representation. Convert back to km/s once.

```python
from decimal import Decimal, getcontext
getcontext().prec = 42
for r in (6500, 7000, 9500):
    print((Decimal("398600441800000") / (1000 * r)).sqrt() / 1000)
```

| Radius (km) | Expected km/s (rounded here) | Shared engine and generated Python | Browser and generated HTML |
| ---: | ---: | ---: | ---: |
| 6500 | 7.830909582692658 | 7.830909582692657 | 7.831 |
| 7000 | 7.546053290107542 | 7.546053290107541 | 7.546 |
| 9500 | 6.477494982020848 | 6.477494982020847 | 6.477 |

The three values decrease with radius. Relative error is below 1e-12. For display,
allow 0.0005 km/s absolute error at three decimals. The 7000 km result agrees with
the lecture and [worked substitution](../images/phase-1-ux/360-steps.png). The SI variant
gave 7546.053290107542 m/s at 7000000 m. The generated workbook contained
`SQRT(($B$7/$B$4))` with cached value 7.546053290107541. Native Excel recalculation
also passed for all three radii.

## Practice and grading

For seeds 1 through 1000 the radii spanned 6506–9499 km. Maximum absolute residual
of $v^2 r / \mu - 1$ was 3.34e-16 or less. All three-decimal answers passed grading.
Seed 42 gave 8303 km and 6.92869379896715 km/s. The grader allows 1% relative error
or half a unit in the last displayed decimal, whichever is larger. This is a learning
allowance, separate from the numerical reference tolerance.

## Findings before changes

- **SCI-01 — Outside the configured range.** The range is 6500–9500 km. Chromium
  marked 6499, 9501 and 400 invalid, but the live results looked ordinary. Entering
  400 as radius instead of altitude showed [31.567 km/s](../images/phase-1-science/radius-400.png).
  Expect a visible range warning. Preserve extrapolation since bounds also guide practice
  sampling and do not universally define a physical domain.
- **SCI-02 — Non-finite input.** Calling the shared evaluator with positive infinity
  returned a successful speed of zero. The AI runner rejected the same input. Expect
  both to reject non-finite inputs before evaluating or substituting them. This is
  a direct engine case. Blank, zero and negative radius already produced no numeric
  speed in the browser. Python raised ZeroDivisionError and ValueError for 0 and −1.
- **SCI-03 — Scale is not validated.** Changing only the output label to m/s produced
  no checker issue, although the number would be wrong by a factor of 1000. Changing it
  to km did produce a dimension error. This matches the documented dimension-only check.
  Investigate a separate diagnostic that recognises explicit conversions before adding
  automatic warnings. The lecture should also define μ and give its value and units
  alongside the equation.

The browser probe ran twice against local test services with synthetic data. The second
run centred the input for capture and separated Python output lines. No AI calls.
The temporary probe inspected the generated HTML in Chromium and ran the generated
Python locally. Only the default workbook formula and cached value were inspected.

## Local changes and verification

The [phone](../images/phase-1-science/radius-warning.png) and
[desktop](../images/phase-1-science/radius-desktop.png) runners now show the configured
limit beside the field and associate it with the input for screen readers. A value
at either endpoint is allowed. Standalone exports have no new range warnings.
The evaluator rejects infinite inputs and the worked steps omit their substitution.
SCI-03 was investigated in the [unit scale follow-up](#unit-scale).

Before these changes, the two infinity cases failed in the shared suite (198 passed)
and the focused browser test found no accessible range warning. After the fixes,
`pnpm coverage` passed all thresholds with 200 shared, 200 server and 10 MCP tests.
Eight targeted browser tests passed. After keeping units together and checking the
desktop layout, `pnpm --filter @nc/web exec playwright test --workers=3` passed all
70 cases. Workspace lint, typecheck, build, documentation and diff checks passed.

## Unit scale

The original check accepted a km/s formula labeled m/s. A second test used a zero
distance in metres labeled km. Both tests failed before the change. Comparing the
scale of **one unit** with the label works even when the supplied value is zero.

The [automatic check](../images/phase-1-science/scale.png) now suggests multiplying by
1000 for the speed case and 0.001 for the distance case. It never rewrites expressions.
If the original unit is intended, fixing the label is sufficient.

The checker follows symbols, parentheses, products, quotients and square roots of
known multiplicative units. It propagates verified scales to subsequent steps.
It skips expressions with numeric factors, unknown or dimensionless inputs, angles,
offset units or unsupported operations. This avoids duplicate warnings downstream
and accepts explicit conversions such as `1000 * sqrt(mu / r)` and `v_kmh / 3.6`.
A wrong explicit factor can still pass. Check conversions independently.

## Projectile motion

The [two-step fixture](../../packages/shared/src/calculator-explain.test.ts) assumes
equal launch and landing heights, no drag, constant gravity of 9.81 m/s² and a
30° launch above horizontal. The calculator first computes flight time, then
multiplies it by horizontal velocity. For this angle the independent reference
uses $T = v_0/g$ and $R = v_0^2 \sqrt{3}/(2g)$ with 42-digit decimal arithmetic.

| Initial speed (m/s) | Reference time (s) | Reference range (m) | Engine and Python range (m) | HTML display (m) |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 1.019367991845056 | 8.827985767425470 | 8.827985767425469 | 8.828 |
| 20 | 2.038735983690112 | 35.311943069701882 | 35.311943069701876 | 35.312 |
| 30 | 3.058103975535168 | 79.451871906829234 | 79.45187190682923 | 79.452 |

The relative errors were below 1e-12. The temporary probe ran the generated Python
locally and the standalone HTML in Chromium, then inspected the workbook XML. The spreadsheet
formula converts degrees to radians and references the flight-time cell B9. Its
cached range for 20 m/s agreed with the engine.

For the native check, a temporary local probe generated two synthetic workbooks
with `calculatorWorkbook` and the exporter's ZIP format. Desktop Excel opened them
read-only with macros disabled. The probe changed B4 for each row in both tables,
called worksheet Calculate and compared B10 with the independent circular speed
and projectile range formulas. All six relative errors were below 1e-12.

At 20 m/s, substituting the displayed 2.039 s by hand gives 35.317 m instead of
35.312 m. This is a display effect. The [guided steps](../images/phase-1-science/guided.png)
and HTML export now explain that subsequent steps use unrounded results.
The regression checks the final range against the independent reference.
