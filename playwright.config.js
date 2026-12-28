// @ts-check
import fs from 'fs';
import { defineConfig } from '@playwright/test';
import generateCustomLayout from './slack-layout.js';

// Local runs read credentials from .env (Node 20.12+). CI passes them as environment variables.
if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') process.loadEnvFile('.env');

export default defineConfig({
  testDir: './tests',
  // One test at a time, in file order: the suites share one login and compare totals before and after a change.
  // Pass --workers=N on the command line to run read-only tests in parallel.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,

  reporter: [
    ['json', { outputFile: '_temp-results.json' }],
    [
      'playwright-slack-report/dist/src/SlackReporter.js',
      {
        slackWebHookUrl: process.env.SLACK_WEBHOOK_URL,
        sendResults: 'always',
        layout: generateCustomLayout,
        showExpectedActual: false,
      },
    ],
    // Must come after the json reporter: it turns _temp-results.json into Reports/Test_Result_*.html and opens it.
    ['./report-reporter.js'],
  ],

  timeout: 200000,
  use: {
    actionTimeout: 30000,
    navigationTimeout: 75000,
    // Headed runs open maximized; headless runs get a 1920x1080 window (some cases need the full desktop width).
    launchOptions: { slowMo: 100, args: ['--start-maximized', '--window-size=1920,1080'] },
    viewport: null,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  expect: {
    // This is the most important timeout for MUI
    timeout: 7000,
  },

  projects: [
    {
      name: 'chromium',
      use: { channel: 'chrome' },
    },
  ],
});
