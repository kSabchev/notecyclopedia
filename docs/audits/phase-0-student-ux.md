# Phase 0 student experience audit

22 December 2026 · main `48884eb` · Chromium · 1366 × 800 and 360 × 800 CSS pixels

**Baseline on main.** Both prominent actions on a new workbook lead to work that requires
a course. The student discovers this after choosing a file or starting a draft. The next priority is
making the destination of a reference visible on phones.

## Local fixes pending integration

The findings below describe the original build. These screenshots show the local changes using
synthetic data. Regression tests live in [the browser suite](../../apps/web/tests/e2e).

| Finding | Result | Playwright spec |
| --- | --- | --- |
| UX-01 | Create a course in place from Home, [Uploads](../images/phase-0-ux/after-files-bg.png) or the [editor](../images/phase-0-ux/after-editor.png) without losing the draft. | first-course |
| UX-02 | The [linked heading](../images/phase-0-ux/after-reference.png) clears the phone header on navigation and reload. | references |
| UX-03 | [Wide equations](../images/phase-0-ux/after-eq.png) signal horizontal scrolling and accept keyboard input. | phone-width |
| UX-04 | [Solution headings and values](../images/phase-0-ux/after-steps.png) distinguish practice from calculator inputs. | practice |
| UX-05 | A [linked article](../images/phase-0-ux/after-card.png) replaces the empty message on lecture cards without parts. | lecture-article |
| UX-06 | The symbols shortcut sits in the [phone header](../images/phase-0-ux/after-revisit.png) or desktop sidebar, clear of links and editor settings. | revisit-and-cards |

## Evidence and scope

Used the [browser test setup](../development.md#tests) with disposable accounts on the local test database,
English labels, light theme and two workers. Temporary Playwright scenarios adapted seven existing
specs at both widths. All 14 runs, 14 follow-up checks and six targeted probes completed successfully.
The probes recorded behaviour, including defects. These counts describe the audit, not new CI coverage.

The first lecture used the real course form, upload, article acceptance and navigation. The
[lecture fixture](../../apps/web/tests/e2e/lecture-article.spec.ts) simulated indexed status, draft and quiz
responses. Other scenarios seeded study data via the local API and used synthetic review counts.
No paid calls. Separate accounts isolated journeys. Reloading tested return within a session.
This review does not establish learning outcomes, long-term retention, actual touch-device behaviour,
Bulgarian layout, dark theme, assistive technology support or lecturer workflows.

## Findings in recommended order

### UX-01 · First course required too late

**High · both widths.** Sign up with no courses. On [Home](../images/phase-0-ux/empty-360.png) choose
**Upload files**, then select a Markdown file. The course selector is empty and the error appears
after selection ([phone](../images/phase-0-ux/uploaderror-360.png), [desktop](../images/phase-0-ux/uploaderror-1366.png)).
Return Home, choose **New note** and type a title. The editor initially shows Saved for a blank new page.
After typing, Save revision stays disabled without a nearby explanation
([phone](../images/phase-0-ux/nosave-360.png), [desktop](../images/phase-0-ux/nosave-1366.png)).
Creating a course through navigation unlocks the workflow.

**Acceptance.** Offer course creation before either action needs a destination. Resume the intended
task with the new course selected. Preserve any draft already entered. Cover direct visits to
`/files` and `/pages/new`, viewer-only users, loading and accounts with an editable course.
Use the existing course form and avoid creating anything automatically.

### UX-02 · Linked heading hidden under mobile header

**High · phone.** Follow the Bi-elliptic transfer link in the
[reference scenario](../../apps/web/tests/e2e/references.spec.ts). The URL and viewport assertion succeed.
The heading occupies y = 24–54 px underneath the 64 px header. Hit testing the heading returned a
header icon. Compare [phone](../images/phase-0-ux/referenced-360.png) with
[desktop](../images/phase-0-ux/referenced-1366.png). The [heading styles](../../apps/web/src/styles.css)
reserve only 24 px.

**Acceptance.** Show the full target below the header for reference clicks and direct fragment links.
Test the heading's position relative to the header after layout settles. Keep desktop alignment intact.

### UX-03 · Formula ends outside the visible block

**Medium · both widths.** Open a lecture with the long transfer formula from the
[phone fixture](../../apps/web/tests/e2e/phone-width.spec.ts). The audit labels it as the first burn.
The 325 px expression had 218 px on [phone](../images/phase-0-ux/equation-360.png) and 246 px on
[desktop](../images/phase-0-ux/equation-1366.png). The final subtraction is initially hidden.
[Horizontal scrolling](../images/phase-0-ux/scrolled-360.png) recovers it but hides the left side.
The whole page still passes its width check.

**Acceptance.** Move a competing caption below the expression when necessary. Show an overflow cue
when the expression still needs scrolling and verify that both ends are reachable by keyboard and touch.

### UX-04 · Two answers share the same heading

**Medium · both widths.** In the [practice scenario](../../apps/web/tests/e2e/practice.spec.ts),
check a generated problem and choose Show solution. The generated case and the underlying calculator
both say Step-by-step solution. The [phone example](../images/phase-0-ux/double-360.png) shows 6.932
and 7.546 km/s for different radii. The [desktop example](../images/phase-0-ux/double-1366.png) uses
another random radius. Both calculations are consistent with their own inputs.

**Acceptance.** Identify the practice answer and the original calculator result by context and input.
Keep the practice answer hidden until requested and keep the original inputs unchanged.

### UX-05 · Article and empty message contradict each other

**Medium · both widths.** Accept an article from a lecture original and return to Lectures.
The card links to the article and offers a quiz but also says “No pages for this lecture yet.”
See [phone](../images/phase-0-ux/linked-360.png) and [desktop](../images/phase-0-ux/linked-1366.png).
[Lectures.tsx](../../apps/web/src/routes/Lectures.tsx) excludes the linked article from the parts list
to avoid duplication, then uses that filtered list for the empty message.

**Acceptance.** Show the article once, suppress the empty section when only an article exists,
and retain the helpful message for genuinely empty lectures. Check additional notes and examples.

### UX-06 · Math shortcut overlaps All pages

**Medium · phone.** Use the [returning student fixture](../../apps/web/tests/e2e/revisit-and-cards.spec.ts)
with two questions to revisit. At the top of [Home](../images/phase-0-ux/revisit-360.png) the All pages
link spans approximately x = 274–336, y = 723–741. Its centre targets the link. Clicking (313, 738)
inside its lower edge opened the [math panel](../images/phase-0-ux/tap-360.png) and left the route at `/`.

**Acceptance.** Keep the shortcut reachable without covering navigation. Test multiple points within
the link at 360 px and check that they reach the wiki without opening the panel.

## What to preserve

- Once a course exists, the uploaded original, accepted article and quiz remain linked. Revealing an
  answer, marking Not yet and reopening saved questions worked at both sizes.
- The [calculator walkthrough](../../apps/web/tests/e2e/calculators.spec.ts) updated substituted values
  after changing initial speed. The [worked steps](../images/phase-0-ux/steps-360.png) show units and reasoning.
  Independent practice handled a wrong answer, a correct decimal-comma input and a new problem.
- The [recent pages workflow](../../apps/web/tests/e2e/study.spec.ts) retained order after reload and
  reopened the latest lecture. Existing references connected related material. Explicit prerequisite
  guidance and progressive step reveal remain [planned features](../roadmap.md).
