# Methodology

Mud Buddy reads EBMUD-style usage exports and creates a visual report from billing-period data.

## Core Calculations

- `1 CCF = 748 gallons`.
- `Customer GPD` is the primary trend metric because it normalizes different billing-period lengths.
- Seasons are grouped as winter (`Dec-Feb`), spring (`Mar-May`), summer (`Jun-Sep`), and fall (`Oct-Nov`).
- Baseline is estimated from recent winter/spring periods when possible; it's a heuristic household pattern clue, not an official indoor-use classification.
- The browser report's seasonal lift is the positive difference between the average summer/fall bill and the average winter/spring bill, when both are observed. The lift gives a heuristic clue about seasonal use.
- Average-household benchmark values from the export are used only as context and are not a normalized customer comparison.

## Interpretation

Mud Buddy compares a home against its own history first. Average-household benchmarks are useful context, but they can hide personal changes because neighborhood usage also rises during irrigation season and every household is different.

The report can highlight patterns worth checking, such as:

- High winter or spring usage.
- Summer/fall irrigation lift.
- Fall usage staying high after peak heat.
- A one-period spike or high WaterScore.

## Browser report evidence

Use billing-period readings throughout. The read date assigns the bill to
a season. A bill can span more than one season.

The browser report estimates the seasonal component relative to the pooled
cooler-day rate. For a supported warmer-month gap, multiply each bill's
daily rate by its number of days. Subtract the cooler rate times the
warmer-bill days from the warmer volume, then divide the positive
difference by the estimated volume across all bills. The result is a
possible seasonal outdoor share if the seasonal excess came from outside.
The same gap can reflect pool fills, occupancy or other household changes.

Compare the earliest and latest third of the bill sequence for the
all-bill change. For cooler-month drift, average matching winter and
spring readings within each season and give the common seasons equal
weight. Apply the same comparison to valid per-bill household-average
ratios across matching seasons. Each comparison needs at least two
matched readings in both windows.

Use the peak's season and its difference from the other warmer or cooler
bills to place a high reading in context. Use these clues to choose a
practical plan and label savings scenarios as estimates. See the
[display specification](display-spec.md#derived-evidence-and-priorities)
for the evidence requirements, priority rules, rounding, and what-if
formulas.

## Caveats

Mud Buddy isn't a formal water audit, plumbing inspection, leak detector, or official EBMUD analysis. It's a practical interpretation layer for homeowner decision-making.

