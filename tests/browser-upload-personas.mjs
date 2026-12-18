import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { parseCsv, parseEbmudCsv } from '../src/ebmud-csv.js';
import { captureConsoleErrors, startPreview, withBrowserPage } from './support/browser-harness.mjs';

const roundTwoNames = [
  'family-with-pool',
  'couple-in-apartment',
  'family-of-4',
  'single-person-big-garden',
  'multigenerational-steady',
  'rental-tenant-change',
  'drought-restriction-drop',
  'new-irrigation-step-up',
  'vacation-home-summers-only',
  'adu-added-step-up'
];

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
  { name: 'dense-monthly', periods: 30 },
  ...roundTwoNames.map((name) => ({ name, periods: 18, roundTwo: true }))
];

function checkRoundTwoFixture(columns, rows) {
  assert.deepEqual(columns, [
    'Account Number', 'Reading Date', 'Days in Read Period', 'Meter Reading', 'CCF', 'Customer GPD',
    'Average Households GPD', 'Top 20% GPD', 'WaterScore', 'Meter Class', 'Meter'
  ]);
  let previousDate;
  let previousMeter = 0;
  return rows.map((row) => {
    assert.equal(row.length, columns.length);
    const [, readDate, daysText, meterText, ccfText, gpdText, averageText, topText] = row;
    const date = new Date(`${readDate}T00:00:00Z`);
    const [days, meter, ccf, gpd, average, top] = [daysText, meterText, ccfText, gpdText, averageText, topText].map(Number);
    assert.ok(Number.isFinite(date.getTime()) && days > 0 && ccf > 0, readDate);
    if (previousDate) assert.equal((date - previousDate) / 86_400_000, days, readDate);
    assert.equal(meter - previousMeter, ccf, readDate);
    assert.equal(gpd, Math.round(ccf * 748 / days), readDate);
    assert.ok(top > 0 && average > top, readDate);
    previousDate = date;
    previousMeter = meter;
    return { date, gpd };
  });
}

function gpdFrom(text) {
  const match = text.match(/\b([\d,]+) GPD\b/);
  assert.ok(match, `Expected gallons per day in ${text}`);
  return Number(match[1].replaceAll(',', ''));
}

