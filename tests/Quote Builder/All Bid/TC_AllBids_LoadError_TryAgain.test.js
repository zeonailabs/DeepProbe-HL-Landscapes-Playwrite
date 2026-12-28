const { test, expect, BIDS, BASE_URL, login, openBidsPage, listApiPath, isListResponse, bidRows, waitForAppReady } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_46 Verify a clear message is shown when All Bids cannot load', async ({ page }) => {
  await login(page);
  await openBidsPage(page, LIST);
  const listUrl = (url) => url.pathname === listApiPath(LIST);

  await test.step('Make the server request fail and reload', async () => {
    await page.route(listUrl, route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Simulated server error"}' }));
    await page.goto(`${BASE_URL}${LIST.path}`);
    await waitForAppReady(page);
  });

  await test.step('A message and Try again are shown', async () => {
    await expect(page.getByText(LIST.loadError)).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  await test.step('Let it work again and click on Try again', async () => {
    await page.unroute(listUrl);
    const [res] = await Promise.all([page.waitForResponse(isListResponse(LIST)), page.getByRole('button', { name: 'Try again' }).click()]);
    expect(res.status()).toBe(200);
    const data = (await res.json()).data;
    await expect(bidRows(page)).toHaveCount(data.items.length);
    await expect(page.getByText(LIST.loadError)).toHaveCount(0);
  });
});
