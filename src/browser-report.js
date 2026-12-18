import { reportOfficialLinks } from './official-resources.js';
import {
  BATHTUB_GALLONS, FLUSH_GALLONS, HOSE_GALLONS_PER_MINUTE, number, humanScale,
  dailyPictograms, peerBand, winterSummerDifference, periodPatternAnnotations, savingsEquivalent
} from './report-comparisons.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else node.setAttribute(key, value);
  }
  for (const child of children) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
}

const monthNames = {
  Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April',
  May: 'May', Jun: 'June', Jul: 'July', Aug: 'August',
  Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December'
};

function plainPeriod(label) {
  const [month, year] = label.split(' ');
  return `${monthNames[month] || month} ${year}`;
}

function withDailyScale(text, difference = false) {
  return text.replace(/([+-]?\d[\d,]*(?:\.\d+)?) (more )?(?:gallons per day|GPD)\b/g, (match, value, more) => {
    const gpd = Number(value.replaceAll(',', ''));
    return `${match} (${humanScale(gpd, difference || Boolean(more) || /^[+-]/.test(value))})`;
  });
}

function stat(label, value, testid, comparison, period) {
  return el('article', { class: 'browser-stat', 'data-testid': testid || '' }, [
    el('span', { class: 'stat-label', text: label }),
    el('strong', {}, [period ? el('span', { class: 'stat-period', text: period }) : null, value]),
    comparison ? el('p', { text: comparison }) : null
  ]);
}

function answerNumber(value, testid) {
  return el('div', { class: 'answer-figure' }, [
    el('strong', { class: 'answer-number', 'data-testid': testid, text: value }),
    el('span', { class: 'answer-unit', text: 'gallons per day' })
  ]);
}

function pictogramSvg(unit, className) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 36 30');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const tub = unit === 'bathtub';
  const paths = [
    tub ? 'M4 12h28l-2.5 9a4 4 0 0 1-4 3h-15a4 4 0 0 1-4-3Z'
      : 'M7 3h11v11H7ZM13 14h18c0 6-4 9-10 9l2 4H10l3-6Z',
    tub ? 'M7 12V6a3 3 0 0 1 6 0v2M4 12h28M10 24l-1 3m18-3 1 3'
      : 'M5 3h15M13 14h18M10 27h13M10 7h2'
  ];
  paths.forEach((d, index) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', index ? 'pictogram-detail' : 'pictogram-shape');
    svg.append(path);
  });
  return svg;
}

function renderPictogram(gpd, { unit, count, group, fills }) {
  const icons = el('div', { class: 'pictogram-icons', 'aria-hidden': 'true' });
  for (const fill of fills) {
    const icon = el('span', { class: 'pictogram-icon', dataset: { fill } }, [
      pictogramSvg(unit, 'pictogram-ghost'), pictogramSvg(unit, 'pictogram-filled')
    ]);
    icon.style.setProperty('--icon-fill', `${fill * 100}%`);
    icons.append(icon);
  }
  return el('div', { class: 'daily-pictogram', dataset: { unit, count, group } }, [
    el('p', { class: 'human-scale', text: `That is ${humanScale(gpd)}.` }),
    icons,
    group > 1 ? el('p', { class: 'pictogram-key', text: `Each picture represents ${number(group)} ${unit}s.` }) : null
  ]);
}

function renderAnswers(analysis) {
  const { baselineGpd, peakPeriod, baselineChange } = analysis;
  const [normalIcons, peakIcons] = dailyPictograms([baselineGpd, peakPeriod.gpd]);
  const peakDelta = Math.max(0, peakPeriod.gpd - baselineGpd);
  const changeHeading = Math.abs(baselineChange) < 10 ? 'Using about the same amount'
    : baselineChange > 0 ? 'Using more water on later bills' : 'Using less water on later bills';
  const signedChange = `${baselineChange > 0 ? '+' : ''}${number(baselineChange)}`;
  return el('div', { class: 'report-answers', 'aria-label': 'Four answers about your water use' }, [
    el('section', { class: 'answer-card', 'data-testid': 'answer-normal' }, [
      el('p', { class: 'answer-question', text: 'Am I normal?' }),
      el('h3', { text: 'Your estimated normal day gives you a reference for future bills.' }),
      answerNumber(number(baselineGpd), 'kpi-baseline'),
      renderPictogram(baselineGpd, normalIcons),
      el('p', { text: analysis.peerComparison })
    ]),
    el('section', { class: 'answer-card', 'data-testid': 'answer-peak' }, [
      el('p', { class: 'answer-question', text: 'When do I peak?' }),
      el('h3', { text: `${plainPeriod(peakPeriod.label)} was your highest-use bill.` }),
      el('p', { text: 'Think about what changed at home around that bill.' }),
      answerNumber(number(peakPeriod.gpd), 'kpi-peak'),
      renderPictogram(peakPeriod.gpd, peakIcons),
      el('p', { text: peakDelta > 0
        ? `${number(peakDelta)} gallons per day above your normal use (${humanScale(peakDelta, true)}).`
        : 'About the same as your normal daily use.' })
    ]),
    el('section', { class: `answer-card${baselineChange <= -10 ? ' answer-drop' : ''}`, 'data-testid': 'answer-change' }, [
      el('p', { class: 'answer-question', text: 'What changed?' }),
      el('h3', { text: changeHeading }),
      el('p', { text: 'Compare the daily average of your earlier bills with your later bills.' }),
      answerNumber(signedChange, 'kpi-change'),
      el('p', { class: 'human-scale', text: `That is ${humanScale(baselineChange, true)}.` })
    ]),
    renderActionBrief(analysis)
  ]);
}

