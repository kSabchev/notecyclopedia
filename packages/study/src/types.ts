/** One thing to do on a day of a revision plan. */
export interface ExamPlanItem {
  id: string
  /** The page to revise; null for a free task (e.g. a mock exam), or when the page was deleted. */
  pageId: string | null
  /** Kept so the plan still names a deleted page. */
  pageTitle: string | null
  /** What to do, e.g. "Rework the Hohmann examples". */
  focus: string
  done: boolean
  /** The lecture of the plan's course it is about; when absent, the linked page's lecture. */
  lectureNumber?: number | null
  /** Your calculators to use for it (personal: not kept when the plan is shared or exported). */
  calculatorIds?: string[]
}

/** One study day of a revision plan. */
export interface ExamPlanDay {
  /** YYYY-MM-DD. */
  date: string
  items: ExamPlanItem[]
}