async function checkRoundTwoReport(report, name, rows, peak, headline, reportText) {
  const [baselineText, liftText, winterText, firstCheck, otherClues, comparison, worksheetIntro, story] = await Promise.all([
    report.getByTestId('kpi-baseline').locator('strong').innerText(),
    report.getByTestId('kpi-seasonal-lift').locator('strong').innerText(),
    report.locator('.season-row').filter({ hasText: 'Winter' }).locator('strong').innerText(),
    report.locator('.action-brief-card h3').innerText(),
    report.locator('.insight-list strong').allInnerTexts(),
    report.locator('.evidence-grid strong').filter({ hasText: /versus earlier|earlier and later/i }).innerText(),
    report.getByTestId('fixture-worksheet').locator('h3 + p').innerText(),
    report.locator('.data-story-card h3 + p').innerText()
  ]);
  const mean = (bills) => bills.reduce((total, { gpd }) => total + gpd, 0) / bills.length;
  const month = ({ date }) => date.getUTCMonth() + 1;
  const isCool = (bill) => month(bill) <= 5 || month(bill) === 12;
  const winter = mean(rows.filter((bill) => month(bill) <= 2 || month(bill) === 12));
  const latestYear = rows.at(-1).date.getUTCFullYear();
  const seasonalLift = Math.max(0, mean(rows.filter((bill) => !isCool(bill))) - mean(rows.filter(isCool)));
  const coolerBaseline = mean(rows.filter((bill) => isCool(bill) && bill.date.getUTCFullYear() >= latestYear - 1));
  const baseline = gpdFrom(baselineText);
  const lift = gpdFrom(liftText);
  const windowSize = Math.floor(rows.length / 3);
  const useChange = mean(rows.slice(-windowSize)) - mean(rows.slice(0, windowSize));
  const values = rows.map(({ gpd }) => gpd);
  const peakGpd = Math.max(...values);
  const peakDate = rows[values.indexOf(peakGpd)].date;
  const peakMonth = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(peakDate);
  const headings = [headline, firstCheck, ...otherClues].join('\n');
  let verdict = 'verified';
  try {
    assert.ok(peak.startsWith(peakMonth), `Peak period should be ${peakMonth}`);
    assert.equal(gpdFrom(winterText), Math.round(winter), 'Winter chart value needs support in the uploaded rows');
    assert.ok(Math.abs(baseline - coolerBaseline) <= 1, 'Normal-use estimate needs support in recent winter and spring rows');
    assert.ok(Math.abs(lift - seasonalLift) <= 1, 'Seasonal lift needs support in the uploaded rows');
    if (Math.abs(useChange) >= 10) {
      assert.equal(gpdFrom(comparison), Math.abs(Math.round(useChange)), 'Earlier/later comparison needs support in the uploaded rows');
    }
    if (name !== 'adu-added-step-up') {
      assert.doesNotMatch(`${headings}\n${worksheetIntro}`, /normal daily use is rising|baseline drifted upward|start with quiet daily use|(?:ongoing|current|active) leak/i,
        'The report raises an ongoing-use or leak alert that this pattern does not support');
    }
    if (['family-with-pool', 'family-of-4', 'single-person-big-garden', 'new-irrigation-step-up', 'vacation-home-summers-only'].includes(name)) {
      assert.match(peak, /^(Jun|Jul|Aug|Sep)\b/);
      assert.match(headline, /outdoor|irrigation|warm(?:er)?[- ]season|seasonal/i);
      assert.ok(lift > 40, 'Expected a visible seasonal lift');
    }
    if (['family-with-pool', 'vacation-home-summers-only'].includes(name)) {
      assert.doesNotMatch(story, /outdoor watering is adding|irrigation (?:accounts for|is responsible for)/i,
        'The seasonal story assigns the warm-season lift to watering without evidence of the cause');
      assert.match(story, /pool/i);
      assert.match(story, /occupancy|who was home|people at home/i);
    }
    if (['rental-tenant-change', 'vacation-home-summers-only'].includes(name)) {
      const reportedGpd = [...reportText.matchAll(/\b([\d,]+) (?:GPD|(?:more )?gallons per day)\b/g)].map((match) => Number(match[1].replaceAll(',', '')));
      assert.ok(reportedGpd.every((gpd) => gpd <= peakGpd), `Reported GPD exceeds the ${peakGpd} GPD peak`);
    }

    switch (name) {
      case 'family-with-pool':
        assert.ok(peakGpd >= 600 && peakGpd <= 750);
        break;
      case 'couple-in-apartment':
        assert.match(headings, /flat|steady/i);
        assert.doesNotMatch(headings, /(?:outdoor watering|irrigation).*(?:first|likely)|start outside/i);
        assert.ok(lift <= 10);
        break;
      case 'family-of-4':
        assert.ok(baseline >= 135 && baseline <= 175, `${baseline} GPD should be near winter use`);
        break;
      case 'single-person-big-garden':
        assert.ok(winter <= 75 && baseline <= 100 && lift >= 150);
        break;
      case 'multigenerational-steady':
        assert.match(headings, /steady/i);
        assert.match(reportText, /above the file benchmark/i);
        assert.match(reportText, /benchmark[^.!?]*context/i);
        break;
      case 'rental-tenant-change':
        // The estimate pools recent cooler periods, including some before the tenant change.
      case 'drought-restriction-drop':
        assert.match(headings, /lower|drop|declin|decreas/i);
        assert.match(comparison, /-\d+ GPD/);
        break;
      case 'new-irrigation-step-up':
        assert.match(headings, /(?:recent|later).*warm(?:er)?[- ]season.*(?:higher|increase)/i);
        assert.match(comparison, /\+\d+ GPD/);
        assert.doesNotMatch(reportText, /start with the toilet dye test|daily-use creep/i);
        break;
      case 'vacation-home-summers-only':
        assert.ok(winter >= 5 && winter <= 20 && baseline <= 35);
        break;
      case 'adu-added-step-up':
        assert.match(headings, /daily use.*(?:rising|higher|increas)|(?:higher|elevated).*use/i);
        assert.match(comparison, /\+\d+ GPD/);
        break;
    }
  } catch (error) {
    verdict = `Check failed. ${error.message.split('\n')[0]}`;
    throw error;
  } finally {
    console.log(`Round 2 ${name}: ${rows.length} rows, ${Math.min(...values)}–${peakGpd} GPD. Peak ${peak}. Winter ${winterText}, baseline ${baselineText}, seasonal lift ${liftText}. ${headline} ${comparison} ${verdict}`);
  }
}