function periodCallout(row, event, position) {
  const reading = event.reading;
  const callout = el('div', { class: 'period-callout-row', dataset: { index: event.index } }, [
    el('div', { class: `period-callout ${reading ? 'reading-callout' : 'pattern-callout'}` }, [
      el('strong', { text: reading ? `${reading} ${number(row.gpd)}` : event.labels[0] }),
      el('span', { text: plainPeriod(row.label) }),
      reading ? el('span', { class: 'chart-scale', text: humanScale(row.gpd) }) : null,
      ...event.labels.slice(reading ? 0 : 1).map((label) => el('span', { class: 'pattern-label', text: label }))
    ])
  ]);
  callout.style.setProperty('--position', position);
  return callout;
}

function renderPeriodBars(analysis) {
  const rows = analysis.rows.slice(-18);
  const peakIndex = rows.reduce((best, row, index) => {
    return row.gpd > rows[best].gpd || (row.gpd === rows[best].gpd && row.label === analysis.peakPeriod.label) ? index : best;
  }, 0);
  const peak = rows[peakIndex];
  const latestIndex = rows.length - 1;
  const latest = rows[latestIndex];
  const max = Math.max(1, analysis.baselineGpd, peak.gpd);
  const level = (gpd) => `${gpd / max * 100}%`;
  const position = (index) => `${(index + 0.5) / rows.length * 100}%`;
  const peakIsOverall = peak.label === analysis.peakPeriod.label && peak.gpd === analysis.peakPeriod.gpd;
  const peakLabel = peakIsOverall ? 'Peak' : 'Peak shown';
  const events = new Map();
  events.set(peakIndex, { index: peakIndex, reading: peakIndex === latestIndex ? `${peakLabel} and most recent` : peakLabel, labels: [] });
  if (peakIndex !== latestIndex) events.set(latestIndex, { index: latestIndex, reading: 'Most recent', labels: [] });
  for (const { index, label } of periodPatternAnnotations(rows, analysis)) {
    if (!events.has(index)) events.set(index, { index, labels: [] });
    events.get(index).labels.push(label);
  }
  const callouts = el('div', { class: 'period-callouts' }, [...events.values()]
    .sort((a, b) => a.index - b.index)
    .map((event) => periodCallout(rows[event.index], event, position(event.index))));

  const columns = el('div', { class: 'period-columns', role: 'list', 'aria-label': 'Billing periods in order' });
  columns.style.setProperty('--period-count', rows.length);
  rows.forEach((row, index) => {
    const column = el('div', {
      class: `period-column${index === peakIndex ? ' is-peak' : ''}${index === latestIndex ? ' is-recent' : ''}`,
      role: 'listitem',
      dataset: { index },
      'aria-label': `${plainPeriod(row.label)}, ${number(row.gpd)} gallons per day, ${humanScale(row.gpd)}`
    }, [el('div', { class: 'period-bar', 'aria-hidden': 'true' })]);
    column.style.setProperty('--level', level(row.gpd));
    if (events.has(index)) column.append(el('i', { class: 'period-leader', 'aria-hidden': 'true' }));
    columns.append(column);
  });
  const normalLine = el('div', { class: 'normal-use-line', 'aria-label': `Normal use, ${number(analysis.baselineGpd)} gallons per day, ${humanScale(analysis.baselineGpd)}` }, [
    el('span', { text: 'Normal use' })
  ]);
  normalLine.style.setProperty('--level', level(analysis.baselineGpd));
  const plot = el('div', { class: 'period-plot' }, [columns, normalLine]);
  const year = (row) => row.label.split(' ').at(-1);
  const middleIndex = Math.floor(rows.length / 2);
  const middle = rows[middleIndex];
  const years = el('div', { class: 'period-years' }, [
    el('span', { class: 'period-zero', text: '0' }),
    el('span', { class: 'year-first', text: year(rows[0]) }),
    year(middle) !== year(rows[0]) && year(middle) !== year(latest) ? el('span', { class: 'year-middle', text: year(middle) }) : null,
    year(latest) !== year(rows[0]) ? el('span', { class: 'year-last', text: year(latest) }) : null
  ]);
  years.style.setProperty('--middle-position', position(middleIndex));
  const chart = el('div', { class: 'period-bars', role: 'group', 'aria-label': 'Water use by billing period' }, [callouts, plot, years]);
  const older = analysis.rows.slice(0, -18);
  const olderAverage = older.length ? Math.round(older.reduce((sum, row) => sum + row.gpd, 0) / older.length) : 0;
  const headline = peak.gpd > analysis.baselineGpd ? 'Bills above your usual use stand out.' : 'Bills shown stayed at or below normal use.';
  return el('section', { class: 'browser-chart-card period-chart', 'data-testid': 'period-chart' }, [
    el('h3', { text: headline }),
    el('p', { text: 'Look at the dates to see which changes at home are worth checking.' }),
    el('p', { class: 'chart-unit', text: 'Gallons per day. Each bar is one bill.' }),
    chart,
    older.length ? el('p', { class: 'chart-history', text: `Showing your last 18 bills, back to ${plainPeriod(rows[0].label)}. Earlier bills averaged about ${number(olderAverage)} gallons per day (${humanScale(olderAverage)}).` }) : null
  ]);
}

