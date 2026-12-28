const { test, expect, BIDS, login, openBidsPage, searchBids, readRows, expectEmptyList, bidLabel } = require('../bids-helpers');

const LIST = BIDS.all;
const TERMS = ['bergins', '10014', 'OPP-837', 'Bielby'];

const matches = (item, term) => {
  const t = term.toLowerCase();
  return [item.title, bidLabel(item), item.reference, item.contractor].some(v => v && String(v).toLowerCase().includes(t));
};

test('HL_TC_34 Verify search in All Bids finds a bid by name, bid number, reference and contractor', async ({ page }) => {
  await login(page);
  const full = await openBidsPage(page, LIST);

  for (const term of TERMS) {
    const expectedIds = full.items.filter(i => matches(i, term)).map(i => i.id).sort();
    const data = await searchBids(page, LIST, term);

    await test.step(`Only bids matching "${term}" are listed`, async () => {
      const rows = await readRows(page);
      if (expectedIds.length === 0) {
        test.info().annotations.push({ type: 'note', description: `No bid matches "${term}" in the current data.` });
        await expectEmptyList(page);
        return;
      }
      const byId = new Map(data.items.map(i => [i.id, i]));
      const wrong = rows.filter(r => !byId.has(r.id) || !matches(byId.get(r.id), term)).map(r => r.title);
      expect(wrong, `rows that do not match "${term}"`).toEqual([]);
      expect(rows.map(r => r.id).sort(), `every bid matching "${term}" should be listed`).toEqual(expectedIds);
    });

    await searchBids(page, LIST, term.toUpperCase() === term ? term.toLowerCase() : term.toUpperCase());

    await test.step(`Upper and lower case of "${term}" give the same bids`, async () => {
      const rows = await readRows(page);
      expect(rows.map(r => r.id).sort()).toEqual(expectedIds);
    });
  }
});
