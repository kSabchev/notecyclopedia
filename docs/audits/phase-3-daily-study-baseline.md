# Phase 3 daily study baseline

26 December 2026 · branch `feat/phase-3-daily-study` on `ab3f1c0` · Chromium · 360 × 800 and 1440 × 900 ·
English (Bulgarian for overflow) · light theme · synthetic data · no AI calls

The baseline for [Phase 3](../roadmap.md#phase-3--daily-study), item 3.1. The walkthrough is scripted, so it can be
repeated after the changes: `pnpm --filter @nc/web audit` writes the measurements and screenshots to
`apps/web/test-results/audit/daily-study/` ([the script](../../apps/web/tests/audit/daily-study.spec.ts)).
The user's own walk with a real course is still to come.

**The highest-impact obstacle is that the passage gets lost.** Every way back to it opens the page at the top: from
Home, after Back from the calculator, and after a later visit. The passage was 6.7 screens down on desktop and 12.7 on
a phone. Everything the page offers for comparing and practising sits in its header or side column, far from where
the student reads. The goal of “back to the passage in at most two actions” is met by no route today.

## Set-up

One account for each width, made through the API:

- **Orbital mechanics**, lecture 1 *The two-body problem*: 16 sections, 64 blocks and one wide equation.
  The hard passage is section 9, *Specific energy*.
- Lecture 2 *Orbital transfers*.
- Originals: lecture 1 a text PDF, lecture 2 an **image-only PDF**.
- The calculator *Circular speed*, tagged with lecture 1.
- One saved course question on lecture 1.
- A revision plan with two tasks today: *Reread specific energy* (linked to the page) and *Practise lecture 1*.
- Reading history: lecture 2 opened, then lecture 1.

A second, fresh account at each width checks the first visit.

## What the student did, and what it took

Actions count clicks, taps and deliberate scrolls. *Screens* is the distance scrolled, in viewport heights. Requests
are API calls. Times are on a local development server and compare runs, not devices.

| Step | Desktop: actions · screens | Phone: actions · screens | Requests (both) |
|---|---|---|---|
| Open Home | 1 · 0 | 1 · 0 | 12 (11 on a fresh account) |
| Open the lecture from *Where was I* | 2 · 1.0 | 2 · 1.2 | 0 (preloaded) |
| Scroll to the passage | 1 · 6.7 | 1 · 12.7 | 0 |
| Compare the original | 4 · 12.0 | 4 · 23.8 | 0 |
| Open the calculator's practice problem, answer wrong | 5 · 5.3 | 5 · 14.0 | 1 |
| Back to the passage | 2 · 6.4 | 2 · 12.9 | 2 |
| Come back later: Home → the passage | 3 · 7.7 | 3 · 13.9 | 12 |
| Retry the mistake from Home | no route | no route | |

1. **Home → lecture.** *Where was I* starts at y = 873 px on desktop, at the fold, and at y = 951 px on a phone.
   Above it: the page title, *Today's revision*, *Today's question* and, on desktop, *Suggested for today*.
   On a phone the header alone takes 390 of 800 px ([phone](../images/phase-3-baseline/phone-home.png),
   [desktop](../images/phase-3-baseline/desktop-home.png)).
2. **Reading.** The passage is at 5,510 of 11,698 px on desktop and 9,692 of 21,529 px on a phone. On desktop the
   side column is empty beside the passage. Its contents (*Connected*, references, the page's actions) are at the top
   and do not follow the reader ([desktop](../images/phase-3-baseline/desktop-passage.png),
   [phone](../images/phase-3-baseline/phone-passage.png)).
3. **Original.** The only link to the original is in the page header, 6 screens up on desktop and 11.9 on a phone.
   It opens the PDF inline in a new tab, so the page stays where it was, but the student scrolls up to find the link
   and down again afterwards.
4. **Related problem.** The calculator link is in *Connected*: 5.3 screens away on desktop, and 14 on a phone,
   below the whole article. On the calculator the practice problem is behind a *Practice problem* button
   ([after the wrong answer](../images/phase-3-baseline/desktop-problem.png)).
5. **Back.** Back restores the scroll position from where the student left, not the passage. That is the side
   column on desktop (265 px) and the end of the article on a phone (20,510 px). Either way the passage is lost.
6. **Later.** A new tab on Home lists the lecture as opened. It opens at the top, with the passage 6.7 screens down
   (12.7 on a phone). Nothing records how far the student read.
7. **Retry.** After one wrong practice answer, Home shows nothing about it. *Suggested for today* still says
   “1 saved question not tried yet”, which is true, but it ignores the problem just missed. Suggestions only mention
   wrong answers from two misses on ([study picks test](../../apps/web/tests/e2e/study-picks.spec.ts)). The plan
   task *Practise lecture 1* is a checkbox with no link.

## Findings in priority order

### P3-01 — No route back to the passage (high)

This is steps 5 and 6 above. It blocks the Phase 3 goal at both widths. → **3.3**: remember the last heading read
and offer *Continue at “9. Specific energy”* on Home and on the page. When the student leaves for a linked
calculator or source, return to that heading.

### P3-02 — The lecture's tools are far from where the student reads (high)

The original, the calculator and *Practise* are all in the header or the side column. Reaching them from the passage
takes 5–24 screens of scrolling. → **3.4**: on desktop, keep the side column in view while reading. On a phone, put
the same three links in a compact bar the reader can reach from any point. A split view is not needed yet.

### P3-03 — Home buries Continue under four other sections (medium)

Home has 10 sections and is 3,144 px tall on a phone, about four screens. *Where was I* is the third section, below
the fold at both widths, and a single miss leaves no trace there. → **3.2**: one Continue card at the top, with
revision beside it. On a phone, shrink the title block. Fold the empty *AI sessions* and *Topics* lists and the empty
pinned formulas. The roadmap's rule stands: Home must not gain sections.

### P3-04 — Practice is offered in six forms on nine screens (medium)

From the returning account, one lecture can be practised from Home, Practise, Exam prep, Lectures, the lecture page,
the calculator, the plan, Daily questions and the course. The forms are:

- saved-question rounds,
- calculator practice problems,
- *Quiz me on this lecture* (AI),
- *Practice problems with AI* on the page,
- today's question,
- mock exams.

The labels differ from screen to screen (*Practise*, *Practise lecture 1*, *Practise: Lecture 1, Orbital mechanics*,
*Practice problem*, *Practice problems with AI*). The sidebar has 12 entries before the courses. This is not a Phase 3
item, but 3.2 and 3.4 should link to the single *Practise* screen rather than add another entry point.

### P3-05 — A scanned original is indexed with no text and no warning (medium)

unpdf, as used by the server, read 45 characters from the text PDF and **0 from the image-only PDF**. The ingest job
stores empty text and marks the upload *indexed*. Search and the tutor then know nothing of that lecture, and nothing
says so until an article draft fails with “scanned pages need OCR first”. → First tell the student on the upload that
no text was found. Then consider [*Read scanned lecture PDFs*](../roadmap.md#writing-and-keeping-your-notes).

### P3-06 — Keyboard users tab through the sidebar first (low)

On desktop the first 14 Tab stops are search and the sidebar. There is no *Skip to content* link. On a phone the
order is header, Upload, New note, then the revision tasks, which is reasonable.

### Checked without a finding

- **Overflow.** In Bulgarian, nothing scrolls sideways on Home or on the long page at 360 px (0 px of overflow). The
  wide equation scrolls within its block, with the Bulgarian hint to scroll sideways.
- **Slow history.** With *Where was I* delayed by 3 s, the rest of Home renders without waiting for it. The section
  itself is below the fold, so its placeholders were not seen.
- **First visit.** A fresh account sees *Create a course* above the fold at both widths
  ([phone](../images/phase-3-baseline/phone-fresh-home.png)). Below it are seven sections of empty states.

### Not checked

- **The history error.** The error message for a failing history request is below the fold in the screenshots, so
  it was not seen. The component renders an error note.
- **Other states.** A viewer-only account, an empty plan and revision due with no plan.
- **Real requests and bytes.** The synthetic library is small (Home transfers about 2 kB of API data in 12 requests).
  3.5 needs the larger library from the performance setup.
- **SCI-03 review.** Not started.

## Suggested order

1. **3.3** Resume at the passage (P3-01).
2. **3.4** Keep the lecture's tools in reach (P3-02).
3. **3.2** One Continue at the top of Home (P3-03), counting P3-04's entry points.
4. **No text found on the upload** (P3-05), a small change that fits 3.4's lecture context.
5. **3.5** Home requests, measured on the larger library.

Rerun the walkthrough after each change and compare the table above.
