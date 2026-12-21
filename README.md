this repo is for qa

### Set up once

1. `npm install`
2. Copy `.env.example` to `.env` and fill in the base URL and test account credentials.
3. `npx playwright install --with-deps` (Chrome browser for tests)

### Run

```bash
npm test                 # whole suite
npm run test:headed      # same, with the browser visible
npx playwright test -g "test name"   # one test
npm run report:list      # list saved HTML reports in Reports/
npm run test:rbac        # RBAC suite, one worker
```

### Layout

| Path | What it holds |
|---|---|
| `tests/` | Test specs |
| `playwright.config.js` | Playwright project config (reporters, timeouts, browser) |
| `global-teardown.js` | Builds a self-contained HTML report into `Reports/` after each run |
| `slack-layout.js` | Slack message layout for the Slack reporter (set `SLACK_WEBHOOK_URL` to enable) |

## RBAC suite

`tests/RBAC/` automates the `RBAC_Testcases` sheet (OC_TC_01 to OC_TC_88): one file per sheet row, named after the
row's Test Case Name. Test titles start with the sheet ID, so reports map back to the sheet. Rows that cover several
privileges (OC_TC_66, 69, 73, 75, 79) hold one test per privilege.

```bash
npm run test:rbac                                   # whole suite (always one worker: the tests share User B)
npm run test:rbac:headed                            # same, with the browser visible
npx playwright test tests/RBAC --workers=1 -g "OC_TC_17"   # one case
npm run test:rbac:list                              # list the tests
```

Each test signs in as User A, creates its own role (`AUTO_OC_TC_xx_…`), gives it to User B, checks the access as User B,
then resets User B to Non Admin with no roles or repository access and deletes the role, even when the test fails.
Tests that need users, groups or classes create throwaway ones (`User B's address + ocqa…`, `OC_QA_…`) and delete them.

### Expected skips and failures

- Skips: OC_TC_23 (no templates), OC_TC_25 (no agents), OC_TC_66 case actions (set `ORTHOCELL_WF_CASE`),
  OC_TC_69 (no contracts), OC_TC_75 (apps not enabled for orthocell).
- Failures for open bugs, noted on each test as an `issue` annotation: OC_TC_05, 06, 11, 15, 36, 37, 38, 58, 64, 67, 70,
  77, 78, 86, and the Print / Screenshot / Screenshare / Watermark tests in OC_TC_79.
- OC_TC_39 makes a throwaway account Super Admin to check that User B cannot demote, revoke or delete it.
