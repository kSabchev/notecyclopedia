/** TipTap / ProseMirror JSON document. */
export type DocJSON = { type: 'doc'; content?: unknown[]; mistakeNote?: { mistake: string; hint: string } }
