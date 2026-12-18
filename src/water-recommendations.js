// Order checks by the strongest observed opportunity, then by effort.
// A bill cannot identify how much water an individual fixture or activity uses.
const timer = {
  id: 'watering-timer',
  title: 'Check your watering timer',
  effort: 'About 10 minutes, no tools.',
  steps: 'If you water outside, check for repeat starts, extra watering days and rain settings. Trim unnecessary minutes gradually.',
  done: 'the schedule fits your plants and you know when each zone runs.',
  help: 'Ask an irrigation professional if a valve keeps running.',
  resource: 'waterSmartGardener'
};

const zones = {
  id: 'watering-zones',
  title: 'Watch each watering zone',
  effort: 'About 3 minutes per zone, free to check. Repairs may cost.',
  steps: 'Run one sprinkler or drip zone at a time. Look for broken heads, mist, pooling and water on pavement.',
  done: 'water reaches the plants without pooling or runoff.',
  help: 'Ask an irrigation professional about broken pipes or stuck valves.',
  resource: 'waterSmartGardener'
};

const largeOutdoorUses = {
  id: 'large-warm-uses',
  title: 'Review other large warm-month uses',
  effort: 'About 10 minutes with your notes, no cost.',
  steps: 'If relevant, compare the high bills with pool or hot tub fills, automatic top-ups, new plants or more people at home.',
  done: 'you can explain the high bills or know which change to investigate.',
  help: 'Ask a pool professional about unexplained water loss or EBMUD about an unexplained bill.',
  resource: 'leaksHighBills'
};

const toilet = {
  id: 'toilet-dye',
  title: 'Try a toilet dye test',
  effort: 'About 15 minutes per toilet, food coloring if needed.',
  steps: 'Put a few drops of food coloring in the tank. Wait 15 minutes without flushing. Look for color in the bowl, then flush.',
  done: 'the bowl stays clear before flushing and the tank stops refilling.',
  help: 'Ask a plumber if color enters the bowl or the toilet keeps refilling.',
  resource: 'leaksHighBills'
};

const meter = {
  id: 'meter-stillness',
  title: 'Check whether the meter stays still',
  effort: 'About 10 minutes, no tools if the meter is safely accessible.',
  steps: 'Turn off taps and wait for appliances and other water uses to stop. Watch the meter’s reading for movement.',
  done: 'the meter stays still while nothing is running.',
  help: 'Ask a plumber if the meter moves when nothing is on. Ask EBMUD about meter or bill questions.',
  resource: 'leaksHighBills'
};

const fixtures = {
  id: 'fixtures-and-routines',
  title: 'Look for running water around the home',
  effort: 'About 10 minutes, no tools.',
  steps: 'Listen for toilets refilling. Look for steady drips at taps and showers or water under sinks. Compare with any new daily routines.',
  done: 'you know which fixtures stop running and which need attention.',
  help: 'Ask a plumber about persistent drips or hidden water.',
  resource: 'leaksHighBills'
};

const everyday = {
  id: 'everyday-uses',
  title: 'Start with showers and laundry',
  effort: 'A few minutes to plan, then a week of routines. No purchase.',
  steps: 'Notice the longest showers and the number of laundry loads. Try one comfortable change, such as a shorter shower or washing full loads.',
  done: 'you have a change that works for your home and can compare the next bill.',
  help: 'Ask EBMUD about conservation options or a plumber about fixture repairs.',
  resource: 'conservationRebates'
};

const keepChange = {
  id: 'keep-reduction',
  title: 'Keep doing what helped',
  effort: 'About 5 minutes, no equipment.',
  steps: 'Write down what changed, such as a repair, a new routine or a different watering schedule. If your household changed, account for that too.',
  done: 'you have a note about the lower-use period and can compare the next like-season bill.',
  help: 'Ask a plumber if a repaired fixture starts running again.',
  resource: 'leaksHighBills'
};

const nextBill = {
  id: 'next-bill',
  title: 'Compare your next like-season bill',
  effort: 'About 5 minutes with the next bill, no cost.',
  steps: 'Save this report. Compare gallons per day with the next bill from the same time of year.',
  done: 'you can explain the next reading or know what to check.',
  help: 'Contact EBMUD about a higher bill you cannot explain.',
  resource: 'leaksHighBills'
};

