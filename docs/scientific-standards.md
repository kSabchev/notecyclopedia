# Scientific standards

Use these checks for new lessons, calculators, plots and generated explanations. The linked authoring
skills define the formats accepted by the project.

## Notation and quantities

- Write in the student's language. Follow the [math style](../skills/notecyclopedia-math-style/SKILL.md).
  Use `$v$` inline and `$$...$$` on a separate line for display. Write `v_{\text{esc}}` for a word
  subscript, `r_1` for an index and `\cdot` for explicit multiplication. Check the KaTeX rendering.
- Define each symbol, reference frame, sign convention and unit at first use. Prefer SI. Keep customary
  course units when they aid comparison and show conversions explicitly. State degrees or radians.
- Give the source, value and units of physical constants and distinguish them from adjustable inputs.
  State assumptions and the range where the model applies.
- Carry full working precision through intermediate results. Round the displayed result to a justified
  precision and include its unit. Explain uncertainty when measurements limit precision.

## Worked example pattern

**Problem.** A cart travels 150 m in 30 s. Find its average speed.

**Model.** Use total distance $d$ and positive elapsed time $t$. The speed can vary during the trip.

$$v_{\text{avg}} = \frac{d}{t}$$

**Calculation.** Both values already use SI units. Dividing 150 m by 30 s gives 5 m/s.
Distance divided by time has the expected dimension of speed.

**Interpretation.** The cart covered an average of five metres each second. A common error is to use
displacement on a return trip. For practice, double the elapsed time at fixed distance and predict the result.

For longer problems, explain why each intermediate quantity is needed. Show conversions before substitution
and give a physical check such as the expected sign or limiting behaviour.

## Calculator and plot review

- Follow the [calculator specification](../skills/notecyclopedia-calculators/SKILL.md). Preserve keys used
  in embedded blocks. Supply realistic defaults, valid practice ranges and an explanation for each output.
- Check scale as well as dimensions. A kilometre and a metre share dimensions. Test equivalent inputs
  in different units and explicitly convert angle inputs for trigonometric functions.
- Give every input and result a unit, and write a conversion as its own number (`* 1000`, `/ 3.6`) rather than
  folded into a physical constant, so the automatic check can confirm it.
- Test an independently derived reference case, boundaries and an invalid domain. Document absolute
  tolerance near zero and relative tolerance elsewhere. Compare affected exports with the engine.
- Label axes, units and scale. Identify the valid domain and break curves at undefined values.
  Give a textual reading of the important trend and a numerical value accessible without hovering.
- For [exam plans](../skills/notecyclopedia-exam-plans/SKILL.md), use actual course page titles and
  available study days before the exam. Keep practice tasks concrete and allow time for review.