function renderSeasonChart(analysis) {
  const seasons = ['Winter', 'Summer', 'Spring', 'Fall'];
  const observed = new Set(analysis.rows.map((row) => row.season));
  const hasCool = observed.has('Winter') || observed.has('Spring');
  const hasWarm = observed.has('Summer') || observed.has('Fall');
  const canCompare = hasCool && hasWarm;
  const lift = analysis.seasonalLift;
  const headline = !canCompare ? `These bills cover only ${hasWarm ? 'warmer' : 'cooler'} months.`
    : lift > 0 ? 'Warmer months used more water.'
      : 'Warmer-month use was about the same or lower.';
  const bars = el('div', { class: 'season-bars', 'aria-label': 'Season averages, gallons per day' });
  const max = Math.max(1, ...Object.values(analysis.seasonAverages));
  for (const season of seasons) {
    const value = analysis.seasonAverages[season];
    const hasBills = observed.has(season);
    const bar = el('i', { class: 'season-fill', 'aria-hidden': 'true' });
    bar.style.width = `${value / max * 100}%`;
    bars.append(el('div', { class: `season-row season-${season.toLowerCase()}` }, [
      el('div', { class: 'season-reading' }, [
        el('span', { class: 'season-name', text: season === 'Summer' && canCompare && lift > 0 ? 'Summer watering season' : season }),
        hasBills ? el('strong', { text: `${number(value)} GPD` }) : el('strong', { text: 'No bills in this season' }),
        hasBills ? el('span', { class: 'season-scale', text: humanScale(value) }) : null
      ]),
      hasBills ? el('div', { class: 'season-track', 'aria-hidden': 'true' }, [bar]) : null
    ]));
  }
  const difference = winterSummerDifference(analysis);
  const pairSummary = difference === null ? null
    : difference === 0 ? 'Summer and winter have the same average daily use.'
      : `Summer averaged ${number(Math.abs(difference))} gallons per day ${difference > 0 ? 'more' : 'less'} than winter (${humanScale(difference, true)}).`;
  return el('section', { class: 'browser-chart-card season-chart', 'data-testid': 'season-chart' }, [
    el('h3', { text: headline }),
    el('p', { text: 'Compare the seasons with changes at home and outdoors.' }),
    el('p', { class: 'chart-unit', text: 'Average gallons per day (GPD) by season. Bars share a zero baseline.' }),
    bars,
    pairSummary ? el('p', { class: 'season-pair-summary human-scale', text: pairSummary }) : null,
    canCompare ? el('p', { class: 'season-lift' }, [
      lift > 0 ? 'Across summer and fall, use averaged ' : 'Across summer and fall, the increase was ',
      el('strong', { 'data-testid': 'kpi-seasonal-lift', text: `${number(lift)} GPD` }),
      lift > 0 ? ` more than winter and spring (${humanScale(lift, true)}).` : ' compared with winter and spring (no extra bathtubs a day).'
    ]) : null
  ]);
}

