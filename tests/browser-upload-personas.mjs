import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { parseCsv, parseEbmudCsv } from '../src/ebmud-csv.js';
import { analyzeWaterUse } from '../src/water-analysis.js';
import { dailyPictograms, humanScale, savingsEquivalent, weeklyBathtubs, PICTOGRAM_CAP } from '../src/report-comparisons.js';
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
  const [baselineText, liftText, winterText, firstCheck, otherClues, comparison, checksText, story] = await Promise.all([
    report.getByTestId('kpi-baseline').innerText(),
    report.getByTestId('kpi-seasonal-lift').innerText(),
    report.locator('.season-row').filter({ hasText: 'Winter' }).locator('strong').innerText(),
    report.locator('.action-brief-card h3').innerText(),
    report.locator('.insight-list strong').allInnerTexts(),
    report.getByTestId('kpi-change').innerText(),
    report.locator('.next-check-list').innerText(),
    report.locator('.data-story').innerText()
  ]);
  const mean = (bills) => bills.reduce((total, { gpd }) => total + gpd, 0) / bills.length;
  const month = ({ date }) => date.getUTCMonth() + 1;
  const isCool = (bill) => month(bill) <= 5 || month(bill) === 12;
  const winter = mean(rows.filter((bill) => month(bill) <= 2 || month(bill) === 12));
  const latestYear = rows.at(-1).date.getUTCFullYear();
  const seasonalLift = Math.max(0, mean(rows.filter((bill) => !isCool(bill))) - mean(rows.filter(isCool)));
  const coolerBaseline = mean(rows.filter((bill) => isCool(bill) && bill.date.getUTCFullYear() >= latestYear - 1));
  const baseline = Number(baselineText.replaceAll(',', ''));
  const lift = gpdFrom(liftText);
  const windowSize = Math.floor(rows.length / 3);
  const useChange = mean(rows.slice(-windowSize)) - mean(rows.slice(0, windowSize));
  const values = rows.map(({ gpd }) => gpd);
  const peakGpd = Math.max(...values);
  const peakDate = rows[values.indexOf(peakGpd)].date;
  const peakMonth = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(peakDate);
  const headings = [headline, firstCheck, ...otherClues].join('\n');
  let verdict = 'verified';
  try {
    assert.equal(peak, peakMonth, `Peak period should be ${peakMonth}`);
    assert.equal(gpdFrom(winterText), Math.round(winter), 'Winter chart value needs support in the uploaded rows');
    assert.ok(Math.abs(baseline - coolerBaseline) <= 1, 'Normal-use estimate needs support in recent winter and spring rows');
    assert.ok(Math.abs(lift - seasonalLift) <= 1, 'Seasonal lift needs support in the uploaded rows');
    assert.equal(Number(comparison.replaceAll(',', '')), Math.round(useChange), 'Signed earlier/later comparison needs support in the uploaded rows');
    if (name !== 'adu-added-step-up') {
      assert.doesNotMatch(`${headings}\n${checksText}`, /normal daily use is rising|daily use is higher on later bills|baseline drifted upward|start with quiet daily use|(?:ongoing|current|active) leak/i,
        'The report raises an ongoing-use or leak alert that this pattern does not support');
    }
    if (['family-with-pool', 'family-of-4', 'single-person-big-garden', 'new-irrigation-step-up', 'vacation-home-summers-only'].includes(name)) {
      assert.match(peak, /^(June|July|August|September)\b/);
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
      const reportedGpd = [...reportText.matchAll(/\b([\d,]+)\s+(?:GPD|(?:more )?gallons per day)\b/g)].map((match) => Number(match[1].replaceAll(',', '')));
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
        assert.match(comparison, /^-\d[\d,]*$/);
        break;
      case 'new-irrigation-step-up':
        assert.match(headings, /(?:recent|later).*warm(?:er)?[- ]season.*(?:higher|increase)/i);
        assert.match(comparison, /^\+\d[\d,]*$/);
        assert.doesNotMatch(reportText, /start with the toilet dye test|daily-use creep/i);
        break;
      case 'vacation-home-summers-only':
        assert.ok(winter >= 5 && winter <= 20 && baseline <= 35);
        break;
      case 'adu-added-step-up':
        assert.match(headings, /daily use.*(?:rising|higher|increas)|(?:higher|elevated).*use/i);
        assert.match(comparison, /^\+\d[\d,]*$/);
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
      const controls = [...root.querySelectorAll('md-filled-button, md-filled-tonal-button, md-outlined-button, .browser-official-links a, .report-details summary, .check-step')];
      const answers = root.querySelector('.report-answers');
      const charts = root.querySelector('.browser-chart-grid');
      const chartLabels = text.filter((node) => node.closest('.period-bars, .season-bars, .peer-band'));
      const plot = root.querySelector('.period-plot');
      const bars = [...root.querySelectorAll('.period-bar')].map((node) => {
        const { height, bottom } = node.getBoundingClientRect();
        return { height, bottom };
      });
      return {
        smallText: text.filter((node) => font(node) < (chartLabels.includes(node) ? 16 : 18)).map((node) => node.textContent),
        tightText: text.filter((node) => parseFloat(getComputedStyle(node).lineHeight) < font(node) * 1.5 - 0.1).map((node) => node.textContent),
        smallControls: controls.filter((node) => node.getBoundingClientRect().height < 52).map((node) => node.textContent),
        smallNumbers: [...root.querySelectorAll('.answer-number, .browser-stat strong, .share-card-stat strong')].filter((node) => font(node) < 48).map((node) => node.textContent),
        headerCompact: getComputedStyle(document.querySelector('.topbar')).position === 'static',
        overflow: document.documentElement.scrollWidth > window.innerWidth || root.scrollWidth > root.clientWidth + 1,
        questions: [...root.querySelectorAll('.answer-question')].map((node) => node.textContent),
        scales: [...root.querySelectorAll('.answer-card:not(.action-brief-card) .human-scale')].map((node) => node.textContent),
        chartOrder: answers?.previousElementSibling?.classList.contains('browser-report-head') && answers.nextElementSibling === charts,
        legends: root.querySelectorAll('.browser-chart-grid md-assist-chip, .chart-legend').length,
        bars,
        zero: plot ? plot.getBoundingClientRect().bottom - parseFloat(getComputedStyle(plot).borderBottomWidth) : null,
        normal: root.querySelector('.normal-use-line')?.textContent,
        labels: [...root.querySelectorAll('.reading-callout strong')].map((node) => node.textContent),
        leaders: [...root.querySelectorAll('.period-leader')].map((node) => ({ index: node.parentElement.dataset.index, height: node.getBoundingClientRect().height })),
        annotations: [...root.querySelectorAll('.period-callout-row')].map((node) => node.dataset.index),
        yearTicks: [...root.querySelectorAll('.period-years span:not(.period-zero)')].map((node) => node.textContent),
        history: root.querySelector('.chart-history')?.textContent,
        seasons: root.querySelectorAll('.season-row').length,
        seasonOrder: [...root.querySelectorAll('.season-name')].map((node) => node.textContent),
        seasonBars: [...root.querySelectorAll('.season-fill')].map((node) => ({
          name: node.closest('.season-row').querySelector('.season-name').textContent,
          width: node.getBoundingClientRect().width,
          fullWidth: node.parentElement.clientWidth,
          startsAtZero: Math.abs(node.getBoundingClientRect().left - node.parentElement.getBoundingClientRect().left - node.parentElement.clientLeft) <= 1
        }))
      };
    });
    assert.deepEqual(display.smallText, [], 'Report body and rendered chart type floors');
    assert.deepEqual(display.tightText, [], 'Report line height needs to be at least 1.5');
    assert.deepEqual(display.smallControls, [], 'Report controls need 52px touch targets');
    assert.deepEqual(display.smallNumbers, [], 'Numeric findings need at least 48px');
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
    assert.deepEqual(display.leaders.map(({ index }) => index).sort(), display.annotations.sort(), 'Every annotation needs its own bar connection');
    assert.ok(display.leaders.every(({ height }) => height > 0), 'Annotations need visible connections to their bars');
    const tallest = Math.max(...display.bars.map((bar) => bar.height));
    display.bars.forEach((bar, index) => {
      const proportionalHeight = peak ? tallest * values[index] / peak : 0;
      assert.ok(Math.abs(bar.bottom - display.zero) <= 1, 'Every period bar starts at zero');
      assert.ok(Math.abs(bar.height - proportionalHeight) <= 1, 'Bar heights must represent the actual daily use');
    });
    assert.ok(display.yearTicks.length >= 1 && display.yearTicks.every((year) => /^\d{4}$/.test(year)));
    assert.equal(display.seasons, 4, 'Label season bars directly');
    assert.match(display.seasonOrder[0], /^Winter$/);
    assert.match(display.seasonOrder[1], /^Summer/);
    assert.ok(display.seasonBars.every(({ startsAtZero }) => startsAtZero), 'Every seasonal bar starts at zero');
    const means = Object.fromEntries(['Winter', 'Spring', 'Summer', 'Fall'].map((season) => {
      const readings = rows.filter((row) => row.season === season);
      return [season, readings.length ? Math.round(readings.reduce((sum, row) => sum + row.gpd, 0) / readings.length) : 0];
    }));
    const seasonalMax = Math.max(1, ...Object.values(means));
    assert.ok(display.seasonBars.every(({ name, width, fullWidth }) => Math.abs(width - fullWidth * means[name.split(' ')[0]] / seasonalMax) <= 1),
      'All seasonal bar lengths need to use the same actual daily-use scale');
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

