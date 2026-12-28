const { test, expect, BIDS, login, currentUserName, createTestTender, openTender, assignTender, archiveTenders, openBidsPage, searchBids, readRows, rowFor } = require('../bids-helpers');

const LIST = BIDS.my;

test('HL_TC_05 Verify a tender appears in My Bids only after it is marked Bid and an estimator is assigned', async ({ page }) => {
  test.info().annotations.push({ type: 'issue', description: 'HL_BUG_02: an accepted tender with no assignee is already listed in My Bids' });
  const title = `HL_QA_AUTO_TC05_${Date.now()}`;

  await login(page);
  const me = await currentUserName(page);
  try {
    await createTestTender(page, { title, assign: false });
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, title);

    await test.step('The tender is not listed before it is assigned', async () => {
      await expect.soft(rowFor(page, title), 'an unassigned tender should not be in My Bids').toHaveCount(0);
    });

    await openTender(page, title);
    await assignTender(page);
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, title);

    await test.step('The tender is listed after it is assigned', async () => {
      const rows = (await readRows(page)).filter(r => r.title === title);
      expect(rows).toHaveLength(1);
      expect(rows[0].assignee).toBe(me);
      expect(rows[0].stage).toBe('Quoting');
      expect(rows[0].bid, 'the bid gets a bid number').toMatch(/^\d+$/);
    });
  } finally {
    await archiveTenders(page, title);
  }
});