function renderPeerBand(analysis) {
  const comparison = peerBand(analysis.rows);
  if (!comparison) return null;
  const { you, average, efficient, bills } = comparison;
  const max = Math.max(1, you, average, efficient);
  const level = (value) => `${value / max * 100}%`;
  const band = el('div', { class: 'peer-band', 'data-testid': 'peer-band', role: 'group', 'aria-label': 'Household comparison from your file' });
  band.style.setProperty('--peer-low', level(efficient));
  band.style.setProperty('--peer-high', level(average));
  const values = [
    { label: 'You', value: you, kind: 'you' },
    { label: 'Average households', value: average, kind: 'average' },
    { label: 'Efficient households (top 20%)', value: efficient, kind: 'efficient' }
  ];
  for (const { label, value, kind } of values) {
    const row = el('div', { class: `peer-row peer-${kind}`, dataset: { kind } }, [
      el('div', { class: 'peer-reading' }, [
        el('strong', { class: 'peer-name', text: label }),
        el('strong', { class: 'peer-value', text: number(value) }),
        el('span', { class: 'peer-scale', text: humanScale(value) })
      ]),
      el('div', { class: 'peer-track', 'aria-hidden': 'true' }, [
        el('span', { class: 'peer-fill' }),
        el('span', { class: 'peer-marker' })
      ])
    ]);
    row.style.setProperty('--peer-position', level(value));
    band.append(row);
  }
  const headline = you > average ? 'Your use averaged above the file benchmark.'
    : you < efficient ? 'Your use averaged below both file benchmarks.'
      : 'Your use falls within the file’s household reference band.';
  return el('section', { class: 'browser-chart-card peer-chart', 'data-testid': 'peer-chart' }, [
    el('h3', { text: headline }),
    el('p', { text: 'The file’s household benchmarks give you context. Household size, people at home, outdoor watering, and plumbing can affect use.' }),
    el('p', { class: 'chart-unit', text: `Average gallons per day across ${bills} bills with both benchmarks, rounded. The blue band spans the two references.` }),
    band
  ]);
}

function iconGlyph(name) {
  return el('span', { class: 'icon-glyph', 'aria-hidden': 'true', dataset: { icon: name } });
}

function confidenceFor(analysis) {
  if (analysis.confidence?.label && analysis.confidence?.reason) {
    return analysis.confidence.reason;
  }
  const warningLoad = analysis.warnings.length + analysis.invalidRows;
  if (analysis.validRows < 6 || warningLoad >= 3) return 'With only a few usable bills, use these clues to decide what to check next.';
  if (analysis.validRows >= 10 && warningLoad === 0) return 'There are enough bills here to look for patterns in your water use.';
  return 'Compare the clues with what changed at home or in your yard.';
}

function nextChecksFor(analysis) {
  if (Array.isArray(analysis.recommendedChecks) && analysis.recommendedChecks.length) {
    return analysis.recommendedChecks;
  }
  const checks = [];
  if (analysis.seasonalLift >= 45) {
    checks.push('Try each part of your watering system and look for spray onto pavement, stuck valves, runoff, broken sprinklers, or dry plants.');
  } else {
    checks.push('Compare the highest-use period with weather, guests, laundry, showers, and any yard or controller changes.');
  }
  if (analysis.baselineRising && analysis.baselineChange >= 30) {
    checks.push('Try a toilet dye test and watch the water meter with everything turned off to see whether there is more to check.');
  } else if (analysis.baselineChange <= -25) {
    checks.push('Write down what changed, such as plumbing repairs, sprinkler settings, travel, plants, or new habits.');
  } else {
    checks.push('Use the normal daily use estimate as a reference point when the next bill arrives.');
  }
  if (analysis.invalidRows || analysis.warnings.length) {
    checks.push('Read the file notes and check how many days each bill covers before comparing bills.');
  }
  checks.push('Use EBMUD directly for billing, rebates, outages, water quality, assistance, or emergency service questions.');
  return checks.slice(0, 4);
}

