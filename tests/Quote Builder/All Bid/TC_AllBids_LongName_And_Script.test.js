const { test, expect, BIDS, login, createTestTender, editTenderOverview, archiveTenders, openBidsPage, searchBids, readRows, bidsTable, bidRows, rowFor } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_41 Verify a long name and script text do not break All Bids', async ({ page }) => {
  const base = `HL_QA_AUTO_TC41_${Date.now()}`;
  const longName = `${base} <img src=x onerror=alert(1)> ${'L'.repeat(60)}`;
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });

  await login(page);
  try {
    await createTestTender(page, { title: base });
    await test.step('Rename the test tender in Opportunity', async () => {
      await editTenderOverview(page, { title: longName });
    });
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, base);

    await test.step('The text is shown as typed and no script runs', async () => {
      const rows = (await readRows(page)).filter(r => r.title.startsWith(base));
      expect(rows).toHaveLength(1);
      expect(rows[0].title).toBe(longName);
      await expect(bidsTable(page).locator('img[src="x"]')).toHaveCount(0);
      await page.waitForTimeout(1000);
      expect(dialogs, 'no alert should open').toEqual([]);
    });

    await searchBids(page, LIST, '');

    await test.step('The row keeps its height', async () => {
      const heights = await bidRows(page).evaluateAll(rows => rows.map(r => Math.round(r.getBoundingClientRect().height)));
      const own = Math.round((await rowFor(page, base).first().boundingBox()).height);
      const usual = heights.sort((a, b) => a - b)[Math.floor(heights.length / 2)];
      expect(own, 'the renamed row should be as tall as the others').toBeLessThanOrEqual(usual + 1);
    });
  } finally {
    await archiveTenders(page, base);
  }
});
