const { test, expect, BIDS, USER2, login, currentUserName, openBidsPage, readRows } = require('../bids-helpers');

const LIST = BIDS.my;

test('HL_TC_26 Verify a second estimator sees only their own bids in My Bids', async ({ page }) => {
  test.skip(!USER2.email || !USER2.password, 'Needs a second estimator login: set HL_USER2_EMAIL and HL_USER2_PASSWORD in .env');
  await login(page, USER2);
  const me = await currentUserName(page);
  await openBidsPage(page, LIST);

  await test.step('Only bids of the second estimator are listed', async () => {
    const rows = await readRows(page);
    expect(rows.filter(r => r.assignee !== me).map(r => `${r.title} (${r.assignee})`)).toEqual([]);
  });
});
