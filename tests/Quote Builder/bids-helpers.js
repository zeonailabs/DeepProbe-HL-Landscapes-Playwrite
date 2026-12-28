// Shared steps for the Quote Builder › My Bids and All Bids suites (sheet: HLLandscapes_MyBids_AllBids_TestCases).
// Credentials come from .env (see .env.example); nothing secret is kept in this file.
const { test, expect } = require('@playwright/test');

const BASE_URL = (process.env.HL_BASE_URL || 'https://www.deepprobe-dev.zeonai.com').replace(/\/+$/, '');
const USER = { email: process.env.HL_USER_EMAIL, password: process.env.HL_USER_PASSWORD };
const USER2 = { email: process.env.HL_USER2_EMAIL, password: process.env.HL_USER2_PASSWORD };
const ORG_NAME = process.env.HL_ORG_NAME || '';
const DESKTOP = { width: 1920, height: 1080 };

/** The two lists under test. `api` is the list endpoint the page calls. */
const BIDS = {
  my: { key: 'my', name: 'My Bids', path: '/quote-builder/my-bids', api: 'my-bids', loadError: "Couldn't load your bids" },
  all: { key: 'all', name: 'All Bids', path: '/quote-builder/all-bids', api: 'all-bids', loadError: "Couldn't load all bids" },
};

/** Stage values from the API and the label each one has on the page. */
const STAGE_LABEL = {
  new: 'New', sourcing: 'Sourcing', accepted: 'Negotiation', negotiation: 'Negotiation',
  assigned: 'Quoting', quoting: 'Quoting', quoted: 'Quoted', won: 'Won', lost: 'Lost', closed: 'Closed',
};

const COLUMNS = ['Bid No.', 'Project / Opportunity', 'Stage', 'Email Date', 'Contractor', 'Source', 'Urgency', 'Assignee', 'Due Date', 'Action'];
const EMPTY_TITLE = 'No tenders found';
const EMPTY_HINT = 'Try another search, or reset the filters.';
// The app writes dates the British way, so September is "Sept".
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];

const accountButton = (page) => page.getByRole('button', { name: /account settings/i }).first();
const bidsTable = (page) => page.locator('table[aria-label="Tenders"]');
const bidRows = (page) => bidsTable(page).locator('tbody tr[data-resource-id]');
const statusLine = (page) => page.getByText(/^\d+ items?, sorted by /).first();
const searchBox = (page) => page.getByPlaceholder('Search Opportunity...');
const stageButton = (page) => page.getByRole('button', { name: /^Stage: .*, change stage$/ });

const highlight = async (locator) => {
  try {
    await locator.evaluate(el => {
      el.style.outline = '3px solid red';
      el.style.backgroundColor = 'rgba(255, 255, 0, 0.4)';
      setTimeout(() => {
        el.style.outline = '';
        el.style.backgroundColor = '';
      }, 800);
    });
    await locator.page().waitForTimeout(300);
  } catch (e) {}
};

/** The floating "Open Ask AI" button can sit on top of buttons near the bottom right, so press them from the keyboard. */
const pressButton = async (locator) => {
  await highlight(locator);
  await locator.focus();
  await locator.press('Enter');
};

const waitForAppReady = async (page) => {
  await page.locator('.welcome-loader').first().waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {});
};

/** "2026-12-14" → "14 Dec 26", the way dates are shown in the bid lists. */
const formatListDate = (iso) => {
  if (!iso) return '--';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
};

/** "14 Dec 26" → sortable number, or null for "--". */
const parseListDate = (text) => {
  const m = /^(\d{2}) ([A-Za-z]{3,4}) (\d{2})$/.exec((text || '').trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[2] === 'Sep' ? 'Sept' : m[2]);
  if (month === -1) throw new Error(`Unknown month in date "${text}"`);
  return Number(`20${m[3]}`) * 10000 + (month + 1) * 100 + Number(m[1]);
};

/** Today plus `days`, as YYYY-MM-DD in local time. */
const isoInDays = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Bid number as shown in the list: 10017, 10017.1, or "--". */
const bidLabel = (item) => (item.bid_number == null ? '--' : item.bid_copy ? `${item.bid_number}.${item.bid_copy}` : `${item.bid_number}`);

