# Mud Buddy report display specification

Use this display contract for the browser report on GitHub Pages and for
renderers on ChatGPT Sites, Muse, and other surfaces. Start with the existing
Mud Buddy analysis results. Keep their values, context, and privacy rules
consistent across renderers.

## The four answers

Present these cards in order immediately after the report header. Each card has
one question, a finding headline, and the supporting detail it needs.

| Question | Required content |
| --- | --- |
| Am I normal? | `baselineGpd` as the estimated normal daily use, a large number, gallons per day, a bathtub or flush comparison with a countable pictogram, and the file's `peerComparison` when available. Household circumstances vary. |
| When do I peak? | The full month and year from `peakPeriod`, its gallons per day, how far above normal it was, human comparisons for both figures, and the timing clue from `depth.peakAnatomy`. Use the same pictogram unit and grouping as normal use when possible. |
| What changed? | The signed `baselineChange` between later and earlier bills, direction in plain words, and a human comparison. For changes under 10 gallons per day in either direction, describe use as about the same. When supported, `depth.baselineDrift` compares the matching cooler seasons in the two windows. |
| What do I check first? | The `actionBrief` mirrors the first structured recommendation. Use the amber accent and a human-scale reason for the check. The change answer or season chart carries the full numerical evidence. |

The estimate and the later-versus-earlier comparison retain their current
analysis definitions. A change between billing periods is a pattern clue.
Household context and checks at home can help explain it.

Immediately follow the four answers with the period bars, seasonal
decomposition beside the season bars, and peer band when the file supports
it. Present the prioritized checklist before the what-if savings estimates.
Each item includes a title, estimated time and cost, steps, observable
completion criteria, and a condition for seeking professional help. The
condition is the summary of a disclosure containing the relevant official
EBMUD link. The first item is the check with the strongest evidence of a
meaningful change that the homeowner can investigate with little effort.

Continue with additional pattern clues when available, a redacted share
summary and report controls, file notes and total water used, method,
glossary, and official resources. Give each fact a primary location.
Charts retain the values needed for direct labels, and a share summary
retains its scenario conditions and volume when read independently.

Use expandable details for official follow-up, alternative what-if
scenarios, supporting patterns, method, and glossary. Give each disclosure
a plain summary and a 52 px touch target. Keep section gaps larger than gaps
between related cards. Preserve the reading order, visible summary, and
load-bearing details in print.

With one to three usable billing periods, show a short snapshot with the
observed average, highest observed reading, totals, file notes, a prompt to
gather more bills, report controls, and official resources. Comparative
findings, recommendations, and what-if estimates require more history.

## Derived evidence and priorities

Use the normalized gallons-per-day values from the local usage file. The
analysis calculates the following additional information in
`src/water-analysis.js` and assembles the practical checklist in
`src/water-recommendations.js`. Every value is a household pattern clue.

- **Seasonal decomposition.** `depth.seasonal` contains the arithmetic mean
  of winter and spring bills (a rough indoor-use starting point that
  includes any outdoor water) and the mean of summer and fall. The existing
  `seasonalLift` is the positive rounded difference between those means.
  Both parts of the year must be observed. Keep the usual-use estimate
  based on the recent cooler bills in the first answer. The seasonal chart
  describes the pooled cooler bills.
- **Possible seasonal outdoor share.** With at least two bills from each
  part of the year, estimate the warm-bill volume as the sum of Customer GPD
  multiplied by read-period days. Subtract the pooled cooler daily rate
  multiplied by the warm-bill days, floor that difference at zero, and
  divide by the sum of Customer GPD times days across all bills. Show the
  positive share when the outdoor-check pattern is supported. Round it
  to the nearest five percentage points (or say under 5% or almost all near
  the extremes). Say “give or take” and condition the estimate on the
  warmer-month extra having come from outside. Pool fills, household
  occupancy, weather, and indoor uses can also create the seasonal gap.
  Billing totals cannot measure individual outdoor or indoor uses.
- **Cooler-season drift.** Use the earliest and latest third of the rows
  (rounded down to whole bills, at least one each). Compare only winter
  and spring seasons present in both windows. Average GPD within each
  common season, then give those season means equal weight in each window.
  Require at least two usable matching-season bills in each window. Round
  both rates to gallons per day, subtract the earlier rate from the later
  rate, and calculate the percentage change from the earlier rounded rate
  when it is positive. Describe the earlier and later rates and their human
  comparisons. Retain the signed all-bill `baselineChange` above this detail.