async function checkDisplay(page, report, rows) {
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  try {
    const display = await report.evaluate((root) => {
      const text = [...root.querySelectorAll('*')].filter((node) => node.getClientRects().length
        && [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim()));
      const font = (node) => parseFloat(getComputedStyle(node).fontSize);
      const controls = [...root.querySelectorAll('md-filled-tonal-button, md-outlined-button, .browser-official-links a, .method-details summary')];
      const answers = root.querySelector('.report-answers');
      const charts = root.querySelector('.browser-chart-grid');
      const chartLabels = text.filter((node) => node.closest('.period-bars, .season-bars'));
      const plot = root.querySelector('.period-plot');
      const bars = [...root.querySelectorAll('.period-bar')].map((node) => {
        const { height, bottom } = node.getBoundingClientRect();
        return { height, bottom };
      });
      return {
        smallText: text.filter((node) => font(node) < (chartLabels.includes(node) ? 16 : 18)).map((node) => node.textContent),
        tightText: text.filter((node) => parseFloat(getComputedStyle(node).lineHeight) < font(node) * 1.5 - 0.1).map((node) => node.textContent),
        smallControls: controls.filter((node) => node.getBoundingClientRect().height < 52).map((node) => node.textContent),
        smallNumbers: [...root.querySelectorAll('.answer-number')].filter((node) => font(node) < 44).map((node) => node.textContent),
        headerCompact: getComputedStyle(document.querySelector('.topbar')).position === 'static',
        overflow: document.documentElement.scrollWidth > window.innerWidth || root.scrollWidth > root.clientWidth + 1,
        questions: [...root.querySelectorAll('.answer-question')].map((node) => node.textContent),
        scales: [...root.querySelectorAll('.answer-card:not(.action-brief-card) .human-scale')].map((node) => node.textContent),
        chartOrder: answers?.previousElementSibling?.classList.contains('browser-report-head') && answers.nextElementSibling === charts,
        legends: root.querySelectorAll('.browser-chart-grid md-assist-chip, .chart-legend').length,
        bars,
        zero: plot ? plot.getBoundingClientRect().bottom - parseFloat(getComputedStyle(plot).borderBottomWidth) : null,
        normal: root.querySelector('.normal-use-line')?.textContent,
        labels: [...root.querySelectorAll('.period-callout strong')].map((node) => node.textContent),
        leaders: [...root.querySelectorAll('.period-leader')].map((node) => node.getBoundingClientRect().height),
        yearTicks: [...root.querySelectorAll('.period-years span:not(.period-zero)')].map((node) => node.textContent),
        history: root.querySelector('.chart-history')?.textContent,
        seasons: root.querySelectorAll('.season-row').length
      };
    });
    assert.deepEqual(display.smallText, [], 'Report body and rendered chart type floors');
    assert.deepEqual(display.tightText, [], 'Report line height needs to be at least 1.5');
    assert.deepEqual(display.smallControls, [], 'Report controls need 52px touch targets');
    assert.deepEqual(display.smallNumbers, [], 'Opening numbers need at least 44px');
    assert.ok(display.headerCompact && !display.overflow, 'Report must fit the phone with a non-sticky header');
    if (rows.length <= 3) {
      assert.deepEqual(display.questions, [], 'A short snapshot cannot answer unsupported questions');
      assert.equal(display.bars.length + display.seasons, 0, 'A short snapshot must only show observed numbers');
      return;
    }
    assert.deepEqual(display.questions, ['Am I normal?', 'When do I peak?', 'What changed?', 'What do I check first?']);
    assert.equal(display.scales.length, 3);
    assert.ok(display.scales.every((text) => /bathtubs?|toilet flush/i.test(text)), 'Daily figures need human-scale comparisons');
    assert.ok(display.chartOrder, 'Charts must directly follow the four answers');
    assert.equal(display.legends, 0, 'Use direct chart labels');
    assert.equal(display.normal, 'Normal use');
    const visibleRows = rows.slice(-18);
    const values = visibleRows.map((row) => Math.round(row.gpd));
    const peak = Math.max(...values);
    const latest = values.at(-1);
    assert.equal(display.bars.length, visibleRows.length, 'Only the last 18 bills can be plotted');
    assert.ok(display.labels.length <= 2 && display.labels.some((label) => /peak/i.test(label) && label.endsWith(` ${peak.toLocaleString('en-US')}`)));
    assert.ok(display.labels.some((label) => /most recent/i.test(label) && label.endsWith(` ${latest.toLocaleString('en-US')}`)));
    assert.ok(display.leaders.length === display.labels.length && display.leaders.every((height) => height > 0), 'The peak and latest labels need visible connections to their bars');
    const tallest = Math.max(...display.bars.map((bar) => bar.height));
    display.bars.forEach((bar, index) => {
      const proportionalHeight = peak ? tallest * values[index] / peak : 0;
      assert.ok(Math.abs(bar.bottom - display.zero) <= 1, 'Every period bar starts at zero');
      assert.ok(Math.abs(bar.height - proportionalHeight) <= 1, 'Bar heights must represent the actual daily use');
    });
    assert.ok(display.yearTicks.length >= 1 && display.yearTicks.every((year) => /^\d{4}$/.test(year)));
    assert.equal(display.seasons, 4, 'Label season bars directly');
    if (rows.length > 18) {
      const earlier = rows.slice(0, -18);
      const earlierAverage = Math.round(earlier.reduce((sum, row) => sum + Math.round(row.gpd), 0) / earlier.length);
      assert.match(display.history, /Showing your last 18 bills/);
      assert.ok(display.history.includes(`${earlierAverage.toLocaleString('en-US')} gallons per day`), 'Summarize earlier bills accurately');
      assert.match(display.history, /bathtub|toilet flush/i);
    }
  } finally {
    await page.setViewportSize(desktop);
  }
}