function renderExpertNotes(analysis) {
  if (!Array.isArray(analysis.expertNotes) || !analysis.expertNotes.length) return null;
  const list = el('ul', { class: 'expert-note-list' });
  const peakDelta = Math.max(0, analysis.peakPeriod.gpd - analysis.baselineGpd);
  for (const note of analysis.expertNotes.slice(0, 3)) {
    const text = withDailyScale(note).replace(/more than usual\.$/, `more than usual (${humanScale(peakDelta, true)}).`);
    list.append(el('li', { text }));
  }
  return list;
}

function renderActionBrief(analysis) {
  const brief = analysis.actionBrief;
  return el('section', { class: 'answer-card action-brief-card', 'data-testid': 'answer-first-check' }, [
    el('p', { class: 'answer-question', text: 'What do I check first?' }),
    el('h3', { text: brief?.title || nextChecksFor(analysis)[0] }),
    brief ? el('p', { text: brief.detail }) : null,
    brief ? el('p', { class: 'human-scale', text: withDailyScale(brief.proof, true) }) : null
  ]);
}

function renderNextChecks(analysis) {
  const list = el('ol', { class: 'next-check-list' });
  for (const check of nextChecksFor(analysis)) list.append(el('li', { text: check }));
  return el('section', { class: 'next-checks-card' }, [
    el('h3', { text: 'Recommended next checks' }),
    el('p', { text: 'Try these simple checks before the next bill.' }),
    list
  ]);
}

function renderDataStory(analysis) {
  if (!analysis.dataStory) return null;
  return el('section', { class: 'data-story-card' }, [
    el('h3', { text: 'What might explain the change?' }),
    el('p', { text: withDailyScale(analysis.dataStory, true) })
  ]);
}

function renderSavingsLab(analysis) {
  const list = el('div', { class: 'savings-opportunity-list' });
  const opportunities = (analysis.savingsOpportunities || []).slice(0, 3);
  for (const item of opportunities) {
    const equivalent = savingsEquivalent(item);
    list.append(el('article', { class: 'savings-opportunity' }, [
      el('h4', { text: item.title }),
      el('p', { text: item.detail }),
      equivalent ? el('p', { class: 'human-scale savings-equivalent', text: `That is ${equivalent} over that time.` }) : null
    ]));
  }
  const subhead = analysis.totalOpportunityGallons > 0
    ? `About ${analysis.shareCard.stat} of possible extra use are worth checking.`
    : 'Your next bill can help you see what changed.';
  return el('section', { class: 'savings-lab-card' }, [
    el('h3', { text: 'Small changes can add up between bills.' }),
    el('p', { text: 'Use these volume estimates to decide whether a check is worth your time.' }),
    el('p', { class: 'savings-total', text: subhead }),
    list,
    opportunities.some((item) => item.kind === 'warmer-season')
      ? el('p', { text: `The garden-hose comparison assumes about ${HOSE_GALLONS_PER_MINUTE} gallons a minute.` }) : null,
    el('p', { class: 'tiny-disclaimer', text: 'These estimates suggest what to check. Your bill depends on water use at home, what EBMUD charges, and any drought rules. The total includes only a portion of the highest bill’s extra water.' })
  ]);
}

function isShortSnapshot(analysis) {
  return analysis?.validRows <= 3;
}

export function buildShareText(analysis) {
  if (isShortSnapshot(analysis)) {
    return 'Mud Buddy gave me a short snapshot of my water use. I can look for patterns when I have more bills. My file stayed in my browser. Not affiliated with EBMUD.';
  }
  if (analysis?.shareCard?.shareText) return analysis.shareCard.shareText;
  return 'Mud Buddy helped me find simple ways to check my water use. My file stayed in my browser. Not affiliated with EBMUD.';
}

function renderShareCard(analysis) {
  const card = analysis.shareCard || {};
  const stat = card.stat || `${analysis.baselineGpd} gallons per day`;
  const dailyValue = stat.match(/^([\d,]+) gallons per day$/);
  return el('section', { class: 'share-card', 'data-testid': 'share-card' }, [
    el('div', { class: 'share-card-preview', role: 'group', 'aria-label': 'Shareable Mud Buddy summary card' }, [
      el('span', { class: 'share-card-eyebrow', text: card.eyebrow || 'Mud Buddy water use summary' }),
      el('h3', { text: card.title || 'I found a few things to check.' }),
      el('p', { text: card.body || 'My private report suggested a few things to check at home.' }),
      el('div', { class: 'share-card-stat' }, [
        el('strong', { text: stat }),
        el('span', { text: card.statLabel || 'normal daily use estimate' }),
        dailyValue ? el('span', { text: humanScale(Number(dailyValue[1].replaceAll(',', ''))) }) : null
      ]),
      el('small', { text: 'This summary leaves out your address, account number, file name, individual readings, and sign-in details.' })
    ]),
    el('div', { class: 'share-card-actions' }, [
      el('div', {}, [
        el('h3', { text: 'Share safely' }),
        el('p', { text: 'Send the short summary if you want to tell someone what you found.' })
      ]),
      el('div', { class: 'report-actions' }, [
        el('md-filled-tonal-button', { 'data-share-report': 'true', text: 'Share summary' }),
        el('md-outlined-button', { 'data-copy-summary': 'true', text: 'Copy summary' })
      ])
    ])
  ]);
}