- **Peak context.** Keep the observed peak's date and difference from
  `baselineGpd` in its answer card. When at least two other bills occur in
  the same warmer or cooler part of the year, compare the peak with their
  daily-use mean. Show its rounded percentage above that mean when the mean
  is positive and the difference is at least five percent. Explain whether
  the timing fits a supported warmer-month lift, occurred in the cooler
  months, or needs more seasonal history.
- **Household reference trend.** Where the export supplies positive,
  finite household averages, calculate the per-bill ratio of Customer GPD
  to Average Households GPD. Apply the matching-season method across all
  four seasons to the earliest and latest third, with at least two matched
  bills in each window. Average ratios within each common season, give the
  common seasons equal weight, and round to percentages of the household
  average. State the earlier and later percentages. When their difference
  reaches five percentage points, state the direction and number of points.
  Show the trend under the peer band when present, or under the normal-use
  comparison if the file supplies only the household average.

### Choose a recommendation plan

The order is driven by the observations and the effort to investigate them.
A modelled reduction is a what-if estimate for a group of related checks.
The file has no fixture-by-fixture breakdown from which to calculate savings
for an individual action.

| Pattern | First checks in order |
| --- | --- |
| Later bills lower by at least 25 gallons per day, or at least 10 and 15% | Recognize the observed reduction. Record the repair, habit or household change if known. Watch for a return of the higher use and compare the next like-season bill. If a marked warm gap remains, review the timer. |
| Positive seasonal lift of at least 45 gallons per day, or a warm peak at least 75 above normal with lift at least 18% of the cooler mean. Both groups have at least two bills. | Check the watering timer, then observe the zones if the household waters outdoors. A gap of at least 150 gallons per day also warrants reviewing other large uses such as pool fills, if relevant. |
| Later bills higher by at least 30 gallons per day, or at least 10 and 18%. Where cooler drift is supported, require the same meaningful increase in the matched cooler rates. | Try the toilet dye test, check meter stillness, then the fixtures or a timer if a seasonal clue is also present. |
| Both seasonal and daily increases supported | Compare the daily sizes of the warm gap and matched cooler increase. Start with outdoor checks if the warm gap is larger, plus a fixture check. Otherwise start with fixtures and follow with a timer check. |
| Flat use above 115% of the file's valid household average | Review frequent household uses such as showers and laundry, check fixtures, and compare the next bill. Household needs vary. |
| Relatively steady use with little seasonal lift | Use the household's own history and watch for new changes. |
| Other variable use or a peak at least 40 gallons per day above normal | Put the highest bill in context, watch for changes, and compare the next like-season bill. |
| One to three bills | Gather more billing history. |

Use the existing variability tests for flat and erratic use. A claim that
recent warmer-season use is higher additionally requires a rise of at least
10 gallons per day in matching warmer seasons and relatively stable matching
cooler seasons. The plan does not identify why use changed.

