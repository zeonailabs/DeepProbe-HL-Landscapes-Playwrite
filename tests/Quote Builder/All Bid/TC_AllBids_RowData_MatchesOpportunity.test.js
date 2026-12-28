const { test, expect, BIDS, login, currentUserName, createTestTender, archiveTenders, openBidsPage, searchBids, readRows, isoInDays, formatListDate } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_31 Verify the All Bids row shows the details entered on the opportunity', async ({ page }) => {
  const title = `HL_QA_AUTO_TC31_${Date.now()}`;
  const due = isoInDays(20);

  await login(page);
  const me = await currentUserName(page);
  try {
    await createTestTender(page, { title, dueDate: due });
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, title);

    await test.step('Compare the row with the opportunity', async () => {
      const rows = (await readRows(page)).filter(r => r.title === title);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        title,
        stage: 'Quoting',
        source: 'Manual',
        contractor: '--',
        assignee: me,
        emailDate: formatListDate(isoInDays(0)),
        dueDate: formatListDate(due),
      });
      expect(rows[0].bid).toMatch(/^\d+$/);
    });
  } finally {
    await archiveTenders(page, title);
  }
});
