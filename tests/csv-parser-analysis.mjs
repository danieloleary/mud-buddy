import fs from 'node:fs/promises';
import { deepEqual, equal } from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEbmudCsv } from '../src/ebmud-csv.js';
import { analyzeWaterUse } from '../src/water-analysis.js';
import { dailyPictograms, humanScale, peerBand, periodPatternAnnotations, savingsEquivalent, weeklyBathtubs, winterSummerDifference } from '../src/report-comparisons.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const sample = await fs.readFile(path.join(root, 'examples', 'sample-ebmud-usage.csv'), 'utf8');
const parsed = parseEbmudCsv(sample);
const analysis = analyzeWaterUse(parsed.rows, parsed.invalidRows, parsed.warnings);
assert(parsed.rows.length > 20, 'sample should parse many valid rows');
assert(parsed.invalidRows.length === 1, 'sample should exclude one invalid row');
assert(analysis.totalCcf > 0 && analysis.totalGallons === Math.round(analysis.totalCcf * 748), 'summary totals should be internally consistent');
assert(analysis.baselineGpd > 0 && analysis.avgGpd > 0, 'analysis should include GPD metrics');

const bom = '\uFEFF' + sample;
assert(parseEbmudCsv(bom).rows.length === parsed.rows.length, 'BOM CSV should parse');

const quoted = `Account Number,Reading Date,Days in Read Period,Meter Reading,CCF,Customer GPD,Average Households GPD,Top 20% GPD,WaterScore,Meter Class,Meter
"PUBLIC-SAMPLE","2026-01-01","30","","6.5","162","150","90","average","SFR","MTR,QUOTED"
"PUBLIC-SAMPLE","2026-02-01","30","","7.0","175","152","91","average","SFR","MTR,QUOTED"
"PUBLIC-SAMPLE","2026-03-01","30","","N/A","N/A","152","91","average","SFR","MTR,QUOTED"
`;
const quotedParsed = parseEbmudCsv(quoted);
assert(quotedParsed.rows.length === 2, 'quoted CSV should parse valid rows');
assert(quotedParsed.invalidRows.length === 1, 'quoted CSV should track invalid N/A row');

const malformedNumbers = `Account Number,Reading Date,Days in Read Period,Meter Reading,CCF,Customer GPD,Average Households GPD,Top 20% GPD,WaterScore,Meter Class,Meter
PUBLIC-SAMPLE,2026-01-01,30,,0,0,150,90,average,SFR,MTR
PUBLIC-SAMPLE,2026-02-01,30,,6,150,150,90,average,SFR,MTR
PUBLIC-SAMPLE,2026-03-01,0,,6,150,150,90,average,SFR,MTR
PUBLIC-SAMPLE,2026-04-01,-30,,6,150,150,90,average,SFR,MTR
PUBLIC-SAMPLE,2026-05-01,30,,-6,150,150,90,average,SFR,MTR
PUBLIC-SAMPLE,2026-06-01,30,,6,-150,150,90,average,SFR,MTR
PUBLIC-SAMPLE,2026-07-01,30,,0x10,150,150,90,average,SFR,MTR
PUBLIC-SAMPLE,2026-08-01,30,,6,1e3,150,90,average,SFR,MTR
`;
const malformedParsed = parseEbmudCsv(malformedNumbers);
assert(malformedParsed.rows.length === 2, 'zero-use and positive rows should remain valid');
assert(malformedParsed.invalidRows.length === 6, 'malformed, negative, and zero-day rows should be invalid');

let allZeroError = '';
try {
  parseEbmudCsv(`Reading Date,Days in Read Period,CCF,Customer GPD
2026-01-01,30,0,0
2026-02-01,30,0,0
`);
} catch (error) {
  allZeroError = error.message;
}
assert(allZeroError.includes('choose a file that shows some water used'), 'all-zero exports should produce a clear error');