The `recommendations` array retains the ordered IDs, title, effort, steps,
completion criteria, escalation condition, and official-resource key. The
first answer and checklist use this same plan. Use guidance from the
[official EBMUD resources in AGENTS.md](../AGENTS.md#official-ebmud-resources)
for irrigation, conservation, leak and billing questions.

## Chart-spec JSON schema (version 1.0)

Pass a B2 chart spec from the data and story stage to the display renderer.
The `title` is the finding headline, `subtitle` spells out the measurement,
`data` supplies values, `annotations` ties labels and context to those values,
and `humanScale` explains the volume in familiar terms. Renderers must reject
specs that fail the schema or the display rules below.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "specVersion", "story", "chart", "metric", "title", "subtitle",
    "data", "annotations", "humanScale", "tone", "privacy"
  ],
  "properties": {
    "specVersion": { "const": "1.0" },
    "story": { "type": "string", "pattern": "\\S" },
    "chart": {
      "enum": [
        "normal-use-card", "daily-pictograms", "period-bars", "season-bars", "peer-band",
        "baseline-line", "tier-gauge", "hourly-heat/strip"
      ]
    },
    "metric": { "type": "string", "pattern": "\\S" },
    "title": { "type": "string", "pattern": "\\S" },
    "subtitle": { "type": "string", "pattern": "\\S" },
    "data": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "required": ["value"],
        "properties": {
          "period": { "type": "string", "pattern": "\\S" },
          "label": { "type": "string", "pattern": "\\S" },
          "value": { "type": "number" },
          "band": { "type": "string", "pattern": "\\S" },
          "low": { "type": "number" },
          "high": { "type": "number" },
          "humanScale": { "type": "string", "pattern": "\\S" }
        }
      }
    },
    "annotations": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["at", "label"],
        "properties": {
          "at": { "type": "string", "pattern": "\\S" },
          "label": { "type": "string", "pattern": "\\S" },
          "value": { "type": "number" }
        }
      }
    },
    "humanScale": { "type": "string", "pattern": "\\S" },
    "tone": { "type": "string", "pattern": "\\S" },
    "privacy": { "enum": ["private", "public"] }
  },
  "allOf": [
    {
      "if": { "properties": { "metric": { "const": "gpd" } } },
      "then": { "properties": { "subtitle": { "pattern": "[Gg]allons per day" } } }
    },
    {
      "if": { "properties": { "chart": { "const": "period-bars" } } },
      "then": {
        "properties": {
          "data": { "minItems": 4, "maxItems": 18, "items": { "required": ["period", "value", "band"] } }
        }
      }
    }
  ]
}
```

### Validation rules

- Supply a concise finding in `title`, such as "September 2026 was the
  highest-use bill." A generic title such as "Water usage chart" is invalid.
  Spell out the unit in `subtitle`. Use `gpd` (gallons per day) for bill and
  seasonal comparisons because it allows comparison across different bill
  lengths. Pair billing units (CCF) with money, and print the applicable EBMUD
  rate date on money charts.
- Use finite values from the analysis. Water volumes and bar values are
  nonnegative. Signed differences keep their sign. Use plain month names in
  visible labels, even when `period` uses the `YYYY-MM` form.
- Provide `annotations` for context events when available. Use an empty array
  when there are no events or labels to add. Use `at` to locate the event, bill,
  season, or reference line. For period bars, include the normal-use line's
  value and direct labels for the peak and most recent visible bars. Label a
  shared peak and most recent bar once. Add supported pattern annotations
  using the chart grammar below. Never invent a household event.
- Supply `humanScale` for the finding. Every visible gallons-per-day value
  also needs a nearby human comparison. Data points can carry their own
  `humanScale` when the renderer displays individual values. A renderer may
  format the comparisons from the supplied values using the rule below.
- Use the `educate` tone for pattern clues and celebrate supported reductions
  respectfully. Avoid shame, diagnoses, and any suggestion of EBMUD affiliation.
  Route official account, billing, safety, and other official matters to EBMUD.
- Charts require comparative history. The `normal-use-card` contains an
  estimate from multiple bills. Period bars contain the most recent four to
  18 usable bills. `peer-band` requires the file's own household benchmark
  columns and relevant comparative readings. `hourly-heat/strip` requires
  smart-meter readings rather than billing totals.
- Public specs must apply the existing redaction and bucketing rules before
  rendering. Use `privacy: "private"` for the browser-local report and
  `privacy: "public"` for a redacted shareable summary. Neither mode includes
  household identifiers, raw usage rows, local paths, or sign-in data. See the
  [public sharing checklist](public-sharing-checklist.md).

## Chart grammar

### Period bars

Use one vertical bar for each billing period and a zero-based scale. Use the
same scale for the normal-use line. Label that amber line "Normal use" on the
line itself. Label the peak in reservoir blue and the most recent bill
on or above their respective bars with a direct connection to the bar. Show
values and human comparisons for those two bars only. Show year ticks as plain
text under the bars. Each accessible bar label can include its full period,
value, and human comparison.

Use at most the last 18 periods. When older bills exist, state the first month
shown and the approximate average gallons per day of the earlier analyzed
periods, with a human comparison. The peak card still covers the entire file.
When its peak occurred outside the visible window, identify the plotted peak
as the peak shown.

### Season bars

Pair winter with summer and spring with fall on the same zero-based scale.
Put the season name, daily value, and human comparison directly above each
bar. Use "Summer watering season" when the repeated warmer and cooler bills
support the outdoor-check pattern. When both winter and summer have bills, show the signed
difference between their displayed averages in gallons per day and a human
comparison. Describe the actual `seasonalLift` separately as summer and fall
compared with winter and spring. Household context can help explain the
difference. When there is no positive lift, describe the warmer-month use as
about the same or lower. Identify seasons without bills, and only describe a
warmer-versus-cooler comparison when both have observations.

### Peer band

Use the Average Households GPD and Top 20% GPD fields supplied in the usage
file. Use only matching readings with both finite values, a positive average,
and a nonnegative top-20% value at or below the average. Omit the band when
there are no such bills. Average Customer GPD and each reference across that
same set of bills, round to the nearest gallon, and state how many bills
the comparison covers.

Mark each value on a shared zero-based reference range from efficient
households (top 20%) to average households. Directly label the user's marker
"You" and each of the three values with a human comparison. Household size,
occupancy, and outdoor use vary, so the band provides context. The `peerComparison` sentence averages the per-bill ratios wherever the
household average is positive and finite. Distinguish that comparison from
the band of averages and the matching-season trend. If no valid average
is available, show that there is too little usable comparison information.
Use only the file's references and describe how household circumstances vary.

### Pictogram rows

Use the `normal-use-card` findings to render `daily-pictograms` for normal
and peak use. Use inline SVG silhouettes of bathtubs, or toilet flushes for
positive daily volumes under 40 gallons. Put the rounded count in words
beside or immediately above the pictures. The text supplies the meaning to
screen readers. Hide the decorative silhouettes from assistive technology.

Use at most eight icons in a row. Choose the smallest group of 1, 2, 5, 10,
20, 50, and so on that fits the rounded count within the cap. Label grouped
rows plainly, such as "Each picture represents 10 bathtubs." When both
readings use the same unit, share the larger reading's grouping and slot
count. Include one extra ghosted slot where the cap allows it. Fill the
rounded count proportionally to the group's size, including partial icons.
Keep remaining silhouettes outlined and unfilled.

### Annotated billing periods

Label the peak and most recent bill with their month, year, value, and
human comparison. The existing analysis direction can support an additional
step annotation when the plotted readings show it. Require at least three
visible bills before and three after the candidate transition. For an
increase, require `baselineRising`, a change of at least 10 gallons per day,
and every following bill at least 10 gallons per day above the preceding
three bills' maximum. For a reduction, require a change at or below -10
gallons per day and every following bill at least 10 below the preceding
three bills' minimum. Use the first qualifying transition. Label it "Use
stepped up here and stayed up in the bills shown" or the corresponding
downward wording. With a positive `seasonalLift` and both warmer and cooler
observations in the plot, mark the highest warmer-month bill shown.
Combine labels at the same bar. Treat these as timing clues and never
attribute the transition to a leak, occupancy, or irrigation without
household evidence.

## Worked examples

Each example is a complete version 1.0 spec using fabricated billing data.

### Normal-use card

```json
{
  "specVersion": "1.0",
  "story": "normal-use",
  "chart": "normal-use-card",
  "metric": "gpd",
  "title": "Your normal use is about 162 gallons per day.",
  "subtitle": "Gallons per day, estimated normal use",
  "data": [
    { "label": "Normal daily use estimate", "value": 162 }
  ],
  "annotations": [
    { "at": "normal-use", "label": "For bills with a household average, your use averaged 92% of that number." }
  ],
  "humanScale": "That is about 4 bathtubs a day.",
  "tone": "educate",
  "privacy": "private"
}
```

### Period bars

```json
{
  "specVersion": "1.0",
  "story": "peak-period",
  "chart": "period-bars",
  "metric": "gpd",
  "title": "September 2026 was the highest-use bill.",
  "subtitle": "Gallons per day, per billing period",
  "data": [
    { "period": "2026-05", "value": 175, "band": "spring" },
    { "period": "2026-07", "value": 230, "band": "summer" },
    { "period": "2026-09", "value": 249, "band": "fall", "humanScale": "About 6 bathtubs a day" },
    { "period": "2026-11", "value": 190, "band": "fall", "humanScale": "About 5 bathtubs a day" }
  ],
  "annotations": [
    { "at": "normal-use", "label": "Normal use", "value": 162 },
    { "at": "2026-09", "label": "Peak" },
    { "at": "2026-11", "label": "Most recent" }
  ],
  "humanScale": "Peak use was about 6 bathtubs a day. The most recent bill was about 5 bathtubs a day.",
  "tone": "educate",
  "privacy": "private"
}
```

### Season bars

```json
{
  "specVersion": "1.0",
  "story": "summer-lift",
  "chart": "season-bars",
  "metric": "gpd",
  "title": "Warmer months averaged 60 more gallons per day.",
  "subtitle": "Average gallons per day by season",
  "data": [
    { "label": "Winter", "band": "winter", "value": 146, "humanScale": "About 3.5 bathtubs a day" },
    { "label": "Spring", "band": "spring", "value": 173, "humanScale": "About 4.5 bathtubs a day" },
    { "label": "Summer watering season", "band": "summer", "value": 239, "humanScale": "About 6 bathtubs a day" },
    { "label": "Fall", "band": "fall", "value": 196, "humanScale": "About 5 bathtubs a day" }
  ],
  "annotations": [
    { "at": "summer", "label": "Summer watering season" },
    { "at": "warmer-months", "label": "Summer and fall compared with winter and spring", "value": 60 }
  ],
  "humanScale": "That is about 1.5 extra bathtubs a day compared with winter and spring.",
  "tone": "educate",
  "privacy": "private"
}
```

### Peer band

```json
{
  "specVersion": "1.0",
  "story": "peer-position",
  "chart": "peer-band",
  "metric": "gpd",
  "title": "Your use falls within the file’s household reference band.",
  "subtitle": "Average gallons per day across four bills with both benchmarks, rounded",
  "data": [
    { "label": "You", "value": 140, "humanScale": "About 3.5 bathtubs a day" },
    { "label": "Average households", "value": 180, "humanScale": "About 4.5 bathtubs a day" },
    { "label": "Efficient households (top 20%)", "value": 100, "humanScale": "About 2.5 bathtubs a day" }
  ],
  "annotations": [
    { "at": "efficient", "label": "Lower reference from the file", "value": 100 },
    { "at": "average", "label": "Upper reference from the file", "value": 180 },
    { "at": "you", "label": "You", "value": 140 }
  ],
  "humanScale": "Your use averaged about 3.5 bathtubs a day. The file references span about 2.5 to 4.5 bathtubs a day.",
  "tone": "educate",
  "privacy": "private"
}
```

### Daily pictograms

```json
{
  "specVersion": "1.0",
  "story": "daily-volume",
  "chart": "daily-pictograms",
  "metric": "gpd",
  "title": "The peak bill used about five times your estimated normal day.",
  "subtitle": "Gallons per day, estimated normal use and peak bill",
  "data": [
    { "label": "Normal use", "value": 421, "humanScale": "About 11 bathtubs a day" },
    { "label": "Peak", "value": 2082, "humanScale": "About 52 bathtubs a day" }
  ],
  "annotations": [
    { "at": "normal-use", "label": "Each picture represents 10 bathtubs" },
    { "at": "peak", "label": "Each picture represents 10 bathtubs" }
  ],
  "humanScale": "About 11 bathtubs a day normally and about 52 at the peak.",
  "tone": "educate",
  "privacy": "private"
}
```

Both rows contain seven slots. Fill 1.1 and 5.2 icons, respectively, with
the remaining parts outlined. Label the volumes directly.

## Type, palette, and accessibility

Use the [Mud Buddy design tokens](../DESIGN.md). Inter is the typeface, with
700 weight for display text and 400 for regular body text. Use a single column of cards on a phone, with
paired comparisons inside charts, and a comfortable reading width on larger
screens. Use the liquid glass radii below. Keep the header compact and
non-sticky.

- Report body and card text at least 18 px, chart labels at least 16 px at the
  rendered 390 px viewport, and numeric finding headlines at least 48 px.
  Use a line height of at least 1.5. Keep every piece of report text at least
  14 px, including disclaimers, the method, the glossary, and footnotes.
- Make report controls and button-like links at least 52 px tall. Maintain
  visible focus indicators. Body text on glass must reach 7:1 contrast. Large
  text and chart labels must reach at least 4.5:1 against the rendered surface.
- Use direct text labels and position so that color and hovering are optional
  for understanding the data.

| Token | Hex | Report role |
| --- | --- | --- |
| `ink` | `#121417` | Primary text and print detail |
| `graphite` | `#2D333B` | Supporting body text on glass |
| `slate` | `#5D6978` | Quiet nontext details |
| `mist` | `#E7EBEF` | Quiet borders |
| `parchment` | `#F5F4ED` | Page background |
| `ivory` | `#FAF9F5` | Warm surface |
| `paper` | `#F8F7F3` | Neutral surface |
| `porcelain` | `#FFFFFF` | Card background and contrast text |
| `utility-blue` | `#006DAA` | Water-use bars and actions |
| `reservoir` / `utility-blue-dark` | `#004B73` | Peak emphasis and important text |
| `aqua` | `#3CBAC6` | Supporting water accent |
| `mint` | `#1A8F7A` | Supported wins and reductions |
| `amber` | `#D89A00` | Normal-use line and first checks |
| `coral` | `#C84A3A` | Genuine anomalies only |