function renderWeekendChecklist() {
  const items = [
    'Try each part of your sprinkler system and look for spray on pavement, runoff, broken sprinklers, or soggy spots.',
    'Do a toilet dye test on the toilets that get used most.',
    'Turn off anything using water inside or outside, then watch the water meter for movement.',
    'Keep a copy of this report and compare it with your next EBMUD bill.'
  ];
  const list = el('ul', { class: 'weekend-list' });
  for (const item of items) list.append(el('li', { text: item }));
  return el('section', { class: 'weekend-checklist-card' }, [
    el('h3', { text: 'This weekend' }),
    el('p', { text: 'If you only have 20 minutes, start here.' }),
    list
  ]);
}

function renderFixtureWorksheet(analysis) {
  const intro = analysis.baselineRising && analysis.baselineChange >= 30
    ? 'Your usual daily use has gone up, so start with the toilet dye test. Routines and watering changes are also worth checking.'
    : 'Start at the top when you have 20 minutes. These checks can help you follow up on a pattern clue.';
  const items = [
    'Put food coloring in the toilet tank and wait 15 minutes without flushing. If color appears in the bowl, check the rubber flap at the bottom of the tank.',
    'Turn off anything using water inside and outside and watch the meter for about 10 minutes. If it moves with everything off, look for more clues.',
    'Jiggle the toilet handle, check the valve and the chain on the rubber flap, and listen for hissing or refilling between flushes.',
    'Check faucets and showers for steady drips, including under sinks. Small drips add up between bills.'
  ];
  const list = el('ul', { class: 'worksheet-list' });
  for (const item of items) list.append(el('li', { text: item }));
  return el('section', { class: 'worksheet-card', 'data-testid': 'fixture-worksheet' }, [
    el('h3', { text: 'Check toilets, faucets, and the meter' }),
    el('p', { text: intro }),
    list,
    el('p', { class: 'tiny-disclaimer', text: 'These checks can show possible leak clues. For a diagnosis or inspection, ask a plumber. This worksheet stays in this browser.' })
  ]);
}

function renderHelpedSaveWorksheet(analysis) {
  const potential = analysis.totalOpportunityGallons > 0
    ? `About ${(Math.round(analysis.totalOpportunityGallons / 1000) * 1000).toLocaleString()} gallons of possible extra use are worth checking.`
    : 'Small, steady changes may help you save water.';
  const items = [
    'Write down the one check you finished first and what you found.',
    'Make another report after the next bill and compare your usual daily water use.',
    'If you tell neighbors what you found, share just the summary and keep the water use file private.'
  ];
  const list = el('ul', { class: 'worksheet-list' });
  for (const item of items) list.append(el('li', { text: item }));
  return el('section', { class: 'worksheet-card', 'data-testid': 'helped-save-worksheet' }, [
    el('h3', { text: 'See what your changes may save' }),
    el('p', { text: `${potential} Write down what you change and see how your next bill compares.` }),
    list,
    el('p', { class: 'tiny-disclaimer', text: 'These estimates suggest what to check. Your bill depends on water use at home, what EBMUD charges, and any drought rules. This worksheet stays in this browser.' })
  ]);
}

function renderEvidencePanel(analysis) {
  if (!Array.isArray(analysis.evidencePoints) || !analysis.evidencePoints.length) return null;
  const list = el('div', { class: 'evidence-grid' });
  for (const item of analysis.evidencePoints.slice(0, 4)) {
    list.append(el('article', {}, [
      el('span', { text: item.label }),
      el('strong', { text: withDailyScale(item.value, true) })
    ]));
  }
  return el('section', { class: 'evidence-card' }, [
    el('div', { class: 'section-title-row' }, [
      el('h3', { text: 'What Mud Buddy sees' }),
      el('p', { text: analysis.confidence?.reason || 'Pattern clues only.' })
    ]),
    el('p', { class: 'evidence-prompt', text: 'Compare these clues with changes at home, recent weather, and what you find when you check.' }),
    list
  ]);
}