async function checkPersona(page, url, { name, periods, skipped = 0, roundTwo = false }) {
  const filename = `${name}.csv`;
  const fixture = new URL(`./fixtures/personas/${filename}`, import.meta.url);
  const csv = await readFile(fixture, 'utf8');
  const [columns, ...rows] = parseCsv(csv);
  assert.equal(rows.length, periods);
  const billingRows = roundTwo ? checkRoundTwoFixture(columns, rows) : null;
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
  assert.doesNotMatch(reportText, /\b(?:definitely a leak|confirmed leak|proof of a leak|you have a leak|(?:found|detected) (?:a|an) (?:ongoing |active )?leak)\b/i);
  assert.doesNotMatch(reportText, /water hog|irresponsible|wasteful household|you(?:'re| are) wasting water/i);

  const notes = await report.getByTestId('data-quality').innerText();
  assert.match(notes, new RegExp(`\\b${periods - skipped} billing periods? analyzed\\b`));
  assert.match(notes, new RegExp(`\\b${skipped} rows? skipped\\b`));
  const peak = await report.getByTestId('kpi-peak').locator('strong').innerText();
  const peakGpd = Number(peak.match(/([\d,]+) GPD/)?.[1].replaceAll(',', ''));
  assert.equal(peakGpd, Math.max(...sourceGpd), peak);
  const headline = await report.getByTestId('browser-summary').getByRole('heading').innerText();
  await checkDisplay(page, report, parseEbmudCsv(csv).rows);
  if (roundTwo) return checkRoundTwoReport(report, name, billingRows, peak, headline, reportText);
  console.log(`${name}: ${periods - skipped}/${periods} periods, peak ${peak}, ${headline}`);

  switch (name) {
    case 'cat-lady-1br': {
      const firstCheck = await report.locator('.action-brief-card h3').innerText();
      assert.doesNotMatch(`${headline} ${firstCheck}`, /(?:outdoor watering|irrigation).*(?:first|likely)|start outside/i);
      break;
    }
    case 'small-cabin': {
      assert.equal(Math.min(...sourceGpd), 0);
      const reportedGpd = [...reportText.matchAll(/\b([\d,]+) (?:GPD|(?:more )?gallons per day)\b/g)].map((match) => Number(match[1].replaceAll(',', '')));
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
      assert.match(notes, /unusual span of 81 days/i);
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
