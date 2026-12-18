// Display-only volume comparisons. See docs/display-spec.md.
export const BATHTUB_GALLONS = 40;
export const FLUSH_GALLONS = 1.6;
export const HOSE_GALLONS_PER_MINUTE = 9;
export const PICTOGRAM_CAP = 8;

export function number(value) {
  return value.toLocaleString('en-US');
}

function roundedCount(count, halfUnits = false) {
  if (count < 1) return Math.round(count * 10) / 10;
  if (halfUnits && count < 10) return Math.round(count * 2) / 2;
  return Math.round(count);
}

function approximate(count, rounded) {
  return count > 0 && rounded === 0 ? 'less than 0.1' : `about ${number(rounded)}`;
}

export function volumeUnit(unit, count) {
  if (count === 1) return unit;
  return unit === 'toilet flush' ? 'toilet flushes' : `${unit}s`;
}

function dailyVolume(gpd) {
  const gallons = Math.abs(gpd);
  const unit = gallons > 0 && gallons < BATHTUB_GALLONS ? 'toilet flush' : 'bathtub';
  const count = gallons / (unit === 'bathtub' ? BATHTUB_GALLONS : FLUSH_GALLONS);
  return { unit, count, rounded: roundedCount(count, unit === 'bathtub') };
}

export function humanScale(gpd, difference = false) {
  const { unit, count, rounded } = dailyVolume(gpd);
  if (difference && gpd === 0) return 'no extra bathtubs a day';
  const direction = difference ? (gpd < 0 ? ' fewer' : ' extra') : '';
  return `${approximate(count, rounded)}${direction} ${volumeUnit(unit, rounded)} a day`;
}

function groupedUnit(count) {
  if (count <= PICTOGRAM_CAP) return 1;
  const required = count / PICTOGRAM_CAP;
  const magnitude = 10 ** Math.floor(Math.log10(required));
  return [1, 2, 5, 10].map((value) => value * magnitude).find((value) => value >= required);
}

// Use the same group and number of slots for the two readings when their units
// match. Partial silhouettes represent the rounded, directly labeled count.
export function dailyPictograms(values) {
  const volumes = values.map(dailyVolume);
  return volumes.map(({ unit, rounded }) => {
    const max = Math.max(...volumes.filter((volume) => volume.unit === unit).map((volume) => volume.rounded));
    const group = groupedUnit(max);
    const slots = Math.min(PICTOGRAM_CAP, Math.ceil(max / group) + 1);
    const fills = Array.from({ length: slots }, (_, index) => Math.max(0, Math.min(1, rounded / group - index)));
    return { unit, count: rounded, group, fills };
  });
}

// Compare averages across the same bills, only when both reference values are
// present and form a valid band. The analysis's average-of-ratios stays separate.
export function peerBand(rows) {
  const matched = rows.filter((row) => Number.isFinite(row.avg) && Number.isFinite(row.top)
    && row.avg > 0 && row.top >= 0 && row.top <= row.avg);
  if (!matched.length) return null;
  const mean = (key) => Math.round(matched.reduce((sum, row) => sum + row[key], 0) / matched.length);
  return { bills: matched.length, you: mean('gpd'), average: mean('avg'), efficient: mean('top') };
}

export function winterSummerDifference(analysis) {
  const observed = new Set(analysis.rows.map((row) => row.season));
  return observed.has('Winter') && observed.has('Summer')
    ? analysis.seasonAverages.Summer - analysis.seasonAverages.Winter
    : null;
}

// A step is anchored to a bill only when at least three preceding bills and
// three remaining bills have separated ranges by at least 10 gallons per day.
export function periodPatternAnnotations(rows, analysis) {
  const annotations = [];
  const up = analysis.baselineRising && analysis.baselineChange >= 10;
  const down = analysis.baselineChange <= -10;
  if (up || down) {
    for (let index = 3; index <= rows.length - 3; index += 1) {
      const before = rows.slice(index - 3, index).map((row) => row.gpd);
      const after = rows.slice(index).map((row) => row.gpd);
      if (up && Math.min(...after) - Math.max(...before) >= 10) {
        annotations.push({ index, label: 'Use stepped up here and stayed up in the bills shown.' });
        break;
      }
      if (down && Math.min(...before) - Math.max(...after) >= 10) {
        annotations.push({ index, label: 'Use stepped down here and stayed down in the bills shown.' });
        break;
      }
    }
  }
  const warmer = (row) => row.season === 'Summer' || row.season === 'Fall';
  if (analysis.seasonalLift > 0 && rows.some(warmer) && rows.some((row) => !warmer(row))) {
    const index = rows.reduce((best, row, i) => warmer(row) && (best < 0 || row.gpd > rows[best].gpd) ? i : best, -1);
    annotations.push({ index, label: 'Warmer-season high' });
  }
  return annotations;
}

export function weeklyBathtubs(item) {
  if (!(item.volumeGallons > 0 && item.periodDays > 0)) return null;
  const tubs = item.volumeGallons / item.periodDays * 7 / BATHTUB_GALLONS;
  const rounded = roundedCount(tubs, true);
  return `${approximate(tubs, rounded)} bathtub${rounded === 1 ? '' : 's'} a week`;
}

export function savingsEquivalent(item) {
  if (!(item.volumeGallons > 0 && item.periodDays > 0)) return null;
  const daily = item.volumeGallons / item.periodDays;
  if (item.kind === 'warmer-season') {
    const minutes = daily / HOSE_GALLONS_PER_MINUTE;
    const rounded = roundedCount(minutes, true);
    return `${approximate(minutes, rounded)} ${rounded === 1 ? 'minute' : 'minutes'} of garden-hose use a day`;
  }
  if (daily < BATHTUB_GALLONS) return humanScale(daily);
  return weeklyBathtubs(item);
}