function renderInsightList(analysis) {
  const supportingInsights = analysis.insights.slice(1);
  if (!supportingInsights.length) return null;
  const list = el('div', { class: 'insight-list' });
  for (const insight of supportingInsights) {
    list.append(el('article', {}, [
      iconGlyph(insight.icon),
      el('div', {}, [
        el('strong', { text: insight.title }),
        el('p', { text: withDailyScale(insight.text) })
      ])
    ]));
  }
  return el('section', { class: 'insight-panel' }, [
    el('h3', { text: 'Other clues' }),
    list
  ]);
}

function renderCsvNotes(analysis) {
  const notes = el('div', { class: 'usage-notes-body' });
  notes.append(el('p', { text: `${analysis.validRows} billing period${analysis.validRows === 1 ? '' : 's'} analyzed. ${analysis.invalidRows} row${analysis.invalidRows === 1 ? '' : 's'} skipped.` }));
  if (analysis.warnings.length) {
    const warningList = el('ul', { class: 'browser-warnings' });
    for (const warning of analysis.warnings.slice(0, 4)) warningList.append(el('li', { text: warning }));
    notes.append(warningList);
  }
  return el('section', { class: 'browser-warning-card', 'data-testid': 'data-quality' }, [
    el('h3', { text: 'Usage file notes' }),
    notes
  ]);
}

function renderMethodDetails(analysis) {
  const certaintyList = el('ul', { class: 'certainty-list' });
  const notes = Array.isArray(analysis.uncertaintyNotes) ? analysis.uncertaintyNotes : [];
  for (const note of notes.slice(0, 3)) certaintyList.append(el('li', { text: note }));
  return el('details', { class: 'method-details' }, [
    el('summary', { text: 'How Mud Buddy found these clues' }),
    el('p', { text: confidenceFor(analysis) }),
    el('p', { text: `Mud Buddy estimates your usual daily use from winter and spring bills, compares that with use in warmer months, and looks for changes over time. It shows when your use was highest and how many lines it skipped (${analysis.invalidRows}).` }),
    el('h4', { text: 'What would make this more certain' }),
    certaintyList,
    el('p', { text: 'Gallons per day (GPD) is an average over all the days in a bill. One bill can only show you what happened across those days.' }),
    el('p', { text: 'Use these pattern clues to decide what to check. For official answers about water use, bills, or savings, go to EBMUD.' })
  ]);
}

function renderGlossary() {
  return el('section', { class: 'glossary-card' }, [
    el('h3', { text: 'What these words mean' }),
    el('dl', {}, [
      el('dt', { text: 'Gallons per day (GPD)' }), el('dd', { text: 'The average water used each day during a bill.' }),
      el('dt', { text: 'Bathtubs and toilet flushes' }), el('dd', { text: 'For volume comparisons, Mud Buddy uses about 40 gallons per bathtub and 1.6 gallons per toilet flush.' }),
      el('dt', { text: 'Billing units (CCF)' }), el('dd', { text: 'Each EBMUD billing unit equals 748 gallons.' }),
      el('dt', { text: 'Normal daily use' }), el('dd', { text: 'An estimate of how much water you use each day when you water less outside.' }),
      el('dt', { text: 'Household average' }), el('dd', { text: 'The benchmark, or average for other households, shown in the file EBMUD gives you. Every household is different.' })
    ])
  ]);
}

function renderOfficialNextSteps() {
  const links = el('div', { class: 'browser-official-links' });
  for (const item of reportOfficialLinks) {
    links.append(el('a', { href: item.href, target: '_blank', rel: 'noreferrer', text: item.title }));
  }
  return el('article', { class: 'browser-official-card' }, [
    el('h3', { text: 'When to use EBMUD directly' }),
    el('p', { text: 'Go to EBMUD for help with your bill or account, rebates, outages, water pressure, water quality, bill assistance, or emergencies.' }),
    links
  ]);
}

function renderReportHeader(sourceLabel) {
  return el('div', { class: 'browser-report-head' }, [
    el('p', { class: 'overline', text: sourceLabel }),
    el('h2', { text: 'Your water use report is ready.' }),
    el('p', { text: 'Your file stays in this browser. Pattern clues only.' })
  ]);
}

