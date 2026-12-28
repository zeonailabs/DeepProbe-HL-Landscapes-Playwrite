const { test, expect, BIDS, login, openBidsPage, searchBids, readRows, expectEmptyList, bidRows, statusLine } = require('../bids-helpers');

const LIST = BIDS.all;
const TERMS = ['zzzz', '%', "O'Neil", '<b>'];

test('HL_TC_35 Verify search in All Bids with no match or special characters is handled', async ({ page }) => {
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  await login(page);
  const full = await openBidsPage(page, LIST);

  for (const term of TERMS) {
    await searchBids(page, LIST, term);
    await test.step(`A clear empty message is shown for "${term}"`, async () => {
      const real = full.items.filter(i => [i.title, i.contractor].some(v => v && v.toLowerCase().includes(term.toLowerCase())));
      if (real.length) {
        test.info().annotations.push({ type: 'note', description: `"${term}" matches real bids, so they are expected.` });
        expect((await readRows(page)).map(r => r.id).sort()).toEqual(real.map(i => i.id).sort());
      } else {
        await expectEmptyList(page);
      }
      await expect(page.getByText(LIST.loadError)).toHaveCount(0);
    });
  }

  await searchBids(page, LIST, '');

  await test.step('Clearing the search brings all bids back', async () => {
    await expect(bidRows(page)).toHaveCount(full.items.length);
    await expect(statusLine(page)).toHaveText(new RegExp(`^${full.meta.total} items?, sorted by `));
    expect(dialogs, 'no browser dialog should open').toEqual([]);
  });
});