Use utility blue at 18% opacity for winter, 34% for spring, 46% for fall, and
reservoir at 60% for summer over porcelain. Place solid ink or reservoir labels above the fills on the glass surface. Keep the hue depth and text labels consistent across surfaces.

### Human scale and analogy calculations

Spell out gallons per day at its first use in each card. The browser renderer
uses `src/report-comparisons.js` as the single place for the display-only
calculations:

- Translate daily volumes into about 40 gallons per bathtub
  (`BATHTUB_GALLONS`), or for positive volumes below 40 gallons, illustrative
  1.6 gallons per toilet flush (`FLUSH_GALLONS`). For signed differences,
  compare the absolute volume and say "extra" or "fewer". Round quantities below
  one to a tenth, bathtub counts from one to under ten to a half, and larger
  counts or flushes to a whole. Use "less than 0.1" for a positive quantity
  that rounds to zero. Use the same rounded count for pictogram fills.
- The peer band averages the analysis's rounded paired readings. The
  winter/summer difference subtracts the displayed winter mean from the
  displayed summer mean. The original `baselineGpd`, `baselineChange`, and
  `seasonalLift` calculations remain the source for existing findings.
- Display each what-if example as about a volume in gallons, a time window,
  the explicit premise, and its weekly bathtub equivalent. The scenarios
  in `savingsOpportunities` use the household's own rates and an illustrative
  fraction. Multiply the daily change by the stated number of days and
  round the result to gallons. Divide the result by the duration, multiply
  by seven, then divide by 40 gallons per bathtub to get bathtubs per week.
  Use the usual approximate rounding rules.
