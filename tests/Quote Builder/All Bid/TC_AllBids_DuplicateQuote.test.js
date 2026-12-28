const { test, expect, BIDS, login, createTestTender, archiveTenders, openBidsPage, reloadBidsPage, searchBids, openRowMenu, bidLabel, STAGE_LABEL } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_42 Verify Duplicate quote in All Bids makes a separate numbered copy', async ({ page }) => {
  const title = `HL_QA_AUTO_TC42_${Date.now()}`;

  await login(page);
  try {
    await createTestTender(page, { title });
    await openBidsPage(page, LIST);
    const original = (await searchBids(page, LIST, title)).items.find(i => i.title === title);
    expect(original, 'the test bid is listed').toBeTruthy();
    const number = bidLabel(original);
    const copyNumber = `${number}.1`;

    await test.step('Click on More actions > Duplicate quote on the bid', async () => {
      const menu = await openRowMenu(page, title);
      await menu.getByRole('menuitem', { name: 'Duplicate quote' }).click();
    });

    await test.step('Choose which rates to use and double click on Duplicate', async () => {
      const dialog = page.getByRole('dialog').filter({ hasText: 'Duplicate quote' });
      await expect(dialog).toContainText(`copied to a new bid numbered ${copyNumber}`);
      const duplicate = dialog.getByRole('button', { name: 'Duplicate', exact: true });
      await expect(duplicate, 'Duplicate stays disabled until a rate choice is made').toBeDisabled();
      await dialog.getByText("This quote's current rates").click();
      await expect(duplicate).toBeEnabled();
      const [res] = await Promise.all([
        page.waitForResponse(r => r.request().method() === 'POST' && /\/duplicate$/.test(new URL(r.url()).pathname)),
        duplicate.dblclick(),
      ]);
      expect(res.ok(), 'Duplicate should succeed').toBeTruthy();
      await expect(dialog).toBeHidden();
    });

    for (const list of [BIDS.my, BIDS.all]) {
      await reloadBidsPage(page, list);
      const data = await searchBids(page, list, title);
      await test.step(`Only one copy, ${copyNumber}, is listed in ${list.name} and the original does not change`, async () => {
        const labels = data.items.filter(i => i.title === title).map(bidLabel).sort();
        expect(labels).toEqual([number, copyNumber].sort());
        const orig = data.items.find(i => i.id === original.id);
        expect(orig).toBeTruthy();
        expect({ number: bidLabel(orig), stage: STAGE_LABEL[orig.stage] }).toEqual({ number, stage: STAGE_LABEL[original.stage] });
      });
    }
  } finally {
    await archiveTenders(page, title);
  }
});
