import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const suppliedUrl = process.env.MUD_BUDDY_URL;
const url = suppliedUrl || 'http://127.0.0.1:4180/';
let server;
async function waitFor(target, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(target);
      if (res.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${target}`);
}

async function assertNoHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 2) throw new Error(`${label} has horizontal overflow of ${overflow}px`);
}

async function assertBoxInsideViewport(page, selector, label) {
  const box = await page.locator(selector).first().boundingBox();
  const viewport = page.viewportSize();
  if (!box || !viewport) throw new Error(`${label} is missing from the rendered page`);
  if (box.x < -1 || box.y < -1 || box.x + box.width > viewport.width + 1 || box.y + box.height > viewport.height + 1) {
    throw new Error(`${label} is clipped or outside first viewport: ${JSON.stringify({ box, viewport })}`);
  }
}

if (!suppliedUrl) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4180'], { stdio: 'ignore' });
  await waitFor(url);
}
try {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(url);
  if (!/Mud Buddy/.test(await page.title())) throw new Error('Missing Mud Buddy page title');
  const brandText = await page.locator('.brand').innerText();
  if (!brandText.includes('for EBMUD customers')) throw new Error(`Topbar brand did not use customer-safe wording: ${brandText}`);
  if (brandText.includes("by Dan O'Leary") || brandText.includes('for EBMUD -')) throw new Error(`Topbar brand implies attribution or affiliation too strongly: ${brandText}`);
  await assertNoHorizontalOverflow(page, 'desktop landing');
  await assertBoxInsideViewport(page, 'h1', 'desktop hero headline');
  await assertBoxInsideViewport(page, '.upload-card', 'desktop upload card');
  await assertBoxInsideViewport(page, '#chooseCsv', 'desktop primary action');
  if ((await page.locator('.brand-mark svg').count()) !== 1) throw new Error('Brand mark SVG did not render');
  const brandMarkText = (await page.locator('.brand-mark').textContent())?.trim() || '';
  if (brandMarkText) throw new Error(`Brand mark leaked fallback text: ${brandMarkText}`);
  if ((await page.locator('.mascot-card img[src$="mud-buddy-kawaii-mascot.webp"]').count()) !== 1) throw new Error('Kawaii Mud Buddy mascot image did not render');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  await assertNoHorizontalOverflow(page, 'mobile landing');
  await assertBoxInsideViewport(page, 'h1', 'mobile hero headline');
  await assertBoxInsideViewport(page, '#how summary', 'mobile guide toggle');
  await assertBoxInsideViewport(page, '#chooseCsv', 'mobile primary action');
  const primary = page.getByRole('button', { name: 'Show me my water use', exact: true });
  if (await primary.count() !== 1 || await page.locator('md-filled-button').count() !== 1) throw new Error('Expected one primary action');
  if (!await primary.evaluate((button) => Boolean(document.querySelector('#how').compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING))) {
    throw new Error('The guide must come before the file picker');
  }

  const guideToggle = page.locator('#how summary');
  const guideSteps = page.locator('#how ol > li');
  const stepLabels = [
    ['ebmud.com', 'no "water report" button'],
    ['"Customers"'],
    ['"Your account"'],
    ['"See Your Water Report"', '"Manage your account"', '"Sign in"', '"My Water Report"'],
    ['"EBMUD ID (email address)"', '"Login"', '"Create an EBMUD ID"', '"Reset password"'],
    ['"Track"', '"Overview"', 'no download button on this page'],
    ['"Settings"'],
    ['"Download Your Data"', 'very bottom'],
    ['"Download"', '"Billing Period Data"', 'no dates or file types to choose'],
    ['Downloads', '"Billing_Usage_for_"', '".csv"', 'keep screenshots of it private']
  ];
  if (await guideSteps.count() !== stepLabels.length || await guideSteps.first().isVisible()) throw new Error('Expected ten guide steps inside a closed disclosure');
  await guideToggle.click();
  for (const [index, labels] of stepLabels.entries()) {
    const step = guideSteps.nth(index);
    const text = await step.innerText();
    if (!(await step.isVisible()) || !labels.every((label) => text.includes(label))) throw new Error(`Guide step ${index + 1} is missing or incomplete`);
  }
  await assertNoHorizontalOverflow(page, 'mobile open guide');
  await guideToggle.click();

  const [picker] = await Promise.all([page.waitForEvent('filechooser'), primary.click()]);
  if (await picker.element().getAttribute('id') !== 'csvInput') throw new Error('Primary action did not open the water use file picker');

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(url);
  const text = await page.locator('body').innerText();
  for (const required of [
    'Understand your water use.',
    'for EBMUD customers',
    'Show me my water use',
    'Drag your file here or tap to choose it',
    'Paste text from your file',
    'Try sample report',
    'How to get your file from EBMUD',
    'Built with love in Lafayette, CA.',
    'to help neighbors save water and money',
    'Your file stays in this browser. Mud Buddy never sends it, stores it, or puts it in a web address.',
    'Official EBMUD resources',
    'Go to EBMUD for help with your bill, emergencies, rebates, outages, water pressure, bill assistance, or water quality.',
    'Mud Buddy is independent of EBMUD and offers pattern clues only.'
  ]) {
    if (!text.includes(required)) throw new Error(`Missing required text: ${required}`);
  }
  await page.getByRole('button', { name: 'How Mud Buddy keeps your file private' }).click();
  await page.getByRole('dialog', { name: 'Your file stays in this browser' }).waitFor({ state: 'visible' });
  const privacy = page.locator('#checklistDialog');
  if (!(await privacy.getByText(/Mud Buddy never asks for your password or sign-in code/).isVisible())) throw new Error('Missing sign-in privacy promise');
  if (!(await privacy.getByText(/Mud Buddy never sends or stores it/).isVisible())) throw new Error('Missing browser privacy promise');
  await page.getByRole('button', { name: 'Close' }).click();
  for (const clutter of ['For EBMUD review', 'Independent today', 'Download project ZIP', 'synthetic flavors', 'release gate']) {
    if (text.toLowerCase().includes(clutter.toLowerCase())) throw new Error(`Landing still exposes clutter text: ${clutter}`);
  }
  for (const iconToken of ['computer', 'cloud_off', 'key_off', 'receipt_long', 'upload_file', 'verified_user']) {
    if (text.includes(iconToken)) throw new Error(`Landing body text leaked decorative icon token: ${iconToken}`);
  }
  const resourceLinks = await page.$$eval('.resource-card', (anchors) => anchors.map((a) => a.href));
  if (resourceLinks.length < 6) throw new Error(`Expected compact official resource links, found ${resourceLinks.length}`);
  for (const href of resourceLinks) {
    if (!href.startsWith('https://www.ebmud.com/')) throw new Error(`Official resource link is not a public EBMUD URL: ${href}`);
  }
  if ((await page.locator('#csvInput').count()) !== 1) throw new Error('Expected browser-local usage file input');
  await page.getByRole('button', { name: 'Try sample report' }).first().click();
  await page.getByRole('heading', { name: 'Your water use report is ready.' }).waitFor({ timeout: 6000 });
  if (!(await page.locator('.browser-report').isVisible())) throw new Error('Sample browser report did not render');
  const reportText = await page.locator('[data-testid="browser-report"]').innerText();
  const reportTextLower = reportText.toLowerCase();
  for (const required of ['Am I normal?', 'When do I peak?', 'What changed?', 'What do I check first?', 'Check your watering timer', 'What-if savings estimates', 'Done when', 'billing periods analyzed', 'Gallons per day. Each bar is one bill.', 'When to use EBMUD directly', 'Print or save a copy']) {
    if (!reportTextLower.includes(required.toLowerCase())) throw new Error(`Sample browser report missing section: ${required}`);
  }
  if (!reportTextLower.includes('for bills with a household average')) throw new Error('Sample browser report missing household average context');
  if (!reportTextLower.includes('how mud buddy found these clues')) throw new Error('Sample browser report missing its explanation of the clues');
  if (reportText.includes('Compared with similar homes')) throw new Error('Sample browser report still uses similar-homes wording');
  const links = await page.$$eval('a[href]', (anchors) => anchors.map((a) => a.getAttribute('href')));
  for (const href of links) {
    if (href && href.startsWith('/')) throw new Error(`Root-relative link is not Pages-safe: ${href}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileAnalyzeAgain = page.locator('[data-testid="analyze-another"]');
  await mobileAnalyzeAgain.scrollIntoViewIfNeeded();
  if (!(await mobileAnalyzeAgain.isVisible())) throw new Error('Mobile analyze-another CTA not visible');
  if (await page.locator('.upload-options').evaluate((node) => node.open)) throw new Error('Upload options should collapse after a report');
  const [anotherPicker] = await Promise.all([page.waitForEvent('filechooser'), mobileAnalyzeAgain.click()]);
  if (await anotherPicker.element().getAttribute('id') !== 'csvInput') throw new Error('Choose another file did not reopen the same local picker');
  await page.locator('.upload-options > summary').click();
  if (!(await page.locator('#chooseCsv').isVisible())) throw new Error('Upload options cannot be reopened');
  await browser.close();
  if (errors.length) throw new Error('Console errors: ' + errors.join('\n'));
  console.log('landing-smoke: OK simplified Material app surface passed desktop/mobile/sample checks');
} finally {
  if (server) server.kill();
}
