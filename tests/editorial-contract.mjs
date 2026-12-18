import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const url = 'http://127.0.0.1:4188/';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4188'], { stdio: 'ignore' });

async function waitFor(target, tries = 80) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(target);
      if (res.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${target}`);
}

try {
  await waitFor(url);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url);
  const body = await page.locator('body').innerText();

  for (const required of [
    'Mud Buddy',
    'for EBMUD customers',
    'Understand your water use.',
    'Show me my water use',
    'Choose the file EBMUD gives you (a CSV file) or a saved copy of its billing table (a PDF file).',
    'Try sample report',
    'How to get your file from EBMUD',
    'Built with love in Lafayette, CA.',
    'Your file stays in this browser. Mud Buddy never sends it, stores it, or puts it in a web address.',
    'Mud Buddy is independent of EBMUD and offers pattern clues only.',
    'Official EBMUD resources'
  ]) {
    if (!body.includes(required)) throw new Error(`Missing homeowner-facing text: ${required}`);
  }

  for (const junk of [
    'Social card',
    'test harness',
    'synthetic flavors',
    'package scan',
    'release gate',
    'Download project ZIP',
    'For EBMUD review',
    'agent assist',
    'artifact'
  ]) {
    if (body.toLowerCase().includes(junk.toLowerCase())) throw new Error(`Homepage still exposes maintainer/demo copy: ${junk}`);
  }
  for (const iconToken of ['computer', 'cloud_off', 'key_off', 'receipt_long', 'upload_file', 'verified_user']) {
    if (body.includes(iconToken)) throw new Error(`Homepage body text leaked decorative icon token: ${iconToken}`);
  }

  await page.getByRole('button', { name: 'Try sample report' }).first().click();
  await page.getByRole('heading', { name: 'Your water use report is ready.' }).waitFor({ timeout: 6000 });
  const report = page.getByTestId('browser-report');
  for (const summary of await report.locator('.report-details > summary').all()) await summary.click();
  const reportText = await report.innerText();
  const reportTextLower = reportText.toLowerCase();
  for (const required of [
    'Am I normal?',
    'When do I peak?',
    'What changed?',
    'What do I check first?',
    'Use your estimated normal day to compare bills.',
    'Average gallons per day (GPD) by season.',
    'For bills with a household average',
    'When to use EBMUD directly',
    'Billing questions',
    'Check your watering timer',
    'Watch each watering zone',
    'Done when',
    'Try a toilet dye test',
    'Wait 15 minutes without flushing',
    'EBMUD Leaks and high bills',
    'What-if savings estimates',
    'These estimates use your bills.',
    'Each example stands on its own.',
    'Other patterns to compare with life at home',
    'Check how much of your history these clues cover.',
    'For official answers about your water use or bill, contact EBMUD.',
    'Pattern clues only.',
    'Not affiliated with EBMUD.',
    'How Mud Buddy found these clues',
    'Print or save a copy'
  ]) {
    if (!reportTextLower.includes(required.toLowerCase())) throw new Error(`Browser report still needs homeowner wording: ${required}`);
  }
  const firstCheck = report.locator('.check-step').first();
  await firstCheck.click();
  if (!(await firstCheck.locator('input').isChecked())) throw new Error('Checklist step cannot be marked complete');
  await firstCheck.click();
  if (await firstCheck.locator('input').isChecked()) throw new Error('Checklist step cannot be unmarked');
  if (reportText.includes('—')) throw new Error('Report copy contains an em dash');
  for (const iconToken of ['query_stats', 'task_alt']) {
    if (reportText.includes(iconToken)) throw new Error(`Browser report body text leaked decorative icon token: ${iconToken}`);
  }
  for (const oldLabel of ['Baseline estimate', 'Seasonal lift clue', 'Peer context:', 'Read-period notes', 'Print / save', 'Compared with similar homes', 'similar-home context', "for EBMUD - by Dan O'Leary", "for EBMUD Customers - by Dan O'Leary"]) {
    if (reportText.includes(oldLabel)) throw new Error(`Browser report still contains old jargon: ${oldLabel}`);
  }
  for (const risky of ['appears to drive', 'proof of a leak', 'definitely a leak', 'official classification', 'Keep minutes steady']) {
    if (reportTextLower.includes(risky.toLowerCase())) throw new Error(`Browser report sounds too definitive or stale: ${risky}`);
  }

  await browser.close();
  console.log('editorial-contract: OK v1.2 app and report are homeowner-first, evidence-based, and EBMUD-safe');
} finally {
  server.kill();
}
