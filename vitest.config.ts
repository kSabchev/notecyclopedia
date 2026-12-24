import { defineConfig } from 'vitest/config'

/** Unit tests of every package in `packages/`, in one run with one coverage floor. */
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      // Barrels, type declarations, the diagrams' text and map data have no code of their own to test.
      exclude: [
        'packages/*/src/index.ts',
        'packages/*/src/**/*.test.ts',
        'packages/*/src/**/*.fixture.ts',
        'packages/*/src/types.ts',
        'packages/shared/src/packs/pack.ts',
        'packages/orbit-view/**',
      ],
      reporter: ['text-summary', 'text', 'html'],
      // A floor a little under today's numbers, so a drop shows up in CI.
      thresholds: { lines: 93, branches: 83, functions: 90 },
    },
  },
})