function renderReportActions() {
  return el('div', { class: 'report-action-panel' }, [
    el('div', { class: 'report-actions' }, [
      el('md-filled-tonal-button', { id: 'analyzeAnother', 'data-testid': 'analyze-another', text: 'Choose another file' }),
      el('md-filled-tonal-button', { 'data-share-report': 'true', text: 'Share summary' }),
      el('md-outlined-button', { id: 'printReport', text: 'Print or save a copy' })
    ])
  ]);
}

function renderStartHere(analysis) {
  const snapshot = isShortSnapshot(analysis);
  const topInsight = snapshot ? {
    title: 'This is a short snapshot.',
    text: 'You can see how much water you used in these periods. Add more billing history to look for trends and seasonal patterns.'
  } : analysis.insights[0];
  return el('article', { class: 'browser-summary-card', 'data-testid': 'browser-summary' }, [
    el('h3', { text: topInsight.title }),
    el('p', { text: withDailyScale(topInsight.text) }),
    el('p', { class: 'report-caution', text: 'Use these pattern clues to decide what to check next. Go to EBMUD for official answers.' }),
    snapshot ? null : renderExpertNotes(analysis)
  ]);
}

function renderKeyNumbers(analysis) {
  const dailyUse = isShortSnapshot(analysis) ? [
    stat('Average of the periods shown', `${analysis.avgGpd} GPD`, 'kpi-observed-average', humanScale(analysis.avgGpd))
  ] : [
    stat('Normal daily use estimate', `${analysis.baselineGpd} GPD`, 'kpi-baseline', humanScale(analysis.baselineGpd)),
    stat('Outdoor watering clue', `${analysis.seasonalLift} GPD`, 'kpi-seasonal-lift', humanScale(analysis.seasonalLift, true))
  ];
  return el('section', { class: 'key-numbers-card' }, [
    el('div', { class: 'section-title-row' }, [
      el('h3', { text: 'Key numbers' }),
      el('p', { text: 'Daily water use is shown in gallons per day (GPD). For comparison, a bathtub holds about 40 gallons and a flush uses about 1.6 gallons.' })
    ]),
    el('div', { class: 'primary-kpis', 'data-testid': 'primary-kpis' }, [
      ...dailyUse,
      stat('Highest-use period', `${analysis.peakPeriod.gpd} GPD`, 'kpi-peak', humanScale(analysis.peakPeriod.gpd), analysis.peakPeriod.label)
    ]),
    el('div', { class: 'data-quality-card' }, [
      stat('Water used, in EBMUD billing units', `${analysis.totalCcf.toLocaleString()} CCF`, 'stat-total-ccf'),
      stat('About how many gallons you used', (Math.round(analysis.totalGallons / 1000) * 1000).toLocaleString(), 'stat-total-gallons')
    ])
  ]);
}

function renderCharts(analysis) {
  return el('div', { class: 'browser-chart-grid' }, [renderPeriodBars(analysis), renderSeasonChart(analysis), renderPeerBand(analysis)]);
}

function reportSections(analysis) {
  if (isShortSnapshot(analysis)) {
    return [renderStartHere(analysis), renderKeyNumbers(analysis), renderReportActions(), renderCsvNotes(analysis), renderOfficialNextSteps()];
  }
  return [
    renderAnswers(analysis),
    renderCharts(analysis),
    renderReportActions(),
    renderStartHere(analysis),
    renderDataStory(analysis),
    renderSavingsLab(analysis),
    renderInsightList(analysis),
    renderEvidencePanel(analysis),
    renderNextChecks(analysis),
    renderWeekendChecklist(),
    renderFixtureWorksheet(analysis),
    renderHelpedSaveWorksheet(analysis),
    renderShareCard(analysis),
    renderKeyNumbers(analysis),
    renderCsvNotes(analysis),
    renderMethodDetails(analysis),
    renderGlossary(),
    renderOfficialNextSteps()
  ].filter(Boolean);
}

export function renderBrowserReport(container, analysis, options = {}) {
  container.replaceChildren();
  const sourceLabel = options.sample ? 'Sample report' : 'Made from your water use file';
  const root = el('section', { class: 'browser-report', tabindex: '-1', 'data-testid': 'browser-report' });

  root.append(renderReportHeader(sourceLabel));
  for (const section of reportSections(analysis)) root.append(section);

  root.append(el('p', {
    class: 'browser-disclaimer',
    text: 'Pattern clues only. For a leak diagnosis or inspection, ask a plumber. For official answers about your water use or bill, contact EBMUD. Not affiliated with EBMUD.'
  }));
  container.append(root);
  root.focus({ preventScroll: true });
}
