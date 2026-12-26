import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

// Unit tests for logic, not rendering: they run in Node (no browser DOM).
// Same transforms and aliases as the app, because this reuses vite.config.ts.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
      setupFiles: ['src/test/setup.ts'],
      // Vitest empties CSS files unless told otherwise; design.test.ts reads this one.
      css: { include: [/index\.css/] },
      // The app is India-only and the mock data is in local time, so pin the zone:
      // the tests must give the same answer on a laptop in IST and on a CI box in UTC.
      env: { TZ: 'Asia/Kolkata' },
    },
  }),
)
