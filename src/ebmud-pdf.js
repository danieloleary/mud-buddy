import pdfUrl from 'pdfjs-dist/build/pdf.min.mjs?url';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { pdfTextToCsv } from './ebmud-pdf-table.js';

export async function extractPdfAsCsvText(buffer) {
  const { getDocument, GlobalWorkerOptions } = await import(/* @vite-ignore */ pdfUrl);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const loadingTask = getDocument({
    data: buffer,
    disableFontFace: true,
    useSystemFonts: true,
    useWasm: false
  });
  try {
    const pdf = await loadingTask.promise;
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const { items } = await page.getTextContent();
      pages.push(items);
    }
    const csv = pdfTextToCsv(pages);
    if (!csv) throw new Error('No EBMUD billing table found in the PDF.');
    return csv;
  } finally {
    await loadingTask.destroy();
  }
}