const uniqueTitle = (tc) => `HL_QA_AUTO_${tc}_${Date.now()}`;

// ---------------------------------------------------------------- sign in / out

const login = async (page, user = USER) => {
  if (!user.email || !user.password) {
    throw new Error('Set HL_USER_EMAIL and HL_USER_PASSWORD in .env (see .env.example).');
  }
  await test.step(`Go to URL ${BASE_URL}/`, async () => {
    await page.goto(`${BASE_URL}/`);
  });
  await test.step(`Input ${user.email} in Enter work email field`, async () => {
    const el = page.locator('input[placeholder="Enter work email"]');
    await highlight(el);
    await el.fill(user.email);
  });
  await test.step('Input password in Enter your Password field', async () => {
    const el = page.locator('input[placeholder="Enter your password"]');
    await highlight(el);
    await el.fill(user.password);
  });
  await test.step('Click on Sign in button', async () => {
    const el = page.getByRole('button', { name: 'Sign in' });
    await highlight(el);
    await el.click();
  });
  if (ORG_NAME) {
    await test.step(`Select ${ORG_NAME} workspace if prompted`, async () => {
      const workspace = page.getByText(ORG_NAME, { exact: true }).first();
      await Promise.race([
        workspace.waitFor({ state: 'visible', timeout: 60000 }).catch(() => {}),
        accountButton(page).waitFor({ state: 'visible', timeout: 60000 }).catch(() => {}),
      ]);
      if (await workspace.isVisible().catch(() => false)) {
        await highlight(workspace);
        await workspace.click();
      }
    });
  }
  await test.step('Wait for app to load', async () => {
    await accountButton(page).waitFor({ state: 'visible', timeout: 60000 });
    await waitForAppReady(page);
  });
};

/** Display name of the signed-in user, read from the account button ("HL Landscapes, account settings"). */
const currentUserName = async (page) => {
  const label = (await accountButton(page).getAttribute('aria-label')) || '';
  return label.replace(/,\s*account settings$/i, '').trim();
};

// ---------------------------------------------------------------- bid lists

const listApiPath = (list) => `/iafdms-node-api/quote-builder/${list.api}`;
const isListResponse = (list) => (r) => r.request().method() === 'GET' && new URL(r.url()).pathname === listApiPath(list);

/** Runs `action` and returns the list data ({ items, meta }) the page loaded because of it. */
const withListResponse = async (page, list, action, timeout = 30000) => {
  const next = () => page.waitForResponse(isListResponse(list), { timeout });
  let [res] = await Promise.all([next(), action()]);
  for (let attempt = 0; ; attempt++) {
    expect(res.status(), `${list.name} list request should succeed`).toBe(200);
    try {
      return (await res.json()).data;
    } catch (e) {
      // The body is gone when the page reloaded after this request; the reloaded page asks again.
      if (attempt >= 2) throw e;
      res = await next();
    }
  }
};

const waitForList = async (page) => {
  await expect(statusLine(page).or(page.getByText(EMPTY_TITLE, { exact: true })).first()).toBeVisible({ timeout: 30000 });
};

/** Left navigation: Quote Builder › My Bids / All Bids. Returns the list data the page loaded. */
const openBidsPage = async (page, list) => {
  const subItem = page.locator('.sidebar-sub-item').filter({ hasText: new RegExp(`^\\s*${list.name}\\s*$`) }).first();
  await test.step('Click on Quote Builder in the left navigation', async () => {
    if (!(await subItem.isVisible().catch(() => false))) {
      const qb = page.getByRole('button', { name: 'Quote Builder', exact: true }).first();
      await highlight(qb);
      await qb.click();
    }
    await expect(subItem).toBeVisible();
  });
  let data;
  await test.step(`Click on ${list.name}`, async () => {
    await highlight(subItem);
    data = await withListResponse(page, list, () => subItem.click());
    await expect(page).toHaveURL(new RegExp(`${list.path}$`));
    await waitForList(page);
  });
  return data;
};

/** Opens (or reloads) the list page by its address and returns the fresh list data. */
const reloadBidsPage = async (page, list) => {
  let data;
  await test.step(`Open ${list.name} again`, async () => {
    data = await withListResponse(page, list, () => page.goto(`${BASE_URL}${list.path}`), 60000);
    await waitForAppReady(page);
    await waitForList(page);
  });
  return data;
};

