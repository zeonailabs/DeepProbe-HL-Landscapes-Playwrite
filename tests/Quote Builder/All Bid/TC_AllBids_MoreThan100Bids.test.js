const { test, expect, BIDS, login, openBidsPage, bidRows } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_47 Verify All Bids is complete with more than 100 bids', async ({ page }) => {
  await login(page);
  const data = await openBidsPage(page, LIST);
  test.skip(data.meta.total <= 100, `Needs more than 100 bids; there are ${data.meta.total}. The page asks for 100 at a time.`);

  await test.step('Scroll to the end and count the bids', async () => {
    for (let i = 0; i < 10; i++) {
      await bidRows(page).last().scrollIntoViewIfNeeded();
      await page.waitForTimeout(1500);
      if ((await bidRows(page).count()) >= data.meta.total) break;
    }
    await expect(bidRows(page), 'every bid can be reached').toHaveCount(data.meta.total);
  });
});
