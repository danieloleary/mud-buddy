import { reportOfficialLinks } from './official-resources.js';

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

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function stat(label, value, testid, primary = false) {
  return el('article', { class: primary ? 'browser-stat primary-stat' : 'browser-stat', 'data-testid': testid || '' }, [
    el('strong', { text: value }),
    el('span', { text: label })
  ]);
}

function renderTimeline(analysis) {
  const width = 900;
  const height = 300;
  const pad = 44;
  const rows = analysis.rows;
  const max = Math.max(240, ...rows.map((row) => row.gpd), ...rows.map((row) => row.avg || 0));
  const sx = (index) => pad + (index / Math.max(1, rows.length - 1)) * (width - pad * 2);
  const sy = (value) => height - pad - (value / max) * (height - pad * 2);
  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Water use over time, in gallons per day' });
  svg.append(svgEl('rect', { width, height, rx: 18, fill: 'var(--chart-bg, #f8f7f3)' }));
  for (let i = 0; i <= 4; i += 1) {
    const y = pad + (i / 4) * (height - pad * 2);
    svg.append(svgEl('line', { x1: pad, y1: y, x2: width - pad, y2: y, stroke: 'var(--chart-grid, #e7ebef)', 'stroke-width': 1 }));
  }
  const baselineY = sy(analysis.baselineGpd);
  svg.append(svgEl('line', { x1: pad, y1: baselineY, x2: width - pad, y2: baselineY, stroke: 'var(--chart-baseline, #b7791f)', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.88 }));
  const baselineLabel = svgEl('text', { x: width - pad, y: baselineY - 9, fill: 'var(--chart-baseline, #b7791f)', 'font-size': 13, 'font-weight': 800, 'text-anchor': 'end' });
  baselineLabel.textContent = `Normal use ${analysis.baselineGpd} GPD`;
  svg.append(baselineLabel);
  const line = rows.map((row, index) => `${index === 0 ? 'M' : 'L'} ${sx(index).toFixed(1)} ${sy(row.gpd).toFixed(1)}`).join(' ');
  svg.append(svgEl('path', { d: line, fill: 'none', stroke: 'var(--chart-primary, #c96442)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const peakIndex = rows.reduce((bestIndex, row, index) => (row.gpd > rows[bestIndex].gpd ? index : bestIndex), 0);
  rows.forEach((row, index) => {
    svg.append(svgEl('circle', { cx: sx(index), cy: sy(row.gpd), r: index === peakIndex ? 8 : 5, fill: index === peakIndex ? 'var(--chart-primary, #c96442)' : 'var(--chart-dot, #7fced4)', stroke: '#ffffff', 'stroke-width': 2 }));
  });
  const peak = rows[peakIndex];
  const peakLabel = svgEl('text', { x: sx(peakIndex), y: Math.max(24, sy(peak.gpd) - 16), fill: 'var(--chart-primary, #c96442)', 'font-size': 13, 'font-weight': 800, 'text-anchor': peakIndex > rows.length - 4 ? 'end' : 'middle' });
  peakLabel.textContent = `Highest use ${peak.gpd} GPD`;
  svg.append(peakLabel);
  const label = svgEl('text', { x: pad, y: height - 15, fill: 'var(--chart-label, #5d6978)', 'font-size': 13, 'font-weight': 700 });
  label.textContent = 'Gallons per day (GPD). The gold line shows your estimated normal use.';
  svg.append(label);
  return svg;
}

function renderSeasonBars(analysis) {
  const wrapper = el('div', { class: 'season-bars', 'aria-label': 'Season average gallons per day' });
  const max = Math.max(1, ...Object.values(analysis.seasonAverages));
  for (const [season, value] of Object.entries(analysis.seasonAverages)) {
    const row = el('div', { class: 'season-row' });
    row.append(el('span', { text: season }));
    const bar = el('i');
    bar.style.width = `${Math.max(6, (value / max) * 100)}%`;
    row.append(el('b', {}, [bar]));
    row.append(el('strong', { text: `${value} GPD` }));
    wrapper.append(row);
  }
  return wrapper;
}

function chip(label) {
  return el('md-assist-chip', { label });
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
  for (const note of analysis.expertNotes.slice(0, 3)) list.append(el('li', { text: note }));
  return list;
}

function renderActionBrief(analysis) {
  const brief = analysis.actionBrief;
  if (!brief) return null;
  return el('section', { class: 'action-brief-card' }, [
    el('div', {}, [
      el('p', { class: 'overline', text: brief.label }),
      el('h3', { text: brief.title }),
      el('p', { text: brief.detail })
    ]),
    el('strong', { text: brief.proof })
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
    el('p', { text: analysis.dataStory })
  ]);
}

function renderSavingsLab(analysis) {
  const list = el('div', { class: 'savings-opportunity-list' });
  for (const item of (analysis.savingsOpportunities || []).slice(0, 3)) {
    list.append(el('article', { class: 'savings-opportunity' }, [
      el('span', { text: item.title }),
      el('strong', { text: item.gallons }),
      el('p', { text: item.detail }),
      el('em', { text: item.action })
    ]));
  }
  const subhead = analysis.totalOpportunityGallons > 0
    ? `About ${(Math.round(analysis.totalOpportunityGallons / 1000) * 1000).toLocaleString()} gallons of possible extra use are worth checking.`
    : 'Use this report as a starting point when you look at your next bill.';
  return el('section', { class: 'savings-lab-card' }, [
    el('div', { class: 'section-title-row' }, [
      el('h3', { text: 'Where you might save water' }),
      el('p', { text: subhead })
    ]),
    list,
    el('p', { class: 'tiny-disclaimer', text: 'These are estimates to help you decide what to check. Your bill depends on how much water you use, what EBMUD charges, any drought rules, and what you find.' })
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
  return el('section', { class: 'share-card', 'data-testid': 'share-card' }, [
    el('div', { class: 'share-card-preview', role: 'group', 'aria-label': 'Shareable Mud Buddy summary card' }, [
      el('span', { class: 'share-card-eyebrow', text: card.eyebrow || 'Mud Buddy water use summary' }),
      el('h3', { text: card.title || 'I found a few things to check.' }),
      el('p', { text: card.body || 'My private report suggested a few things to check at home.' }),
      el('div', { class: 'share-card-stat' }, [
        el('strong', { text: card.stat || `${analysis.baselineGpd} gallons per day` }),
        el('span', { text: card.statLabel || 'normal daily use estimate' })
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
      el('strong', { text: item.value })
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
        el('p', { text: insight.text })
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
    el('div', {}, [
      el('p', { class: 'overline', text: sourceLabel }),
      el('h2', { text: 'Your water use report is ready.' }),
      el('p', { text: 'See what your bills show about how much water you used.' })
    ]),
    el('div', { class: 'report-action-panel' }, [
      el('p', { class: 'report-action-note', text: 'Your file stays in this browser.' }),
      el('div', { class: 'report-actions' }, [
        el('md-filled-tonal-button', { id: 'analyzeAnother', 'data-testid': 'analyze-another', text: 'Choose another file' }),
        el('md-filled-tonal-button', { 'data-share-report': 'true', text: 'Share summary' }),
        el('md-outlined-button', { id: 'printReport', text: 'Print or save a copy' })
      ])
    ])
  ]);
}

function renderStartHere(analysis) {
  const snapshot = isShortSnapshot(analysis);
  const topInsight = snapshot ? {
    icon: 'query_stats',
    title: 'This is a short snapshot.',
    text: 'You can see how much water you used in these periods. Add more billing history to look for trends and seasonal patterns.'
  } : analysis.insights[0];
  return el('article', { class: 'browser-summary-card', 'data-testid': 'browser-summary' }, [
    iconGlyph(topInsight.icon),
    el('div', {}, [
      el('span', { text: 'Start here' }),
      el('h3', { text: topInsight.title }),
      el('p', { text: topInsight.text }),
      el('p', { class: 'report-caution', text: 'Use these pattern clues to decide what to check next. Go to EBMUD for official answers.' }),
      snapshot ? null : renderExpertNotes(analysis)
    ])
  ]);
}

function renderKeyNumbers(analysis) {
  const dailyUse = isShortSnapshot(analysis) ? [
    stat('Average of the periods shown', `${analysis.avgGpd} GPD`, 'kpi-observed-average', true)
  ] : [
    stat('Normal daily use estimate', `${analysis.baselineGpd} GPD`, 'kpi-baseline', true),
    stat('Outdoor watering clue', `${analysis.seasonalLift} GPD`, 'kpi-seasonal-lift', true)
  ];
  return el('section', { class: 'key-numbers-card' }, [
    el('div', { class: 'section-title-row' }, [
      el('h3', { text: 'Key numbers' }),
      el('p', { text: 'Daily water use is shown in gallons per day (GPD).' })
    ]),
    el('div', { class: 'primary-kpis', 'data-testid': 'primary-kpis' }, [
      ...dailyUse,
      stat('Highest-use period', `${analysis.peakPeriod.label} (${analysis.peakPeriod.gpd} GPD)`, 'kpi-peak', true)
    ]),
    el('div', { class: 'data-quality-card' }, [
      stat('Water used, in EBMUD billing units', `${analysis.totalCcf.toLocaleString()} CCF`, 'stat-total-ccf'),
      stat('About how many gallons you used', (Math.round(analysis.totalGallons / 1000) * 1000).toLocaleString(), 'stat-total-gallons')
    ])
  ]);
}

function renderCharts(analysis) {
  return el('div', { class: 'browser-chart-grid' }, [
    el('div', { class: 'browser-chart-card' }, [
      el('div', { class: 'chart-card-head' }, [
        el('h3', { text: 'Water use over time' }),
        el('div', { class: 'report-chip-row chart-legend' }, [chip('Water use'), chip('Normal use')])
      ]),
      renderTimeline(analysis)
    ]),
    el('div', { class: 'browser-chart-card' }, [
      el('h3', { text: 'Average use by season' }),
      renderSeasonBars(analysis),
      el('p', { text: analysis.peerComparison })
    ])
  ]);
}

function reportSections(analysis) {
  if (isShortSnapshot(analysis)) {
    return [renderStartHere(analysis), renderKeyNumbers(analysis), renderCsvNotes(analysis), renderOfficialNextSteps()];
  }
  return [
    renderStartHere(analysis),
    renderActionBrief(analysis),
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
    renderCharts(analysis),
    renderCsvNotes(analysis),
    renderMethodDetails(analysis),
    renderGlossary(),
    renderOfficialNextSteps()
  ].filter(Boolean);
}

export function renderBrowserReport(container, analysis, options = {}) {
  container.replaceChildren();
  const sourceLabel = options.sample ? 'Sample report' : 'Made from your water use file';
  const root = el('section', { class: 'browser-report material-card', tabindex: '-1', 'data-testid': 'browser-report' });

  root.append(renderReportHeader(sourceLabel));
  root.append(el('md-divider'));
  for (const section of reportSections(analysis)) root.append(section);

  root.append(el('p', {
    class: 'browser-disclaimer',
    text: 'Pattern clues only. For a leak diagnosis or inspection, ask a plumber. For official answers about your water use or bill, contact EBMUD. Not affiliated with EBMUD.'
  }));
  container.append(root);
  root.focus({ preventScroll: true });
}
