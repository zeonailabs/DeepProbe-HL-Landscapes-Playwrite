const { test, expect, BIDS, login, openBidsPage, bidsTable, withListResponse, waitForList, readRows, sortViolations, highlight } = require('../bids-helpers');

const LIST = BIDS.all;
const SORTABLE = ['Bid No.', 'Project / Opportunity', 'Email Date', 'Assignee', 'Due Date'];

test('HL_TC_39 Verify each sortable column in All Bids sorts both ways', async ({ page }) => {
  await login(page);
  await openBidsPage(page, LIST);

  for (const column of SORTABLE) {
    const sortButton = page.locator('button.dp-table-sort').filter({ hasText: new RegExp(`^${column.replace(/[./]/g, '\\$&')}$`) });
    const heading = bidsTable(page).locator('thead th').filter({ has: sortButton });
    const button = heading.locator('button.dp-table-sort');
    const seen = new Set();
    for (let click = 1; click <= 2; click++) {
      await test.step(`Click on ${column} (${click} of 2)`, async () => {
        await highlight(button);
        await withListResponse(page, LIST, () => button.click());
        await waitForList(page);
        const direction = await heading.getAttribute('aria-sort');
        expect(['ascending', 'descending']).toContain(direction);
        seen.add(direction);
        const rows = await readRows(page);
        expect(sortViolations(column, rows, direction), `${column} ${direction}`).toEqual([]);
      });
    }
    expect([...seen].sort(), `${column} should sort up and then down`).toEqual(['ascending', 'descending']);
  }
});
