import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { parseEbmudCsv } from '../src/ebmud-csv.js';
import { analyzeWaterUse } from '../src/water-analysis.js';
import { spawnPython } from '../scripts/python-launcher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const flavorsDir = path.join(root, 'tests', 'output', 'synthetic-flavors');
const manifestPath = path.join(flavorsDir, 'manifest.json');
const expectationsPath = path.join(root, 'tests', 'fixtures', 'synthetic-browser-expectations.json');

try {
  await fs.access(manifestPath);
} catch {
  await new Promise((resolve, reject) => {
    const child = spawnPython(['scripts/generate_synthetic_flavors.py'], { cwd: root, stdio: 'inherit' });
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`generate_synthetic_flavors exited ${code}`)));
  });
}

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

const url = 'http://127.0.0.1:4184/';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4184'], { stdio: 'ignore' });

try {
  await waitFor(url);
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  const goldenExpectations = JSON.parse(await fs.readFile(expectationsPath, 'utf8'));
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(url);

  for (const item of manifest.flavors) {
    const csvPath = path.join(flavorsDir, item.file);
    const csvText = await fs.readFile(csvPath, 'utf8');
    const parsed = parseEbmudCsv(csvText);
    const expected = analyzeWaterUse(parsed.rows, parsed.invalidRows, parsed.warnings);
    const previousReport = await page.$('[data-testid="browser-report"]');
    await page.locator('#csvInput').setInputFiles(csvPath);
    await page.waitForFunction((previous) => {
      const report = document.querySelector('[data-testid="browser-report"]');
      return report && report !== previous;
    }, previousReport, { timeout: 8000 });
    await previousReport?.dispose();
    const report = page.getByTestId('browser-report');
    const baselineText = await report.getByTestId('kpi-baseline').innerText();
    const liftText = await report.getByTestId('kpi-seasonal-lift').innerText();
    if (Number(baselineText.replaceAll(',', '')) !== expected.baselineGpd
      || Number(liftText.replaceAll(',', '').replace(' GPD', '')) !== expected.seasonalLift) {
      throw new Error(`${item.flavor} display baseline/lift ${baselineText}/${liftText}, expected ${expected.baselineGpd}/${expected.seasonalLift} GPD`);
    }
    const peakText = await report.getByTestId('kpi-peak').innerText();
    if (Number(peakText.replaceAll(',', '')) !== expected.peakPeriod.gpd) throw new Error(`${item.flavor} peak value changed`);
    for (const summary of await report.locator('.report-details > summary').all()) await summary.click();
    const reportText = await report.innerText();
    const outer = await page.locator('html').evaluate((node) => node.outerHTML);
    const bodyText = await page.locator('body').innerText();
    const combined = `${outer}\n${bodyText}`;
    for (const required of [
      `${expected.validRows} billing periods analyzed`,
      `${expected.invalidRows} row${expected.invalidRows === 1 ? '' : 's'} skipped`,
      new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
        parsed.rows.reduce((best, row) => row.gpd > best.gpd ? row : best).date
      ),
      expected.insights[0].title
    ]) {
      if (!reportText.includes(required)) throw new Error(`${item.flavor} browser report missing expected value: ${required}`);
    }
    const checkIds = await report.locator('.check-item').evaluateAll((nodes) => nodes.map((node) => node.dataset.check));
    if (checkIds.join(',') !== expected.recommendations.map(({ id }) => id).join(',')) {
      throw new Error(`${item.flavor} browser report does not preserve recommendation priority`);
    }
    for (const insight of expected.insights.slice(1)) {
      if (!reportText.includes(insight.title)) throw new Error(`${item.flavor} report missing supported additional clue: ${insight.title}`);
    }
    for (const required of goldenExpectations[item.flavor] || []) {
      if (!reportText.includes(required)) throw new Error(`${item.flavor} browser report missing golden expectation: ${required}`);
    }
    for (const required of [
      'Done when',
      'What-if savings estimates',
      'These estimates use your bills.',
      'Use EBMUD directly',
      'For official answers about your water use or bill, contact EBMUD.',
      'Pattern clues only',
      'Not affiliated with EBMUD'
    ]) {
      if (!reportText.toLowerCase().includes(required.toLowerCase())) {
        throw new Error(`${item.flavor} report missing safety/usefulness language: ${required}`);
      }
    }
    for (const forbiddenTone of [
      'appears to drive',
      'proof of a leak',
      'definitely a leak',
      'official classification',
      'Keep minutes steady'
    ]) {
      if (reportText.toLowerCase().includes(forbiddenTone.toLowerCase())) {
        throw new Error(`${item.flavor} report sounds too official/diagnostic or stale: ${forbiddenTone}`);
      }
    }
    const firstRawDataRow = csvText.split(/\r?\n/).find((line, index) => index > 0 && line.trim()) || '';
    for (const forbidden of [
      item.file,
      'PUBLIC-SYNTHETIC',
      'SYNTH-METER',
      'Account Number',
      'Meter Reading',
      'Billing Usage',
      firstRawDataRow
    ]) {
      if (forbidden && combined.includes(forbidden)) {
        throw new Error(`${item.flavor} browser report leaked private/synthetic source text: ${forbidden}`);
      }
    }
    for (const pattern of [/[A-Za-z]:\\Users\\[^\s'"<>]+/i, /Account Number,Reading Date/i]) {
      if (pattern.test(combined)) throw new Error(`${item.flavor} browser DOM leaked forbidden pattern: ${pattern}`);
    }
    if (/\b\d{10,}\b/.test(reportText)) throw new Error(`${item.flavor} browser report leaked account-like long number`);
  }

  await browser.close();
  if (errors.length) throw new Error('Console errors: ' + errors.join('\n'));
  console.log(`browser-upload-synthetic-matrix: OK ${manifest.flavors.length} synthetic flavors rendered through browser upload`);
} finally {
  server.kill();
}

