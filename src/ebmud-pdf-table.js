import { num, REQUIRED_COLUMNS } from './ebmud-csv.js';

const BILLING_COLUMNS = [...REQUIRED_COLUMNS, 'Average Households GPD', 'Top 20% GPD'];
const ROW_TOLERANCE = 3;
const CELL_GAP = 8;

function visualRows(items) {
  const positions = items.filter((item) => item.str?.trim()).map((item) => ({
    text: item.str,
    x: item.transform[4],
    y: item.transform[5],
    width: item.width
  })).sort((a, b) => b.y - a.y || a.x - b.x);

  const rows = [];
  for (const item of positions) {
    const row = rows.at(-1);
    if (row && row[0].y - item.y <= ROW_TOLERANCE) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

function visualCells(row) {
  const cells = [];
  for (const { text, x, width } of row) {
    const cell = cells.at(-1);
    if (cell && x - cell.end <= CELL_GAP) {
      cell.text += ` ${text}`;
      cell.end = Math.max(cell.end, x + width);
    } else {
      cells.push({ text, x, end: x + width });
    }
  }
  return cells;
}

function isoReadingDate(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value);
  if (!us) return '';
  const [, month, day, year] = us;
  return `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export function pdfTextToCsv(pages) {
  const csv = [BILLING_COLUMNS.join(',')];
  let header;
  let columnIndexes;

  for (const items of pages) {
    for (const row of visualRows(items)) {
      const cells = visualCells(row);
      const names = cells.map(({ text }) => text.trim().replace(/\s+/g, ' ').toLowerCase());
      const indexes = BILLING_COLUMNS.map((name) => names.indexOf(name.toLowerCase()));
      if (indexes.slice(0, REQUIRED_COLUMNS.length).every((index) => index >= 0)) {
        header = cells;
        columnIndexes = indexes;
        continue;
      }
      if (!header) continue;

      // Anchor values to the header so blank cells cannot shift the later columns.
      const values = header.map(() => '');
      for (const item of row) {
        const index = header.findLastIndex(({ x }) => item.x >= x - ROW_TOLERANCE);
        if (index >= 0) values[index] = `${values[index]} ${item.text}`.trim();
      }
      const [date, ...numbers] = columnIndexes.map((index) => values[index] ?? '');
      const readingDate = isoReadingDate(date);
      if (readingDate) csv.push([readingDate, ...numbers.map((value) => num(value) ?? '')].join(','));
    }
  }

  return csv.length > 1 ? csv.join('\n') : '';
}
