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
  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Water usage timeline chart' });
  svg.append(svgEl('rect', { width, height, rx: 18, fill: 'var(--chart-bg, #f8f7f3)' }));
  for (let i = 0; i <= 4; i += 1) {
    const y = pad + (i / 4) * (height - pad * 2);
    svg.append(svgEl('line', { x1: pad, y1: y, x2: width - pad, y2: y, stroke: 'var(--chart-grid, #e7ebef)', 'stroke-width': 1 }));
  }
  const baselineY = sy(analysis.baselineGpd);
  svg.append(svgEl('line', { x1: pad, y1: baselineY, x2: width - pad, y2: baselineY, stroke: 'var(--chart-baseline, #b7791f)', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.88 }));
  const baselineLabel = svgEl('text', { x: width - pad, y: baselineY - 9, fill: 'var(--chart-baseline, #b7791f)', 'font-size': 13, 'font-weight': 800, 'text-anchor': 'end' });
  baselineLabel.textContent = `normal ${analysis.baselineGpd} GPD`;
  svg.append(baselineLabel);
  const line = rows.map((row, index) => `${index === 0 ? 'M' : 'L'} ${sx(index).toFixed(1)} ${sy(row.gpd).toFixed(1)}`).join(' ');
  svg.append(svgEl('path', { d: line, fill: 'none', stroke: 'var(--chart-primary, #c96442)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const peakIndex = rows.reduce((bestIndex, row, index) => (row.gpd > rows[bestIndex].gpd ? index : bestIndex), 0);
  rows.forEach((row, index) => {
    svg.append(svgEl('circle', { cx: sx(index), cy: sy(row.gpd), r: index === peakIndex ? 8 : 5, fill: index === peakIndex ? 'var(--chart-primary, #c96442)' : 'var(--chart-dot, #7fced4)', stroke: '#ffffff', 'stroke-width': 2 }));
  });
  const peak = rows[peakIndex];
  const peakLabel = svgEl('text', { x: sx(peakIndex), y: Math.max(24, sy(peak.gpd) - 16), fill: 'var(--chart-primary, #c96442)', 'font-size': 13, 'font-weight': 800, 'text-anchor': peakIndex > rows.length - 4 ? 'end' : 'middle' });
  peakLabel.textContent = `peak ${peak.gpd} GPD`;
  svg.append(peakLabel);
  const label = svgEl('text', { x: pad, y: height - 15, fill: 'var(--chart-label, #5d6978)', 'font-size': 13, 'font-weight': 700 });
  label.textContent = 'GPD = gallons per day. Gold line = estimated normal daily use.';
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
    return `${analysis.confidence.label}: ${analysis.confidence.reason}`;
  }
  const warningLoad = analysis.warnings.length + analysis.invalidRows;
  if (analysis.validRows < 6 || warningLoad >= 3) return 'Limited data: treat the findings as prompts to review, not conclusions.';
  if (analysis.validRows >= 10 && warningLoad === 0) return 'Good signal: the usage file has enough clean billing history for useful pattern clues.';
  return 'Usable signal: compare the findings with household and yard context.';
}

function nextChecksFor(analysis) {
  if (Array.isArray(analysis.recommendedChecks) && analysis.recommendedChecks.length) {
    return analysis.recommendedChecks;
  }
  const checks = [];
  if (analysis.seasonalLift >= 45) {
    checks.push('Check irrigation first: run zones, look for overspray, stuck valves, runoff, broken heads, and thirsty planting areas.');
  } else {
    checks.push('Compare the highest-use period with weather, guests, laundry, showers, and any yard or controller changes.');
  }
  if (analysis.baselineRising && analysis.baselineChange >= 30) {
    checks.push('Run a toilet dye test and a meter-stillness check before assuming the increase is only lifestyle or irrigation.');
  } else if (analysis.baselineChange <= -25) {
    checks.push('Write down what changed: fixture repairs, controller settings, travel, landscaping, or conservation habits.');
  } else {
    checks.push('Use the normal daily use estimate as a reference point when the next bill arrives.');
  }
  if (analysis.invalidRows || analysis.warnings.length) {
    checks.push('Review usage file notes and billing-period length before comparing one period too literally.');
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
    el('p', { text: 'Start with the simple checks. The goal is to catch waste before the next bill.' }),
    list
  ]);
}