/** Reads every visible row as text, column by column. */
const readRows = async (page) =>
  bidRows(page).evaluateAll(rows =>
    rows.map(tr => {
      const cells = [...tr.querySelectorAll(':scope > td, :scope > th')];
      const text = (i) => (cells[i] ? cells[i].textContent.replace(/\s+/g, ' ').trim() : '');
      const titleCell = cells[1];
      const name = titleCell ? titleCell.querySelector('.dp-table-open').textContent.trim() : '';
      const subtitle = titleCell && titleCell.querySelector('.dp-table-subtitle') ? titleCell.querySelector('.dp-table-subtitle').textContent.trim() : '';
      return {
        id: Number(tr.getAttribute('data-resource-id')),
        bid: text(0), title: name, subtitle, stage: text(2), emailDate: text(3), contractor: text(4),
        source: text(5), urgency: text(6), assignee: text(7), dueDate: text(8),
      };
    }),
  );

const rowFor = (page, title) => bidRows(page).filter({ has: page.locator('.dp-table-open', { hasText: title }) });

/** Search opportunities: opens the search box if needed, types `text` and waits for the list to reload. */
const searchBids = async (page, list, text) => {
  let data;
  await test.step(text ? `Search opportunities for "${text}"` : 'Clear the search', async () => {
    const box = searchBox(page);
    if (!(await box.isVisible().catch(() => false))) {
      const btn = page.getByRole('button', { name: 'Search opportunities' });
      await highlight(btn);
      await btn.click();
    }
    await highlight(box);
    if (text && (await box.inputValue()) === text) await withListResponse(page, list, () => box.fill(''));
    data = await withListResponse(page, list, () => box.fill(text));
    await page.waitForTimeout(500);
    await waitForList(page);
  });
  return data;
};

/** Reads the stage filter options: [{ label: 'Quoting', count: 21, checked: false }, …]. */
const readStageFilter = async (page) => {
  const btn = page.getByRole('button', { name: 'Filter by stage' });
  await btn.click();
  const items = page.getByRole('menuitemradio');
  await items.first().waitFor();
  const out = [];
  for (const item of await items.all()) {
    const text = (await item.innerText()).trim();
    const m = /^(.*?)\s*\((\d+)\)$/.exec(text);
    out.push({ label: m ? m[1] : text, count: m ? Number(m[2]) : null, checked: (await item.getAttribute('aria-checked')) === 'true' });
  }
  await page.keyboard.press('Escape');
  await expect(items.first()).toBeHidden();
  return out;
};

/** Filter by stage: picks `stage` ('All stages', 'Quoting', …) and returns the list data. */
const filterByStage = async (page, list, stage) => {
  let data;
  await test.step(`Filter by stage "${stage}"`, async () => {
    const btn = page.getByRole('button', { name: 'Filter by stage' });
    await highlight(btn);
    await btn.click();
    const option = page.getByRole('menuitemradio', { name: stage === 'All stages' ? 'All stages' : new RegExp(`^${stage} \\(\\d+\\)$`) });
    await highlight(option);
    if ((await option.getAttribute('aria-checked')) === 'true') {
      await page.keyboard.press('Escape');
      return;
    }
    data = await withListResponse(page, list, () => option.click());
    await page.waitForTimeout(500);
    await waitForList(page);
  });
  return data;
};

/** Asserts the empty state shown for a search or filter with no bids. */
const expectEmptyList = async (page) => {
  await expect(page.getByText(EMPTY_TITLE, { exact: true })).toBeVisible();
  await expect(page.getByText(EMPTY_HINT, { exact: true })).toBeVisible();
  await expect(bidRows(page)).toHaveCount(0);
};

/** Clicks the bid name and waits for the bid to open. */
const openBid = async (page, title) => {
  await test.step(`Click on the bid "${title}"`, async () => {
    const name = rowFor(page, title).first().locator('.dp-table-open');
    await highlight(name);
    await name.click();
    await expect(stageButton(page)).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  });
};

