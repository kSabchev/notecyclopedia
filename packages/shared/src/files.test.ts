import { describe, expect, it } from 'vitest'
import { canDraftArticle } from './files'

describe('canDraftArticle', () => {
  it('accepts documents, slides, notes and MATLAB code', () => {
    for (const name of [
      'Lecture 3.pdf',
      'notes.DOCX',
      'old.doc',
      'a.odt',
      'a.rtf',
      'slides.pptx',
      'a.md',
      'kepler.m',
      'Hohmann.mlx',
    ])
      expect(canDraftArticle(name), name).toBe(true)
  })
  it('refuses spreadsheets, images, data and mission files', () => {
    for (const name of [
      'grades.xlsx',
      'data.csv',
      'photo.png',
      'orbit.mat',
      'LEO.script',
      'plan.MissionPlan',
      'pdf',
    ])
      expect(canDraftArticle(name), name).toBe(false)
  })
})
