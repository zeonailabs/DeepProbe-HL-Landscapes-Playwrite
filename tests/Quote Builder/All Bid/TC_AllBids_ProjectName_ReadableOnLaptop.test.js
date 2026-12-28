const { test, expect, BIDS, login, openBidsPage, reloadBidsPage, bidsTable } = require('../bids-helpers');

const LIST = BIDS.all;
const WIDTHS = [1440, 1366];

test('HL_TC_40 Verify project names in All Bids can be read and sorted on a laptop screen', async ({ page }) => {
  test.info().annotations.push({ type: 'issue', description: 'HL_BUG_01: project names are cut to about 3 letters and the heading is covered by Stage below 1920 px' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await login(page);
  await openBidsPage(page, LIST);

  for (const width of WIDTHS) {
    await test.step(`Set the window to ${width} px wide`, async () => {
      await page.setViewportSize({ width, height: 900 });
    });
    await reloadBidsPage(page, LIST);

    await test.step(`Read the Project / Opportunity column at ${width} px`, async () => {
      const cut = await bidsTable(page).locator('tbody tr .dp-table-open > span').evaluateAll(spans =>
        spans.slice(0, 10).filter(s => s.scrollWidth > s.clientWidth + 1).map(s => `${s.textContent.trim()} (${s.clientWidth}/${s.scrollWidth} px)`),
      );
      expect.soft(cut, `project names should not be cut at ${width} px`).toEqual([]);
    });

    await test.step(`Click on the Project / Opportunity heading at ${width} px`, async () => {
      const button = bidsTable(page).locator('button.dp-table-sort').filter({ hasText: /^Project \/ Opportunity$/ });
      const onTop = await button.evaluate(b => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit === b || b.contains(hit) ? 'heading' : (hit && hit.textContent.trim()) || 'nothing';
      });
      expect.soft(onTop, `the heading should be clickable at ${width} px`).toBe('heading');
    });
  }
});
