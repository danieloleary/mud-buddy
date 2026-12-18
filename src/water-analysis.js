import { GAL_PER_CCF } from './ebmud-csv.js';
import { buildRecommendationPlan } from './water-recommendations.js';

const WATERING_SEASON_DAYS = 150;
const EXAMPLE_MONTH_DAYS = 30;
const COOLER_SEASONS = ['Winter', 'Spring'];
const WARMER_SEASONS = ['Summer', 'Fall'];
const SEASONS = [...COOLER_SEASONS, ...WARMER_SEASONS];

function avg(values) {
  const xs = values.filter((value) => Number.isFinite(value));
  return xs.length ? xs.reduce((sum, value) => sum + value, 0) / xs.length : 0;
}

function stddev(values) {
  const xs = values.filter((value) => Number.isFinite(value));
  if (xs.length < 2) return 0;
  const mean = avg(xs);
  return Math.sqrt(avg(xs.map((value) => (value - mean) ** 2)));
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function roundHalfEven(value) {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (Math.abs(diff - 0.5) < 1e-9) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(value);
}

function signedGpd(value) {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : ''}${rounded} GPD`;
}

function gallonsForDays(value, days) {
  return Math.max(0, Math.round(value * days));
}

function formatGallons(value) {
  const rounded = Math.max(0, Math.round(value));
  if (rounded >= 1000000) return `${round(rounded / 1000000, 1)} million gallons`;
  return `${rounded.toLocaleString('en-US')} ${rounded === 1 ? 'gallon' : 'gallons'}`;
}

function formatMonth(date) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(date);
}

function seasonAverage(rows, season) {
  return avg(rows.filter((row) => row.season === season).map((row) => row.gpd));
}

function isCoolerPeriod(row) {
  return COOLER_SEASONS.includes(row.season);
}

function householdRatio(row) {
  return Number.isFinite(row.avg) && row.avg > 0 && Number.isFinite(row.gpd / row.avg) ? row.gpd / row.avg : null;
}

export function estimateBaseline(rows) {
  const recentYear = Math.max(...rows.map((row) => row.year));
  let candidates = rows
    .filter((row) => row.year >= recentYear - 1 && isCoolerPeriod(row))
    .map((row) => row.gpd);
  if (candidates.length < 3) {
    candidates = rows.filter(isCoolerPeriod).map((row) => row.gpd);
  }
  return roundHalfEven(candidates.length ? avg(candidates) : avg(rows.map((row) => row.gpd)));
}

function computeWaterMetrics(rows, invalidRows) {
  const baselineGpd = estimateBaseline(rows);
  const totalCcf = round(rows.reduce((sum, row) => sum + row.ccf, 0), 2);
  const totalGallons = Math.round(totalCcf * GAL_PER_CCF);
  const avgGpd = round(avg(rows.map((row) => row.gpd)), 1);
  const gpdValues = rows.map((row) => row.gpd);
  const gpdStdDev = stddev(gpdValues);
  const gpdRange = Math.max(...gpdValues) - Math.min(...gpdValues);
  const peak = rows.reduce((best, row) => (row.gpd > best.gpd ? row : best), rows[0]);
  const coolerRows = rows.filter(isCoolerPeriod);
  const warmerRows = rows.filter((row) => !isCoolerPeriod(row));
  const winterSpring = avg(coolerRows.map((row) => row.gpd));
  const summerFall = avg(warmerRows.map((row) => row.gpd));
  const seasonalLift = coolerRows.length && warmerRows.length ? Math.max(0, Math.round(summerFall - winterSpring)) : 0;
  const seasonalLiftPct = winterSpring > 0 ? seasonalLift / winterSpring : 0;
  const peerRatios = rows.map(householdRatio).filter(Number.isFinite);
  const peerRatio = peerRatios.length ? avg(peerRatios) : null;
  const firstThird = rows.slice(0, Math.max(1, Math.floor(rows.length / 3)));
  const lastThird = rows.slice(-Math.max(1, Math.floor(rows.length / 3)));
  const firstThirdAvg = avg(firstThird.map((row) => row.gpd));
  const lastThirdAvg = avg(lastThird.map((row) => row.gpd));
  const baselineChange = lastThirdAvg - firstThirdAvg;
  const baselineChangePct = firstThirdAvg > 0 ? baselineChange / firstThirdAvg : 0;
  const peakDelta = Math.round(peak.gpd - baselineGpd);
  const peakSeasonOutdoor = !isCoolerPeriod(peak);
  const hasPartialData = rows.length < 8;
  const estimatedReadDays = Number.isFinite(peak.days) && peak.days > 0 ? peak.days : 30;
  const peakExcessGallons = gallonsForDays(Math.max(0, peakDelta), estimatedReadDays);
  const dataQualityNote = `${rows.length} billing period${rows.length === 1 ? '' : 's'} read and ${invalidRows.length} line${invalidRows.length === 1 ? '' : 's'} skipped.`;

  return {
    baselineGpd, totalCcf, totalGallons, avgGpd, gpdStdDev, gpdRange, peak,
    coolerRows, warmerRows, winterSpring, summerFall, seasonalLift, seasonalLiftPct,
    peerRatio, firstThird, lastThird, baselineChange, baselineChangePct, peakDelta,
    peakSeasonOutdoor, hasPartialData, estimatedReadDays, peakExcessGallons, dataQualityNote
  };
}

// Compare only seasons represented in both windows and give each common season
// equal weight so a change in the mix of bills cannot create the difference.
function compareMatchingSeasons(earlier, later, seasons, measure) {
  const comparisons = [];
  for (const season of seasons) {
    const before = earlier.filter((row) => row.season === season).map(measure).filter(Number.isFinite);
    const after = later.filter((row) => row.season === season).map(measure).filter(Number.isFinite);
    if (before.length && after.length) comparisons.push({ season, before, after });
  }
  const earlierBills = comparisons.reduce((sum, item) => sum + item.before.length, 0);
  const laterBills = comparisons.reduce((sum, item) => sum + item.after.length, 0);
  if (earlierBills < 2 || laterBills < 2) return null;
  return {
    seasons: comparisons.map((item) => item.season),
    earlierBills,
    laterBills,
    earlierAverage: avg(comparisons.map((item) => avg(item.before))),
    laterAverage: avg(comparisons.map((item) => avg(item.after)))
  };
}

function compareCoolerUse(firstThird, lastThird) {
  const comparison = compareMatchingSeasons(firstThird, lastThird, COOLER_SEASONS, (row) => row.gpd);
  if (!comparison) return null;
  const { earlierAverage, laterAverage, ...coverage } = comparison;
  const earlierGpd = Math.round(earlierAverage);
  const laterGpd = Math.round(laterAverage);
  const changeGpd = laterGpd - earlierGpd;
  if (!Number.isFinite(earlierGpd) || !Number.isFinite(laterGpd)) return null;
  const changePercent = earlierGpd > 0 ? Math.round(changeGpd / earlierGpd * 100) : null;
  return { ...coverage, earlierGpd, laterGpd, changeGpd, changePercent };
}

function comparePeerPosition(firstThird, lastThird) {
  const comparison = compareMatchingSeasons(firstThird, lastThird, SEASONS, householdRatio);
  if (!comparison) return null;
  const { earlierAverage, laterAverage, ...coverage } = comparison;
  const earlierPercent = Math.round(earlierAverage * 100);
  const laterPercent = Math.round(laterAverage * 100);
  if (!Number.isFinite(earlierPercent) || !Number.isFinite(laterPercent)) return null;
  return { ...coverage, earlierPercent, laterPercent, changePoints: laterPercent - earlierPercent };
}

function analyzeSeasonalUse(metrics) {
  const { coolerRows, warmerRows, winterSpring, summerFall, seasonalLift } = metrics;
  if (!coolerRows.length || !warmerRows.length) return null;
  // Estimate the share of recorded volume above a cooler-day rate on warm
  // billing days. This is a possible seasonal component, not a meter split.
  const volume = (bills) => bills.reduce((sum, row) => sum + row.gpd * row.days, 0);
  const warmVolume = volume(warmerRows);
  const allVolume = volume(coolerRows) + warmVolume;
  const warmDays = warmerRows.reduce((sum, row) => sum + row.days, 0);
  const seasonalVolume = Math.max(0, warmVolume - winterSpring * warmDays);
  const outdoorSharePercent = coolerRows.length >= 2 && warmerRows.length >= 2 && seasonalLift > 0 && Number.isFinite(allVolume) && allVolume > 0 && seasonalVolume > 0
    ? seasonalVolume / allVolume * 100 : null;
  return {
    coolerGpd: Math.round(winterSpring),
    warmerGpd: Math.round(summerFall),
    coolerBills: coolerRows.length,
    warmerBills: warmerRows.length,
    outdoorSharePercent
  };
}

function analyzePeak(metrics) {
  const { peak, peakSeasonOutdoor, warmerRows, coolerRows } = metrics;
  const others = (peakSeasonOutdoor ? warmerRows : coolerRows).filter((row) => row !== peak);
  const otherGpd = others.length >= 2 ? avg(others.map((row) => row.gpd)) : null;
  return {
    season: peak.season,
    warmer: peakSeasonOutdoor,
    otherBills: others.length,
    otherGpd: otherGpd === null ? null : Math.round(otherGpd),
    aboveOtherPercent: otherGpd > 0 ? Math.round((peak.gpd - otherGpd) / otherGpd * 100) : null
  };
}

function detectWaterPatterns(metrics, depth, rows) {
  const { baselineChange, baselineChangePct } = metrics;
  const seasonal = depth?.seasonal;
  const coolerDrift = depth?.baselineDrift;
  // Both parts of the year need repeated bills before recommending outdoor
  // checks on the strength of a warm-month difference.
  const irrigationLikely = Boolean(seasonal && seasonal.coolerBills >= 2 && seasonal.warmerBills >= 2
    && (metrics.seasonalLift >= 45 || (metrics.peakSeasonOutdoor && metrics.peakDelta >= 75 && metrics.seasonalLiftPct >= 0.18)));
  const useRising = rows.length > 3 && (baselineChange >= 30 || (baselineChange >= 10 && baselineChangePct >= 0.18));
  const coolerRising = coolerDrift && (coolerDrift.changeGpd >= 30 || (coolerDrift.changeGpd >= 10 && coolerDrift.changePercent >= 18));
  const warmerDrift = irrigationLikely && useRising
    ? compareMatchingSeasons(metrics.firstThird, metrics.lastThird, WARMER_SEASONS, (row) => row.gpd) : null;
  const warmerSeasonIncrease = Boolean(warmerDrift && warmerDrift.laterAverage - warmerDrift.earlierAverage >= 10
    && coolerDrift && Math.abs(coolerDrift.changeGpd) < Math.min(30, baselineChange)
    && Math.abs(coolerDrift.changePercent ?? 0) <= 18);
  return {
    irrigationLikely,
    warmerSeasonIncrease,
    baselineRising: Boolean(useRising && (coolerDrift ? coolerRising : !irrigationLikely)),
    baselineDropping: rows.length > 3 && (baselineChange <= -25 || (baselineChange <= -10 && baselineChangePct <= -0.15)),
    erraticPattern: rows.length >= 8 && metrics.gpdStdDev >= Math.max(55, metrics.avgGpd * 0.24) && metrics.gpdRange >= 120,
    flatlinePattern: rows.length >= 8 && metrics.gpdStdDev <= Math.max(8, metrics.avgGpd * 0.045)
  };
}

function recommendationPattern(metrics, patterns, depth, rows) {
  if (rows.length <= 3) return 'snapshot';
  if (patterns.baselineDropping) return 'reduction';
  // When both signals are present, compare their daily sizes before ranking
  // checks. A larger warm-month gap and free outdoor checks lead in that case.
  const coolerIncrease = depth.baselineDrift?.changeGpd ?? metrics.baselineChange;
  if (patterns.irrigationLikely && (!patterns.baselineRising || metrics.seasonalLift > coolerIncrease)) return 'seasonal';
  if (patterns.baselineRising) return 'rising';
  if (patterns.flatlinePattern && metrics.peerRatio > 1.15) return 'steady-high';
  if (patterns.erraticPattern || metrics.peakDelta >= 40) return 'variable';
  return 'steady';
}

function savingsScenario(kind, title, sourceGpd, fraction, periodDays, premise) {
  const volumeGallons = gallonsForDays(sourceGpd * fraction, periodDays);
  if (!Number.isFinite(volumeGallons) || !volumeGallons) return null;
  const gallons = formatGallons(volumeGallons);
  return {
    kind, title, volumeGallons, periodDays, gallons,
    detail: `${premise}, that is about ${gallons} less ${kind === 'warmer-season' ? 'over a 150-day watering season' : `over ${periodDays} days`}.`
  };
}

function buildSavingsScenarios(metrics, patterns, depth, focus) {
  if (focus === 'snapshot') return [];
  const warmer = () => savingsScenario('warmer-season', 'A quarter less of the warmer-month extra',
    metrics.seasonalLift, 0.25, WATERING_SEASON_DAYS, 'If you could avoid a quarter of the extra daily use in summer and fall');
  const dailyIncrease = () => {
    const coolerRise = depth.baselineDrift?.changeGpd;
    const useCoolerRise = coolerRise >= 10;
    return savingsScenario('daily-increase', 'A quarter less of the daily increase',
      useCoolerRise ? coolerRise : metrics.baselineChange, 0.25, EXAMPLE_MONTH_DAYS,
      `If you could avoid a quarter of the increase ${useCoolerRise ? 'on comparable cooler-season bills' : 'on later bills'}`);
  };
  const scenarios = [];
  if (focus === 'reduction') {
    scenarios.push(savingsScenario('keep-reduction', 'Keeping the lower use',
      -metrics.baselineChange, 1, EXAMPLE_MONTH_DAYS, 'If you kept the lower daily use on later bills compared with the earlier pace'));
  } else if (focus === 'rising') {
    scenarios.push(dailyIncrease());
  } else if (focus === 'variable' && metrics.peakExcessGallons > 0) {
    scenarios.push(savingsScenario('peak-excess', 'A future bill closer to normal use',
      Math.max(0, metrics.peakDelta), 1, metrics.estimatedReadDays,
      'If a future bill of the same length used your normal daily rate instead of the highest rate'));
  } else if (focus !== 'seasonal') {
    scenarios.push(savingsScenario('everyday-change', 'A tenth less on a usual day',
      metrics.baselineGpd, 0.1, EXAMPLE_MONTH_DAYS, 'If you wanted to try using a tenth less on your usual day'));
  }
  if (patterns.irrigationLikely) scenarios.push(warmer());
  if (focus === 'seasonal' && patterns.baselineRising) scenarios.push(dailyIncrease());
  return scenarios.filter(Boolean);
}

function supportingInsights(metrics, patterns, focus) {
  const insights = [];
  if (focus === 'snapshot') return insights;
  if (metrics.hasPartialData) {
    insights.push({ icon: 'query_stats', title: 'This is a short stretch of history.', text: 'Add more bills to see whether the changes last.' });
  }
  if (patterns.warmerSeasonIncrease) {
    insights.push({
      icon: 'query_stats', title: 'Recent warmer-season use is higher.',
      text: 'Use in the comparable cooler months stayed close to earlier levels. Look for changes in the warmer months.'
    });
  }
  if (patterns.baselineRising && focus === 'seasonal') {
    insights.push({
      icon: 'plumbing', title: 'Comparable cooler-month use is also higher.',
      text: 'A fixture check can help you investigate the daily increase after the outdoor checks.'
    });
  }
  if (patterns.irrigationLikely && focus !== 'seasonal') {
    insights.push({
      icon: 'yard', title: 'The warmer months still stand out.',
      text: 'If you water outside, the seasonal difference is another place to look for possible savings.'
    });
  }
  if (patterns.erraticPattern) {
    insights.push({
      icon: 'tune', title: 'The pattern jumps around.',
      text: 'Look for changes in routines, guests, repairs, weather, bill lengths or plumbing problems that come and go.'
    });
  }
  if (patterns.flatlinePattern) {
    insights.push({
      icon: 'speed', title: 'Usage is unusually flat.',
      text: 'Steady use can be normal. If routines changed but bills stayed the same, compare the days covered and see whether the meter responds when you use water. Ask EBMUD about a reading that seems wrong.'
    });
  }
  return insights;
}

export function analyzeWaterUse(rows, invalidRows = [], warnings = []) {
  const metrics = computeWaterMetrics(rows, invalidRows);
  const {
    baselineGpd, totalCcf, totalGallons, avgGpd, gpdStdDev, peak, seasonalLift,
    peerRatio, baselineChange, peakDelta, hasPartialData, dataQualityNote
  } = metrics;
  const depth = rows.length <= 3 ? null : {
    seasonal: analyzeSeasonalUse(metrics),
    baselineDrift: compareCoolerUse(metrics.firstThird, metrics.lastThird),
    peakAnatomy: analyzePeak(metrics),
    peerTrend: comparePeerPosition(metrics.firstThird, metrics.lastThird)
  };
  const patterns = detectWaterPatterns(metrics, depth, rows);
  const focus = recommendationPattern(metrics, patterns, depth, rows);
  const plan = buildRecommendationPlan(focus, { ...patterns, seasonalLift });
  const insights = [
    { icon: 'query_stats', title: plan.headline, text: plan.story },
    ...supportingInsights(metrics, patterns, focus)
  ];
  const savingsOpportunities = buildSavingsScenarios(metrics, patterns, depth, focus);
  const primaryScenario = savingsOpportunities[0];
  // The scenarios overlap and use different time windows. The primary
  // estimate is the one connected to the first group of practical checks.
  const totalOpportunityGallons = primaryScenario?.volumeGallons ?? 0;
  const ccfOpportunity = round(totalOpportunityGallons / GAL_PER_CCF, 1);

  const confidence = hasPartialData || invalidRows.length + warnings.length >= 3
    ? {
        label: 'Limited',
        reason: 'Use these first clues to decide what to check as you get more bills.'
      }
    : rows.length >= 12 && !warnings.length && invalidRows.length === 0
      ? {
          label: 'Useful',
          reason: 'There are enough bills here to look for patterns in your water use.'
        }
      : {
          label: 'Usable',
          reason: 'Compare these patterns with what changed at home over the same months.'
        };

  const evidencePoints = focus === 'snapshot' ? [] : [
    {
      label: 'Highest use and usual use',
      value: `${formatMonth(peak.date)} is ${Math.max(0, peakDelta)} gallons per day above your usual daily use.`
    },
    {
      label: 'Warmer months',
      value: depth.seasonal
        ? seasonalLift > 0
          ? `Summer and fall average ${seasonalLift} more gallons per day than winter and spring.`
          : 'Summer and fall use is about the same as or lower than winter and spring use in this file.'
        : 'More bills covering both parts of the year can show a seasonal comparison.'
    },
    {
      label: 'Earlier and later water use (gallons per day)',
      value: Math.abs(baselineChange) >= 10
        ? `Later bills show a change of ${signedGpd(baselineChange)} versus earlier bills.`
        : 'Earlier and later bills show about the same daily use.'
    }
  ];
  evidencePoints.push({ label: 'What Mud Buddy could read', value: dataQualityNote });

  const officialCheck = 'Use EBMUD directly for billing, rebates, outages, pressure, water quality, assistance, emergency service, or official account questions.';
  const uncertaintyNotes = [
    focus === 'snapshot' ? 'Add more bills to get enough history for pattern clues.'
      : 'Compare your bills with changes in household routines, weather, fixtures and watering that apply to your home.',
    officialCheck
  ];
  const expertNotes = [
    `Your highest observed use was ${Math.round(peak.gpd)} gallons per day in ${formatMonth(peak.date)}.`
  ];
  if (primaryScenario) expertNotes.push(primaryScenario.detail);

  const shareWindow = primaryScenario?.kind === 'peak-excess' ? 'over a similar bill'
    : primaryScenario ? `over ${primaryScenario.periodDays} days` : '';
  const shareCard = {
    eyebrow: 'Mud Buddy water use summary',
    title: plan.headline,
    stat: primaryScenario ? `About ${primaryScenario.gallons}` : `${focus === 'snapshot' ? avgGpd : baselineGpd} gallons per day`,
    statLabel: primaryScenario ? `what-if estimate for ${primaryScenario.title.toLowerCase()} ${shareWindow}` : focus === 'snapshot' ? 'observed daily average' : 'normal daily use estimate',
    body: plan.shareFocus,
    shareText: focus === 'snapshot'
      ? 'Mud Buddy gave me a short snapshot of my water use. I can look for patterns when I have more bills. My file stayed in my browser. Not affiliated with EBMUD.'
      : `Mud Buddy helped me decide what to check first. ${plan.shareFocus} ${primaryScenario ? `My what-if estimate for ${primaryScenario.title.toLowerCase()} is about ${primaryScenario.gallons} less ${shareWindow} if that change is possible.` : `My normal use is about ${baselineGpd} gallons per day.`} Mud Buddy makes the report in the browser. Not affiliated with EBMUD.`
  };

  return {
    validRows: rows.length,
    invalidRows: invalidRows.length,
    totalCcf,
    totalGallons,
    avgGpd,
    baselineGpd,
    seasonalLift,
    peakPeriod: {
      label: formatMonth(peak.date),
      gpd: Math.round(peak.gpd),
      ccf: round(peak.ccf, 1)
    },
    peerComparison: peerRatio === null
      ? 'The file has too little information for a comparison with the household average.'
      : `For bills with a household average, your use averaged ${Math.round(peerRatio * 100)}% of that number.`,
    baselineChange: Math.round(baselineChange),
    baselineRising: patterns.baselineRising,
    irrigationLikely: patterns.irrigationLikely,
    recommendationPattern: focus,
    depth,
    confidence,
    evidencePoints,
    dataStory: plan.story,
    savingsOpportunities,
    totalOpportunityGallons,
    ccfOpportunity,
    expertNotes,
    uncertaintyNotes,
    recommendations: plan.checks,
    recommendedChecks: [...(focus === 'snapshot' ? [plan.story] : plan.checks.map((check) => check.steps)), officialCheck],
    shareCard,
    actionBrief: plan.brief,
    variabilityGpd: Math.round(gpdStdDev),
    seasonAverages: {
      Winter: Math.round(seasonAverage(rows, 'Winter')),
      Spring: Math.round(seasonAverage(rows, 'Spring')),
      Summer: Math.round(seasonAverage(rows, 'Summer')),
      Fall: Math.round(seasonAverage(rows, 'Fall'))
    },
    rows: rows.map((row) => ({
      label: formatMonth(row.date),
      gpd: Math.round(row.gpd),
      avg: Number.isFinite(row.avg) ? Math.round(row.avg) : null,
      top: Number.isFinite(row.top) ? Math.round(row.top) : null,
      baseline: baselineGpd,
      season: row.season
    })),
    insights,
    warnings
  };
}
