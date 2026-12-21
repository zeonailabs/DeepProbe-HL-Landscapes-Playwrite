// @ts-check
import fs from 'fs';
import { defineConfig } from '@playwright/test';
import generateCustomLayout from './slack-layout.js';

// Local runs read credentials from .env (Node 20.12+). CI passes them as environment variables.
if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') process.loadEnvFile('.env');

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,

  globalTeardown: './global-teardown.js',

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
  ],

  timeout: 200000,
  use: {
    actionTimeout: 30000,
    navigationTimeout: 75000,
    launchOptions: { slowMo: 100, args: ['--start-maximized'] },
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