let maxRowsError = '';
try {
  parseEbmudCsv(`Reading Date,Days in Read Period,CCF,Customer GPD
2026-01-01,30,6,150
2026-02-01,30,6,150
`, { maxRows: 2 });
} catch (error) {
  maxRowsError = error.message;
}
assert(maxRowsError.includes('up to 5,000 billing entries'), 'parser should enforce maxRows during parsing');

const quotedNewline = `Account Number,Reading Date,Days in Read Period,Meter Reading,CCF,Customer GPD,Average Households GPD,Top 20% GPD,WaterScore,Meter Class,Meter
"PUBLIC-SAMPLE","2026-01-01","30","","6.5","162","150","90","average","SFR","MTR
LINE"
"PUBLIC-SAMPLE","2026-02-01","30","","7.0","175","152","91","average","SFR","MTR"
`;
assert(parseEbmudCsv(quotedNewline).rows.length === 2, 'quoted newline CSV field should parse');

const impossibleDate = `Account Number,Reading Date,Days in Read Period,Meter Reading,CCF,Customer GPD,Average Households GPD,Top 20% GPD,WaterScore,Meter Class,Meter
"PUBLIC-SAMPLE","2026-02-31","30","","6.5","162","150","90","average","SFR","MTR"
"PUBLIC-SAMPLE","2026-02-28","30","","6.5","162","150","90","average","SFR","MTR"
`;
const impossibleParsed = parseEbmudCsv(impossibleDate);
assert(impossibleParsed.rows.length === 1, 'impossible calendar date should be excluded');
assert(impossibleParsed.invalidRows.length === 1, 'impossible calendar date should be tracked as invalid');

let missingError = '';
try {
  parseEbmudCsv('Reading Date,CCF\n2026-01-01,6\n');
} catch (error) {
  missingError = error.message;
}
assert(missingError.includes('has the dates and water use numbers it needs'), 'missing columns should produce a clear error');

// Derived display comparisons use the existing metrics, never change them.
equal(humanScale(162), 'about 4 bathtubs a day');
equal(humanScale(60, true), 'about 1.5 extra bathtubs a day');
equal(humanScale(-2, true), 'about 1 fewer toilet flush a day');
equal(humanScale(0, true), 'no extra bathtubs a day');
equal(humanScale(0.01), 'less than 0.1 toilet flushes a day');

const [normal, peak] = dailyPictograms([421, 2082]);
deepEqual([normal.unit, normal.count, normal.group, normal.fills.length], ['bathtub', 11, 10, 7]);
deepEqual([peak.unit, peak.count, peak.group, peak.fills.length], ['bathtub', 52, 10, 7]);
assert(Math.abs(normal.fills[1] - 0.1) < 1e-6 && Math.abs(peak.fills[5] - 0.2) < 1e-6, 'Grouped pictograms must retain partial fills');
const [small, large] = dailyPictograms([8, 48]);
deepEqual([small.unit, small.count, small.group, small.fills], ['toilet flush', 5, 1, [1, 1, 1, 1, 1, 0]]);
deepEqual([large.unit, large.count, large.group, large.fills], ['bathtub', 1, 1, [1, 0]]);
equal(dailyPictograms([0, 0])[0].fills[0], 0);

const pairedRows = [
  { gpd: 120, avg: 160, top: 80 },
  { gpd: 160, avg: 200, top: 120 },
  { gpd: 500, avg: null, top: 100 },
  { gpd: 300, avg: 200, top: null },
  { gpd: 400, avg: 100, top: 200 }
];
deepEqual(peerBand(pairedRows), { bills: 2, you: 140, average: 180, efficient: 100 });
equal(peerBand(pairedRows.slice(2)), null);
equal(winterSummerDifference({ rows: [{ season: 'Winter' }, { season: 'Summer' }], seasonAverages: { Winter: 146, Summer: 239 } }), 93);
equal(winterSummerDifference({ rows: [{ season: 'Winter' }], seasonAverages: { Winter: 146, Summer: 0 } }), null);
const stepped = [140, 145, 150, 220, 225, 210].map((gpd) => ({ gpd }));
deepEqual(periodPatternAnnotations(stepped, { baselineRising: true, baselineChange: 73, seasonalLift: 0 }),
  [{ index: 3, label: 'Use stepped up here and stayed up in the bills shown.' }]);
