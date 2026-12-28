const { test, expect, BIDS, login, openBidsPage, reloadBidsPage, readRows, openRowMenu } = require('../bids-helpers');

const LIST = BIDS.all;

test('HL_TC_43 Verify Cancel in the All Bids Duplicate window makes no copy', async ({ page }) => {
  await login(page);
  const before = await openBidsPage(page, LIST);
  const [first] = await readRows(page);
  expect(first, 'needs at least one bid').toBeTruthy();
  const sameName = before.items.filter(i => i.title === first.title).length;

  await test.step(`Click on More actions > Duplicate quote on "${first.title}"`, async () => {
    const menu = await openRowMenu(page, first.title);
    await menu.getByRole('menuitem', { name: 'Duplicate quote' }).click();
  });

  await test.step('Click on Cancel', async () => {
    const dialog = page.getByRole('dialog').filter({ hasText: 'Duplicate quote' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  const after = await reloadBidsPage(page, LIST);

  await test.step('No copy is made', async () => {
    expect(after.meta.total).toBe(before.meta.total);
    expect(after.items.filter(i => i.title === first.title).length).toBe(sameName);
  });
});
