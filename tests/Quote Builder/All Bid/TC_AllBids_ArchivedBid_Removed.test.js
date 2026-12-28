const { test, expect, BIDS, login, createTestTender, archiveTenders, openBidsPage, reloadBidsPage, statusLine } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_45 Verify an archived tender leaves All Bids', async ({ page }) => {
  const title = `HL_QA_AUTO_TC45_${Date.now()}`;

  await login(page);
  try {
    await createTestTender(page, { title });
    await openBidsPage(page, LIST);
    const before = await reloadBidsPage(page, LIST);
    expect(before.items.some(i => i.title === title), 'the test bid is listed before it is archived').toBeTruthy();

    await test.step('Click on Opportunity > More actions > Archive on the test tender and confirm', async () => {
      await archiveTenders(page, title);
    });

    const after = await reloadBidsPage(page, LIST);

    await test.step('The bid is no longer listed and the total goes down', async () => {
      expect(after.items.some(i => i.title === title)).toBeFalsy();
      expect(after.meta.total).toBe(before.meta.total - 1);
      await expect(statusLine(page)).toHaveText(new RegExp(`^${after.meta.total} items?, sorted by `));
    });
  } finally {
    await archiveTenders(page, title);
  }
});