deepEqual(periodPatternAnnotations(stepped.toReversed(), { baselineRising: false, baselineChange: -73, seasonalLift: 0 }),
  [{ index: 3, label: 'Use stepped down here and stayed down in the bills shown.' }]);
deepEqual(periodPatternAnnotations(stepped, { baselineRising: false, baselineChange: 73, seasonalLift: 0 }), []);
deepEqual(periodPatternAnnotations([140, 145, 150, 220, 225, 149].map((gpd) => ({ gpd })),
  { baselineRising: true, baselineChange: 73, seasonalLift: 0 }), []);
deepEqual(periodPatternAnnotations([{ season: 'Winter', gpd: 100 }, { season: 'Summer', gpd: 190 }, { season: 'Fall', gpd: 140 }],
  { baselineRising: false, baselineChange: 0, seasonalLift: 50 }), [{ index: 1, label: 'Warmer-season high' }]);
equal(savingsEquivalent({ kind: 'warmer-season', volumeGallons: 2250, periodDays: 150 }), 'about 1.5 minutes of garden-hose use a day');
equal(savingsEquivalent({ kind: 'daily-increase', volumeGallons: 7300, periodDays: 365 }), 'about 13 toilet flushes a day');
equal(savingsEquivalent({ kind: 'peak-excess', volumeGallons: 5220, periodDays: 60 }), 'about 15 bathtubs a week');
equal(savingsEquivalent({ kind: 'steady' }), null);
equal(weeklyBathtubs({ volumeGallons: 2250, periodDays: 150 }), 'about 2.5 bathtubs a week');
equal(weeklyBathtubs({ volumeGallons: 135, periodDays: 30 }), 'about 0.8 bathtubs a week');
equal(weeklyBathtubs({ volumeGallons: 0, periodDays: 30 }), null);

// Fabricated bills with four seasons in each of three years. The last bill
// has a different duration, so the volume share cannot be the average GPD gap.
const depthDates = ['2024-02-01', '2024-05-01', '2024-07-01', '2024-10-01',
  '2025-02-01', '2025-05-01', '2025-07-01', '2025-10-01',
  '2026-02-01', '2026-05-01', '2026-07-01', '2026-10-01'];
const depthRates = [100, 120, 180, 220, 100, 120, 200, 240, 140, 160, 230, 270];
function analysisForDates(dates, rates, benchmark = () => 200, billDays = () => 60) {
  const csv = ['Reading Date,Days in Read Period,CCF,Customer GPD,Average Households GPD,Top 20% GPD',
    ...dates.map((date, index) => {
      const days = billDays(index);
      return [date, days, (rates[index] * days / 748).toFixed(2), rates[index], benchmark(index), 90].join(',');
    })].join('\n');
  // The fixture uses normal decimal numeric fields, as an export would.
  const parsed = parseEbmudCsv(csv);
  equal(parsed.rows.length, dates.length);
  return analyzeWaterUse(parsed.rows, parsed.invalidRows, parsed.warnings);
}
const depthReport = analysisForDates(depthDates, depthRates, () => 200, (index) => index === 11 ? 30 : 60);
equal(depthReport.baselineGpd, 130);
equal(depthReport.seasonalLift, 100);
equal(depthReport.baselineChange, 45);
deepEqual({
  ...depthReport.depth.seasonal,
  outdoorSharePercent: Math.round(depthReport.depth.seasonal.outdoorSharePercent * 100) / 100
}, { coolerGpd: 123, warmerGpd: 223, coolerBills: 6, warmerBills: 6, outdoorSharePercent: 27.08 });
deepEqual(depthReport.depth.baselineDrift, {
  seasons: ['Winter', 'Spring'], earlierBills: 2, laterBills: 2,
  earlierGpd: 110, laterGpd: 150, changeGpd: 40, changePercent: 36
});
deepEqual(depthReport.depth.peakAnatomy, { season: 'Fall', warmer: true, otherBills: 5, otherGpd: 214, aboveOtherPercent: 26 });
deepEqual(depthReport.depth.peerTrend, {
  seasons: ['Winter', 'Spring', 'Summer', 'Fall'], earlierBills: 4, laterBills: 4,
  earlierPercent: 78, laterPercent: 100, changePoints: 22
});
equal(depthReport.recommendationPattern, 'seasonal');
deepEqual(depthReport.recommendations.map((check) => check.id), ['watering-timer', 'watering-zones', 'toilet-dye']);
deepEqual(depthReport.savingsOpportunities.map(({ kind, volumeGallons, periodDays }) => ({ kind, volumeGallons, periodDays })), [
  { kind: 'warmer-season', volumeGallons: 3750, periodDays: 150 },
  { kind: 'daily-increase', volumeGallons: 300, periodDays: 30 }
]);
equal(depthReport.totalOpportunityGallons, 3750, 'The overlapping scenarios must not be added together');

