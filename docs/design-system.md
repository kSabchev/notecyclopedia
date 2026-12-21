# Interface design and review

Use the [running stylesheet](../apps/web/src/styles.css) for current light and dark theme values.
The [original design](../design/README.md) records the visual direction. Reuse existing components
and inspect neighbouring routes before creating a new treatment.

## Visual conventions

| Element | Guidance |
|---|---|
| Hierarchy | Use Schibsted Grotesk for controls, Source Serif 4 for reading and IBM Plex Mono for code. Preserve the heading order. |
| Colour | Use semantic surface, ink, muted and line tokens. Reserve accent for primary actions and AI tokens for model actions. Pair danger and success colours with text. |
| Layout | Match nearby spacing, content width and radii. Group controls by task. Give reading passages a clear, uninterrupted column. |
| Forms | Keep labels and units visible while editing. Place actionable errors beside the field and preserve entered values. |
| Tables and cards | Use tables for comparable values and cards for distinct tasks. Keep headings and row actions available on narrow screens. |
| Equations and diagrams | Preserve symbols and subscripts. Contain overflow within the figure or equation. Provide a text alternative and keyboard access to interactive values. |

## Interaction

Make reading and editing states obvious. Keep the primary action close to the material it affects.
Reveal advanced controls on demand. Identify paid AI actions before submission. Explain the effect
of destructive actions and provide confirmation or recovery when loss is possible.

## Review a changed screen

- [ ] Walk the main task on desktop, tablet and a 360 px viewport. Check both themes.
- [ ] Try Bulgarian and English labels, long titles, wide equations and many rows.
- [ ] Check empty, loading, success and error states. Confirm a failed action can be retried safely.
- [ ] Tab through controls, verify visible focus and accessible names, then close dialogs and check focus returns.
- [ ] Check contrast, zoom and page overflow. Ensure colour and pointer hover are never the only cues.
- [ ] Record the route, viewport, fixture and any issue. Use synthetic data for screenshots.

See the [phone-width tests](../apps/web/tests/e2e/phone-width.spec.ts) for repeatable checks.
