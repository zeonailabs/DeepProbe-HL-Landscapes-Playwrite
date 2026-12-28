const { test, expect, BIDS, login, createTestTender, archiveTenders, openBidsPage, searchBids, expectEmptyList } = require('../bids-helpers');

const LIST = BIDS.my;

test('HL_TC_06 Verify a declined tender does not appear in My Bids', async ({ page }) => {
  const title = `HL_QA_AUTO_TC06_${Date.now()}`;

  await login(page);
  try {
    await createTestTender(page, { title, decision: 'decline' });
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, title);

    await test.step('The declined tender is not listed', async () => {
      await expectEmptyList(page);
    });
  } finally {
    await archiveTenders(page, title);
  }
});
