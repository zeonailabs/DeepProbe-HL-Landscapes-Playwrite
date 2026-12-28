const { test, expect, BIDS, USER2, login, currentUserName, openBidsPage, readRows, openBid } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_48 Verify an estimator cannot edit the bid of another estimator', async ({ page }) => {
  test.skip(!USER2.email || !USER2.password, 'Needs a second estimator login: set HL_USER2_EMAIL and HL_USER2_PASSWORD in .env');
  test.info().annotations.push({ type: 'note', description: 'Read only: the price field is checked, never changed, so a colleague\'s real bid is not touched.' });
  await login(page, USER2);
  const me = await currentUserName(page);
  await openBidsPage(page, LIST);

  const rows = await readRows(page);
  const theirs = rows.find(r => r.assignee !== me && r.assignee !== '--');
  test.skip(!theirs, 'No bid of another estimator is listed');

  await openBid(page, theirs.title);

  await test.step(`The price on "${theirs.title}" cannot be changed`, async () => {
    const price = page.locator('input[aria-label^="Price for "]').first();
    test.skip(!(await price.isVisible().catch(() => false)), 'The bid has no priced line items to check');
    await expect(price, 'the price of another estimator\'s bid should be read only').not.toBeEditable();
  });
});
