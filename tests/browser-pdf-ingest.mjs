import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { parseEbmudCsv } from '../src/ebmud-csv.js';
import { pdfTextToCsv } from '../src/ebmud-pdf-table.js';
import { captureConsoleErrors, startPreview, withBrowserPage } from './support/browser-harness.mjs';

const table = [
  [['My Water Report', 20], ['SYNTHETIC-ADDRESS', 300]],
  [['Account Number', 20], ['Reading', 150], ['Date', 189], ['Days in Read Period', 260], ['Meter', 390], ['CCF', 520], ['Customer GPD', 570], ['Average Households GPD', 670]],
  [['SYNTHETIC-ACCOUNT', 20], ['1/2/2026', 150], ['60', 260], ['SYNTHETIC-METER', 390], ['12.5', 520], ['156', 570]],
  [['SYNTHETIC-ACCOUNT', 20], ['2026-03-03', 150], ['60', 260], ['16', 520], ['1,234', 570], ['220', 670]]
];

function textItems(rows) {
  return rows.flatMap((row, index) => row.map(([str, x]) => ({
    str,
    width: str.length * 5,
    transform: [1, 0, 0, 1, x, 800 - index * 20]
  })));
}

const reorderedPage = [
  [['CCF', 30], ['Customer GPD', 150], ['Days in Read Period', 300], ['Reading Date', 450]],
  [['18', 30], ['224', 150], ['60', 300], ['5/2/26', 450]]
];
const csv = pdfTextToCsv([textItems(table).reverse(), textItems(reorderedPage)]);
assert.equal(csv, [
  'Reading Date,Days in Read Period,CCF,Customer GPD,Average Households GPD,Top 20% GPD',
  '2026-01-02,60,12.5,156,,',
  '2026-03-03,60,16,1234,220,',
  '2026-05-02,60,18,224,,'
].join('\n'));
assert.equal(parseEbmudCsv(csv).rows.length, 3);
assert.equal(pdfTextToCsv([textItems([table[0]])]), '');
console.log('pdf-text-to-csv: OK split header, blank columns, reordered pages, and numeric-only usage fields');

function syntheticPdf(items) {
  const stream = items.map(({ str, transform: [, , , , x, y] }) =>
    `BT /F1 10 Tf ${x} ${y} Td (${str}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 900 850] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = String(pdf.length).padStart(10, '0');
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${offset} 00000 n \n`;
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(pdf);
}

const server = await startPreview(4195);
try {
  await withBrowserPage(server.url, { viewport: { width: 390, height: 844 } }, async (page) => {
    const requests = [];
    page.context().on('request', (request) => requests.push(request));
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await expect(page).toHaveTitle(/Mud Buddy/);
    const pdfAsset = /\/assets\/(?:ebmud-pdf-|pdf(?:\.worker)?\.min-)/;
    assert.ok(requests.every((request) => !pdfAsset.test(request.url())), 'PDF assets loaded before selection');
    requests.length = 0;
    const errors = captureConsoleErrors(page);

    const input = page.locator('#csvInput');
    await input.setInputFiles({ name: 'SYNTHETIC-FILENAME.pdf', mimeType: 'application/pdf', buffer: syntheticPdf(textItems(table)) });
    await expect(page.getByText('2 billing periods analyzed. 0 rows skipped.')).toBeVisible();
    const loaded = requests.map((request) => request.url());
    assert.ok(loaded.some((url) => url.includes('/assets/ebmud-pdf-')), 'PDF chunk did not load');
    assert.ok(loaded.some((url) => url.includes('/assets/pdf.min-')), 'PDF library did not load');
    assert.ok(loaded.some((url) => url.includes('/assets/pdf.worker.min-')), 'PDF worker did not load');
    assert.ok(requests.every((request) => request.method() === 'GET' && request.url().startsWith(server.url) && pdfAsset.test(request.url())), 'Unexpected request after PDF selection');
    await expect(page.locator('body')).not.toContainText(/SYNTHETIC-(ACCOUNT|ADDRESS|METER|FILENAME)/);

    const guidance = page.locator('#uploadStatus');
    await input.setInputFiles({ name: 'SYNTHETIC-FILENAME.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-no-table') });
    await expect(guidance).toHaveText('Choose the file from “Billing Period Data” in My Water Report because Mud Buddy could not read the billing table in this saved copy.');
    await input.setInputFiles({ name: 'SYNTHETIC-FILENAME.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.alloc(0) });
    await expect(guidance).toHaveText('Choose the file EBMUD gives you (a CSV file) under “Billing Period Data” in My Water Report.');
    await expect(page.locator('body')).not.toContainText('SYNTHETIC-FILENAME');

    await page.getByText('Paste text from your file', { exact: true }).click();
    const paste = page.getByRole('textbox', { name: 'Paste text from your water use file' });
    requests.length = 0;
    const pasteCanceled = await paste.evaluate((element) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', 'Account Number,Reading Date,Days in Read Period,CCF,Customer GPD\nSYNTHETIC-PASTE,2026-05-01,60,13,162');
      return !element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    assert.ok(pasteCanceled, 'Paste should prevent the browser from inserting raw CSV');
    await expect(guidance).toContainText('Your report is ready to read below.');
    // A successful report collapses the upload options. Inspect the retained
    // input directly, then reopen the panel and prove the field is still empty.
    await expect(page.locator('#pasteCsv')).toHaveValue('');
    await page.locator('.upload-options > summary').click();
    await expect(paste).toBeVisible();
    await expect(paste).toHaveValue('');
    await expect(page.getByText('1 billing period analyzed. 0 rows skipped.')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('SYNTHETIC-PASTE');
    assert.equal(requests.length, 0, 'Paste triggered a network request');
    assert.deepEqual(errors, []);
  });
  console.log('browser-pdf-ingest: OK PDF chunk and worker load locally on demand, identifiers stay hidden, and PDF errors, XLSX guidance, and paste work');
} finally {
  server.stop();
}