async function checkInfographics(report, analysis) {
  const pictograms = await report.locator('.daily-pictogram').evaluateAll((nodes) => nodes.map((node) => ({
    unit: node.dataset.unit,
    count: Number(node.dataset.count),
    group: Number(node.dataset.group),
    text: node.innerText,
    fills: [...node.querySelectorAll('.pictogram-icon')].map((icon) => Number(icon.dataset.fill))
  })));
  if (analysis.validRows <= 3) {
    assert.deepEqual(pictograms, [], 'Short snapshots must not show estimate pictograms');
    await expect(report.getByTestId('peer-band')).toHaveCount(0);
    return;
  }
  const values = [analysis.baselineGpd, analysis.peakPeriod.gpd];
  const expected = dailyPictograms(values);
  assert.equal(pictograms.length, 2);
  pictograms.forEach(({ text, fills, group, count, unit }, index) => {
    assert.deepEqual({ fills, group, count, unit }, expected[index], 'Pictogram must match the derived daily volume');
    assert.ok(fills.length <= PICTOGRAM_CAP && fills.every((fill) => fill >= 0 && fill <= 1));
    assert.ok(Math.abs(fills.reduce((sum, fill) => sum + fill, 0) * group - count) < 1e-6);
    assert.ok(text.includes(humanScale(values[index])));
    if (group > 1) assert.match(text, /Each picture represents/);
  });
  // Compute the three reference averages independently from matching readings.
  const matched = analysis.rows.filter(({ avg, top }) => Number.isFinite(avg) && Number.isFinite(top)
    && avg > 0 && top >= 0 && top <= avg);
  const peer = report.getByTestId('peer-band');
  if (!matched.length) {
    await expect(peer).toHaveCount(0);
  } else {
    const mean = (key) => Math.round(matched.reduce((sum, row) => sum + row[key], 0) / matched.length);
    await expect(peer.locator('.peer-you .peer-name')).toHaveText('You');
    for (const [kind, key] of [['you', 'gpd'], ['average', 'avg'], ['efficient', 'top']]) {
      const row = peer.locator(`.peer-${kind}`);
      const value = mean(key);
      await expect(row.locator('.peer-value')).toHaveText(value.toLocaleString('en-US'));
      await expect(row.locator('.peer-scale')).toHaveText(humanScale(value));
    }
  }
  const winterSummer = analysis.seasonAverages.Summer - analysis.seasonAverages.Winter;
  if (analysis.rows.some((row) => row.season === 'Winter') && analysis.rows.some((row) => row.season === 'Summer') && winterSummer !== 0) {
    const pair = report.locator('.season-pair-summary');
    await expect(pair).toContainText(`${Math.abs(winterSummer).toLocaleString('en-US')} ${Math.abs(winterSummer) === 1 ? 'gallon' : 'gallons'} per day`);
    await expect(pair).toContainText(humanScale(winterSummer, true));
  }
  for (const item of analysis.savingsOpportunities) {
    const scenario = report.locator(`.savings-opportunity[data-kind="${item.kind}"]`);
    await expect(scenario).toContainText(weeklyBathtubs(item));
    await expect(scenario).toContainText(`about ${item.gallons} less`);
    if (item.kind === 'warmer-season') await expect(scenario).toContainText(savingsEquivalent(item));
  }
  if (analysis.savingsOpportunities.some((item) => item.kind === 'warmer-season')) {
    await expect(report.locator('.savings-lab-card')).toContainText('about 9 gallons a minute');
  }
}

