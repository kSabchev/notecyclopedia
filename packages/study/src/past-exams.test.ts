import { describe, expect, it } from 'vitest'
import { examLectures } from './past-exams'

describe('examLectures', () => {
  it('counts problems and exams per lecture, most first, untagged apart', () => {
    const exam = (...lectures: (number | null)[]) => ({
      problems: lectures.map((lectureNumber) => ({ lectureNumber })),
    })
    expect(examLectures([exam(3, 3, 1, null), exam(1, 2), exam(3)])).toEqual({
      lectures: [
        { lectureNumber: 3, problems: 3, exams: 2 },
        { lectureNumber: 1, problems: 2, exams: 2 },
        { lectureNumber: 2, problems: 1, exams: 1 },
      ],
      untagged: 1,
    })
  })

  it('breaks ties by exams, then by lecture number', () => {
    const exam = (...lectures: number[]) => ({
      problems: lectures.map((lectureNumber) => ({ lectureNumber })),
    })
    expect(
      examLectures([exam(5, 5), exam(4), exam(4), exam(2), exam(1)]).lectures.map((l) => l.lectureNumber),
    ).toEqual([4, 5, 1, 2])
  })

  it('is empty without exams', () => {
    expect(examLectures([])).toEqual({ lectures: [], untagged: 0 })
  })
})
