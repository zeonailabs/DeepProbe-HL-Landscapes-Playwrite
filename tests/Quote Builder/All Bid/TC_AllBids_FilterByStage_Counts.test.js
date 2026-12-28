const { test, expect, BIDS, login, openBidsPage, readStageFilter, filterByStage, readRows, expectEmptyList, bidRows } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_36 Verify the stage filter in All Bids shows the right bids and counts', async ({ page }) => {
  await login(page);
  const full = await openBidsPage(page, LIST);
  let options;

  await test.step('Click on Filter by stage and read the options', async () => {
    options = (await readStageFilter(page)).filter(o => o.count !== null);
    for (const stage of ['Quoting', 'Quoted', 'Won', 'Lost']) {
      expect(options.map(o => o.label), `the filter should offer ${stage}`).toContain(stage);
    }
    const sum = options.reduce((n, o) => n + o.count, 0);
    expect(sum, 'the stage counts should add up to the total').toBe(full.meta.total);
  });

  for (const option of options) {
    const data = await filterByStage(page, LIST, option.label);
    await test.step(`Rows match "${option.label} (${option.count})"`, async () => {
      expect(data.meta.total).toBe(option.count);
      if (option.count === 0) {
        await expectEmptyList(page);
        return;
      }
      const rows = await readRows(page);
      expect(rows.length).toBe(Math.min(option.count, 100));
      expect(rows.filter(r => r.stage !== option.label).map(r => `${r.title}: ${r.stage}`)).toEqual([]);
    });
  }

  await filterByStage(page, LIST, 'All stages');
  await test.step('All stages lists every bid again', async () => {
    await expect(bidRows(page)).toHaveCount(full.items.length);
  });
});