const firstChecks = {
  'cat-lady-1br': 'next-bill', 'couple-in-apartment': 'next-bill',
  'small-cabin': 'watering-timer', 'average-family': 'watering-timer',
  'giant-family-6kids': 'watering-timer', 'four-pool-estate': 'watering-timer',
  'slow-leak': 'toilet-dye', 'fixed-leak-drop': 'keep-reduction',
  'messy-export': 'watering-timer', 'dense-monthly': 'watering-timer',
  'family-with-pool': 'watering-timer', 'family-of-4': 'watering-timer',
  'single-person-big-garden': 'watering-timer', 'multigenerational-steady': 'everyday-uses',
  'rental-tenant-change': 'keep-reduction', 'drought-restriction-drop': 'keep-reduction',
  'new-irrigation-step-up': 'watering-timer', 'vacation-home-summers-only': 'watering-timer',
  'adu-added-step-up': 'toilet-dye'
};

async function checkRecommendations(report, name, analysis) {
  if (name === 'new-account') {
    await expect(report.locator('.check-item, .savings-lab-card, [data-testid="baseline-drift"], [data-testid="outdoor-share"], [data-testid="peer-trend"]')).toHaveCount(0);
    return;
  }
  const items = report.locator('.check-item');
  const ids = await items.evaluateAll((nodes) => nodes.map((node) => node.dataset.check));
  assert.equal(ids[0], firstChecks[name], 'The first check must fit the observed household pattern');
  assert.deepEqual(ids, analysis.recommendations.map(({ id }) => id));
  await expect(report.getByTestId('answer-first-check').locator('h3')).toHaveText(await items.first().locator('.check-title').innerText());
  if (ids[0] === 'watering-timer') assert.equal(ids[1], 'watering-zones', 'Check free controller settings before inspecting the watering zones');
  if (ids[0] === 'toilet-dye') assert.equal(ids[1], 'meter-stillness', 'Check fixtures and the meter before changing routines');
  if (ids[0] === 'keep-reduction') assert.equal(ids.at(-1), 'next-bill', 'Follow a reduction with a comparable-bill watch');
  for (const item of await items.all()) {
    await expect(item.locator('.check-effort')).toContainText(/minutes|week/i);
    await expect(item.locator('.check-instructions')).toBeVisible();
    await expect(item.locator('.check-done')).toContainText('Done when');
    await expect(item.locator('.check-help summary')).toContainText(/ask|contact/i);
    const link = item.locator('.check-resource');
    assert.ok([
      'https://www.ebmud.com/customers/billing-questions/leaks-and-high-bills',
      'https://www.ebmud.com/water/conservation-and-rebates/watersmart-gardener',
      'https://www.ebmud.com/water/conservation-and-rebates'
    ].includes(await link.getAttribute('href')), 'Use a documented official resource for every check');
    await expect(link).toBeVisible();
    assert.ok((await link.boundingBox()).height >= 52, 'Official next-step links need full touch targets');
  }
  if (analysis.savingsOpportunities.length) {
    assert.equal(analysis.totalOpportunityGallons, analysis.savingsOpportunities[0].volumeGallons);
    await expect(report.locator('.savings-lab-card')).toContainText('What-if savings estimates');
    await expect(report.locator('.savings-lab-card')).toContainText('Each example stands on its own.');
  }
}

