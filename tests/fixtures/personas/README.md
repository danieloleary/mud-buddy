# Synthetic household CSVs

All readings, benchmarks and identifiers are fabricated. The files use the columns from the committed sample export.

- `cat-lady-1br.csv` exercises low, steady use for one apartment resident and a cat.
- `small-cabin.csv` exercises zero-use winter periods and summer weekend visits.
- `average-family.csv` exercises a typical household baseline with a summer irrigation bump.
- `giant-family-6kids.csv` exercises a high indoor baseline and summer peaks for a family with six kids.
- `four-pool-estate.csv` exercises elevated winter use and large summer peaks from pool upkeep, filling and irrigation.
- `slow-leak.csv` exercises a sustained increase over the last five periods that warrants first checks.
- `fixed-leak-drop.csv` exercises a sustained drop from elevated use back to normal.
- `messy-export.csv` exercises annotated estimated reads, one missing meter reading, blank and N/A GPD, an 81-day period and quoted CCF.
- `new-account.csv` exercises a recent account with three periods and too little history for trend claims.
- `dense-monthly.csv` exercises 30 monthly reads with a recurring summer peak.

## Round 2 synthetic households

- `family-with-pool.csv` exercises recurring summer peaks and one pool-fill spike that returns to typical summer use.
- `couple-in-apartment.csv` exercises low, steady indoor use for two adults without outdoor watering.
- `family-of-4.csv` exercises an invented four-person household's winter baseline and modest summer lift.
- `single-person-big-garden.csv` exercises low winter use and a much larger summer irrigation pattern.
- `multigenerational-steady.csv` exercises benchmark context for high, steady use in a large household.
- `rental-tenant-change.csv` exercises one near-vacant period followed by a sustained drop after a tenant change.
- `drought-restriction-drop.csv` exercises smaller summer peaks and slightly lower winter use after restrictions.
- `new-irrigation-step-up.csv` exercises a sustained summer increase with winter use unchanged.
- `vacation-home-summers-only.csv` exercises near-zero winter use and large recurring summer peaks from seasonal occupancy.
- `adu-added-step-up.csv` exercises a sustained increase in every season after an accessory dwelling unit is occupied.

These scenarios describe how the fixtures were made. Billing totals can show timing and size of changes. Identifying pool fills, irrigation, occupancy changes, fixture problems, or added dwellings requires household context.
