const { test, expect, BIDS, login, openBidsPage, readRows, parseListDate, sortViolations } = require('../bids-helpers');

const LIST = BIDS.my;

test('HL_TC_03 Verify assigned bids are listed with the nearest deadline first', async ({ page }) => {
  test.info().annotations.push({ type: 'issue', description: 'HL_BUG_03: My Bids opens sorted by Email Date, newest first, not by deadline' });
  await login(page);
  await openBidsPage(page, LIST);

  await test.step('Compare the Due Date column from top to bottom', async () => {
    const rows = await readRows(page);
    const withDue = rows.filter(r => parseListDate(r.dueDate) !== null);
    expect(withDue.length, 'needs at least 3 bids with different deadlines').toBeGreaterThanOrEqual(3);
    expect(sortViolations('Due Date', rows, 'ascending'), 'the nearest deadline should be at the top').toEqual([]);
  });
});