- For a supported seasonal gap, use a quarter of the positive
  `seasonalLift` over an illustrative 150-day watering season. A daily
  increase example uses a quarter of a positive cooler-season drift of at
  least 10 gallons per day when supported, otherwise the all-bill increase,
  over 30 days. A reduction example extends the observed earlier-to-later
  difference for 30 days. A routine example uses a tenth of
  `baselineGpd` over 30 days. The variable-use example compares a future
  bill at the normal daily rate with the highest-use bill's rate for its
  observed duration.
- Show the first scenario with its related checks. Put an additional
  supported seasonal or daily-increase scenario behind a disclosure.
  Each scenario is an independent example, with potentially overlapping
  causes and different durations. The legacy `totalOpportunityGallons`
  field carries the primary scenario's volume, and `ccfOpportunity`
  expresses that volume in billing units. The share card carries the
  primary estimate and its window.
- Include the hose-time comparison for the seasonal scenario, using the
  illustrative `HOSE_GALLONS_PER_MINUTE` of 9. State “about 9 gallons a
  minute” directly beside it. Describe all of these amounts as estimates.
  Actual savings depend on what the homeowner finds and chooses to change.

For comparison, a 60-gallon daily seasonal lift is about 1.5 extra
bathtubs a day. A quarter of that lift over a 150-day watering season is
about 2,250 gallons, equivalent to about 2.5 bathtubs a week or 1.5
minutes of garden-hose use a day. A cooler-season change from 164 to 160
gallons per day is close to the earlier rate (both about four bathtubs a
day). These are illustrative volumes, not measurements of a fixture or
promises about a bill.


