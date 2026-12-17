import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { parseCsv } from '../src/ebmud-csv.js';
import { captureConsoleErrors, startPreview, withBrowserPage } from './support/browser-harness.mjs';

const personas = [
  { name: 'cat-lady-1br', periods: 18 },
  { name: 'small-cabin', periods: 18 },
  { name: 'average-family', periods: 18 },
  { name: 'giant-family-6kids', periods: 18 },
  { name: 'four-pool-estate', periods: 18 },
  { name: 'slow-leak', periods: 18 },
  { name: 'fixed-leak-drop', periods: 18 },
  { name: 'messy-export', periods: 18, skipped: 2 },
  { name: 'new-account', periods: 3 },
  { name: 'dense-monthly', periods: 30 }
];

async function checkPersona(page, url, { name, periods, skipped = 0 }) {
  const filename = `${name}.csv`;
  const fixture = new URL(`./fixtures/personas/${filename}`, import.meta.url);
  const [columns, ...rows] = parseCsv(await readFile(fixture, 'utf8'));
  assert.equal(rows.length, periods);
  const gpdColumn = columns.indexOf('Customer GPD');
  const sourceGpd = rows.map((row) => row[gpdColumn]).filter((value) => /^\d+$/.test(value)).map(Number);
  const identifiers = new Set([filename]);
  for (const column of ['Account Number', 'Meter']) {
    const index = columns.indexOf(column);
    for (const row of rows) {
      assert.match(row[index], /^SYNTHETIC-[A-Z0-9-]+$/);
      identifiers.add(row[index]);
    }
  }

  await page.goto(url);
  await page.locator('#csvInput').setInputFiles(fileURLToPath(fixture));
  await page.waitForFunction(() => document.querySelector('[data-testid="browser-report"], #uploadStatus.is-error'), null, { timeout: 8000 });
  assert.equal(await page.locator('#uploadStatus.is-error').count(), 0, await page.locator('#uploadStatus').innerText());
  const report = page.getByTestId('browser-report');
  await expect(report).toBeVisible();
  const reportText = await report.innerText();
  const dom = await page.locator('html').evaluate((node) => node.outerHTML);
  const lowerDom = dom.toLowerCase();
  for (const identifier of identifiers) {
    assert.ok(!lowerDom.includes(identifier.toLowerCase()), `DOM exposed ${identifier}`);
  }
  assert.doesNotMatch(dom, /\b(?:NaN|undefined|Infinity)\b/);
  assert.match(reportText, /pattern clues only/i);
  assert.match(reportText, /not affiliated with EBMUD/i);
  assert.doesNotMatch(reportText, /\b(?:definitely a leak|confirmed leak|proof of a leak)\b/i);

  const notes = await report.getByTestId('data-quality').innerText();
  assert.match(notes, new RegExp(`\\b${periods - skipped} billing periods? analyzed\\b`));
  assert.match(notes, new RegExp(`\\b${skipped} rows? skipped\\b`));
  const peak = await report.getByTestId('kpi-peak').locator('strong').innerText();
  const peakGpd = Number(peak.match(/([\d,]+) GPD/)?.[1].replaceAll(',', ''));
  assert.equal(peakGpd, Math.max(...sourceGpd), peak);
  const headline = await report.getByTestId('browser-summary').getByRole('heading').innerText();
  console.log(`${name}: ${periods - skipped}/${periods} periods, peak ${peak}, ${headline}`);

  switch (name) {
    case 'cat-lady-1br': {
      const firstCheck = await report.locator('.action-brief-card h3').innerText();
      assert.doesNotMatch(`${headline} ${firstCheck}`, /(?:outdoor watering|irrigation).*(?:first|likely)|start outside/i);
      break;
    }
    case 'small-cabin': {
      assert.equal(Math.min(...sourceGpd), 0);
      const reportedGpd = [...reportText.matchAll(/\b([\d,]+) GPD\b/g)].map((match) => Number(match[1].replaceAll(',', '')));
      assert.ok(reportedGpd.every((gpd) => gpd <= peakGpd), `Reported GPD exceeds the ${peakGpd} GPD cabin peak`);
      break;
    }
    case 'average-family':
      assert.match(headline, /outdoor|irrigation/i);
      assert.match(peak, /^(Jun|Jul|Aug|Sep)\b/);
      break;
    case 'giant-family-6kids':
    case 'four-pool-estate':
      assert.match(peak, /^(Jun|Jul|Aug|Sep)\b/);
      assert.ok(name === 'giant-family-6kids' ? peakGpd >= 450 && peakGpd <= 650 : peakGpd > 1000, peak);
      assert.match(reportText, /above the file benchmark/i);
      assert.doesNotMatch(reportText, /water hog|irresponsible|wasteful household|you(?:'re| are) wasting water/i);
      break;
    case 'slow-leak': {
      const checks = await report.locator('.next-check-list').innerText();
      assert.match(headline, /(?:daily use|baseline).*(?:rising|higher|increas)/i);
      assert.match(checks, /(?:dye test|meter.stillness)/i);
      break;
    }
    case 'fixed-leak-drop':
      assert.match(headline, /lower|drop|declin|decreas/i);
      assert.doesNotMatch(reportText, /normal daily use is rising/i);
      break;
    case 'messy-export':
      assert.match(notes, /81-day read period/i);
      break;
    case 'new-account': {
      const estimates = await report.locator('[data-testid="kpi-baseline"], [data-testid="kpi-seasonal-lift"]').allInnerTexts();
      assert.deepEqual(estimates, [], `Short history displayed unsupported estimates: ${estimates.join('; ')}`);
      assert.match(headline, /short snapshot|limited history/i);
      const observedAverage = sourceGpd.reduce((sum, gpd) => sum + gpd, 0) / sourceGpd.length;
      await expect(report.getByTestId('kpi-observed-average')).toContainText(`${observedAverage.toFixed(1)} GPD`);
      await expect(report.locator('.season-bars')).toHaveCount(0);
      assert.doesNotMatch(reportText, /above (?:winter\/spring|cooler-season)|normal daily use is rising/i);
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', {
          value: async ({ text }) => { window.personaShareText = text; }
        });
      });
      await report.locator('[data-share-report]').click();
      const shareText = await page.evaluate(() => window.personaShareText);
      assert.match(shareText, /short snapshot|limited history/i);
      assert.doesNotMatch(shareText, /irrigation|normal daily use estimate|synthetic-/i);
      break;
    }
  }
}

const server = await startPreview(4197);
try {
  await withBrowserPage(server.url, { viewport: { width: 1280, height: 900 } }, async (page) => {
    const consoleErrors = captureConsoleErrors(page);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const failures = [];
    for (const persona of personas) {
      try {
        await checkPersona(page, server.url, persona);
      } catch (error) {
        failures.push(new Error(`${persona.name}: ${error.message}`, { cause: error }));
      }
    }
    assert.deepEqual([...consoleErrors, ...pageErrors], []);
    if (failures.length) throw new AggregateError(failures, 'Synthetic household upload checks failed');
  });
  console.log(`browser-upload-personas: OK ${personas.length} synthetic household uploads`);
} finally {
  server.stop();
}