async function checkDepth(report, rows, analysis) {
  if (rows.length <= 3) return;
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const cooler = (row) => ['Winter', 'Spring'].includes(row.season);
  const cool = rows.filter(cooler);
  const warm = rows.filter((row) => !cooler(row));
  if (cool.length && warm.length) {
    const coolRate = mean(cool.map((row) => row.gpd));
    await expect(report.getByTestId('season-decomposition')).toContainText(`about ${Math.round(coolRate).toLocaleString('en-US')} gallons per day`);
    const volume = (bills) => bills.reduce((sum, row) => sum + row.gpd * row.days, 0);
    const extra = volume(warm) - coolRate * warm.reduce((sum, row) => sum + row.days, 0);
    if (analysis.irrigationLikely && extra > 0) {
      const share = extra / volume(rows) * 100;
      assert.ok(Math.abs(analysis.depth.seasonal.outdoorSharePercent - share) < 1e-8);
      const approx = share < 5 ? 'under 5%' : share >= 95 ? 'almost all' : `roughly ${Math.round(share / 5) * 5}%`;
      await expect(report.getByTestId('outdoor-share')).toContainText(approx);
      await expect(report.getByTestId('outdoor-share')).toContainText('give or take');
      await expect(report.getByTestId('outdoor-share')).toContainText('If all the warmer-month extra came from outside');
    } else {
      await expect(report.getByTestId('outdoor-share')).toHaveCount(0);
    }
  }

  // Calculate the common-season means directly from the uploaded rows, rather
  // than deriving the expected values from the report.
  const third = Math.floor(rows.length / 3);
  const earlier = rows.slice(0, third);
  const later = rows.slice(-third);
  function compare(seasons, measure) {
    const pairs = seasons.map((season) => [
      earlier.filter((row) => row.season === season).map(measure).filter(Number.isFinite),
      later.filter((row) => row.season === season).map(measure).filter(Number.isFinite)
    ]).filter(([old, recent]) => old.length && recent.length);
    if ([0, 1].some((side) => pairs.reduce((total, pair) => total + pair[side].length, 0) < 2)) return null;
    return [0, 1].map((side) => mean(pairs.map((pair) => mean(pair[side]))));
  }
  const drift = compare(['Winter', 'Spring'], (row) => row.gpd);
  if (drift) {
    const [old, recent] = drift.map(Math.round);
    const actual = analysis.depth.baselineDrift;
    assert.deepEqual([actual.earlierGpd, actual.laterGpd, actual.changeGpd], [old, recent, recent - old]);
    for (const value of [old, recent]) {
      await expect(report.getByTestId('baseline-drift')).toContainText(value.toLocaleString('en-US'));
      await expect(report.getByTestId('baseline-drift')).toContainText(humanScale(value));
    }
  } else await expect(report.getByTestId('baseline-drift')).toHaveCount(0);

  const peer = compare(['Winter', 'Spring', 'Summer', 'Fall'], (row) => row.avg > 0 ? row.gpd / row.avg : null);
  if (peer) {
    const [old, recent] = peer.map((value) => Math.round(value * 100));
    assert.deepEqual([analysis.depth.peerTrend.earlierPercent, analysis.depth.peerTrend.laterPercent], [old, recent]);
    await expect(report.getByTestId('peer-trend')).toContainText(`${old.toLocaleString('en-US')}%`);
    await expect(report.getByTestId('peer-trend')).toContainText(`${recent.toLocaleString('en-US')}%`);
  } else await expect(report.getByTestId('peer-trend')).toHaveCount(0);

  const peak = rows.reduce((best, row) => row.gpd > best.gpd ? row : best);
  const otherBills = rows.filter((row) => row !== peak && cooler(row) === cooler(peak));
  if (otherBills.length >= 2) {
    const otherAverage = mean(otherBills.map((row) => row.gpd));
    const above = otherAverage > 0 ? Math.round((peak.gpd - otherAverage) / otherAverage * 100) : null;
    assert.equal(analysis.depth.peakAnatomy.aboveOtherPercent, above);
    if (above >= 5) await expect(report.getByTestId('peak-anatomy')).toContainText(`about ${above.toLocaleString('en-US')}% above`);
  }
  for (const scenario of analysis.savingsOpportunities) {
    if (scenario.kind === 'warmer-season') {
      assert.equal(scenario.volumeGallons, Math.round(analysis.seasonalLift * 0.25 * 150));
      assert.equal(scenario.periodDays, 150);
    }
    if (scenario.kind === 'daily-increase') {
      const increase = analysis.depth.baselineDrift?.changeGpd;
      assert.equal(scenario.volumeGallons, Math.round((increase >= 10 ? increase : analysis.baselineChange) * 0.25 * 30));
    }
  }
}

