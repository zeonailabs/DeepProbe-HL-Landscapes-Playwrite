const { test, expect, BIDS, login, createTestTender, archiveTenders, openBidsPage, searchBids, readRows } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_30 Verify an accepted bid without an assignee is listed in All Bids', async ({ page }) => {
  test.info().annotations.push({ type: 'issue', description: 'HL_BUG_02: an accepted tender with no assignee is missing from All Bids' });
  const title = `HL_QA_AUTO_TC30_${Date.now()}`;

  await login(page);
  try {
    await createTestTender(page, { title, assign: false });
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, title);

    await test.step('The bid is listed with an empty assignee', async () => {
      const rows = (await readRows(page)).filter(r => r.title === title);
      expect(rows, 'the accepted tender should be in All Bids').toHaveLength(1);
      expect(rows[0].assignee).toBe('--');
    });
  } finally {
    await archiveTenders(page, title);
  }
});
