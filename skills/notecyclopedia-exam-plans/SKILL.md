---
name: notecyclopedia-exam-plans
description: Write a Notecyclopedia exam revision plan file (JSON) that the student imports with "Import a plan" in Exam prep. Use when the student asks for a revision or study plan, a schedule up to an exam, or a plan file for Notecyclopedia, or wants to change or extend an exported plan.
---

# Notecyclopedia exam plans

An exam plan is a list of days up to the exam, each with a few revision tasks. The student imports the file with
**Import a plan** in Exam prep; tasks are then linked to the course's pages, ticked off on the home page's *Today's
revision*, and can be shared with classmates.

## Workflow

1. **Read the course first.** With the Notecyclopedia MCP server, call `course_overview` (and `list_pages` if needed) to
   get the lectures and page titles. Copy page titles exactly: on import, a task is linked to the page with the same
   id, else the same title (ignoring case and spacing), else it stays an unlinked task.
2. **Ask** for the exam date and the days the student can study, if they have not said.
3. **Plan.** Cover every lecture before the exam, the harder ones first or twice, and leave the last days for revision
   and practice problems. Keep each day to what fits in the student's time (2 to 4 tasks is typical).
4. **Write the file** as below, named e.g. `exam-plan-orbital-mechanics.json`. Tell the student to import it with
   **Import a plan** in Exam prep and choose the course.

## The file

```json
{
  "format": "notecyclopedia-exam-plan",
  "version": 1,
  "title": "Orbital mechanics final",
  "examDate": "2027-01-28",
  "studyWeekdays": [1, 2, 3, 4, 5, 6],
  "minutesPerDay": 90,
  "courseName": "Orbital mechanics",
  "days": [
    {
      "date": "2027-01-18",
      "items": [
        { "focus": "Read about Kepler's laws and the orbit equation", "lectureNumber": 2, "page": { "id": "", "title": "Kepler's laws" } },
        { "focus": "Derive the vis-viva equation from energy conservation", "lectureNumber": 3, "page": null }
      ]
    },
    {
      "date": "2027-01-19",
      "items": [
        { "focus": "Hohmann transfers: two practice problems", "lectureNumber": 5, "page": { "id": "", "title": "Orbital manoeuvres" } }
      ]
    }
  ]
}
```

| Field | Rules |
|---|---|
| `format`, `version` | Exactly `"notecyclopedia-exam-plan"` and `1`. |
| `title` | 1 to 120 characters. |
| `examDate` | `YYYY-MM-DD`. |
| `studyWeekdays` | Days of the week the student studies, `0` = Sunday to `6` = Saturday. Put tasks only on these days. |
| `minutesPerDay` | Optional: the minutes the student has on a study day, 15 to 600. Fill each day to about this; the app shows each day's load against it. |
| `courseName` | Optional, for reference only; the student picks the course on import. |
| `days` | Up to 400, each with a `date` (`YYYY-MM-DD`, before the exam) and up to 30 `items`. |
| `items[].focus` | What to do, 1 to 300 characters, as a concrete task ("Derive …", "Solve …", "Read about …"). |
| `items[].lectureNumber` | Optional: the lecture the task is about. |
| `items[].page` | The page to read, `{ "id": "", "title": "…" }` with the exact title (and the id from `list_pages` if you have it), or `null`. |
| `items[].done` | Optional, `false` by default. Leave it out for a new plan. |

Calculators are not part of the file: they are personal. Name the calculator in the task's `focus` instead
("…with the Hohmann transfer calculator").

## Checklist

- The JSON is valid, and every date is a real `YYYY-MM-DD` date on a study weekday, before `examDate`.
- Each lecture of the course appears at least once.
- Page titles match the course's pages exactly.
- Tasks are in the language of the student's notes.
