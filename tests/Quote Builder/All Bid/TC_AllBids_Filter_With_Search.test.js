const { test, expect, BIDS, login, openBidsPage, searchBids, filterByStage, readRows, expectEmptyList, STAGE_LABEL } = require('../bids-helpers');

const LIST = BIDS.all;
const STAGE = 'Won';
const TERMS = ['Dohles', 'Bergins'];

test('HL_TC_37 Verify the stage filter and search work together in All Bids', async ({ page }) => {
  await login(page);
  await openBidsPage(page, LIST);

  const expected = {};
  for (const term of TERMS) {
    const data = await searchBids(page, LIST, term);
    expected[term] = data.items.filter(i => STAGE_LABEL[i.stage] === STAGE).map(i => i.id).sort();
  }
  await searchBids(page, LIST, '');

  await filterByStage(page, LIST, STAGE);

  for (const term of TERMS) {
    await searchBids(page, LIST, term);
    await test.step(`Only ${STAGE} bids matching "${term}" are listed`, async () => {
      if (expected[term].length === 0) {
        await expectEmptyList(page);
        return;
      }
      const rows = await readRows(page);
      expect(rows.map(r => r.id).sort()).toEqual(expected[term]);
      expect(rows.filter(r => r.stage !== STAGE).map(r => `${r.title}: ${r.stage}`), `every row should be ${STAGE}`).toEqual([]);
    });
  }
});
