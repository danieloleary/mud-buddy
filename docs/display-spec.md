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
| Am I normal? | `baselineGpd` as the estimated normal daily use, a large number, gallons per day, a bathtub or flush comparison, and the file's `peerComparison` when available. Household circumstances vary. |
| When do I peak? | The full month and year from `peakPeriod`, its gallons per day, how far above normal it was, and human comparisons for both figures. |
| What changed? | The signed `baselineChange` between later and earlier bills, direction in plain words, and a human comparison. For changes under 10 gallons per day in either direction, describe use as about the same. |
| What do I check first? | The existing `actionBrief` headline, detail, and evidence, or the first `recommendedChecks` item. Use the amber accent and translate any daily-use figure. |

The estimate and the later-versus-earlier comparison retain their current
analysis definitions. A change between billing periods is a pattern clue.
Household context and checks at home can help explain it.

Immediately follow these cards with period bars, then season bars. Continue
with the main story, potential savings, other clues, evidence, recommended
checks, worksheets, redacted share summary, key numbers, file notes, method,
glossary, and official resources. Keep the report controls accessible.

With one to three usable billing periods, show the existing short snapshot.
Include the observed average, highest observed reading, totals, file notes,
and official resources. Wait for more history before showing the four answers
or comparison charts.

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
        "normal-use-card", "period-bars", "season-bars", "peer-band",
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
  shared peak and most recent bar once. Never invent a household event.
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

Use horizontal bars with a shared zero-based scale and the season name, value,
and human comparison on each bar. Use "Summer watering season" when the
warmer-month comparison supports a positive lift. Describe the actual
`seasonalLift` as summer and fall compared with winter and spring. Household
context can help explain the difference. When there is no positive lift,
describe the warmer-month use as about the same or lower. Identify seasons
without bills, and only describe a warmer-versus-cooler comparison when both
have observations.

### Peer band

Use the Average Households and Top 20% columns supplied in the usage file as
reference boundaries. Put plain text labels and human comparisons on visible
values. The resulting band offers household context, with no neighbor rankings
or performance grades. Skip the chart when the file lacks these columns.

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
  "title": "Your use was within the file's household reference band in these four bills.",
  "subtitle": "Gallons per day, compared with the file benchmarks",
  "data": [
    { "period": "2026-01", "value": 120, "low": 80, "high": 160, "humanScale": "About 3 bathtubs a day" },
    { "period": "2026-03", "value": 120, "low": 80, "high": 160, "humanScale": "About 3 bathtubs a day" },
    { "period": "2026-05", "value": 160, "low": 120, "high": 200, "humanScale": "About 4 bathtubs a day" },
    { "period": "2026-07", "value": 160, "low": 120, "high": 200, "humanScale": "About 4 bathtubs a day" }
  ],
  "annotations": [
    { "at": "low", "label": "Top 20% benchmark" },
    { "at": "high", "label": "Average households benchmark" },
    { "at": "household", "label": "Your use" }
  ],
  "humanScale": "Your use was about 3 to 4 bathtubs a day. The reference boundaries span about 2 to 5 bathtubs a day.",
  "tone": "educate",
  "privacy": "private"
}
```

## Type, palette, and accessibility

Use the [Mud Buddy design tokens](../DESIGN.md). Inter is the typeface, with
700 weight for display text and 400 for regular body text. Keep radii at 6,
8, or 12 px (full radius for pills), with flat borders and generous card
padding. Use a single column on a phone and a comfortable reading width on
larger screens. Keep the header compact and non-sticky.

- Report body and card text at least 18 px, chart labels at least 16 px at the
  rendered 390 px viewport, and numeric finding headlines at least 44 px.
  Use a line height of at least 1.5. Keep every piece of report text at least
  14 px, including disclaimers, the method, the glossary, and footnotes.
- Make report controls and button-like links at least 52 px tall. Maintain
  visible focus indicators and a 4.5:1 contrast ratio for chart data text.
- Use direct text labels and position so that color and hovering are optional
  for understanding the data.

| Token | Hex | Report role |
| --- | --- | --- |
| `ink` | `#121417` | Primary text and print detail |
| `slate` | `#5D6978` | Supporting text and scale lines |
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
reservoir at 60% for summer over porcelain. Use ink for the labels on these
fills. Keep the hue depth and text labels consistent across surfaces.

### Human scale

Spell out gallons per day at its first use in each card. Translate daily
volumes into about 40 gallons per bathtub. For small quantities and changes,
use an illustrative 1.6 gallons per toilet flush. Round bathtub comparisons to
an easy-to-read whole or half bathtub. Describe increases as extra bathtubs or
flushes and reductions as fewer. The comparisons describe volumes and leave the
actual household activity for the homeowner to investigate.

### Print and grayscale

Keep finding cards and the charts intact across page breaks where they fit.
Use ink text on porcelain and preserve the zero scale, direct labels, and
reference line in print. Provide distinguishable tones and a dashed reference
line so the bars and annotations work on a grayscale printer.

## Renderer restrictions

Renderers may restyle within DESIGN.md tokens while preserving the data order,
encodings, scales, labels, and meaning. They must reject a spec or layout that
would do any of the following.

- Shrink type below the floors, shift direct labels into a legend, or omit
  human-scale translations.
- Truncate a bar axis, use pie or donut charts, dual axes, or 3D charts, or
  chart a single observed billing period.
- Use red/green shame coding, rankings, leaderboards, or coral for ordinary
  high water use. Use a labeled pattern clue and a practical next check.
- Render a chart without a finding headline or imply a certified diagnosis,
  EBMUD endorsement, or an explanation of household activity from billing data.
- Add identifiers or render private details in a public summary. Apply the
  existing public redaction rules before rendering or sharing.
