const { test, expect, BIDS, login, createTestTender, archiveTenders, openBidsPage, searchBids, readRows, isoInDays, formatListDate } = require('../bids-helpers');

const LIST = BIDS.my;

test('HL_TC_04 Verify a bid closing within a week is flagged in My Bids', async ({ page }) => {
  test.info().annotations.push({ type: 'issue', description: 'HL_BUG_04: no closing-soon flag; urgency stays Medium for a bid due in 6 days' });
  test.info().annotations.push({ type: 'note', description: 'Flagged means Urgency "High": the app says under 7 days is High, under 15 is Medium.' });
  const run = `HL_QA_AUTO_TC04_${Date.now()}`;
  const soon = { title: `${run}_6d`, due: isoInDays(6) };
  const later = { title: `${run}_8d`, due: isoInDays(8) };

  await login(page);
  try {
    await createTestTender(page, { title: soon.title, dueDate: soon.due });
    await createTestTender(page, { title: later.title, dueDate: later.due });
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, run);

    await test.step('Check the deadline flag on each bid', async () => {
      const rows = await readRows(page);
      const rowSoon = rows.find(r => r.title === soon.title);
      const rowLater = rows.find(r => r.title === later.title);
      expect(rowSoon, 'the 6 day bid is listed').toBeTruthy();
      expect(rowLater, 'the 8 day bid is listed').toBeTruthy();
      expect(rowSoon.dueDate).toBe(formatListDate(soon.due));
      expect(rowLater.dueDate).toBe(formatListDate(later.due));
      expect.soft(rowSoon.urgency, 'the bid closing in 6 days should be flagged').toBe('High');
      expect.soft(rowLater.urgency, 'the bid closing in 8 days should not be flagged').not.toBe('High');
    });
  } finally {
    await archiveTenders(page, run);
  }
});
