---
name: notecyclopedia-calculators
description: Write, fix and save Notecyclopedia calculators, the JSON specs behind the app's calculator, plot and practice-problem blocks. Use when the student asks to make, build, fix, rename or check a calculator, turn a solved problem or a formula into one, or write a calculator .json file to import, and whenever you call save_calculator or update_calculator.
---

# Notecyclopedia calculators

A calculator is a small JSON spec: named inputs with units and defaults, and outputs written as formulas over the
inputs, the constants and earlier outputs. The app runs it exactly, shows a step-by-step solution, plots it, makes
practice problems and problem sheets from it, and exports it to Python, HTML and Excel. Write specs that pass the app's
checks the first time.

## Workflow

With the Notecyclopedia MCP server connected:

1. **Look first.** Call `find_calculators` with a few keywords. If one already does the job, run it with
   `run_calculator` instead of making another.
2. **Fix in place.** To correct, rename or retag a calculator, call `update_calculator` with only what changes. Keep
   the input and output keys that still apply: pages that embed the calculator refer to them. Never save a corrected
   copy as a new calculator.
3. **Save only when asked.** Call `save_calculator` with the spec, and `courseId` (from `list_courses`) and `lecture`
   when the calculator belongs to a course or lecture. The app checks the spec and runs it with its defaults before
   saving; if it refuses, read the error, fix the spec and try again.
4. **Report back.** Quote the values from the run the tool returns, and give the link.

Without the MCP server, write the spec to a `.json` file; the student adds it with **Import .json** on the Calculators
screen.

## The spec

```json
{
  "version": 1,
  "name": "Circular orbit",
  "description": "Speed and period of a satellite on a circular orbit.",
  "theory": "On a circular orbit gravity provides exactly the centripetal force, so GMm/r² = mv²/r.\n\nThe period is the circumference divided by the speed.",
  "inputs": [
    { "key": "h", "label": "Altitude", "unit": "km", "default": 400, "min": 160, "max": 36000 }
  ],
  "constants": { "mu": 398600.4418, "R": 6378.137 },
  "constantMetadata": {
    "mu": { "name": "Earth's gravitational parameter", "symbol": "μ", "unit": "km^3/s^2" },
    "R": { "name": "Earth's equatorial radius", "symbol": "R⊕", "unit": "km" }
  },
  "outputs": [
    { "key": "r", "label": "Orbit radius", "unit": "km", "expr": "R + h", "precision": 1,
      "explanation": "The radius is measured from Earth's centre, so add the altitude to Earth's radius." },
    { "key": "v", "label": "Orbital speed", "unit": "km/s", "expr": "sqrt(mu / r)", "precision": 3,
      "explanation": "Setting gravity equal to the centripetal force gives v = √(μ/r)." },
    { "key": "T", "label": "Period", "unit": "s", "expr": "2 * pi * r / v", "precision": 0,
      "explanation": "One orbit is the circumference 2πr flown at speed v." }
  ]
}
```

| Field | Rules |
|---|---|
| `version` | Always `1`. |
| `name` | Up to 120 characters, in the language of the student's notes. |
| `description` | Optional, one sentence on what it computes. |
| `theory` | Optional, up to 8000 characters: the idea behind the calculation, paragraphs separated by a blank line. |
| `inputs` | 1 to 30. Each has `key`, `label` (up to 80 characters), and usually `unit` and `default`. Optional `min`, `max` and `step`. |
| `constants` | Optional: key to number. |
| `constantMetadata` | One entry per constant: `name`, `symbol` and `unit`, all required. |
| `outputs` | 1 to 30, in the order they are computed. Each has `key`, `label`, `expr`, and usually `unit`, `precision` (decimals, 0 to 12) and `explanation`. |

**Keys** start with a letter and use letters, digits and `_`, up to 32 characters (`v_esc`, `r1`, `deltaV`). Every
key is unique across inputs, constants and outputs.

**Inputs are what a student changes** from one problem to the next. Physical constants (μ, G, g₀, c, a planet's radius)
go in `constants` with their metadata, even when the problem states their value. Give every input a plausible
`default`. Practice problems draw values between `min` and `max`; without them, from half to double the default.
Set `min` and `max` wherever only part of the range makes sense, such as an altitude above the atmosphere or an
eccentricity below 1.

**Outputs** are what is asked, plus the useful intermediate results, each one step with an `explanation` of why that
step is done. A student should be able to follow the solution from the explanations alone.

## Formulas

The `expr` of an output can use the inputs, the constants and the outputs above it. Use only what both the Python and
the HTML exports support:

- arithmetic `+ - * / ^`, parentheses, comparisons `< <= > >= == !=`, `and`, `or`, `not`, and `condition ? a : b`;
- functions `sqrt exp log log10 abs floor ceil round min max sin cos tan asin acos atan atan2 sinh cosh tanh`;
- the constants `pi` and `e`.

Trigonometric functions take radians. For an input in degrees, write `deg` after it, e.g. `sin(i deg)`. An output
meant to be in degrees converts explicitly: `acos(x) * 180 / pi`, with the unit `deg` (`/ deg` gives the same).

## Units

The app checks each formula's units: it multiplies out the units of the inputs and constants and compares the result
with the output's unit as SI dimensions. It also checks scale for simple products, quotients
and square roots of known, dimensional quantities. Numeric factors and ambiguous expressions
skip that check. Always verify an explicit conversion with a reference case.

- write units the app knows: `km`, `m`, `s`, `min`, `h`, `kg`, `N`, `J`, `W`, `km/s`, `m/s^2`, `km^3/s^2`, `deg`,
  `rad`. `km³/s²` and `m·s⁻¹` are accepted too;
- keep one unit system throughout a calculator (km and km/s for orbits, or m and m/s), so no hidden factors appear;
- inputs without a unit count as plain numbers, so a constant typed into a formula as a number breaks the check: make
  it a constant;
- a result in another unit than the formula gives needs an explicit factor and its own unit, e.g. an output
  `T_min = T / 60` with the unit `min`;
- units the app does not know (`AU`, `%`) are skipped, not guessed. Prefer known ones.

## Checklist before saving

- Every input and constant is used by some formula.
- The formulas evaluate with the defaults (no division by zero, no `sqrt` of a negative number, `acos` within ±1).
- The units add up, and every constant has its metadata.
- The labels, theory and explanations are in the language of the student's notes. Write math in them in the style of
  the *notecyclopedia-math-style* skill.
