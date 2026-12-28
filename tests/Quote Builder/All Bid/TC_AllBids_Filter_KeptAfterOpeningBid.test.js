const { test, expect, BIDS, login, openBidsPage, filterByStage, readRows, openBid, backToBids, readStageFilter } = require('../bids-helpers');

const LIST = BIDS.all;
const STAGE = 'Quoting';

test('HL_TC_38 Verify the All Bids filter is kept after opening a bid and coming back', async ({ page }) => {
  await login(page);
  await openBidsPage(page, LIST);
  await filterByStage(page, LIST, STAGE);
  const before = await readRows(page);
  expect(before.length, `needs at least one ${STAGE} bid`).toBeGreaterThan(0);

  await openBid(page, before[0].title);
  await backToBids(page, LIST);

  await test.step('The list still shows the filtered bids', async () => {
    const options = await readStageFilter(page);
    expect(options.find(o => o.checked)?.label, 'the stage filter should still be selected').toBe(STAGE);
    const after = await readRows(page);
    expect(after.map(r => r.id)).toEqual(before.map(r => r.id));
  });
});
