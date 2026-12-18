import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const css = await fs.readFile(path.join(root, 'src', 'styles.css'), 'utf8');
const printBlock = css.slice(css.indexOf('@media print'));
if (!printBlock.length) throw new Error('src/styles.css has no @media print block');
for (const required of ['.next-checks-card', '.browser-chart-card', 'break-inside', '.report-details', '--glass-filter: none', '--glass-effects: none', '@page']) {
  if (!printBlock.includes(required)) throw new Error(`print CSS missing required rule: ${required}`);
}

const assets = path.join(root, 'dist', 'assets');
const builtCss = (await Promise.all((await fs.readdir(assets)).filter((name) => name.endsWith('.css'))
  .map((name) => fs.readFile(path.join(assets, name), 'utf8')))).join('\n');
for (const marker of ['--glass-surface:', '--glass-specular:', '--glass-shadow:', '--glass-radius:', '--glass-blur:', '--glass-saturate:', '--glass-solid-surface:', '--glass-reduced-surface:', 'prefers-reduced-transparency', 'prefers-reduced-motion', 'backdrop-filter:', '@supports not', '@media print']) {
  if (!builtCss.includes(marker)) throw new Error(`Built glass CSS missing ${marker}`);
}

if (!/--glass-filter:\s*none\b/.test(builtCss)) throw new Error('Built glass CSS is missing the disabled filter override');

const url = 'http://127.0.0.1:4191/';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4191'], { stdio: 'ignore' });

async function waitFor(target, tries = 80) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(target);
      if (res.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${target}`);
}

try {
  await waitFor(url);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(url);
  await page.getByRole('button', { name: 'Try sample report' }).first().click();
  await page.getByRole('heading', { name: 'Your water use report is ready.' }).waitFor({ timeout: 6000 });

  const card = page.locator('.answer-card').first();
  const surface = () => card.evaluate((node) => {
    const style = getComputedStyle(node);
    return { filter: style.backdropFilter, color: style.backgroundColor, shadow: style.boxShadow, backdrop: getComputedStyle(document.body).backgroundImage };
  });
  const glass = await surface();
  if (!glass.filter.includes('blur(') || glass.shadow === 'none' || glass.backdrop === 'none') throw new Error('Normal media has no rendered glass treatment');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', { media: 'screen', features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  if (!await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches)) throw new Error('Reduced-transparency emulation failed');
  const reduced = await surface();
  if (reduced.filter !== 'none' || reduced.color !== 'rgb(255, 255, 255)' || reduced.shadow !== 'none' || reduced.backdrop !== 'none') {
    throw new Error(`Reduced transparency needs solid flat surfaces: ${JSON.stringify(reduced)}`);
  }
  await cdp.send('Emulation.setEmulatedMedia', { media: 'screen', features: [] });
  await page.emulateMedia({ media: 'print' });
  const printed = await surface();
  if (printed.filter !== 'none' || printed.color !== 'rgb(255, 255, 255)' || printed.shadow !== 'none' || printed.backdrop !== 'none') {
    throw new Error(`Print still has glass effects: ${JSON.stringify(printed)}`);
  }
  const topbarDisplay = await page.locator('.topbar').evaluate((node) => getComputedStyle(node).display);
  if (topbarDisplay !== 'none') throw new Error(`print media should hide .topbar, got display: ${topbarDisplay}`);
  for (const text of ['Check your watering timer', 'Done when', 'Use your estimated normal day to compare bills.', 'What-if savings estimates', 'Wait 15 minutes without flushing', 'What these words and comparisons mean']) {
    const node = page.locator('[data-testid="browser-report"]').getByText(text, { exact: false }).first();
    if (!(await node.isVisible())) throw new Error(`print media hides report content: ${text}`);
  }
  for (const selector of ['.answer-card', '.browser-chart-card', '.savings-lab-card', '.next-checks-card', '.check-item', '.check-step']) {
    const breakInside = await page.locator(selector).first().evaluate((node) => getComputedStyle(node).breakInside);
    if (breakInside !== 'avoid') throw new Error(`Print could split ${selector} across pages`);
  }
  for (const selector of ['.period-callout', '.normal-use-line span', '.season-reading', '.peer-reading', '.daily-pictogram .human-scale']) {
    if (!(await page.locator(selector).first().isVisible())) throw new Error(`Print hides the direct label ${selector}`);
  }
  const detailStates = await page.locator('.report-details').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node, '::details-content').contentVisibility));
  if (!detailStates.every((value) => value === 'visible')) throw new Error('Print hides collapsed supporting details');
  if (!(await page.locator('[data-check="toilet-dye"] .check-instructions').isVisible()) || !(await page.locator('.glossary-card dd').first().isVisible())) throw new Error('Print loses the fixture instructions or glossary');
  for (const link of await page.locator('.check-resource').all()) {
    if (!(await link.isVisible())) throw new Error('Print loses a recommendation’s official next step');
  }
  for (const selector of ['.baseline-drift', '.outdoor-share', '.peer-trend', '.alternate-scenarios .savings-opportunity']) {
    if (!(await page.locator(selector).first().isVisible())) throw new Error(`Print loses the supporting analysis ${selector}`);
  }
  const barColor = await page.locator('.period-bar').first().evaluate((node) => getComputedStyle(node).backgroundColor);
  if (barColor !== 'rgb(0, 0, 0)') throw new Error('Report bars must use grayscale in print');
  const reportBox = await page.locator('[data-testid="browser-report"]').boundingBox();
  if (!reportBox || reportBox.width < 600) throw new Error('print report width looks clipped on desktop');

  await page.setViewportSize({ width: 390, height: 844 });
  const checklist = page.locator('[data-testid="browser-report"] .next-check-list');
  if (!(await checklist.isVisible())) throw new Error('print media hides the checklist on mobile width');

  if (errors.length) throw new Error('Console errors: ' + errors.join('\n'));
  await browser.close();
  console.log('print-smoke: OK built glass tokens, solid reduced transparency, grayscale print, visible findings, checklist and expanded details');
} finally {
  server.kill();
}
