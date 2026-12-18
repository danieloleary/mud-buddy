import { GAL_PER_CCF } from './ebmud-csv.js';

const DAYS_PER_YEAR = 365;
const WATERING_SEASON_DAYS = 150;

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

function gallonsPerDayToYear(value) {
  return Math.max(0, Math.round(value * DAYS_PER_YEAR));
}

function gallonsForDays(value, days) {
  return Math.max(0, Math.round(value * days));
}

function formatGallons(value) {
  const rounded = Math.max(0, Math.round(value));
  if (rounded >= 1000000) return `${round(rounded / 1000000, 1)} million gallons`;
  if (rounded >= 1000) return `${(Math.round(rounded / 1000) * 1000).toLocaleString()} gallons`;
  return `${rounded.toLocaleString()} gallons`;
}

function formatMonth(date) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(date);
}

function seasonAverage(rows, season) {
  return avg(rows.filter((row) => row.season === season).map((row) => row.gpd));
}

function isCoolerPeriod(row) {
  return row.season === 'Winter' || row.season === 'Spring';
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
  const winterSpring = avg(rows.filter(isCoolerPeriod).map((row) => row.gpd));
  const summerFall = avg(rows.filter((row) => ['Summer', 'Fall'].includes(row.season)).map((row) => row.gpd));
  const seasonalLift = Math.max(0, Math.round(summerFall - winterSpring));
  const seasonalLiftPct = winterSpring > 0 ? seasonalLift / winterSpring : 0;
  const peerRows = rows.filter((row) => Number.isFinite(row.avg));
  const peerRatio = peerRows.length ? avg(peerRows.map((row) => row.gpd / row.avg)) : null;
  const firstThird = rows.slice(0, Math.max(1, Math.floor(rows.length / 3)));
  const lastThird = rows.slice(-Math.max(1, Math.floor(rows.length / 3)));
  const baselineChange = avg(lastThird.map((row) => row.gpd)) - avg(firstThird.map((row) => row.gpd));
  const firstThirdAvg = avg(firstThird.map((row) => row.gpd));
  const baselineChangePct = firstThirdAvg > 0 ? baselineChange / firstThirdAvg : 0;
  const peakDelta = Math.round(peak.gpd - baselineGpd);
  const peakSeasonOutdoor = ['Summer', 'Fall'].includes(peak.season);
  const hasPartialData = rows.length < 8;
  const estimatedReadDays = Number.isFinite(peak.days) && peak.days > 0 ? peak.days : 30;
  const peakExcessGallons = gallonsForDays(Math.max(0, peakDelta), estimatedReadDays);
  const outdoorOpportunityGallons = gallonsForDays(seasonalLift * 0.25, WATERING_SEASON_DAYS);
  const dataQualityNote = `${rows.length} billing period${rows.length === 1 ? '' : 's'} read and ${invalidRows.length} line${invalidRows.length === 1 ? '' : 's'} skipped.`;

  return {
    baselineGpd,
    totalCcf,
    totalGallons,
    avgGpd,
    gpdStdDev,
    gpdRange,
    peak,
    winterSpring,
    summerFall,
    seasonalLift,
    seasonalLiftPct,
    peerRatio,
    firstThird,
    lastThird,
    baselineChange,
    firstThirdAvg,
    baselineChangePct,
    peakDelta,
    peakSeasonOutdoor,
    hasPartialData,
    estimatedReadDays,
    peakExcessGallons,
    outdoorOpportunityGallons,
    dataQualityNote
  };
}

function detectWaterPatterns(metrics, rows) {
  const { firstThird, lastThird, baselineChange, baselineChangePct } = metrics;
  const irrigationLikely = metrics.seasonalLift >= 45 || (metrics.peakSeasonOutdoor && metrics.peakDelta >= 75 && metrics.seasonalLiftPct >= 0.18);
  const useRising = baselineChange >= 30 || baselineChangePct >= 0.18;
  const earlierCoolGpd = firstThird.filter(isCoolerPeriod).map((row) => row.gpd);
  const earlierCoolAverage = avg(earlierCoolGpd);
  const laterCoolAverage = avg(lastThird.filter(isCoolerPeriod).map((row) => row.gpd));
  const coolerDifference = Math.abs(laterCoolAverage - earlierCoolAverage);
  // Check cooler use only when both windows cover the same mix of seasons.
  const comparableSeasons = earlierCoolGpd.length >= 2 && earlierCoolGpd.length < firstThird.length
    && firstThird.every((row, index) => row.season === lastThird[index].season);
  const warmerSeasonIncrease = irrigationLikely && useRising && comparableSeasons
    && coolerDifference < Math.min(30, baselineChange) && coolerDifference <= earlierCoolAverage * 0.18;
  return {
    irrigationLikely,
    warmerSeasonIncrease,
    baselineRising: useRising && !warmerSeasonIncrease,
    baselineDropping: baselineChange <= -25 || baselineChangePct <= -0.15,
    erraticPattern: rows.length >= 8 && metrics.gpdStdDev >= Math.max(55, metrics.avgGpd * 0.24) && metrics.gpdRange >= 120,
    flatlinePattern: rows.length >= 8 && metrics.gpdStdDev <= Math.max(8, metrics.avgGpd * 0.045)
  };
}