const backToBids = async (page, list) => {
  let data;
  await test.step('Click on the back arrow on the page', async () => {
    const back = page.getByRole('button', { name: 'Back to bids' });
    await highlight(back);
    await back.click();
    await expect(bidsTable(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${list.path}$`));
  });
  return data;
};

/** Opens More actions on a row and returns the open menu. */
const openRowMenu = async (page, title) => {
  const btn = rowFor(page, title).first().getByRole('button', { name: `More actions for ${title}` });
  await highlight(btn);
  await btn.click();
  const menu = page.getByRole('menu', { name: `More actions for ${title}` });
  await expect(menu).toBeVisible();
  return menu;
};

/** Changes the stage of the open bid. For Lost, a reason is typed into the "Mark bid as lost" window. */
const changeStage = async (page, stage, lostReason = 'Automation test: went to another contractor') => {
  await test.step(`Change the stage to ${stage}`, async () => {
    const btn = stageButton(page);
    await highlight(btn);
    await btn.click();
    const option = page.getByRole('menuitemradio', { name: stage, exact: true });
    await highlight(option);
    await option.click();
    if (stage === 'Lost') {
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('heading', { name: 'Mark bid as lost' })).toBeVisible();
      const markLost = dialog.getByRole('button', { name: 'Mark lost' });
      await expect(markLost, 'Mark lost needs a reason first').toBeDisabled();
      await dialog.getByPlaceholder(/Price, scope, timing/).fill(lostReason);
      await pressButton(markLost);
      await expect(dialog).toBeHidden();
    }
    await expect(btn).toHaveAttribute('aria-label', `Stage: ${stage}, change stage`);
  });
};

// ---------------------------------------------------------------- test data (Opportunity)

const searchTenders = async (page, text) => {
  const box = searchBox(page);
  if (!(await box.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Search opportunities' }).click();
  const [res] = await Promise.all([
    page.waitForResponse(r => r.request().method() === 'GET' && /\/tenders\?/.test(r.url()) && /search=/.test(r.url()), { timeout: 30000 }).catch(() => null),
    box.fill(text),
  ]);
  await page.waitForTimeout(500);
  return res;
};

const openOpportunity = async (page) => {
  await page.goto(`${BASE_URL}/opportunity-scanner`);
  await waitForAppReady(page);
  await expect(page.getByRole('button', { name: 'Create Opportunity' })).toBeVisible({ timeout: 60000 });
};

/** Opens a tender in Opportunity by its title. */
const openTender = async (page, title) => {
  await openOpportunity(page);
  await searchTenders(page, title);
  const name = page.locator('tbody tr').filter({ has: page.locator('.dp-table-open', { hasText: title }) }).first().locator('.dp-table-open');
  await name.click();
  await expect(page.getByRole('tab', { name: 'Summary' })).toBeVisible();
};

/** Edit Overview on the open tender: title and/or submission deadline (YYYY-MM-DD). */
const editTenderOverview = async (page, { title, dueDate }) => {
  const summary = page.getByRole('tab', { name: 'Summary' });
  if ((await summary.getAttribute('aria-selected')) !== 'true') await summary.click();
  const edit = page.getByRole('button', { name: 'Edit Overview' });
  await highlight(edit);
  await edit.click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit Overview' }) });
  await expect(dialog).toBeVisible();
  if (title !== undefined) await dialog.getByLabel('Title').fill(title);
  if (dueDate) await dialog.getByLabel('Submission deadline').fill(`${dueDate}T12:00`);
  const [res] = await Promise.all([
    page.waitForResponse(r => ['PUT', 'PATCH'].includes(r.request().method()) && /\/tenders\/\d+/.test(r.url())),
    pressButton(dialog.getByRole('button', { name: 'Save Changes' })),
  ]);
  expect(res.ok(), 'Edit Overview should save').toBeTruthy();
  await expect(dialog).toBeHidden();
};

/**
 * Creates a tender in Opportunity and, unless `decision` is 'none', accepts or declines it.
 * accept + assign: the tender becomes a bid of the signed-in user (stage Quoting, with a bid number).
 * Returns { id, title }.
 */
const createTestTender = async (page, { title, decision = 'accept', assign = true, dueDate } = {}) => {
  let id;
  await test.step(`Create test tender "${title}" in Opportunity`, async () => {
    await page.goto(`${BASE_URL}/opportunity-scanner/create`);
    await waitForAppReady(page);
    await pressButton(page.getByRole('button', { name: 'Next', exact: true }));
    const titleField = page.getByLabel('Title');
    await expect(titleField).toBeVisible();
    await titleField.fill(title);
    const [res] = await Promise.all([
      page.waitForResponse(r => r.request().method() === 'POST' && /\/tenders$/.test(new URL(r.url()).pathname)),
      pressButton(page.getByRole('button', { name: 'Create Opportunity', exact: true })),
    ]);
    expect(res.ok(), 'Create Opportunity should save').toBeTruthy();
    id = (await res.json()).data?.id;
    await expect(page.getByText(title, { exact: true }).first()).toBeVisible({ timeout: 30000 });
  });
  if (dueDate) {
    await test.step(`Set the due date of the test tender to ${dueDate}`, async () => {
      await editTenderOverview(page, { dueDate });
    });
  }
  if (decision === 'accept') await acceptTender(page, { assign });
  if (decision === 'decline') await declineTender(page);
  return { id, title };
};

const recordDecision = async (page, reason) => {
  const tab = page.getByRole('tab', { name: 'Action' });
  await highlight(tab);
  await tab.click();
  const reasonBox = page.getByRole('combobox', { name: /Reason/ });
  await highlight(reasonBox);
  await reasonBox.click();
  await page.getByRole('option', { name: new RegExp(`^${reason}`) }).first().click();
};

/** Accept on the open tender; then assign it to the signed-in user, or "Accept without assigning". */
const acceptTender = async (page, { assign = true } = {}) => {
  await test.step(assign ? 'Accept the test tender and assign it to the login user' : 'Accept the test tender without an assignee', async () => {
    const me = await currentUserName(page);
    await recordDecision(page, 'Estimator capacity available');
    const accept = page.getByRole('button', { name: 'Accept', exact: true });
    await highlight(accept);
    await accept.click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Assign Estimator' });
    await expect(dialog).toBeVisible();
    if (assign) {
      await dialog.locator('label').filter({ hasText: me }).first().click();
      const confirm = dialog.getByRole('button').filter({ hasText: /assign/i }).filter({ hasNotText: /without/i }).last();
      await Promise.all([page.waitForResponse(r => /\/tenders\/\d+\/(accept|assign)/.test(r.url()) && r.request().method() === 'POST'), pressButton(confirm)]);
      await expect(page.getByText('Quoting', { exact: true }).first()).toBeVisible({ timeout: 30000 });
    } else {
      const without = dialog.getByRole('button', { name: 'Accept without assigning' });
      await Promise.all([page.waitForResponse(r => /\/tenders\/\d+\/accept/.test(r.url()) && r.request().method() === 'POST'), pressButton(without)]);
      await expect(page.getByText('Already accepted')).toBeVisible({ timeout: 30000 });
    }
    await expect(dialog).toBeHidden();
  });
};

/** "Assign" on an accepted tender, to the signed-in user. */
const assignTender = async (page) => {
  await test.step('Assign the test tender to the login user', async () => {
    const me = await currentUserName(page);
    const btn = page.getByRole('button', { name: 'Assign', exact: true });
    await highlight(btn);
    await btn.click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Estimator' });
    await dialog.locator('label').filter({ hasText: me }).first().click();
    await Promise.all([
      page.waitForResponse(r => /\/tenders\/\d+\/assign/.test(r.url()) && r.request().method() === 'POST'),
      pressButton(dialog.getByRole('button', { name: 'Assign', exact: true })),
    ]);
    await expect(dialog).toBeHidden();
  });
};

const declineTender = async (page) => {
  await test.step('Decline the test tender', async () => {
    await recordDecision(page, 'Outside core capability');
    const decline = page.getByRole('button', { name: 'Decline', exact: true });
    await highlight(decline);
    const [res] = await Promise.all([
      page.waitForResponse(r => /\/tenders\/\d+\/reject$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST'),
      decline.click(),
    ]);
    expect(res.ok(), 'Decline should save').toBeTruthy();
    await expect(page.getByText('Nothing left to decide here.')).toBeVisible();
  });
};

/**
 * Archives every tender whose title contains `text` (the original and any copies), then checks none is left.
 * Never throws, because it is cleanup: a tender it could not archive is noted on the test as a "cleanup" annotation.
 */
const archiveTenders = async (page, text) => {
  await test.step(`Cleanup: archive test tenders "${text}"`, async () => {
    const matching = page.locator('tbody tr').filter({ has: page.locator('.dp-table-open', { hasText: text }) });
    const settled = () => expect(matching.first().or(page.getByText(EMPTY_TITLE, { exact: true })).first()).toBeVisible({ timeout: 30000 });
    try {
      await openOpportunity(page);
      await searchTenders(page, text);
      await settled();
      for (let guard = 0; guard < 10 && (await matching.count()) > 0; guard++) {
        const row = matching.first();
        await row.getByRole('button', { name: /^More actions for / }).click();
        await page.getByRole('menuitem', { name: 'Archive' }).click();
        const dialog = page.getByRole('dialog').filter({ hasText: 'Move to Archive' });
        await Promise.all([
          page.waitForResponse(r => r.request().method() === 'DELETE' && /\/tenders\/\d+/.test(r.url())),
          pressButton(dialog.getByRole('button', { name: 'Archive', exact: true })),
        ]);
        await expect(dialog).toBeHidden();
        await page.waitForTimeout(1500);
        await settled();
      }
      // Search again from scratch to be sure nothing with this name is left.
      await openOpportunity(page);
      await searchTenders(page, text);
      await settled();
      await expect(matching, `no test tender "${text}" should be left`).toHaveCount(0, { timeout: 15000 });
    } catch (e) {
      const message = `Could not archive "${text}", archive it by hand in Opportunity: ${e.message.split('\n')[0]}`;
      test.info().annotations.push({ type: 'cleanup', description: message });
      console.warn(`[cleanup] ${message}`);
    }
  });
};

// ---------------------------------------------------------------- sorting

const collator = new Intl.Collator('en', { sensitivity: 'base' });

/** Sort key for a cell; null means empty ("--"). */
const sortKey = (column, row) => {
  switch (column) {
    case 'Bid No.': return row.bid === '--' ? null : Number(row.bid);
    case 'Project / Opportunity': return row.title || null;
    case 'Email Date': return parseListDate(row.emailDate);
    case 'Assignee': return row.assignee === '--' ? null : row.assignee;
    case 'Due Date': return parseListDate(row.dueDate);
    default: throw new Error(`No sort key for ${column}`);
  }
};

/** Index pairs that break the expected order; empty values must come last in both directions. */
const sortViolations = (column, rows, direction) => {
  const keys = rows.map(r => sortKey(column, r));
  const firstEmpty = keys.findIndex(k => k === null);
  const out = [];
  if (firstEmpty !== -1 && keys.slice(firstEmpty).some(k => k !== null)) out.push(`empty ${column} values are not all at the end`);
  const filled = keys.filter(k => k !== null);
  for (let i = 1; i < filled.length; i++) {
    const a = filled[i - 1];
    const b = filled[i];
    const cmp = typeof a === 'number' ? a - b : collator.compare(a, b);
    if ((direction === 'ascending' && cmp > 0) || (direction === 'descending' && cmp < 0)) out.push(`${a} before ${b}`);
  }
  return out;
};

module.exports = {
  test, expect, BASE_URL, USER, USER2, DESKTOP, BIDS, STAGE_LABEL, COLUMNS, EMPTY_TITLE, EMPTY_HINT,
  accountButton, bidsTable, bidRows, statusLine, searchBox, stageButton,
  highlight, pressButton, waitForAppReady, formatListDate, parseListDate, isoInDays, bidLabel, uniqueTitle,
  login, currentUserName, listApiPath, isListResponse, withListResponse, waitForList, openBidsPage, reloadBidsPage, readRows, rowFor,
  searchBids, readStageFilter, filterByStage, expectEmptyList, openBid, backToBids, openRowMenu, changeStage,
  openOpportunity, openTender, editTenderOverview, createTestTender, acceptTender, assignTender, declineTender, archiveTenders,
  sortViolations,
};
