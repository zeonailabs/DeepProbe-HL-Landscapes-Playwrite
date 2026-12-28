const { test, expect, BIDS, login, openBidsPage, readRows, openBid, stageButton } = require('../bids-helpers');

const LIST = BIDS.my;

test('HL_TC_09 Verify one click on a bid in My Bids opens it', async ({ page }) => {
  await login(page);
  await openBidsPage(page, LIST);
  const [first] = await readRows(page);
  expect(first, 'needs at least one bid').toBeTruthy();

  await openBid(page, first.title);

  await test.step('The bid opens with its documents section and stage', async () => {
    await expect(page.getByRole('heading', { name: 'Pricing documents' })).toBeVisible();
    await expect(stageButton(page)).toHaveAttribute('aria-label', `Stage: ${first.stage}, change stage`);
  });
});
