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
| `report-reporter.js`, `report-builder.js` | Build a self-contained HTML report into `Reports/` after each run and open it in Chrome (`PW_REPORT_OPEN=0` to skip) |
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

## Quote Builder: My Bids and All Bids

`tests/Quote Builder/` automates the `QuoteBuilder_Testcases` tab of the `HLLandscapes_MyBids_AllBids_TestCases` sheet:
HL_TC_01 to HL_TC_26 in `My Bid/`, HL_TC_27 to HL_TC_48 in `All Bid/`. One file per sheet row, named after the row's
Test Case Name; test titles start with the sheet ID. Shared steps (login, list, search, filter, test data) are in
`tests/Quote Builder/bids-helpers.js`.

Needs `HL_BASE_URL`, `HL_USER_EMAIL` and `HL_USER_PASSWORD` in `.env` (the HL Landscapes estimator).

```bash
npm run test:bids            # both lists, one worker
npm run test:my-bids         # My Bids only
npm run test:all-bids        # All Bids only
npm run test:bids:headed     # with the browser visible
npx playwright test -g "HL_TC_01 " --headed   # one case (keep the space after the number)
```

Run the suite with one worker: some cases compare totals and stage counts before and after a change.

### Test data

Cases that need a bid of their own create a tender in Opportunity named `HL_QA_AUTO_<case>_<time>`, accept it and assign
it to the login user, and archive it (with any duplicate) at the end, also when the test fails. Archived tenders can be
restored from Archive for 90 days. No contractor, project or price is ever saved.

### Expected skips and failures

- Fail on open bugs (noted on each test as an `issue` annotation): HL_TC_03 (HL_BUG_03), HL_TC_04 (HL_BUG_04),
  HL_TC_05 and HL_TC_30 (HL_BUG_02), HL_TC_10 and HL_TC_33 (HL_BUG_05), HL_TC_17 and HL_TC_40 (HL_BUG_01).
- Skip: HL_TC_25 and HL_TC_47 until there are more than 100 bids; HL_TC_26 and HL_TC_48 until a second estimator is
  set in `HL_USER2_EMAIL` / `HL_USER2_PASSWORD`.
- HL_TC_22 is partial, as in the sheet: it checks the Create project form but does not save it.
