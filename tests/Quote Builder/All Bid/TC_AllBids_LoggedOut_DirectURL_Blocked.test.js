const { test, expect, BIDS, BASE_URL, isListResponse } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_28 Verify All Bids cannot be opened without login', async ({ browser }) => {
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  const listStatuses = [];
  page.on('response', r => { if (isListResponse(LIST)(r)) listStatuses.push(r.status()); });

  try {
    await test.step(`Enter the ${LIST.name} URL directly in a new private window`, async () => {
      await page.goto(`${BASE_URL}${LIST.path}`);
    });

    await test.step('The login page is shown', async () => {
      await expect(page.locator('input[placeholder="Enter work email"]')).toBeVisible({ timeout: 30000 });
      expect(new URL(page.url()).pathname).not.toBe(LIST.path);
      await expect(page.locator('table[aria-label="Tenders"]')).toHaveCount(0);
    });

    await test.step('No bid data is returned', async () => {
      expect(listStatuses.filter(s => s === 200), 'the page should not load any bids').toEqual([]);
      const res = await context.request.get(`${BASE_URL}/iafdms-node-api/quote-builder/${LIST.api}?page=1&limit=100`);
      expect(res.status(), 'the bids API should refuse a request without login').toBe(401);
    });
  } finally {
    await context.close();
  }
});