const watchHome = {
  id: 'watch-home',
  title: 'Watch for a new change',
  effort: 'About 5 minutes, no tools.',
  steps: 'Listen for unexpected toilet refills and look for drips. If a later bill rises, try a dye test or check the meter.',
  done: 'fixtures stop running when you finish using water.',
  help: 'Ask a plumber if fixtures keep running or the meter moves when nothing is on.',
  resource: 'leaksHighBills'
};

const reviewPeak = {
  id: 'review-high-bill',
  title: 'Put the highest-use bill in context',
  effort: 'About 10 minutes with your bills, no cost.',
  steps: 'Check the number of days covered and recall changes in showers, laundry, guests or repairs. Compare it with the next bill from that time of year.',
  done: 'you have a likely explanation or a specific unexplained change to check.',
  help: 'Ask EBMUD about an unexplained bill or a plumber about a suspected fixture problem.',
  resource: 'leaksHighBills'
};

export function buildRecommendationPlan(pattern, { irrigationLikely, seasonalLift, baselineRising }) {
  switch (pattern) {
    case 'seasonal':
      return {
        headline: 'Start with outdoor watering, if you water outside.',
        story: baselineRising
          ? 'The warm-month gap is larger than the cooler-month increase. Start with free outdoor checks if they fit your home. Pool fills and who was home may matter too.'
          : 'Start with free outdoor checks if they fit your home. Pool fills and changes in who was home can also explain warmer-month use.',
        brief: { title: timer.title, detail: 'If you water outside, start with the free settings checks.', proofKind: 'seasonal' },
        checks: [timer, zones, baselineRising ? toilet : seasonalLift >= 150 ? largeOutdoorUses : nextBill],
        shareFocus: 'I’ll compare my warmer-month use with what changed at home or outside.'
      };
    case 'rising':
      return {
        headline: 'Daily use is higher on later bills.',
        story: 'A daily increase can add up quickly. Check toilets and the meter before paying for repairs.',
        brief: { title: toilet.title, detail: 'Check toilets and the meter for clues about the daily increase.', proofKind: 'rising' },
        checks: [toilet, meter, irrigationLikely ? timer : fixtures],
        shareFocus: 'I’ll check why I may be using more water each day.'
      };
    case 'reduction':
      return {
        headline: 'Usage is lower than earlier periods.',
        story: 'That is a welcome change. If a repair or new habit helped, keep doing that and watch your next like-season bill.',
        brief: { title: keepChange.title, detail: 'Give yourself credit for changes that helped, and keep an eye on the next comparable bill.', proofKind: 'reduction' },
        checks: [keepChange, irrigationLikely ? timer : watchHome, nextBill],
        shareFocus: 'I’ll keep an eye on the lower use and remember what helped.'
      };
    case 'steady-high':
      return {
        headline: 'Steady use: start with everyday uses.',
        story: 'Household needs vary. Start with frequent uses you can comfortably adjust, such as showers or laundry.',
        brief: { title: everyday.title, detail: 'Look at the largest routine uses you can comfortably adjust.', proofKind: 'steady' },
        checks: [everyday, fixtures, nextBill],
        shareFocus: 'I’ll look at my everyday water use and see what fits my home.'
      };
    case 'variable':
      return {
        headline: 'Start with the changes between bills.',
        story: 'The bills vary enough to make the high readings worth a closer look. Match the timing to changes at home before spending money.',
        brief: { title: reviewPeak.title, detail: 'Recall what was different around the highest bill.', proofKind: 'peak' },
        checks: [reviewPeak, watchHome, nextBill],
        shareFocus: 'I’ll look at what changed around my higher-use bills.'
      };
    case 'steady':
      return {
        headline: 'Steady use can be normal.',
        story: 'Use your own steady history to watch for changes before spending money.',
        brief: { title: nextBill.title, detail: 'Keep your usual routine and use this report as a reference.', proofKind: 'steady' },
        checks: [nextBill, watchHome],
        shareFocus: 'I’ll use my own history to watch for changes.'
      };
    default:
      return {
        headline: 'This is a short snapshot.',
        story: 'Add more billing history to look for patterns.',
        brief: null,
        checks: [],
        shareFocus: 'I can look for patterns when I have more bills.'
      };
  }
}
