const { test, expect, BIDS, BASE_URL, login, openBidsPage, readRows, openBid, stageButton, bidsTable, waitForAppReady } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_33 Verify browser Back and reload work on a bid opened from All Bids', async ({ page }) => {
  test.info().annotations.push({ type: 'issue', description: 'HL_BUG_05: the address does not change when a bid opens' });
  await login(page);
  await openBidsPage(page, LIST);
  const [first] = await readRows(page);
  expect(first, 'needs at least one bid').toBeTruthy();

  await openBid(page, first.title);

  await test.step('Reload the page', async () => {
    await page.reload();
    await waitForAppReady(page);
    await expect.soft(stageButton(page), 'reload should keep the bid open').toBeVisible({ timeout: 20000 });
  });

  await test.step('Open the bid again and click the browser Back button', async () => {
    if (!(await bidsTable(page).isVisible().catch(() => false))) {
      await page.goto(`${BASE_URL}${LIST.path}`);
      await waitForAppReady(page);
    }
    await openBid(page, first.title);
    await page.goBack();
    await waitForAppReady(page);
    await expect.soft(page, `Back should return to ${LIST.name}`).toHaveURL(new RegExp(`${LIST.path}$`));
    await expect.soft(bidsTable(page), `Back should show the ${LIST.name} list`).toBeVisible({ timeout: 20000 });
  });
});
