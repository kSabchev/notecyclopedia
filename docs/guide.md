# User guide

How to use Notecyclopedia. For installing and running it, see the [README](../README.md); for settings, see
[configuration](configuration.md).

AI features call Claude only when you press their button, and show what each answer cost. Everything else works
without an API key.

Actions that can be undone (unpinning a formula, removing a link, archiving a calculator) take effect at once and offer
**Undo** for a few seconds; actions that cannot (deleting, restoring an old version, moving, importing) ask first.
While Claude answers you see what it is doing, such as "Running Circular speed…".
If the connection drops, a notice at the top says so (offline, or the server not answering) and the page reloads its data
when the connection is back; you stay signed in.

- [Courses and lectures](#courses-and-lectures)
- [Pages, math and references](#pages-math-and-references)
- [Calculators](#calculators)
- [Orbit diagrams](#orbit-diagrams)
- [AI tutor and reading help](#ai-tutor-and-reading-help)
- [Daily questions and exam prep](#daily-questions-and-exam-prep)
- [Uploads and articles](#uploads-and-articles)
- [Claude Desktop and Claude Code (MCP)](#claude-desktop-and-claude-code-mcp)
- [Backup](#backup)
- [Settings](#settings)
- [Usage (admins)](#usage-admins)

## Courses and lectures

### Courses and members

If you have no courses or can only view them, create a course from **Home**, **Uploads** or
**New note**. You can keep typing in the editor and create the course without losing your draft.

A course holds pages, uploads and constants. Members are an **owner**, **editors** (who write) and **viewers** (who
read). To share a course, the other person signs up first; then the owner invites them by email from the course page.

**Course pack** (on the course page, for owners and editors) downloads the course for students to import as their own
copy, for example on another server, or to keep an editable copy of their own:

- **In it:** the pages as they are now (without their history), the lecture originals, the images pages show, the
  course constants, its past exams, its course questions, and your calculators tagged with the course (they become
  the student's own).
- **Also the uploads its articles were drafted from:** tick it to add them; other uploads stay out.
- **Never in it:** members, page history, plans, your own quiz and daily questions and their ratings, AI conversations, or your calculator links on
  past exam problems.
- **Importing:** students use **Import a backup or course pack** on the [Backup](#backup) page; the preview names the
  course, and the import makes a new course they own.

A course page lists its pages in sections: **Lectures** (by lecture number), **Example problems**, **Theory**,
**Notes** and **Sources**. Empty sections are hidden and each can be collapsed. **Edit order** moves pages within
their section. An example problem's lecture number is the lecture it practises, so problems are listed under their
lecture, and each lecture shows how many it has.

The Wiki and course pages switch between **By type** (the sections above) and **By lecture**: each lecture with its
original, then its lecture page, theory, notes, sources, example problems and calculators; pages without a lecture come
last. The browser remembers the choice.

**In this course** on a course page links to its lectures, your calculators tagged with it, its formulas and your exam
plans for it.

### Original lectures

After an upload succeeds, the filenames appear below the upload control. Check the
file list for indexing progress. A new upload clears the previous confirmation.

An upload (slides or a PDF) can be the **original** of a lecture:

1. In **Uploads**, give a lecture number while uploading (one file at a time), or use **Mark as original lecture** on
   a file already uploaded.
2. The number belongs to a course: the upload's course, or the course picked in the mark form (marking a file as
   another course's lecture moves it there).
3. Each lecture of a course has at most one original. Numbers already taken are listed and caught before saving.

An article created from an original starts with its lecture number. A file that moves to another course with its page
is unmarked.

### The Lectures tab

**Lectures** in the sidebar lists the originals in order. Each card opens the original and lists the lecture's pages,
example problems, calculators and exam-prep tasks; a list longer than four is folded behind *N more*. The card's
actions (**Article from the original**, **Quiz me on this lecture**) sit in one row. Lectures with pages or calculators but no original yet are named
underneath, with a link to Uploads.

A card whose original has no wiki article yet offers **Article from the original** (for editors of the course): Claude
drafts the article, which opens for review as from Uploads (see [Uploads and articles](#uploads-and-articles)) with the
lecture's number filled in. Once saved, the card links to it as *Article: <title>*.

**Quiz me on this lecture** (for any member of the course, once the lecture has pages) quizzes you with questions
that are saved, so practising costs AI only when there is nothing saved left:

- **Saved first:** pressing it shows up to five of your saved questions for the lecture, at no cost: those marked
  *Not yet* first, then ones never shown, then the ones shown longest ago. The card counts them (*Saved: 12 · to
  revisit: 3*).
- **New questions:** when none are left, or on **New questions**, Claude writes three to five about the lecture's
  sections asked about least (each page split at its top headings; pages hidden from AI are left out). It is shown
  your earlier questions on those sections and asked for other aspects. The cost is shown.
- **Got it / Not yet:** under a shown answer. *Not yet* brings the question back first; *Got it* rests it for 3
  days, then 7, 14 and 30 each time you know it again after it comes back (*Not yet* starts over). Pressing it twice
  in one round counts once; press it again to clear it.
- **Notes changed since:** a question whose section has been edited since it was made says so (in a round and in
  the list), as its answer may be out of date; delete it or keep it.
- Questions are your own. Each belongs to a section of a page, so it follows the page when it moves to another
  lecture, and goes when the page is deleted.
- The count on the card opens them in [Practise](#practise).

**Edit → Move lecture** moves a whole lecture to another course or number: the original and, by default, its pages,
example problems and calculators, renumbered. Their attached files and search index follow. A number already taken
there is caught first.

### Course overview

**Overview** on a course's page shows the course at a glance, assembled from your notes without AI. **Start here**
lists the lectures in order; then each lecture has its original, its **concepts** (the headings of its pages, each
with the first sentence under it as a short definition), its **formulas**, and its **calculators** with their
**notation** (each symbol with its meaning and unit, from the calculators' inputs, outputs and constants).

Open **Compare notation** to see differences across numbered lectures. For instance, if one calculator
uses km for radius and another uses m, follow the calculator links to check the conversion.
The comparison uses your active calculators and the first sentence under repeated page headings.
Symbols and units are case-sensitive. Missing units and missing definitions are skipped when comparing
those fields. Different wording can express the same idea. Follow the links to read each passage
before deciding whether to edit it. The panel stays hidden when no differences are found and on printouts.

Three levels choose how much it shows:

- **1 minute:** only what you marked as key: starred concepts and pinned formulas.
- **Exam** (the default): starred concepts and the main headings, and pinned or labelled formulas.
- **Everything:** every heading and formula, and the lecture's pages.

☆ next to a concept stars it as a **key concept**; ☆ on a formula pins it. Both are yours only and come first. The
overview lists formulas **without a label** under each lecture, with a link to add one, because a label is what makes a
formula readable here and on paper. **Print** prints the level you are looking at as a sheet, without the app around
it: the Exam level is your formula sheet.

**Summarise with AI** (for editors, when AI is set up) adds a short summary of the course, at the top, or of a lecture:
the gist in a sentence or two and the 3–7 points most worth remembering. It is made only when you ask, from the same
outline the overview shows (page titles, headings with their first sentence, and formulas) rather than whole pages,
with a cheap model (Haiku), so a lecture costs a fraction of a cent. The summary is kept for everyone in the course and
printed with the sheet, marked as AI. When the pages' headings, first sentences or formulas change, it says it is out
of date; **Update summary** makes a new one. Asking again while nothing has changed costs nothing. The 1-minute level
shows only the gist.

### Lecture numbers everywhere

- Any page type (lecture, theory, notes, sources, example problems) can carry a lecture number. A page with one links to
  its lecture's original.
- A calculator tagged with a course can also be tagged with one of its lectures.
- An exam-prep task can point at a lecture of its plan's course.

### Getting around

Pages, lectures, exam-prep tasks, calculators and courses link to one another:

- **The lecture's tools** (at the top of a lecture page, and staying there as you read): the lecture's **Original**
  (opens in a new tab, so your place stays), **Practise** for that lecture, and up to two of its calculators. On a
  phone they sit under the header. A page without a lecture, original or calculator shows none.
- **Connected** (beside a page, and under a calculator): the lecture and its original, the lecture's other pages, the
  calculators tagged with it or made from the page, and the tasks of your active exam plans that point at the page, the
  lecture or the calculator.
- **Lecture cards** list the tasks about the lecture. A link to a lecture (`/lectures#lecture-…`) scrolls to its card
  and highlights it.
- **A calculator** links to its course and lecture. The calculator library can open filtered to a course
  (`/calculators?course=…`).

### Useful links

**Useful links** in the sidebar lists NASA's Eyes, the Copernicus Browser, JPL Horizons and CelesTrak, each with a note
on what it is for. Add your own (name, address, note): they are saved to your profile, only `http(s)` addresses are
accepted. Removing one takes effect at once, with **Undo** for a few seconds.

## Pages, math and references

If a temporary error prevents a page from opening, choose **Retry**. The reader keeps
the current link, including the section you were trying to reach.

### Install on your phone

Open Notecyclopedia over HTTPS. In a supported browser, choose **Install app** or
**Add to Home Screen** from the browser menu or Share menu. The icon opens the app
at Home. Connect for the first launch and sign in if prompted. Installing the app
does not download your lessons.

### Save one lesson on a trusted device

Open a lesson online in the installed app or a supported browser. Choose **Save offline**
and confirm. This replaces the previous saved lesson with a plain text copy, including
formulas as LaTeX. Reopen Home in the same app or browser profile without a connection
to read it. Images, live widgets and editing require a connection.

**Anyone using that browser profile can read the copy.** Avoid shared devices.
The copy expires after 24 hours or at the original session expiry, whichever comes first.
Use **Remove offline copy** in the lesson or offline reader to erase it earlier.
Signing out also clears it. If course access changes while disconnected, the app
cannot detect that change until it reconnects.

### Read during a connection loss

Keep the signed-in tab open. If the connection drops, choose **Read offline** in the banner,
then select a lesson under **Recently opened**. The list holds up to five pages opened in
this tab. Text and equations remain readable. Reconnect for links, images, interactive
blocks and editing. Reloading, closing the tab, signing out or reconnecting clears the list.
After reconnecting, successfully refreshed pages can appear again.

### Cite uploaded material

Open **Source files** on a saved page. **Reference list** includes attached uploads (including
figures), the file used to create the article and the numbered lecture's original, when available
in the same course. Each file appears once. Review the list and keep only sources you used.

Choose **Copy references** for a numbered list or **Download BibTeX** for a UTF-8 `.bib`
file with one `@misc` entry per file. If clipboard access is blocked, select the text and copy it
manually. The list uses filenames as provisional titles with the course and page as context.
Verify titles, authors, dates and other required details against each work before submission.
Uploading a file does not establish who wrote it or when it was published.

### Download Markdown

Select **Download Markdown** in **Read** to save the current page as a UTF-8 `.md` file.
Open it in a Markdown editor with LaTeX support to edit inline math (`$…$`) and displayed
equations (`$$…$$`). The file includes **My note** callouts. Check them before sharing.

Images and internal references point to the original server and still require access.
Interactive blocks link back to the page. The download includes neither a copy of the
uploads nor your current calculator inputs. Use the backup feature to restore a workbook.

### Present a page

In **Read**, select **Present** to enlarge the lecture and hide navigation. If the
browser blocks fullscreen, the lecture fills the available tab. Scroll through the
page and try changing an orbit or a calculator input. Select **Exit presentation**
or press Escape to return to the reader with the live values intact.

Review the page before sharing your screen. The audience can see the page content,
including personal notes, current inputs and revealed solutions.

### Print a handout

In **Read**, select **Print handout**. Choose a printer or **Save as PDF** in the browser dialog.
Turn off browser headers and footers if you want to omit the page address and date.
The handout includes the course, title, page text, formulas, figures and callouts, including
**My note** blocks. Review these before sharing. Interactive calculators, plots and orbit diagrams
print as labels. Open the original page to use them. Navigation, editing controls, live inputs,
practice answers and the AI panel stay off the handout.

### Reading equations

For a wide formula, swipe sideways within the equation or focus it with Tab and use the arrow keys.
Open **Math symbols** from the sidebar or the Σ button in the phone header. Escape closes the panel.

![A lecture page with inline math, a formula block and its lecture link](images/page-view.png)

### Writing and history

Pages are edited in a rich-text editor with headings, lists, links, formula blocks, inline math, calculators, plots,
orbit diagrams and images. Every save is a new revision; a save based on an older revision is refused instead of
overwriting someone else's changes.

The **History** tab lists every revision. **Show changes** compares a revision with the one before, block by block
(formulas as LaTeX), with long unchanged stretches collapsed. Editors can **Restore this version**: it is saved as a new
revision, so nothing is lost.

**Review & polish** asks Claude to check a page for errors and clarity and propose a revised version. The proposal opens
next to the current page, where you can change it; **Restore AI version** discards your changes to it, and nothing is
saved until **Accept changes**. The two versions scroll together, so the same heading is always at the same height on
both sides; after a review of chosen sections, both open at the first of them. It is also the way to rewrite AI-sounding wording.

A page with headings asks first what to review: **The whole page**, or one or more sections: the opening before the
first heading, or a heading and everything under it, down to the next heading of the same level (a subsection of a
ticked section is included). A long page does not fit one review, so it is reviewed in parts: neighbouring sections
share a call while they fit, and the parts are reviewed at the same time. Parts that are probably too long are marked;
one clearly too long is not sent, and the review notes say so while the other parts are still reviewed. The reviewed
sections go back into the page, and only they change.

### Math

- **Formula blocks** hold displayed equations, with an optional label and description.
- **Inline math:** type `$…$` in a sentence (for example `$v_{esc}$`) and it is typeset; click it to edit the LaTeX. A
  space inside needs a LaTeX character, so "$5 and $" stays money.
- **AI text saved to pages** (daily questions, Save to page, topic hubs, PDF articles, Review & polish) is converted the
  same way: `$…$` and `\(…\)` become inline math, `$$…$$` a formula block, and Markdown formatting comes through.
- **A LaTeX tidy-up without AI** is applied to AI-written formulas: word subscripts become upright text
  (`a_{par}` → `a_{\text{par}}`; indices like `a_{ij}` and single letters like `a_p` are kept), `*` between factors
  becomes `\cdot`, and `\displaystyle` is dropped.
- **Tidy formulas** in the editor toolbar does the same for older pages: it converts math left as `$…$` text and tidies
  every formula. It is an ordinary edit to review, undo (Ctrl+Z) or save. Text in code is never changed.

### Terms and references

**Builds on** lists pages referenced in the text that you can read. Each appears once, in order
of first mention. Select a title to open its first referenced section or page in a new tab.
Close that tab to return to your place. The list comes from links in the text, so it can include
related reading as well as required background. No AI is involved.

Every heading is a **term**: it keeps a stable id across edits and appears in search above whole pages, so searching a
topic opens the page at that section. Theory pages rank above the lectures they summarise.

**Reference** in the editor toolbar links the selected text (or inserts a name) to a page or to a term on it. References
open inside the app and scroll to the heading; a dotted underline tells them apart from web links. Each page lists
**Referenced by** (with the section each reference points to) and **On this page** (its own sections). Backups keep
references.

### Topic hubs

A **theory page** works best as a topic hub: a short overview, the key formulas, and links to where the course covers
the topic, rather than a copy of the lectures (copies drift apart and make search and the AI see everything twice).

On a theory page, **Draft topic hub with AI** uses the title as the topic. Claude writes the overview and formulas from
the course's notes and picks where the topic is covered from the course's matching sections; the app builds the links
from that list, so they always point at real sections. The draft only fills the editor.

### Formulas

The **Formulas** page groups formulas by course and lecture, with course filter chips and a text filter.

- **Formula cards** (no AI): click a formula to see where else it appears in your courses (compared without spaces) and
  the calculators made from or embedded in its page.
- **Pinned formulas:** the ☆ in front of a formula (while reading, on its card or in the Formulas list) pins it to your
  home page. Pins are your own and do not change the page, so everyone, viewers included, pins for themselves. Remove a
  pin from the home page with its ×, and **Undo** brings it back.

## Calculators

### Your library

Calculators are **personal**: only you see, change and run yours. The **Course** field is a tag, not sharing: it sorts
the library and links the calculator to the course's lectures. Deleting or leaving a course clears the tag; the
calculators stay yours.

- **Sort and filter:** grouped by course (in course order, untagged last) and lecture, or sorted by name or last edited,
  with a **Show course** filter.
- **Archive:** hides a calculator from the library, the picker and the tutor; pages that embed it keep working.
  **Archived** lists them, and **Restore** brings one back.
- **Duplicate:** a copy with the same tags, linked to its original, to change while pages keep using the original.
- **Import .json:** add a calculator from a file exported here or written elsewhere.
- **Dates:** under its name, when the calculator was created and, once changed, when it was last modified (hover for the
  exact time). Changing its definition, course or lecture counts; archiving does not.

### Editing

The visual editor sets the name, description and **theory**, the **inputs** (key, label, unit, default, min, max,
step), the **constants** and the **results** (key, label, unit, formula and a step explanation). **Edit JSON** shows
the same calculator as JSON. Constants are picked from the built-in scientific constants and the course's constants;
adding one copies its value and unit into the calculator (units are descriptive, not converted).

A calculator's page shows the theory and a **step-by-step solution**: each result's formula, the same formula with the
current values and units filled in, and the result.

When a lecture includes a calculator, check its defaults against the example.
Enter any different values in the units shown and select **Show steps**.
You can open **Practice problem** to try new numbers. Select **Close** to return
to your original inputs and step. Reloading the lecture restores the defaults.

The app warns when an input is below its configured minimum or above its maximum.
You can still explore values outside that range. Check whether the formula applies
before using the result. For example, orbital radius is measured from the centre
of the body. If you have altitude, add the body's radius first.

Check the scale of each unit too. A formula that computes km/s needs a factor of
1000 to produce m/s. Changing the output label alone leaves the number unchanged.

For calculators with several outputs, start with the first step. Try explaining why the formula
applies before selecting **Next step**. Use **Back** to revisit a calculation or **Reveal all steps**
to compare the full solution. **One step at a time** returns to the step you were viewing.
Changing a valid input updates the calculations in place. If an input is missing or invalid,
correct it to restart the walkthrough. The results panel still shows all valid outputs.

**Common mistakes** in the calculator editor lets you write an optional practice hint for each
output and each of three patterns. The answer can have the opposite sign or be 1,000 times too
large or too small. For example, if the output is in km/s, a hint for an answer 1,000 times too
large could ask “Did you leave the speed in metres per second?” A match suggests a possible cause.
Only the calculator owner can edit these hints. They travel with the calculator JSON.

**Check my answers** shows a hint only after grading a wrong answer that matches the pattern
within 1% of its expected value. Editing an answer clears feedback. No AI is called. The AI
portal's **Check my working** is a separate workflow.

**Practice problem**, under every calculator (on its page and where a page embeds it), makes a problem like this one
with new numbers, without AI. Each input gets a random value within its min and max (half to double its default where
those are missing), rounded to its step or to three significant figures. Type your answers and **Check my answers**
marks each one right or wrong without giving it away; an answer within 1% counts, and a decimal comma is fine.
Check one step at a time or all of them; answers you leave empty are not marked.
- **Units:** a number alone is taken to be in the unit shown. You can also type a unit (`7550 m/s` for an answer in
  km/s) and it is converted. A unit of something else is marked wrong; one the app does not know is not marked.
- **Hint** beside a step gives more each time: why the step is done and which quantities it needs, then the formula
  (**Show formula**), then the step worked out (**Show this step**), which also shows the earlier values it uses.
- **Why an answer is wrong**, when the calculator can tell: it follows from an earlier answer of yours that is not
  right yet, or an earlier answer was rounded too much. A right answer with too few figures for the steps that use it
  says so; four significant figures are always enough.
- After a known mistake, a finished problem or the solution, **Another with new numbers** gives the same steps with
  other values.

**Show solution** gives the exact answers and the step-by-step solution with those numbers, and **New problem** draws
another. **Practice solution** uses the problem's numbers. **Solution for your calculator inputs**
shows the values you entered in the calculator and the steps for those values.

The page's **Practice problems with AI** button is the other kind: Claude writes the problems from the page.

**Problem sets** (the third tab under Calculators) turns calculators into printable variants for a seminar or an exam,
without AI. Give the set a title, tick the calculators (one problem each, in the order you tick them), and choose
**Numbered, one per group** with a number of variants, or **One per student** with a list of names. Each variant gets
new numbers for every problem. **Problem sheets** shows each variant with the given values, blanks for the answers and
a Name line; **Answer key** shows the exact answers, with the step-by-step solutions unless you turn them off. **Print
problem sheets** and **Print answer key** print one variant per page, without the app around it.

The **set code** fixes every number: the same code, calculators and variants always give the same sheets and key, so
you can print the key later or reprint a lost sheet. The page's address keeps the whole set, so a bookmark or a link
brings it back; **New code** draws new numbers.

Formulas are checked when saved against what both the Python and the HTML exports support: arithmetic, comparisons,
`and`/`or`/`not`, `condition ? a : b` and the common math functions. Write `theta deg` to use an input in degrees, for
example `sin(theta deg)`. A formula gives the same value in the app, Python, HTML and Excel. It fails, with the output's
name, when any part of it has no finite value: `1 / 0`, `sqrt(-1)`, `x % 0`.

### Checks

**Automatic checks** (no AI) run whenever a calculator is shown or edited:

- every formula evaluates with the default values;
- every input and constant is used;
- no `%` is followed directly by `+` or `−`: `5% + 1` is read as the remainder of 5 divided by 1. Write `(5%) + 1` for a
  percentage, or `x % (−y)` for a remainder;
- each formula's units give its result's unit (compared as SI dimensions, so `sqrt(mu / r)` with μ in km³/s² and r in
  km gives km/s). Inputs without a unit count as plain numbers, angles as numbers, and units the app does not know
  (`AU`, `%`) are not checked rather than guessed.

For simple products, quotients and square roots, **Automatic checks** also compares
the unit scales. For example, if the inputs give km/s and the label says m/s, the
warning suggests multiplying by 1000. Check the intended unit before editing.
The app leaves the formula unchanged.

A conversion written as a number is checked too. `v_kmh / 3.6` for m/s, or `a * 1000` for km to m, is accepted.
`v_kmh * 3.6` is pointed out as converting the wrong way. When the units need converting and no number in the formula
does it, the check asks you to look: a number can hold both the physics and a conversion (500000 for ½ × 10⁶), which
the app cannot take apart. Values without a unit are not checked, so give inputs and results their units.

In multi-step solutions the app rounds displayed substitutions. Later formulas use
the original values. Keep the extra digits when checking the final answer by hand.

**Physical constants are constants, not inputs.** A gravitational parameter given as an input (key `mu`, `μ`, `GM` or
`mu_…`, or labelled "gravitational parameter") is flagged, and **Make it a constant** turns it into one with the same key,
so pages that embed the calculator are unaffected. **Make constant** in the editor does the same for any input.

**Check formulas with AI** asks Claude to review the physics, units, defaults, theory and step explanations, with the
automatic checks attached. It lists its findings and the exact changes it proposes; **Edit with these changes** opens
them in the editor, and nothing is saved until you press Save.

**Rework with AI** takes a request in your words ("solve for the radius instead", "add the escape speed") and proposes
the reworked calculator the same way. Duplicate first to keep the original.

### In pages

The editor's **Calculator** button inserts a calculator as an interactive **calculator** or as a **plot**: choose the
input to sweep, its range and up to four results. Results with different units get a chart each. Readers change the
other inputs, read values with the pointer or arrow keys, and open a table of the values.

**An example with its own values.** Tick **Open with an example’s own values** in the block's settings, name the example
and give the values that differ from the defaults. A value can have a unit (`7000000 m` for an input in km) and is
converted. The block then opens with the example, and after a reader changes something **Reset to the example** goes
back to it. The saved calculator keeps its own defaults, and so do other blocks.

**Predict a change**, on every calculator and plot, asks what happens to a result when one input doubles, halves or
changes by 10%. Say whether it goes up, goes down or stays the same, then **Compare**: the two computed values and
their ratio, the formula with its explanation, and the plot with both points marked. Move **Vary** to follow the line.
It starts from the values in the block and never changes them. Only changes inside the input's limits are offered. No AI.

A block stores a copy of the calculator, so it works for every reader, survives backups and is visible to search and
the AI. **Update from library** pulls in later changes to your own original.

### Exports

| Format | What you get |
|---|---|
| `.json` | The calculator definition, to import elsewhere. |
| `.py` | A Python function; the theory in the docstring and each explanation above its step. |
| `.html` | A standalone page that works offline: the calculator, the theory and a live step-by-step solution. |
| `.xlsx` | An Excel workbook: input cells, each result as an Excel formula with its formula text and explanation, and the theory on a second sheet. |

### The calculator format

```json
{ "version": 1, "name": "Projectile motion",
  "theory": "Horizontal speed is constant; vertically the projectile accelerates downward at g.",
  "inputs":  [{ "key": "v0", "label": "Initial speed", "unit": "m/s", "default": 20 },
              { "key": "theta", "label": "Angle", "unit": "deg", "default": 30 }],
  "constants": { "g": 9.81 },
  "constantMetadata": { "g": { "name": "Standard gravity", "symbol": "g", "unit": "m/s²" } },
  "outputs": [{ "key": "T", "label": "Flight time", "unit": "s", "expr": "2 * v0 * sin(theta deg) / g",
                "explanation": "Twice the time to reach the top." },
              { "key": "R", "label": "Range", "unit": "m", "expr": "v0 * cos(theta deg) * T" }] }
```

`theory` (paragraphs separated by blank lines) and each `explanation` are optional. Each result can use the inputs, the
constants and the results above it.

## Orbit diagrams

![The orbit viewer showing a Molniya orbit in its plane and in 3D](images/orbit-viewer.png)

Add an interactive two-body orbit to a page with **Orbit diagram** in the editor's Calculator dialog, or open **Orbits**
in the navigation for the standalone viewer. Its address takes the elements, for example
`/orbit?a=26600&e=0.74&i=63.4&argp=270`.

- **Elements:** set a, e, i, Ω, ω and ν with sliders or numbers, pick a preset (ISS, Sun-synchronous, GTO, GEO, Molniya,
  Tundra) or change the central body (Earth, Moon, Mars). Only closed orbits are supported (e below 0.99).
- **Orbital plane:** the body at a focus, the apsides, the position and velocity vectors, the true anomaly and the
  flight-path angle. The velocity arrow's length is the speed, with vₚ and vₐ to the same scale at the apsides.
  **Equal areas** shades sectors swept in equal times (Kepler's second law).
- **3D view:** the orbit against the reference plane (the part behind it dashed), the line of nodes and the Ω, i and ω
  angles. Drag it, or use Turn and Tilt, to rotate.
- **Play** runs a simulated clock. **Time warp** sets simulated seconds per real second (real time to ×100 000; at the
  default ×1 000 a low orbit takes about 5 s and a geostationary one 86 s), so orbits keep their true relative periods.
  The clock restarts when you change the orbit.
- **Derived values:** altitudes, period, the speeds at the apsides, the circular and escape speeds at the current
  radius, and the J2 drift rates. Pages show the key values with **More values**; the viewer shows all.
- **J2 drift** adds the secular effect of the equatorial bulge: the node regresses (which keeps the Sun-synchronous
  preset following the Sun at about 0.986° a day) and the periapsis precesses, except at the critical inclination 63.4°
  (Molniya, Tundra). The 3D view also draws the orbit 30 days later (dotted). Short-period terms, drag and third bodies
  are not modelled.
- **Ground track:** three orbits at a time on a 30° longitude–latitude grid, with Earth's coastlines (Natural Earth,
  public domain). For Earth, **Start (UTC)** sets Earth's rotation at the start, so longitudes are real; for the Moon and
  Mars, longitudes are relative.

Readers explore freely; in the editor, **Save orbit** stores the current elements as the block's starting orbit.

**TLE import.** In the orbit viewer, **Paste a TLE** takes a two-line element set, for example from
[CelesTrak](https://celestrak.org), with or without the satellite's name line before it. Each line's checksum is checked,
and an error says which line is wrong. **Show orbit** draws the satellite's orbit around Earth with its name, the epoch
of the elements and how old they are, and turns on the ground track starting at the epoch, so its longitudes are real.
The address carries all of it, so the link can be shared or opened again. A TLE holds SGP4 mean elements; the viewer
draws them as a two-body orbit (with J2 if you turn it on), right to a few kilometres at the epoch, after which the real
satellite drifts away within hours to days.

**GMAT and FreeFlyer files.** GMAT scripts (`.script`) and FreeFlyer mission plans (`.MissionPlan`) can be uploaded.
**Preview** shows them as read-only text (nothing is run) and lists each spacecraft whose initial orbit the file
defines, with **Open in orbit viewer**. The files are read by an independent parser of their plain-text assignments; no
GMAT or FreeFlyer code is included or needed. FreeFlyer is a trademark of a.i. solutions, Inc. GMAT is developed by
NASA. Notecyclopedia is not affiliated with or endorsed by either.

### Transfer diagrams

A Hohmann transfer between two circular orbits, flown. Add one to a page with **Transfer diagram** in the editor's
Calculator dialog (it starts from a 300 km orbit to geostationary orbit), or open **Open the transfer viewer** from the
orbit viewer. Its address takes the central body and both radii from the body's centre, for example
`/transfer?r1=6678&r2=42164`.

- **Orbits:** set the first and target orbit radii (km; the altitude is shown under each) and the central body.
  **Swap** turns a raise into a descent. Both orbits must be above the surface and different.
- **Diagram:** to scale, with the first orbit in grey, the target orbit in green, and the flown half of the transfer
  ellipse dashed. Both burns are marked with their Δv. The hollow circle and the angle φ show where the target must be
  when the first burn starts, so that it arrives together with the spacecraft.
- **Play** flies the mission on a simulated clock, from a quarter of the first orbit before the first burn to a quarter
  of the target orbit after arrival; the time warp is chosen so this takes about 12 s. **Mission time** scrubs through
  it. Above the diagram: the time from the first burn (T−/T+), the leg being flown and the speed now.
- **Values:** both burns and the total Δv, the transfer time (half the ellipse), the phase angle φ, the time between
  chances to start (the synodic period), the transfer ellipse, and the speeds before and after each burn. They use the
  same formulas as the built-in *Hohmann transfer* calculator. Going down to a faster inner orbit, the target laps
  the spacecraft during the transfer, so φ is the angle left over, between −180° and 180°.

Readers explore freely; in the editor, **Save transfer** stores the current orbits as the block's.

## AI tutor and reading help

### The AI portal

The portal answers from your notes and cites them as `[n]`. Its six modes:

| Mode | What it does |
|---|---|
| **Ask** | Answers a question about your notes. |
| **Tutor** | Helps you solve a problem yourself: explains the idea, asks what you tried, gives one hint at a time. **Next hint** and **Show full solution** are one click away. |
| **Check my working** | Takes the problem and your attempt, typed or as up to three photos, and points out the first mistake instead of redoing it. |
| **Summarize** | A short summary of the material. |
| **Solve** | A worked solution, step by step. |
| **Build calculator** | Explains the formulas and makes reusable calculators from them. |

Ask in Bulgarian or English, whichever language your notes are in. When your notes hold the other language, the portal
also searches for the question's words in it. That is a small extra AI request, counted in the answer's cost.

**Check work against a page.** Open an AI-visible page and select **Check my working**.
Check the page title above the message box, then type your attempt or attach a photo and send it.
Opening the portal alone runs no check. The tutor can quote a saved hint when it identifies the
specified mistake as your first error. This uses the normal AI check and can misidentify a mistake.

To write a hint, open **Edit → Page settings → Common mistake**. Describe one error, such as
using altitude as orbital radius. Give a retry hint, such as “Draw the planet and mark its centre.”
Save the revision. Clear both fields to remove the note. Anyone who can read the page can access
these fields. A hint quoted in a saved conversation remains there after the note changes.

- **Sources:** choose which courses to search, or all of them.
- **Photos:** **Add photo**, or paste an image into the message box. Photos are downscaled in the browser and kept with
  the conversation, so follow-up questions still see them.
- **Numbers come from your calculators.** Claude can search your calculators and run one instead of doing the
  arithmetic itself. Each run is shown under the answer with its step-by-step solution, and you can change its inputs.
  Only your own calculators, not archived ones, are visible to it.
- **Orbit diagrams:** Claude can show one with its answer ("show me a Molniya orbit"), to explore or open in the viewer.
- **Transfer diagrams:** for a Hohmann transfer ("how do I get from LEO to GEO?") Claude shows the transfer diagram and
  quotes its Δv, transfer time and phase angle, which the app computes.
- **Calculators on request:** under a Solve answer, or a full solution from the tutor, **Make a calculator from this**
  makes them from the solution (one calculator per independent calculation, up to six) and keeps them with the answer.
  **Save to library** tags a calculator like one made in the app: with the page the question was asked from (or the
  only page the answer used), and that page's course and lecture; otherwise with the one course the question was
  limited to. The card says where it will be saved.
- **Cost:** every answer shows its tokens, the estimated cost and the model.
- **Sessions:** your recent sessions are listed beside the chat; open one to continue it.

**Results are kept for 15 minutes.** A page review, a calculator check or rework, a topic hub draft and an article
draft are kept on the server for 15 minutes. If you leave the screen and ask for the same thing again, you get the kept
result at once, marked *From 3 minutes ago, kept from your earlier request*, and no credits are used. **Generate again**
makes a new one. A changed page or calculator counts as a new request. Kept results are lost when the server restarts.

### Help while reading

While reading a page, select text and choose **Explain**, **Why does this hold?** or **Show an example**, or click a
formula block for the same questions. The answer opens in a side panel with the page as its source, and can be
continued in the AI portal.

**Keep the answer** so it is paid for once: **Add to page** opens the page editor with the answer added at the end as an
unsaved change, under a heading naming the question. In the AI portal, **Save to page** does the same for any page an
answer cites.

**Check my understanding** under an answer (portal and reading panel) asks two or three short questions about it. It is
made once, when you press it, and kept with the answer; answers stay hidden until you show them.

## Daily questions and exam prep

### Daily questions

**Daily questions** (**Today's question** on the home page and in [Practise](#practise), where **All daily
questions** opens the whole list) are study questions about your recent lectures, made only when you ask; answers stay
hidden until you want them.

- **In the question bank:** each daily question is also one of your saved questions, labelled *Daily question* in
  Practise. Mark it *Got it* or *Not yet* under its answer; it then comes up in practice rounds like the rest, and
  [exam plans](#exam-prep) count it.

- **Today's question:** **Generate** makes the first question of your day; pressing it again costs nothing. Pick a
  course or all of them (remembered in the browser).
- **Ask me a question** makes another one at any time.
- **Topics** are the headings of your six most recent lectures and theory pages, chosen without AI: a topic never asked
  comes first, then the one asked longest ago. When a topic comes up again, Claude is shown your earlier questions and
  asked for a different aspect.
- **Grounded:** the question and model answer come from that section's notes, in the notes' language; anything beyond
  the notes is labelled.
- **Check my answer** opens the tutor's Check my working mode. **Tell it as a story** and **Harder question** are kept,
  so each costs at most one call. **Ask your own question** opens the tutor. **Save to page** appends the question, its
  answer and expansions to its page.
- **All questions:** newest first, grouped by day, with a course filter, search and **Load more**.

### Where was I

**Continue reading** at the top of the home page is the page you opened last; today's revision tasks sit beside it.
Below, *Where was I* shows the other pages you opened recently, your latest AI sessions, and **Topics you asked
about** (the pages your answers of the last 30 days came from), each list only once it has something in it. It comes
from your own activity, with no AI. On a phone it comes before the study suggestions, so it is near the top.

A page also remembers where you were reading it: the heading you stayed under for a few seconds while scrolling
yourself. Jumping past a section to follow a link does not move it. *Continue reading* and the pages in *Where was
I* then say **Continue at “…”** and open at that heading. Opened another way (from a list, with Back, or after a restart),
the page offers **Continue at “…”** at the bottom of the screen: one tap scrolls there, **Stay here** dismisses it,
and it goes away once the heading is on screen. A link to a particular heading always opens there instead. Each
person has their own place; it is forgotten when the heading is removed from the page, and it goes with the page
when you lose access to the course.

### Exam prep

**Exam prep** in the sidebar proposes a revision plan:

1. Choose a course, the exam date (up to 90 days ahead), minutes a day and the weekdays you study.
2. Optionally choose the exam's scope and how well you know it (*I know it*, *Shaky*, *New to me*). The pages are
   grouped by lecture: a lecture's checkbox and setting apply to all its pages at once, and single pages can still be
   changed (the lecture then shows *Mixed*).
3. Claude proposes the plan in one call, going through the lectures in order with more time for shaky and new pages;
   the app fills in the dates and page links, so they always point at real days and pages. A task about a whole
   lecture (say, its formulas) keeps that lecture.

The same call also gets what the app already knows, at no extra cost: about how long each page takes, your *Not yet*
quiz questions on it, how often you asked the tutor about it in the last 60 days, and whether you have never opened it
(or not for two weeks or more), and how many [past exam](#past-exams) problems drew on its lecture. Pages you keep
missing or asking about, and lectures exams favour, get more time and a second look; pages you have never opened get a
first read early; each day is filled to about your minutes a day.

**Studying from the plan.** Each day shows:

- **Its lectures**, each with what to study from: *Original* opens the uploaded slides or PDF, then the lecture's
  pages and its example problems.
- **About how long each task takes** (*≈ 35 min*): about a minute per 100 words of its page and two per formula. A task
  without a page counts 30 minutes. The day's total of unfinished tasks is shown against **Minutes a day**, which you
  can change at the top; a day well over it is marked, so you can move a task to a lighter day.
- **One-click actions** on a task: **Practise** when its lecture has saved quiz questions; **Quiz me on this** when it
  has none yet (AI writes the first ones, only when clicked); **Ask the tutor**, which asks the tutor about the task's
  page with that page as the source. When the first quiz question opens below the
  screen, the plan scrolls to the quiz.

Keeping the plan current needs no AI:

- Tick tasks off, rename, remove or add tasks, move a task to another study day, or change the exam date. Each change is
  saved at once.
- **Catch up** spreads unfinished tasks from past days over the study days left; after moving the exam earlier, **Move
  before the exam** does the same for tasks after it.
- **Link** on a task points it at a lecture of the course and at your calculators. A task's lecture opens that lecture
  in the [course overview](#course-overview); **Lectures in this plan** at the top lists them all, with a link to the
  overview.
- **Pause / Resume** keeps a plan but leaves it out of today's revision. Plans whose exam has passed are folded under
  **Plans for past exams**. A course can have several plans (a midterm and a final); proposing another while one is ahead warns
  first.
- **Today's revision** on the home page shows today's tasks to tick off, and a link to catch up when earlier ones are
  left.

**What the plan covers** lists the lectures in the exam: done, planned, or not in the plan at all, with how many of
their pages no task opens. The exam's scope is the pages you chose when the plan was made (the whole course for older
and imported plans). Under it are **suggested changes**, worked out without AI:

- unfinished tasks from earlier days, moved to a later one;
- a practice task for a lecture you keep getting wrong: questions missed more than once, answers to improve in your
  latest [mock exam](#mock-exams) of the last two weeks, or repeated wrong practice problems;
- pages of the exam that no task opens.

Each goes on the study day with the most time left, never past your minutes a day; one that fits nowhere says so.
Untick what you do not want, which frees its time for the rest, then **Apply**. Nothing changes before that,
finished tasks stay as they are, and **Undo** puts the plan back.

**Export** downloads a plan as a JSON file; **Import a plan** reads one into any of your courses, linking tasks to that
course's pages by id or title. **Share a copy** requires both people to be current members of the course.
The recipient can accept it (it becomes
their own plan, with nothing ticked off) or decline it. Shared and imported plans keep each task's lecture but not its
calculators, which are personal.

### Mock exams

**Exam prep → Open mock exams** makes a timed exam from what you already have:

- **Questions** come from your saved questions (course and daily questions too), from [past exam](#past-exams) problems
  whose text is saved, asked as they were, and from your calculators of the course, as problems with new numbers. A
  calculator you linked to a past exam problem gives a calculation like it. Lectures that past exams drew on more get
  more questions. Calculations are at most half of the exam unless nothing else is left. Pages hidden from AI are
  left out.
- **Choose** the course, its lectures, 5 to 20 questions and the minutes (3 a question unless you change it). What
  grading costs, about, is shown before you start.
- **Answer** in your own words. Each answer is saved as you type, so closing the tab loses nothing; the clock keeps
  running. When the time is up the answers are locked, and you submit when you are ready.
- **Submit for grading** sends the whole exam to AI in one request: each question with its saved answer and the passage
  of your notes, and the calculator's own values for a calculation. Empty answers are not sent. Each gets *Correct*,
  *Partly* or *Incorrect* with a line of feedback. A past exam problem with neither a saved answer nor an example
  problem AI may read is not sent: you mark it yourself.
- **If grading fails**, or AI is not set up, your answers are kept: try again, or mark them yourself.
- **Mark it yourself** on any answer when you disagree: your mark counts instead of the AI's.
- **Go back to** lists what you missed by lecture, each opening its section, with **Practise** for the lecture.

Your exams show under *Your progress in this course* on [Practise](#practise), apart from your own ratings, which they
never change. They are yours only, and are in your personal backup, never in a course pack.

### Past exams

**Past exams** in Exam prep show, for each of your courses that has any, which lectures its past exams drew on, the
strongest signal before finals, and the exams themselves. No AI: problems are tagged by hand and counted. With more
than three such courses, each opens when you click it.

- **Add a past exam** (editors of a course): the course, a title, the date and the upload with the exam, if you have it. Then
  each problem as numbered on the exam ("1", "2b"), the lecture it drew on and, if there is one, an example problem that
  solves one like it.
- **The text of a problem** and **its answer** are optional: paste them from the upload, with formulas between `$` signs.
  With its text a problem can be asked in a [mock exam](#mock-exams); each exam shows how many can. Members of the course can read both; the answer
  shows on request, and in a mock exam only after submitting.
- **What past exams drew on** lists the lectures by how many problems drew on them, and in how many of the exams.
  The first five show; the rest open below.
  Problems without a lecture are counted apart.
- **On the exam's page**, each problem links to its lecture and example problem. **My calculator** links one of your
  own calculators to a problem; calculators are personal, so every student links their own, and **Calculator** opens
  it.
- [Exam plans](#exam-prep) are told how many past exam problems drew on each page's lecture, and give those pages more
  time.
- Past exams are course content: members read them, editors change them, and they are in the
  [backup](#backup) with your own calculator links.

### Practise

**Practise** (sidebar, and from Exam prep; it used to be *Quiz practice*) answers "what should I practise now?" in
one place, with no AI:

- **Suggested for today:** up to five lectures to work on, each saying why, most pressing first:
  1. questions you marked *Not yet* on two or more rounds;
  2. practice problems answered wrong at least twice in the last two weeks, when the latest was wrong too;
  3. questions marked *Not yet*;
  4. questions you knew whose rest has ended;
  5. saved questions you have not tried;
  6. with an active exam plan, lectures with no saved questions and no practice problems yet (the exam date is
     shown).

  With nothing saved, rated or practised, it offers a place to start. **Practise** starts a round of that lecture,
  or for practice problems scrolls to that lecture's problems;
  **Open lecture** opens its card, or its first page when no original is uploaded. The suggestions are worked out
  from your own ratings and plans when you open the page, without AI, and change as you rate.
- **Today's question**, or a way to get it, and a link to all daily questions.
- **Practice problems** from the course's calculators (of the chosen lecture, if one is chosen): new numbers each time,
  checked without AI. See [Practice problems](#calculators). Each problem counts once in your
  progress (*Counted in your progress* appears): wrong as soon as a checked step is wrong, right when every step is
  right without hints. Putting a mistake right afterwards does not change it. A wrong answer to a step you had shown
  is not counted, nor is anything after **Show solution**. This works for your own calculators tagged with a
  course, here, on calculator pages and in lecture pages; problems in AI answers are not kept.

- **Practise** gives a round of up to five, mixed from the whole course or from one lecture, in the same order as on a
  lecture card (*Not yet* first; *Got it* rests for 3 days, longer each time you know it again). Mark them *Got it* or *Not yet* under each answer;
  **Next round** gives the next ones. The selected rating changes once saved. If saving
  fails, your previous selection stays visible and you can retry. Select the page title
  beside the rating buttons to review the lecture.
- **Saved questions** lists them by lecture with their page and section, filtered (*To revisit*, *Not rated*, *Got
  it*, *All*) and searched. Answers stay hidden until shown; **Delete** removes a bad one, after asking.
- A plan task whose lecture has saved questions shows **Practise**, which opens Practise for that lecture, as does
  the count on a lecture card.
- **Course questions:** editors of a course can **Share with the course** one of their own saved questions, or
  **Write a course question** about one of its pages. Every member then has it among their saved questions, labelled
  *Course question*, and practises it at no AI cost; each member's *Got it* / *Not yet* is their own. **Edit for
  everyone** corrects it in every member's copy (ratings stay); **Remove from the course** takes it away from the
  course, and members who have it keep it as their own question. Members cannot delete a course question.
- **On the home page**, the first three suggestions appear when there are some, with a link to the rest on
  Practise, and **Practise** opens Practise for that lecture. Nothing is sent to you: there are no reminders or
  notifications.
- **Your progress in this course** (on Practise, for the chosen course): each lecture's *Not yet*, *Got it* and not
  rated counts, how many you missed more than once, the practice problems you checked in the last two weeks and
  how many were right, and a trend of your ratings (*Improving*, *Slipping* or *Steady*) when you have
  rated at least three questions in each of the last two fortnights. Below it, the questions you missed more than
  once, each with its page, and the lectures you have not practised yet (no saved questions, no practice problems).
  **Practise** on a lecture starts a round, or goes to its practice problems when it has no saved questions. Only you
  see it.
- **What counts as an attempt:** each *Got it* or *Not yet* is kept, with its course, so a question missed again is
  known. Changing your mind in the same round replaces it, and clearing the rating removes it. Only you see your
  attempts; after you leave a course they stop counting there. Your saved questions, ratings, attempts and practice
  problem results are in your personal backup, never in a course pack.

## Uploads and articles

**Uploads** lists your files 50 at a time (**Show more** loads the next ones), with a search by file name and a course
filter. Deleting a file asks first. These can be uploaded to a course, and their text is extracted and indexed for search and the AI:

- PDF;
- Office and OpenDocument files: DOC, DOCX, PPT, PPTX, XLS, XLSX, ODT, ODP, ODS and RTF;
- plain text, Markdown and CSV;
- images: PNG, JPEG, GIF and WebP;
- GMAT scripts and FreeFlyer mission plans (see [Orbit diagrams](#orbit-diagrams));
- MATLAB files: scripts and functions (`.m`), live scripts (`.mlx`) and data files (`.mat`).

- An upload that was read but has no text in it, such as scanned slides saved as a PDF, shows **No text found**
  instead of *Indexed*. Search, the AI and wiki articles cannot use it; you can still open and download it.
- Images (also those added with the editor's **Image** button) are transcribed by Claude for search when an API key is
  set: one paid call per image.
- Files are served with the type of their extension. Only PDFs, images and plain text open in the browser; everything
  else downloads.
- MATLAB files are read, never run. A live script gives its text, its equations and its code; a `.m` file can be
  previewed like other text. A `.mat` file gives only the names, sizes and types of its variables, not their values
  (for files saved with `-v7.3`, only the header).

**Create wiki article** turns a document into a page: a PDF, Word, PowerPoint or OpenDocument file, RTF, text or
Markdown, or MATLAB code (`.m` or `.mlx`, explained with its key equations as formulas).

1. After the file is indexed, choose **Create wiki article** in Uploads. An upload that already has an article shows
   *Article: <title>*, linking to it, and its button reads **Create another article** (it asks first, as a new draft
   uses credits).
2. Claude drafts an article from the file's text: an article, not a transcript. Review and edit the title, tags, text
   and formulas.
   - For a PDF you first choose the pages: blank drafts all of them, or write ranges and single pages such as
     `20-35, 37-42`, `20-` (page 20 to the end) or `-10` (up to page 10). The dialog shows the size of the chosen
     pages, in how many parts they will be drafted and about what it costs, and follows as you type.
   - Text over 60,000 characters (about 20 pages) is too long for one request. You are first told in how many parts
     it will be drafted and about what it costs; nothing is sent until you accept. The parts are drafted
     one after another (about a minute each, with *Drafting part 2 of 4…* on the button), each continuing after the
     headings of the parts before it, and joined into one draft to review. If a part fails, trying again within
     15 minutes reuses the parts already drafted.
   - Text that would take more than 8 parts (about 320,000 characters) is refused: choose fewer pages of a PDF, or
     split another file first.
3. **Accept** creates a lecture page in the same course, with the file as its source.

Scanned PDFs without embedded text need OCR first.

## Claude Desktop and Claude Code (MCP)

The MCP server (`apps/mcp`) lets Claude Desktop, Claude Code or another MCP client use your notes, formulas,
calculators and exam plans. The conversation then runs on your Claude plan rather than the app's API credits.

What Claude can do with it:

- **Read:** list your courses and a course's pages, search your notes, read a page or one section of it, see a course
  overview (concepts, formulas and AI summaries by lecture), list formulas, and see today's revision tasks.
- **Compute:** find your calculators and run one, with every step, and make a practice problem from a calculator with
  its answer kept back for the tutor. Calculators run in the MCP server with the app's own engine, so the numbers are
  exact. **Show an orbit** gives an orbit's key numbers (periapsis and apoapsis, period, speeds) and a link that opens
  it in the orbit viewer.
- **Save**, only with a token that may save, and only when you ask: add a section to the end of a page, create a page,
  save a calculator (checked and run with its defaults first, marked as made by AI), change a calculator (rename it,
  replace its definition, or change its course or lecture), archive or restore a calculator, and tick off a plan task.

A token is **Read only** unless you choose **Read and save** when you make it. Even then it cannot delete, move or share
anything or restore an old page revision, and it cannot change a page except by adding to its end. Each addition is a
new revision named after the token ("Added by Claude Desktop: …"), so **History** on the page shows it and can undo it.
Calculators keep no history: when Claude changes one, it is told the definition as it was, so you can ask it to put it
back in the same conversation. To keep the original as well, duplicate the calculator first, or ask Claude to save a
new one instead.

Pages with *AI may use this page* turned off are left out of everything it sees and cannot be added to; a page it
creates is visible to AI. It cannot reach your files, AI chats, backups or tokens. The app must be running while you
use it.

To connect it (new to this? Follow the [step-by-step walkthrough](mcp.md) instead):

1. **Profile → Access tokens → Make a token**, choosing **Read only** or **Read and save**. Copy the token: it is shown
   only once. Each program can have its own token, and **Revoke** stops one at once.
2. Build the server once: `pnpm --filter @nc/mcp build`.
3. **Claude Code:** run the command Profile shows, with the path to your copy of Notecyclopedia:

   ```
   claude mcp add notecyclopedia --env NC_TOKEN=nc_… --env NC_API_URL=http://localhost:3001 -- node /path/to/notecyclopedia/apps/mcp/dist/index.js
   ```

   **Claude Desktop:** add it to `claude_desktop_config.json` and restart Claude. The file is
   `%APPDATA%\Claude\claude_desktop_config.json` on Windows (some installs keep it under
   `%LOCALAPPDATA%\Claude-Data`, in a folder starting with `claude_`) and
   `~/Library/Application Support/Claude/claude_desktop_config.json` on a Mac; older versions also open it from
   **Settings → Developer → Edit Config** (see the [walkthrough](mcp.md#step-3b-connect-claude-desktop)).

   ```json
   {
     "mcpServers": {
       "notecyclopedia": {
         "command": "node",
         "args": ["/path/to/notecyclopedia/apps/mcp/dist/index.js"],
         "env": { "NC_TOKEN": "nc_…", "NC_API_URL": "http://localhost:3001" }
       }
     }
   }
   ```

`NC_API_URL` is the app's address: `http://localhost:3001` for the API, or the address you open the app at. Links Claude
gives (to a page, a calculator or the orbit viewer) use the same address; set `NC_APP_URL` if you open the app
elsewhere. On Windows, write the path with forward slashes, e.g. `D:/coding/notecyclopedia/apps/mcp/dist/index.js`.

## Backup

For offline reading, choose **Profile → Data backup → Download notes ZIP**. Extract the whole
archive, then open **README.md** in a Markdown reader with LaTeX support. The index lists current
pages by course. Keep the folders together so page links and embedded images continue to work.
Section jumps depend on your reader supporting HTML anchors. Interactive blocks link to the app.

The ZIP contains readable copies of pages you can access, including saved callouts and pages
hidden from AI. Keep it private. It omits revision history, standalone uploads and personal
calculator records. It cannot restore your workbook and does not reset the backup reminder.

**Profile → Data backup** downloads a ZIP of the courses you can access: pages and their history, calculators, course
constants, past exams (with your own calculator links), course questions, your saved questions with their ratings
and attempts, and uploaded files. It leaves out passwords, sessions, AI conversations and browser preferences.

**Import a backup or course pack** checks and previews an archive (**Preview backup**; a
[course pack](#courses-and-members) is named as one), then creates new private copies owned by you. It never merges
with or overwrites existing data; references, lecture originals and calculator tags point at the copies, and search indexes
are rebuilt.

The page shows when your last backup finished and reminds you when there is none or it is older than 14 days. Nothing
is backed up automatically.

## Settings

- **Language:** English or Bulgarian, switched at the bottom of the navigation and remembered in the browser. The AI
  answers in the language you write in, or that of your notes.
- **Theme:** light or dark, from the navigation or the sign-in screen, remembered in the browser.
- **Time zone:** your day for daily questions and exam prep. Every account uses `Europe/Sofia` (EET) until a setting is
  added.

## Usage (admins)

Accounts listed in `ADMIN_EMAILS` see **Usage** in the navigation. **What is used** counts how often each screen was
opened and each feature used in the last 7, 30 or 90 days, by everyone together: no user, course or page is stored, and
nothing leaves the server.

**Claude API calls** lists recent Claude requests with their full
prompts, status, model, tokens and estimated cost, 50 at a time. Prompts can contain private questions and course
material, so allow only trusted people. Image data is not stored. Estimates are not billing records. See
[configuration](configuration.md#ai) for the daily token limit, log retention and prices.