async function checkMissingBenchmarks(page, url) {
  const csv = await readFile(new URL('./fixtures/personas/family-of-4.csv', import.meta.url), 'utf8');
  const rows = parseCsv(csv);
  for (const omit of [['Average Households GPD', 'Top 20% GPD'], ['Top 20% GPD']]) {
    const indexes = rows[0].map((header, index) => omit.includes(header) ? -1 : index).filter((index) => index >= 0);
    const stripped = rows.map((row) => indexes.map((index) => row[index]).join(',')).join('\n');
    await page.goto(url);
    await page.locator('#csvInput').setInputFiles({ name: 'synthetic-without-benchmarks.csv', mimeType: 'text/csv', buffer: Buffer.from(stripped) });
    const report = page.getByTestId('browser-report');
    await expect(report.getByTestId('answer-normal')).toBeVisible();
    await expect(report.getByTestId('peer-band')).toHaveCount(0);
    if (omit.length === 2) {
      await expect(report.getByTestId('answer-normal')).toContainText('too little information for a comparison');
      await expect(report.getByTestId('peer-trend')).toHaveCount(0);
    } else {
      await expect(report.getByTestId('answer-normal')).toContainText('For bills with a household average');
      await expect(report.getByTestId('peer-trend')).toBeVisible();
    }
  }
  const averageIndex = rows[0].indexOf('Average Households GPD');
  const zeroAverage = rows.map((row, index) => row.map((value, column) =>
    index > 0 && column === averageIndex ? '0' : value).join(',')).join('\n');
  await page.goto(url);
  await page.locator('#csvInput').setInputFiles({ name: 'synthetic-zero-benchmark.csv', mimeType: 'text/csv', buffer: Buffer.from(zeroAverage) });
  const report = page.getByTestId('browser-report');
  await expect(report.getByTestId('answer-normal')).toContainText('too little usable information');
  await expect(report.getByTestId('peer-band')).toHaveCount(0);
  await expect(report.getByTestId('peer-trend')).toHaveCount(0);
  assert.doesNotMatch(await report.evaluate((node) => node.textContent), /NaN|Infinity|above the file benchmark/i);
  console.log('browser-upload-personas: file-only peer band omitted with neither or just one benchmark column, or an unusable zero benchmark');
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
  const parsed = parseEbmudCsv(csv);
  const analysis = analyzeWaterUse(parsed.rows, parsed.invalidRows, parsed.warnings);
  await checkDisplay(page, report, parsed.rows);
  await checkInfographics(report, analysis);
  // Exercise the progressive disclosures so the original meaning and safety
  // assertions cover both the primary reading path and the revealed details.
  for (const summary of await report.locator('.report-details > summary').all()) await summary.click();
  const reportText = await report.innerText();
  await checkRecommendations(report, name, analysis);
  await checkDepth(report, parsed.rows, analysis);
  assert.doesNotMatch(reportText, /—/);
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
  const short = parsed.rows.length <= 3;
  const peak = short
    ? await report.getByTestId('kpi-peak').locator('.stat-period').innerText()
    : (await report.getByTestId('answer-peak').locator('h3').innerText()).replace(' was your highest-use bill.', '');
  const peakGpd = short
    ? gpdFrom(await report.getByTestId('kpi-peak').locator('strong').innerText())
    : Number((await report.getByTestId('kpi-peak').innerText()).replaceAll(',', ''));
  assert.equal(peakGpd, Math.max(...sourceGpd), peak);
  const peakRow = parsed.rows.reduce((best, row) => row.gpd > best.gpd ? row : best);
  assert.equal(peak, new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(peakRow.date));
  const headline = await report.getByTestId('browser-summary').getByRole('heading').innerText();
  if (roundTwo) return checkRoundTwoReport(report, name, billingRows, peak, headline, reportText);
  console.log(`${name}: ${periods - skipped}/${periods} periods, peak ${peak}, ${headline}`);

  switch (name) {
    case 'cat-lady-1br': {
      const firstCheck = await report.locator('.action-brief-card h3').innerText();
      assert.doesNotMatch(`${headline} ${firstCheck}`, /(?:outdoor watering|irrigation).*(?:first|likely)|start outside/i);
      assert.match(reportText, /Steady use can be normal\./i);
      assert.doesNotMatch(await report.locator('.next-check-list').innerText(), /irrigation|sprinkler|watering timer|outdoor watering/i);
      break;
    }
    case 'small-cabin': {
      assert.equal(Math.min(...sourceGpd), 0);
      const reportedGpd = [...reportText.matchAll(/\b([\d,]+)\s+(?:GPD|(?:more )?gallons per day)\b/g)].map((match) => Number(match[1].replaceAll(',', '')));
      assert.ok(reportedGpd.every((gpd) => gpd <= peakGpd), `Reported GPD exceeds the ${peakGpd} GPD cabin peak`);
      break;
    }
    case 'average-family':
      assert.match(headline, /outdoor|irrigation/i);
      assert.match(peak, /^(June|July|August|September)\b/);
      break;
    case 'giant-family-6kids':
    case 'four-pool-estate':
      assert.match(peak, /^(June|July|August|September)\b/);
      assert.ok(name === 'giant-family-6kids' ? peakGpd >= 450 && peakGpd <= 650 : peakGpd > 1000, peak);
      if (name === 'four-pool-estate') {
        assert.doesNotMatch(await report.getByTestId('period-chart').innerText(), /stepped up here/i);
        await expect(report.locator('[data-check="large-warm-uses"]')).toContainText('If relevant, compare the high bills with pool');
      }
      assert.match(reportText, /above the file benchmark/i);
      break;
    case 'slow-leak': {
      const checks = await report.locator('.next-check-list').innerText();
      assert.match(headline, /(?:daily use|baseline).*(?:rising|higher|increas)/i);
      assert.match(checks, /(?:dye test|meter.stillness)/i);
      await expect(report.locator('[data-check="toilet-dye"]')).toContainText('Wait 15 minutes without flushing');
      await expect(report.locator('[data-check="meter-stillness"]')).toContainText('Done when the meter stays still while nothing is running.');
      assert.match(await report.getByTestId('period-chart').innerText(), /Use stepped up here and stayed up/);
      break;
    }
    case 'fixed-leak-drop':
      assert.match(headline, /lower|drop|declin|decreas/i);
      assert.doesNotMatch(reportText, /normal daily use is rising|daily use is higher on later bills/i);
      assert.match(await report.getByTestId('period-chart').innerText(), /Use stepped down here and stayed down/);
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
    await checkMissingBenchmarks(page, server.url);
    assert.deepEqual([...consoleErrors, ...pageErrors], []);
    if (failures.length) throw new AggregateError(failures, 'Synthetic household upload checks failed');
  });
  console.log(`browser-upload-personas: OK ${personas.length} synthetic household uploads`);
} finally {
  server.stop();
}
