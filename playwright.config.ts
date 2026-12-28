import { mkdirSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Firefox creates its support folder under the home folder. It gets a throwaway one, so tests leave yours alone.
const home = join(tmpdir(), 'alchemax-firefox-home'); mkdirSync(join(home, 'Library', 'Application Support'), { recursive: true }); mkdirSync(join(home, 'Library', 'Caches'), { recursive: true });
const firefoxEnv = { ...(process.env as Record<string, string>), HOME: home, CFFIXED_USER_HOME: home };

// Each test starts its own ALCHEMAX with an empty data folder. Run "npm run build" first, or use "npm run e2e".
export default defineConfig({
  testDir: 'e2e', timeout: 40_000, expect: { timeout: 10_000 }, fullyParallel: true, /* Most of the time is spent waiting, so more tests than fast cores do no harm. */ workers: Number(process.env.WORKERS ?? Math.min(6, Math.max(2, availableParallelism() - 4))), retries: 0, reporter: [['list']], outputDir: `test-results/${process.env.PART ?? 'all'}`,
  use: { actionTimeout: 8_000, navigationTimeout: 10_000, viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure', trace: 'off' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 }, launchOptions: { env: firefoxEnv } }, testIgnore: /look\.spec/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } }, testIgnore: /look\.spec/ },
  ],
});
