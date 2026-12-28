const { test, expect, BIDS, login, currentUserName, openBidsPage, readRows } = require('../bids-helpers');

test('HL_TC_29 Verify All Bids lists the bids of every estimator', async ({ page }) => {
  await login(page);
  const me = await currentUserName(page);
  const all = await openBidsPage(page, BIDS.all);
  let others;

  await test.step('Check the Assignee column', async () => {
    const assignees = [...new Set((await readRows(page)).map(r => r.assignee).filter(a => a !== '--'))];
    expect(assignees, 'bids of the login user are listed').toContain(me);
    others = assignees.filter(a => a !== me);
    expect(others.length, 'bids of at least one other estimator are listed').toBeGreaterThan(0);
  });

  const mine = await openBidsPage(page, BIDS.my);

  await test.step('Compare with My Bids', async () => {
    const mineIds = new Set(mine.items.map(i => i.id));
    const onlyInAll = all.items.filter(i => i.assignee && i.assignee.name !== me && !mineIds.has(i.id));
    expect(onlyInAll.length, 'bids of other estimators are in All Bids and not in My Bids').toBeGreaterThan(0);
  });
});
