const { test, expect, BIDS, login, createTestTender, archiveTenders, openBidsPage, searchBids, openBid, changeStage, highlight } = require('../bids-helpers');

const LIST = BIDS.my;

test('HL_TC_22 Verify marking a bid Won in My Bids links it to a project', async ({ page }) => {
  test.info().annotations.push({ type: 'note', description: 'Partial, as in the sheet: the project form is checked but not saved, so no real job number or staff is used.' });
  const title = `HL_QA_AUTO_TC22_${Date.now()}`;

  await login(page);
  try {
    const { id } = await createTestTender(page, { title });
    await openBidsPage(page, LIST);
    await searchBids(page, LIST, title);
    await openBid(page, title);
    await changeStage(page, 'Won');

    await test.step('Click on Create project', async () => {
      const btn = page.getByRole('button', { name: 'Create project' });
      await highlight(btn);
      await btn.click();
    });

    await test.step('The project form opens with the quote details', async () => {
      if (id) await expect(page).toHaveURL(new RegExp(`/projects/tender/${id}$`));
      await expect(page.getByRole('heading', { name: '1. General information' })).toBeVisible();
      await expect(page.locator('main input[type="text"]').first()).toHaveValue(title);
    });

    await test.step('Click on Cancel without saving', async () => {
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    });
  } finally {
    await archiveTenders(page, title);
  }
});