## Liquid glass

The design uses a calm reservoir blue to utility blue to pale aqua and
porcelain backdrop. Keep the backdrop stationary and free of busy patterns.
The shared CSS properties in `src/styles.css` define the recipe for every
site and report panel, including controls, snapshot cards and chart containers.

| CSS token | Value |
| --- | --- |
| `--glass-backdrop-deep` | Reservoir |
| `--glass-backdrop-blue` | Utility blue |
| `--glass-backdrop-aqua` | Aqua 38% mixed with porcelain |
| `--glass-backdrop-light` | Porcelain |
| `--glass-backdrop` | 158deg linear gradient through the four stops (blue 24%, aqua blend 66%), with one soft porcelain radial light at 16% opacity |
| `--glass-surface` | Porcelain at 88% opacity |
| `--glass-border` | Porcelain at 72% opacity, 1 px hairline |
| `--glass-radius`, `--glass-control-radius` | 24 px, 16 px |
| `--glass-blur`, `--glass-saturate` | 20 px, 118% |
| `--glass-specular-edge` | Inset 0 1px 0 porcelain at 90% opacity |
| `--glass-specular` | Specular edge plus inset 0 0 18px porcelain at 34% opacity |
| `--glass-shadow` | 0 2px 6px reservoir at 16%, plus 0 14px 34px reservoir at 18% |
| `--glass-solid-surface`, `--glass-reduced-surface` | Ivory, porcelain |

