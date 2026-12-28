const { test, expect, BIDS, COLUMNS, login, openBidsPage, bidsTable, bidRows, statusLine } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_27 Verify All Bids opens and shows all columns', async ({ page }) => {
  await login(page);
  const data = await openBidsPage(page, LIST);

  await test.step('Read the column headings', async () => {
    const headings = (await bidsTable(page).locator('thead th').allInnerTexts()).map(t => t.trim());
    expect(headings).toEqual(COLUMNS);
  });

  await test.step('The bids are listed with no error', async () => {
    await expect(page.getByText(LIST.loadError)).toHaveCount(0);
    expect(data.meta.total, 'the user has bids').toBeGreaterThan(0);
    await expect(bidRows(page)).toHaveCount(data.items.length);
    await expect(statusLine(page)).toHaveText(new RegExp(`^${data.meta.total} items?, sorted by `));
  });
});