function renderDataStory(analysis) {
  if (!analysis.dataStory) return null;
  return el('section', { class: 'data-story-card' }, [
    el('p', { class: 'overline', text: 'Plain-English read' }),
    el('h3', { text: 'What is probably happening?' }),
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
    ? `Worth checking: about ${Math.round(analysis.totalOpportunityGallons / 1000).toLocaleString()}k gallons of possible extra use.`
    : 'No obvious waste pocket jumps out. Keep the baseline and watch the next bill.';
  return el('section', { class: 'savings-lab-card' }, [
    el('div', { class: 'section-title-row' }, [
      el('div', {}, [
        el('p', { class: 'overline', text: 'Water-saving clues' }),
        el('h3', { text: 'Where savings may be hiding' })
      ]),
      el('p', { text: subhead })
    ]),
    list,
    el('p', { class: 'tiny-disclaimer', text: 'These are investigation targets, not certified savings. Actual bills depend on rates, tiers, drought rules, household behavior, and what you find.' })
  ]);
}

function isShortSnapshot(analysis) {
  return analysis?.validRows <= 3;
}

export function buildShareText(analysis) {
  if (isShortSnapshot(analysis)) {
    return 'Mud Buddy summarized a short snapshot of my water use. More billing history is needed to look for patterns. Runs locally in the browser. Not affiliated with EBMUD.';
  }
  if (analysis?.shareCard?.shareText) return analysis.shareCard.shareText;
  return 'Mud Buddy helped me turn EBMUD usage data into a private water-saving checklist. Runs locally in the browser. Not affiliated with EBMUD.';
}

function renderShareCard(analysis) {
  const card = analysis.shareCard || {};
  return el('section', { class: 'share-card', 'data-testid': 'share-card' }, [
    el('div', { class: 'share-card-preview', role: 'group', 'aria-label': 'Shareable Mud Buddy summary card' }, [
      el('span', { class: 'share-card-eyebrow', text: card.eyebrow || 'Mud Buddy water-saving hunt' }),
      el('h3', { text: card.title || 'I found my first water-saving checks.' }),
      el('p', { text: card.body || 'A private browser-local report turned usage data into practical next checks.' }),
      el('div', { class: 'share-card-stat' }, [
        el('strong', { text: card.stat || `${analysis.baselineGpd} GPD` }),
        el('span', { text: card.statLabel || 'normal daily use estimate' })
      ]),
      el('small', { text: 'Public-safe summary. No address, account number, file name, raw rows, or EBMUD login data.' })
    ]),
    el('div', { class: 'share-card-actions' }, [
      el('div', {}, [
        el('h3', { text: 'Share safely' }),
        el('p', { text: 'Want to nudge neighbors without oversharing? Share the safe summary text, or print/save the report as a PDF.' })
      ]),
      el('div', { class: 'report-actions' }, [
        el('md-filled-tonal-button', { 'data-share-report': 'true', text: 'Share summary' }),
        el('md-outlined-button', { 'data-copy-summary': 'true', text: 'Copy share text' })
      ])
    ])
  ]);
}

function renderWeekendChecklist() {
  const items = [
    'Run irrigation zones and look for overspray, runoff, broken heads, or soggy spots.',
    'Do a toilet dye test on the toilets that get used most.',
    'Turn off water inside and outside, then watch the meter for movement.',
    'Print or save this report, then compare it with the next EBMUD bill.'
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
    ? 'Your baseline drifted upward, so start with the toilet dye test. That pattern is worth checking before assuming the change is only lifestyle or irrigation.'
    : 'Work top to bottom when you have 20 minutes. Each step is a pattern worth checking, not a diagnosis.';
  const items = [
    'Toilet dye test: drop food coloring in the tank, wait 15 minutes without flushing. Color in the bowl is a possible leak clue worth a flapper check.',
    'Meter-stillness check: turn off all water inside and outside, then watch the meter for about 10 minutes. Movement with everything off is worth checking.',
    'Look and listen: jiggle the handle, check the fill valve and flapper chain, and listen for hissing or refilling between flushes.',
    'Faucets and showers: check aerators, look under sinks, and note steady drips. Small drips add up across billing periods.'
  ];
  const list = el('ul', { class: 'worksheet-list' });
  for (const item of items) list.append(el('li', { text: item }));
  return el('section', { class: 'worksheet-card', 'data-testid': 'fixture-worksheet' }, [
    el('p', { class: 'overline', text: 'Local worksheet' }),
    el('h3', { text: 'Fixture and toilet checks' }),
    el('p', { text: intro }),
    list,
    el('p', { class: 'tiny-disclaimer', text: 'Possible leak clues only. Not a leak diagnosis, plumbing inspection, or official EBMUD finding. This worksheet stays in this browser.' })
  ]);
}

function renderHelpedSaveWorksheet(analysis) {
  const potential = analysis.totalOpportunityGallons > 0
    ? `This file holds about ${Math.round(analysis.totalOpportunityGallons / 1000).toLocaleString()}k gallons of potential extra use worth checking.`
    : 'No obvious waste pocket jumps out of this file, so treat small steady habits as the potential win.';
  const items = [
    'Write down the one check you finished first and what you found.',
    'Re-run this report after the next bill and compare the normal daily use estimate.',
    'Share only the public-safe summary text with neighbors; keep the usage file local.'
  ];
  const list = el('ul', { class: 'worksheet-list' });
  for (const item of items) list.append(el('li', { text: item }));
  return el('section', { class: 'worksheet-card', 'data-testid': 'helped-save-worksheet' }, [
    el('p', { class: 'overline', text: 'Local worksheet' }),
    el('h3', { text: 'Helped-save estimate' }),
    el('p', { text: `${potential} Log what you fix and let the next bill show what it may have helped save.` }),
    list,
    el('p', { class: 'tiny-disclaimer', text: 'Potential helped-save gallons are investigation targets, not certified savings. Actual bills depend on rates, tiers, drought rules, and household behavior. This worksheet stays in this browser.' })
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
      el('p', { text: analysis.confidence?.label ? `Confidence: ${analysis.confidence.label}` : 'Pattern clues, not diagnosis.' })
    ]),
    el('p', { class: 'evidence-prompt', text: 'Make this more certain by comparing these clues with household changes, recent weather, and quick field checks.' }),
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
    el('summary', { text: 'Confidence and method' }),
    el('p', { text: confidenceFor(analysis) }),
    el('p', { text: `How Mud Buddy decides this: it estimates normal daily use from winter and spring periods, compares warmer-season use against that estimate, checks whether the baseline is drifting, highlights the highest-use billing period, and reports ${analysis.invalidRows} skipped row${analysis.invalidRows === 1 ? '' : 's'} from this usage file.` }),
    el('h4', { text: 'What would make this more certain' }),
    certaintyList,
    el('p', { text: 'GPD is averaged across each billing period, so one usage period is not proof of what happened on one exact day.' }),
    el('p', { text: 'These are heuristic pattern clues. They are not EBMUD labels, normalized customer comparisons, leak diagnoses, billing findings, plumbing inspections, or certified conservation measurements.' })
  ]);
}

function renderGlossary() {
  return el('section', { class: 'glossary-card' }, [
    el('h3', { text: 'Quick glossary' }),
    el('dl', {}, [
      el('dt', { text: 'GPD' }), el('dd', { text: 'Gallons per day.' }),
      el('dt', { text: 'CCF' }), el('dd', { text: 'One billing unit. EBMUD rate materials define 1 CCF as 748 gallons.' }),
      el('dt', { text: 'Normal daily use' }), el('dd', { text: 'A rough baseline estimated from lower outdoor-watering periods.' }),
      el('dt', { text: 'Benchmark' }), el('dd', { text: 'The average-household benchmark included in your usage file, not an official normalized comparison.' })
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
    el('p', { text: 'Use official EBMUD resources for billing, outages, pressure, water quality, rebates, assistance, emergencies, or account actions. Mud Buddy only explains usage patterns.' }),
    links
  ]);
}

function renderReportHeader(sourceLabel) {
  return el('div', { class: 'browser-report-head' }, [
    el('div', {}, [
      el('p', { class: 'overline', text: sourceLabel }),
      el('h2', { text: 'Your water-saving briefing is ready.' }),
      el('p', { text: 'A practical read on what changed, where money may be leaking, and what to check next. Analyzed locally in this browser.' })
    ]),
    el('div', { class: 'report-action-panel' }, [
      el('p', { class: 'report-action-note', text: 'Local only. No upload.' }),
      el('div', { class: 'report-actions' }, [
        el('md-filled-tonal-button', { id: 'analyzeAnother', 'data-testid': 'analyze-another', text: 'Create another report' }),
        el('md-filled-tonal-button', { 'data-share-report': 'true', text: 'Share summary' }),
        el('md-outlined-button', { id: 'printReport', text: 'Print or save PDF' })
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
      el('p', { class: 'report-caution', text: 'Treat this like a smart first pass: useful pattern clues, not an official EBMUD finding.' }),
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
      el('p', { text: 'GPD means gallons per day.' })
    ]),
    el('div', { class: 'primary-kpis', 'data-testid': 'primary-kpis' }, [
      ...dailyUse,
      stat('Highest-use period', `${analysis.peakPeriod.label} (${analysis.peakPeriod.gpd} GPD)`, 'kpi-peak', true)
    ]),
    el('div', { class: 'data-quality-card' }, [
      stat('Water use in this file', `${analysis.totalCcf.toLocaleString()} CCF`, 'stat-total-ccf'),
      stat('Approx. gallons used', `${Math.round(analysis.totalGallons / 1000).toLocaleString()}k`, 'stat-total-gallons')
    ])
  ]);
}

function renderCharts(analysis) {
  return el('div', { class: 'browser-chart-grid' }, [
    el('div', { class: 'browser-chart-card' }, [
      el('div', { class: 'chart-card-head' }, [
        el('h3', { text: 'Water use over time' }),
        el('div', { class: 'report-chip-row chart-legend' }, [chip('Usage'), chip('Baseline'), chip('GPD')])
      ]),
      renderTimeline(analysis)
    ]),
    el('div', { class: 'browser-chart-card' }, [
      el('h3', { text: 'Average use by season' }),
      renderSeasonBars(analysis),
      el('p', { text: `Average-household benchmark in your usage file: ${analysis.peerComparison}.` })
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
  const sourceLabel = options.sample ? 'Sample usage file analyzed locally' : 'Usage file analyzed locally';
  const root = el('section', { class: 'browser-report material-card', tabindex: '-1', 'data-testid': 'browser-report' });

  root.append(renderReportHeader(sourceLabel));
  root.append(el('md-divider'));
  for (const section of reportSections(analysis)) root.append(section);

  root.append(el('p', {
    class: 'browser-disclaimer',
    text: 'Pattern clues only. Not a certified audit, leak diagnosis, billing decision, plumbing inspection, or official EBMUD analysis. Not affiliated with EBMUD.'
  }));
  container.append(root);
  root.focus({ preventScroll: true });
}