Use `backdrop-filter` and `-webkit-backdrop-filter` with the same blur and
saturation. Use a solid reservoir primary button with the shared specular
edge and quiet glass secondary controls. Chart fills use the shared
`--glass-bar-highlight` (porcelain at 30%) and `--glass-bar-shadow` (inset
top highlight at 70%, reservoir base shadow at 21%, reservoir inset edge at
20%). Use utility blue at 84% for ordinary period bars, reservoir at 96% for
the peak, and the documented seasonal depth ramp. Round the upper edges of
vertical bars and the far edges of horizontal bars. Place value and direct
labels on the high-contrast surface outside the tinted fills.

Measure contrast on the rendered backdrop at the target viewport. Sample
the pixels directly behind representative body, headline, chart, header,
and button text, including a card over the darkest part of the reservoir
gradient. Calculate WCAG contrast using linearized sRGB relative luminance.
Body text requires at least 7:1, large text and chart labels at least 4.5:1.
Increase the surface opacity or darken text if any sample fails. Keep labels
solid, sharp, and at least 16 px at 390 px width.

Use a solid ivory surface when neither backdrop-filter spelling is
supported (`@supports not`). For `prefers-reduced-transparency: reduce`,
use a flat paper backdrop, opaque porcelain cards, solid bar tints, and no
backdrop filtering or glass shadows. For `prefers-reduced-motion: reduce`,
disable sheen (`--glass-sheen-opacity: 0`), transitions and animations. The
normal hover sheen is 6% opacity with no expanding press ripple. The backdrop stays stationary
in all modes.

### Print and grayscale

In print, set the backdrop and glass surfaces to porcelain, turn off
backdrop-filter and glass shadows, and use black text with grayscale fills
and a dashed normal-use line. Keep finding cards, checks, and charts intact
across page breaks where they fit. Expand professional-help and official-resource disclosures, alternative
scenarios, supporting patterns, method, and glossary using print media rules. Preserve direct
labels, the shared zero scale, and all pattern clues and redaction language.

## Renderer restrictions

Renderers may restyle within DESIGN.md tokens while preserving the data order,
encodings, scales, labels, and meaning. They must reject a spec or layout that
would do any of the following.

- Shrink type to fit glass, shift direct labels into a legend, or omit
  human-scale translations.
- Put body text on glass below 7:1 contrast, let large text or chart labels
  fall below 4.5:1, blur or fade labels, or animate the backdrop.
- Truncate a bar axis, use pie or donut charts, dual axes, or 3D charts, or
  chart a single observed billing period.
- Use red/green shame coding, rankings, leaderboards, or coral for ordinary
  high water use. Use a labeled pattern clue and a practical next check.
- Render a chart without a finding headline or imply a certified diagnosis,
  EBMUD endorsement, or an explanation of household activity from billing data.
- Add identifiers or render private details in a public summary. Apply the
  existing public redaction rules before rendering or sharing.