const seasonMix = analysisForDates([
  '2024-01-01', '2024-02-01', '2024-04-01', '2024-07-01',
  '2025-01-01', '2025-04-01', '2025-07-01', '2025-10-01',
  '2026-01-01', '2026-04-01', '2026-05-01', '2026-07-01'
], [100, 100, 300, 500, 100, 300, 500, 500, 100, 300, 300, 500]);
equal(seasonMix.baselineChange, 50);
equal(seasonMix.depth.baselineDrift.changeGpd, 0, 'Matching seasons must remove changes in the cooler-season bill mix');
equal(seasonMix.baselineRising, false);
equal(seasonMix.depth.peerTrend.changePoints, 0, 'The peer trend must use matching seasons too');
assert(!seasonMix.insights.some(({ title }) => title === 'Recent warmer-season use is higher.'),
  'A different mix of seasons does not establish a warmer-season increase');

const warmOnly = analysisForDates(['2024-07-01', '2024-10-01', '2025-07-01', '2025-10-01'], [120, 180, 200, 240], () => 0);
equal(warmOnly.seasonalLift, 0);
equal(warmOnly.depth.seasonal, null);
equal(warmOnly.depth.baselineDrift, null);
equal(warmOnly.depth.peerTrend, null);
equal(warmOnly.irrigationLikely, false);
assert(warmOnly.savingsOpportunities.every(({ kind }) => kind !== 'warmer-season'), 'A file with no cooler bills cannot support a seasonal estimate');
const missingLaterPeer = analysisForDates(depthDates, depthRates, (index) => index >= 8 ? '' : 200);
equal(missingLaterPeer.depth.peerTrend, null);
const sparsePeer = analysisForDates(depthDates, depthRates, (index) => [0, 8].includes(index) ? 200 : 0);
equal(sparsePeer.depth.peerTrend, null, 'One matched benchmark bill per window is insufficient');
for (const count of [1, 2, 3]) {
  const snapshot = analysisForDates(depthDates.slice(0, count), depthRates.slice(0, count));
  equal(snapshot.depth, null);
  equal(snapshot.recommendationPattern, 'snapshot');
  deepEqual(snapshot.recommendations, []);
  deepEqual(snapshot.savingsOpportunities, []);
  assert(snapshot.shareCard.shareText.includes('short snapshot'), 'Short history cannot produce a trend claim in the share text');
}
console.log('water-analysis: OK seasonal volume share, matched cooler and household-reference comparisons, peak context, pattern/effort ordering, overlapping scenarios and short/missing-history guards');

console.log('report-comparisons: OK volume rounding, grouped pictogram fills, paired benchmarks, season difference, sustained annotations, and savings equivalents');

console.log('csv-parser-analysis: OK browser parser handles sample, BOM, quoted values/newlines, N/A, malformed values, row caps, strict dates, and missing columns');
