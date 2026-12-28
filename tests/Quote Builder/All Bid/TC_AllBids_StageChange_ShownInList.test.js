const { test, expect, BIDS, login, createTestTender, archiveTenders, openBidsPage, reloadBidsPage, readStageFilter, searchBids, readRows, openBid, changeStage } = require('../bids-helpers');

const LIST = BIDS.all;
const OTHER = BIDS.my;

const counts = async (page) => Object.fromEntries((await readStageFilter(page)).filter(o => o.count !== null).map(o => [o.label, o.count]));

test('HL_TC_44 Verify a stage change in the bid is shown in All Bids', async ({ page }) => {
  const title = `HL_QA_AUTO_TC44_${Date.now()}`;

  await login(page);
  try {
    await createTestTender(page, { title });
    await openBidsPage(page, LIST);
    let previous = 'Quoting';
    let before = await counts(page);

    for (const stage of ['Quoted', 'Lost']) {
      await searchBids(page, LIST, title);
      await openBid(page, title);
      await changeStage(page, stage);
      await reloadBidsPage(page, LIST);

      await test.step(`The filter counts show the bid at ${stage}`, async () => {
        const after = await counts(page);
        expect(after[stage]).toBe(before[stage] + 1);
        expect(after[previous]).toBe(before[previous] - 1);
        before = after;
      });

      for (const list of [LIST, OTHER]) {
        if (list !== LIST) await reloadBidsPage(page, list);
        await searchBids(page, list, title);
        await test.step(`The row shows ${stage} in ${list.name}`, async () => {
          const rows = (await readRows(page)).filter(r => r.title === title);
          expect(rows).toHaveLength(1);
          expect(rows[0].stage).toBe(stage);
        });
      }
      await reloadBidsPage(page, LIST);
      previous = stage;
    }
  } finally {
    await archiveTenders(page, title);
  }
});