export function analyzeWaterUse(rows, invalidRows = [], warnings = []) {
  const metrics = computeWaterMetrics(rows, invalidRows);
  const patterns = detectWaterPatterns(metrics, rows);
  const {
    baselineGpd,
    totalCcf,
    totalGallons,
    avgGpd,
    gpdStdDev,
    peak,
    seasonalLift,
    peerRatio,
    baselineChange,
    peakDelta,
    peakSeasonOutdoor,
    hasPartialData,
    peakExcessGallons,
    estimatedReadDays,
    outdoorOpportunityGallons,
    dataQualityNote
  } = metrics;
  const {
    irrigationLikely,
    warmerSeasonIncrease,
    baselineRising,
    baselineDropping,
    erraticPattern,
    flatlinePattern
  } = patterns;
  const baselineOpportunityGallons = warmerSeasonIncrease ? 0 : gallonsPerDayToYear(Math.max(0, baselineChange) * 0.25);
  const totalOpportunityGallons = outdoorOpportunityGallons + baselineOpportunityGallons + Math.round(peakExcessGallons * 0.15);
  const ccfOpportunity = round(totalOpportunityGallons / GAL_PER_CCF, 1);

  const insights = [];
  const addInsight = (insight) => insights.push(insight);
  if (hasPartialData) {
    addInsight({
      icon: 'query_stats',
      priority: 55,
      title: 'This is a short snapshot.',
      text: 'These bills give you a first look at your water use. Add more bills to see whether a pattern lasts.'
    });
  }

  if (irrigationLikely) {
    insights.push({
      icon: 'yard',
      priority: 100 + Math.min(25, seasonalLift / 8),
      title: 'Outdoor watering is the first thing to check.',
      text: `${peakSeasonOutdoor ? `Your highest use was in ${peak.season.toLowerCase()}` : 'Water use in the warm months stands out'}. In the warmer months you used about ${seasonalLift} more gallons per day than in winter and spring. Compare those bills with when you watered outside.`
    });
  } else {
    insights.push({
      icon: 'home',
      priority: 45,
      title: 'Look at changes around the home.',
      text: 'Compare the bills with changes in routines, guests, laundry, showers, or plumbing, and check how many days each bill covers.'
    });
  }

  if (baselineRising) {
    insights.push({
      icon: 'plumbing',
      priority: 95 + Math.min(20, Math.abs(baselineChange) / 8),
      title: 'Normal daily use is rising.',
      text: `Recent bills show about ${Math.round(Math.abs(baselineChange))} more gallons per day than earlier bills. A change in routine, a toilet valve, or a sprinkler running longer than usual is worth checking.`
    });
  } else if (warmerSeasonIncrease) {
    insights.push({
      icon: 'query_stats',
      priority: 90,
      title: 'Recent warmer-season use is higher.',
      text: 'Use in the cooler months stayed about the same. Compare your warmer-month bills with changes at home or outdoors.'
    });
  } else if (baselineDropping) {
    insights.push({
      icon: 'task_alt',
      priority: 70 + Math.min(18, Math.abs(baselineChange) / 10),
      title: 'Usage is lower than earlier periods.',
      text: 'Think about what changed around then, such as plumbing repairs, sprinkler settings, travel, landscaping, or new habits.'
    });
  } else {
    insights.push({
      icon: 'query_stats',
      priority: 42,
      title: 'Normal daily use looks steady.',
      text: 'Start with the bills that show the most water use and think about what changed at home or in the yard at the time.'
    });
  }

  if (erraticPattern && !hasPartialData) {
    insights.push({
      icon: 'tune',
      priority: 68,
      title: 'The pattern jumps around.',
      text: 'Water use varies quite a bit between bills. Look for changes in sprinkler settings, travel, guests, repairs, weather, the number of days in each bill, or plumbing problems that come and go.'
    });
  }

  if (flatlinePattern && !hasPartialData) {
    insights.push({
      icon: 'speed',
      priority: 62,
      title: 'Usage is unusually flat.',
      text: 'Steady use can be normal. If your routines changed and the bills stayed about the same, check how many days each bill covers and watch how your water meter moves.'
    });
  }

  if (peerRatio && peerRatio > 1.15) {
    insights.push({
      icon: 'groups',
      priority: 58 + Math.min(18, (peerRatio - 1) * 40),
      title: 'Usage runs above the file benchmark.',
      text: 'The file benchmark gives you context from other households. Household size, people home during the day, outdoor watering, and plumbing can all affect water use.'
    });
  }
  insights.sort((a, b) => b.priority - a.priority);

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

  const evidencePoints = [
    {
      label: 'Highest use and usual use',
      value: `${formatMonth(peak.date)} is ${Math.max(0, peakDelta)} gallons per day above your usual daily use.`
    },
    {
      label: 'Warmer months',
      value: seasonalLift > 0
        ? `Summer and fall average ${seasonalLift} more gallons per day than winter and spring.`
        : 'Summer and fall use is about the same as or lower than winter and spring use in this file.'
    },
    {
      label: 'Earlier and later water use (gallons per day)',
      value: Math.abs(baselineChange) >= 10
        ? `Later bills show a change of ${signedGpd(baselineChange)} versus earlier bills.`
        : 'Earlier and later bills show about the same daily use.'
    },
    {
      label: 'What Mud Buddy could read',
      value: dataQualityNote
    }
  ];

  const dataStory = irrigationLikely
    ? `Warmer periods averaged ${seasonalLift} gallons per day above winter and spring. Compare that timing with outdoor watering, pool fills, or changes in who was home.`
    : baselineRising
      ? 'Daily use is higher on recent bills. Compare those bills with changes at home, then try a toilet dye test or see whether the meter moves with everything turned off.'
      : 'Think about what changed around the time of the bill with the highest use, then try the simple checks below.';

  const savingsOpportunities = [];
  if (outdoorOpportunityGallons > 0) {
    savingsOpportunities.push({
      title: 'Use less water in warmer months',
      kind: 'warmer-season',
      volumeGallons: outdoorOpportunityGallons,
      periodDays: WATERING_SEASON_DAYS,
      gallons: formatGallons(outdoorOpportunityGallons),
      detail: `Using a quarter less of the extra water from warmer months would save about ${formatGallons(outdoorOpportunityGallons)} over a long watering season.`,
      action: 'Run each part of your sprinkler system for 3 minutes and look for broken sprinklers, mist, wet sidewalks, runoff, and soggy spots.'
    });
  }
  if (baselineOpportunityGallons > 0) {
    savingsOpportunities.push({
      title: 'Check for extra daily use',
      kind: 'daily-increase',
      volumeGallons: baselineOpportunityGallons,
      periodDays: DAYS_PER_YEAR,
      gallons: formatGallons(baselineOpportunityGallons),
      detail: `Using a quarter less of the recent increase in daily use would save about ${formatGallons(baselineOpportunityGallons)} over a year.`,
      action: 'Try a toilet dye test, see whether the meter moves with everything off, and check indoor and outdoor faucets and valves.'
    });
  }
  if (peakExcessGallons > 0) {
    savingsOpportunities.push({
      title: 'Review your highest-use bill',
      kind: 'peak-excess',
      volumeGallons: peakExcessGallons,
      periodDays: estimatedReadDays,
      gallons: formatGallons(peakExcessGallons),
      detail: `Your ${formatMonth(peak.date)} bill shows about ${formatGallons(peakExcessGallons)} more than your usual use for the same number of days.`,
      action: 'Think about weather, guests, new plants, sprinkler changes, repairs, trips, pool or hot tub fills, or extra laundry at the time.'
    });
  }
  if (!savingsOpportunities.length) {
    savingsOpportunities.push({
      title: 'Compare your next bill',
      gallons: 'steady pattern',
      detail: 'The bills so far give you a starting point for seeing whether use changes.',
      action: 'Use this report as a starting point when you get your next bill.'
    });
  }

  const uncertaintyNotes = [
    'Think about the timing of visits, kids home from school, trips, yard work, repairs, weather, or sprinkler changes.',
    'Try a few checks at home, such as walking around the yard while the sprinklers run, trying a toilet dye test, or watching the water meter.',
    'Go to EBMUD for help with bills, emergencies, water pressure, outages, rebates, assistance, or water quality.'
  ];

  const expertNotes = [
    `Your highest use was ${Math.round(peak.gpd)} gallons per day in ${formatMonth(peak.date)}, about ${Math.max(0, peakDelta)} more than usual.`,
    `In warmer months, you used about ${seasonalLift} more gallons per day than in winter and spring.`,
    totalOpportunityGallons > 0
      ? `The report points to about ${formatGallons(totalOpportunityGallons)} of possible extra use to check (${ccfOpportunity} EBMUD billing units).`
      : 'Gallons per day is an average across all the days in a bill.'
  ];

  const recommendedChecks = [];
  const officialCheck = 'Use EBMUD directly for billing, rebates, outages, pressure, water quality, assistance, emergency service, or official account questions.';
  if (irrigationLikely) {
    recommendedChecks.push('Run each part of your watering system for 3 minutes and look for wet spots, broken or leaning sprinklers, weak spray, mist, clogged drip lines, and water running onto pavement.');
    recommendedChecks.push('Check your sprinkler timer for watering days, rain delay, repeat start times, and sprinklers running longer than the plants need.');
  } else {
    recommendedChecks.push(`Think about what changed around your ${formatMonth(peak.date)} bill, such as guests, laundry, showers, heat, plants, pool or hot tub fills, trips, repairs, or sprinkler settings.`);
  }
  if (baselineRising) {
    recommendedChecks.push('Try a toilet dye test, then turn off anything using water and watch the water meter. If it moves, look for more clues around toilets, faucets, and sprinklers.');
  } else if (baselineDropping) {
    recommendedChecks.push('Write down what changed so you can compare with your next bill, such as plumbing repairs, sprinkler settings, travel, landscaping, or new habits.');
  } else {
    recommendedChecks.push('Use the normal daily use estimate as your reference point when the next bill arrives.');
  }
  if (erraticPattern) recommendedChecks.push('If use jumps around, check sprinkler settings, stuck valves, rain delays, and anything unusual that happened at home.');
  if (flatlinePattern) recommendedChecks.push('If the numbers stay the same when your routines change, compare the number of days in each bill and consider checking your water meter.');
  if (invalidRows.length || warnings.length) recommendedChecks.push('Read the file notes and check how many days each bill covers before comparing bills.');
  recommendedChecks.push(officialCheck);

  const shareCard = {
    eyebrow: 'Mud Buddy water use summary',
    title: irrigationLikely
      ? 'Outdoor watering is worth checking.'
      : baselineRising
        ? 'My daily water use is worth a closer look.'
        : 'I found a few things to check.',
    stat: totalOpportunityGallons > 0 ? formatGallons(totalOpportunityGallons) : `${baselineGpd} gallons per day`,
    statLabel: totalOpportunityGallons > 0 ? 'possible extra use to check' : 'normal daily use estimate',
    body: totalOpportunityGallons > 0
      ? 'Pattern clues point to a few practical checks that could save water and money before the next bill.'
      : 'The report gives me a starting point for comparing my next bill.',
    shareText: `Mud Buddy helped me decide what to check first. ${irrigationLikely ? 'I’ll look at my outdoor watering.' : baselineRising ? 'I’ll check why I may be using more water each day.' : 'I’ll look at what changed around my highest-use bill.'} ${totalOpportunityGallons > 0 ? `About ${formatGallons(totalOpportunityGallons)} of possible extra use are worth checking.` : `My normal use is about ${baselineGpd} gallons per day.`} Mud Buddy makes the report in the browser. Not affiliated with EBMUD.`
  };
  const actionBrief = irrigationLikely
    ? {
        title: 'Start outside.',
        label: 'What to check first',
        detail: 'Use was higher in warmer months. Look for signs that your sprinklers or outdoor watering might explain the change.',
        proof: `${seasonalLift} more gallons per day in warmer months`
      }
    : baselineRising
      ? {
          title: 'Start with your usual daily use.',
          label: 'What to check first',
          detail: 'Look for changes in routines, toilets, faucets, or valves that might explain the increase.',
          proof: `About ${Math.round(Math.abs(baselineChange))} more gallons per day`
        }
      : {
          title: 'Start with your highest-use bill.',
          label: 'What to check first',
          detail: 'Think about what changed around the time of that bill, then try the simple checks below.',
          proof: `${formatMonth(peak.date)} was the high point`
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
    baselineRising,
    confidence,
    evidencePoints,
    dataStory,
    savingsOpportunities,
    totalOpportunityGallons,
    ccfOpportunity,
    expertNotes,
    uncertaintyNotes,
    recommendedChecks: [...recommendedChecks.filter((check) => check !== officialCheck).slice(0, 3), officialCheck],
    shareCard,
    actionBrief,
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
