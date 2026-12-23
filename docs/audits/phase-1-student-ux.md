# Phase 1 student experience audit

23 December 2026 · main `eca82ac` · Chromium · 360 × 800 and 1366 × 800 · English · light theme

Both journeys reached the same exported revision notes. The biggest obstacle was starting a quiz
from Exam prep on a phone. After the button disappeared, the first question was entirely below
the screen. A student could easily miss that the quiz had started.

## What the student did

1. In a new synthetic Astrodynamics course, upload `orbit.md` as the original for Lecture 1.
   Compare the [empty form](../images/phase-1-ux/360-empty.png) and
   [completed upload](../images/phase-1-ux/360-upload.png). The upload succeeded.
2. Open **Circular motion**, follow **Builds on → Radius and altitude** and close the new tab.
   The original lesson stayed open. Compare [phone](../images/phase-1-ux/360-lesson.png)
   and [desktop](../images/phase-1-ux/1366-lesson.png).
3. Find **Connected → Circular speed** [below the phone article](../images/phase-1-ux/360-links.png).
   Compare the [calculator substitution](../images/phase-1-ux/360-steps.png) with the worked
   example. With μ = 398600.4418 km³/s² and r = 7000 km, both gave 7.546 km/s.
   The calculator used its preset radius. No automatic transfer of values was tested.
4. Start **Practice problem**, enter 1.5 km/s and check the response. The
   [incorrect attempt](../images/phase-1-ux/360-wrong.png) showed “Not quite” and withheld
   the practice answer until **Show solution**. The original calculator result stayed visible.
5. Go back to the lesson, open **Review circular speed** in the connected exam tasks,
   start the lecture quiz and reveal the answer. Follow the lesson link and download Markdown.
6. With a saved course question for the same lecture, use **Practise** from the plan,
   start a round, reveal the answer and select **Not yet**. Return through the plan and
   filter by **To revisit**. The [saved question](../images/phase-1-ux/360-missed.png)
   retained its rating and linked to the lesson. The second Markdown download matched the
   first exactly, including the square root expression and worked result.

## Findings in priority order

### UX-07 — The first exam question opens below the phone screen

**Medium.** In a plan with one task today, a linked lecture and no saved questions, tap
[Quiz me on this](../images/phase-1-ux/360-exam.png) without scrolling first. The button
started at y = 762 px. After the response the button disappeared. The first question
started at y = 838 px and the viewport stayed at the top, even after 700 ms.
Compare the same state on [phone](../images/phase-1-ux/360-quiz.png) and
[desktop](../images/phase-1-ux/1366-quiz.png), where the question started at y = 569 px.
Scrolling manually revealed the question.

**First fix.** In [the exam task](../../apps/web/src/components/StudyParts.tsx), bring the
newly opened quiz into view after the first question renders, only if needed. Keep this
behaviour specific to the student's request. Preserve the desktop scroll position when
the question is visible. Extend [plan-study](../../apps/web/tests/e2e/plan-study.spec.ts)
to assert the first short question and Show answer control are in the viewport at 360 px
before clicking either. A visibility assertion alone passed even with the question offscreen.

### UX-08 — A temporary lecture failure leaves no retry action

**Medium.** Hold the lecture request, then return HTTP 503 with a synthetic explanation.
Both widths showed a [loading placeholder](../images/phase-1-ux/360-loading.png) followed by
[the error alone](../images/phase-1-ux/360-error.png). After restoring the endpoint, a
browser reload recovered the lesson. A student loses their place if they have to restart
the page. Add a retry action beside the message for transient failures in
[PageView](../../apps/web/src/routes/PageView.tsx). Test recovery on the same URL with the
original fragment, and keep denied or missing pages unavailable.

### UX-09 — Upload confirmation is easy to miss on a phone

**Low.** After choosing the file, the lecture number cleared and the helper text listed
Lecture 1. The first row containing the filename started at y = 854 px on the phone
and y = 554 px on desktop. A student might upload a second time to check whether the
first submission worked. Show an accessible confirmation near the upload control
when the upload succeeds. Distinguish receipt from indexing and check failed uploads
do not trigger a success message.

## Local follow-up

The original screenshots above document the baseline. All three new regression checks
failed against that baseline. The quiz had zero viewport intersection, and the Retry
button and upload receipt were absent.

| Finding | Verified behaviour |
| --- | --- |
| UX-07 | Opening an exam task quiz reveals the [first question and Show answer](../images/phase-1-ux/after-quiz.png) on the phone and leaves an already visible desktop quiz in place. |
| UX-08 | [Retry](../images/phase-1-ux/after-retry.png) recovered the linked section after a 503. A 403 exposed neither the section nor the retry control. |
| UX-09 | The [upload receipt](../images/phase-1-ux/after-receipt.png) names the file without claiming indexing finished. A subsequent rejected upload clears the success message. |

## Evidence and limits

- Used the [local browser setup](../development.md#tests), disposable course-owner accounts
  and a dedicated local test database. All measured document widths matched their viewports.
  Compared with [Phase 0](phase-0-student-ux.md), the prerequisite return path and
  distinct calculator and practice labels worked in this example. This was not a rerun of
  every Phase 0 scenario.
- The upload used the UI. Background indexing is disabled in this environment. The lesson,
  prerequisite, calculator, exam plan and saved question were seeded through the local API.
  The first quiz used the existing plan-study response pattern with synthetic content.
  Its displayed cost was simulated. The saved question and rating used real local endpoints.
  No paid AI, production data, physical phones or live extraction were involved.
- Temporary Playwright scenarios ran with two workers. An ambiguous calculator link selector
  stopped the first attempt at both sizes. Exact matching allowed both export checks to pass.
  The extended scenario initially mistook the practice section for an active round and timed
  out twice. Explicitly pressing Practise fixed the script. Both final journeys passed.
  Removed the temporary script after capturing the screenshots. These checks add no CI tests.
- This is a workflow review. Scientific validation across examples, generated content quality
  and [physical device verification](../roadmap.md#writing-and-keeping-your-notes) remain open.
