const { test, expect, BIDS, login, currentUserName, openBidsPage, readRows } = require('../bids-helpers');

test('HL_TC_07 Verify bids of another estimator are not listed in My Bids', async ({ page }) => {
  await login(page);
  const me = await currentUserName(page);
  const mine = await openBidsPage(page, BIDS.my);

  await test.step('Check the Assignee column', async () => {
    const rows = await readRows(page);
    const others = rows.filter(r => r.assignee !== me && r.assignee !== '--').map(r => `${r.title} (${r.assignee})`);
    expect(others, `every bid in My Bids should be assigned to ${me}`).toEqual([]);
  });

  const all = await openBidsPage(page, BIDS.all);

  await test.step('Compare with All Bids', async () => {
    const othersInAll = all.items.filter(i => i.assignee && i.assignee.name !== me);
    if (othersInAll.length === 0) {
      test.info().annotations.push({ type: 'note', description: 'All Bids has no bid of another estimator to compare.' });
    }
    const mineIds = new Set(mine.items.map(i => i.id));
    const leaked = othersInAll.filter(i => mineIds.has(i.id)).map(i => `${i.title} (${i.assignee.name})`);
    expect(leaked, 'bids of other estimators should be in All Bids only').toEqual([]);
  });
});
