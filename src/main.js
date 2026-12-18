import '@material/web/button/filled-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';
import '@material/web/chips/assist-chip.js';
import '@material/web/dialog/dialog.js';
import '@material/web/divider/divider.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/progress/linear-progress.js';
import '@material/web/ripple/ripple.js';
import './styles.css';
import { parseEbmudCsv } from './ebmud-csv.js';
import { analyzeWaterUse } from './water-analysis.js';
import { buildShareText, renderBrowserReport } from './browser-report.js';
import { landingResources } from './official-resources.js';

const MAX_USAGE_BYTES = 5 * 1024 * 1024;
const MAX_CSV_ROWS = 5000;
const TOO_LARGE = 'Choose a smaller water use file from EBMUD (5 MB or less), or try the sample report.';

const resourceCards = landingResources.map((item) => `
  <a class="resource-card material-card" href="${item.href}" target="_blank" rel="noreferrer">
    <md-ripple></md-ripple>
    <span class="icon-glyph" aria-hidden="true" data-icon="${item.icon}"></span>
    <strong>${item.title}</strong>
    <span>${item.text}</span>
  </a>
`).join('');

class MudBuddyApp extends HTMLElement {
  lastShareText = '';
  analysisRequest = 0;

  connectedCallback() {
    this.render();
    this.bind();
  }

  render() {
    this.innerHTML = `
      <header class="topbar">
        <a class="brand" href="#top" aria-label="Mud Buddy home">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 48 48" role="img" focusable="false">
              <path d="M24 5C17.2 13.1 11 21.4 11 29.1 11 37.2 16.7 43 24 43s13-5.8 13-13.9C37 21.4 30.8 13.1 24 5Z" />
              <path d="M18.3 31.2c1.2 3.4 3.7 5.2 7.4 5.2" />
            </svg>
          </span>
          <span><strong>Mud Buddy</strong><small>for EBMUD customers</small></span>
        </a>
        <nav aria-label="Main navigation">
          <a id="resourceNav" href="#resources">EBMUD help</a>
          <a href="#privacy">Privacy</a>
        </nav>
      </header>

      <main id="top">
        <section class="landing shell" id="home">
          <div class="landing-copy">
            <h1>Understand your water use.</h1>
            <p class="lede">Get a private report that shows what changed, what might explain it, and what to check next.</p>
          </div>

          <div class="landing-product">
            <div class="material-card upload-card" id="analyze">
              <details class="upload-options" open>
                <summary>Choose another file or sample</summary>
              <details class="file-guide" id="how">
                <summary>How to get your file from EBMUD</summary>
                <ol class="file-guide-steps">
                  <li>Go to <a href="https://www.ebmud.com/" target="_blank" rel="noreferrer" aria-label="ebmud.com (opens in a new tab)">ebmud.com</a>. Ignore the big photo. There is no "water report" button on this page.</li>
                  <li>Click <strong>"Customers"</strong> in the blue menu near the top.</li>
                  <li>Click the <strong>"Your account"</strong> box.</li>
                  <li>Click <strong>"See Your Water Report"</strong>. <span class="guide-note">"Manage your account" and "Sign in" take you to billing. If you end up there, click <strong>"My Water Report"</strong> near the top.</span></li>
                  <li>On the "Login" page, type your email in <strong>"EBMUD ID (email address)"</strong> (just your email, no account number), then enter your password and click the blue <strong>"Login"</strong> button. Never set this up? Click <strong>"Create an EBMUD ID"</strong>. Forgot your password? Click <strong>"Reset password"</strong>.</li>
                  <li>You are in "My Water Report Program" on the <strong>"Track"</strong> page with a wavy "Overview" chart. <span class="guide-note"><strong>There is no download button on this page.</strong></span></li>
                  <li>Click <strong>"Settings"</strong> (the gear) in the top menu.</li>
                  <li>Click <strong>"Download Your Data"</strong> at the very bottom of the menu that opens, next to the leak alerts.</li>
                  <li>Click the blue <strong>"Download"</strong> button under <strong>"Billing Period Data"</strong>. There are no dates or file types to choose. The file downloads right away.</li>
                  <li>Find the water use file in your <strong>Downloads</strong> folder. Its name starts with <strong>"Billing_Usage_for_"</strong> and ends in <strong>".csv"</strong>. Bring that file back here. <span class="guide-note">The name contains your account number, so keep screenshots of it private.</span></li>
                </ol>
              </details>
              <p class="picker-help">Choose the file EBMUD gives you (a CSV file) or a saved copy of its billing table (a PDF file).</p>
              <input id="csvInput" class="sr-only-file" type="file" accept=".csv,.pdf,text/csv,application/pdf" aria-label="Choose your EBMUD water use file" tabindex="-1" />
              <md-filled-button id="chooseCsv">Show me my water use</md-filled-button>
              <button class="dropzone" id="dropzone" type="button">
                Drag your file here or tap to choose it
              </button>
              <details class="paste-csv">
                <summary>Paste text from your file</summary>
                <p>Copy all the text from the file EBMUD gives you (a CSV file), then paste it here.</p>
                <textarea id="pasteCsv" rows="2" aria-label="Paste text from your water use file" placeholder="Paste the copied text here" autocomplete="off" spellcheck="false"></textarea>
              </details>
              <md-outlined-button id="trySample">Try sample report</md-outlined-button>
              </details>
              <md-linear-progress id="uploadProgress" value="0" aria-label="Getting your report ready" hidden></md-linear-progress>
              <p id="uploadStatus" class="upload-status" aria-live="polite"></p>
              <div class="local-proof" id="privacy">
                <md-icon-button aria-label="How Mud Buddy keeps your file private" id="openChecklist"><span class="icon-glyph" aria-hidden="true" data-icon="shield"></span></md-icon-button>
                <p>Your file stays in this browser. Mud Buddy never sends it, stores it, or puts it in a web address.</p>
              </div>
            </div>
            <figure class="mascot-card material-card">
              <img src="assets/mud-buddy-kawaii-mascot.webp" alt="Mud Buddy mascot holding a water meter" />
              <figcaption>
                <strong>Pattern clues for your home.</strong>
                <span>Built with love in Lafayette, CA.</span>
              </figcaption>
            </figure>
          </div>
        </section>

        <section class="shell browser-result-section" id="browserReport" aria-live="polite"></section>

        <section class="shell resource-strip" id="resources">
          <div class="section-head compact-head">
            <h2>Official EBMUD resources</h2>
            <p>Go to EBMUD for help with your bill, emergencies, rebates, outages, water pressure, bill assistance, or water quality.</p>
          </div>
          <div class="resource-grid" aria-label="Official EBMUD resources">${resourceCards}</div>
        </section>
      </main>

      <footer>
        <div class="shell footer-grid">
          <p><strong>Mud Buddy</strong><br />Private water use reports for EBMUD customers.</p>
          <p>Mud Buddy is independent of EBMUD and offers pattern clues only. Go to EBMUD for official help with your water or bill.</p>
          <p>Built with love in Lafayette, CA, to help neighbors save water and money. <a href="docs/methodology.md">How it works</a> | <a href="docs/privacy.md">Privacy</a> | <a href="docs/browser-control-safety.md">Browser safety</a> | <a href="https://x.com/danieloleary" target="_blank" rel="noreferrer">X</a> | <a href="https://www.linkedin.com/in/danieloleary/" target="_blank" rel="noreferrer">LinkedIn</a> | <a href="https://olearygood.com/" target="_blank" rel="noreferrer">O'Leary Good</a></p>
        </div>
      </footer>

      <md-dialog id="checklistDialog" aria-label="How Mud Buddy keeps your file private">
        <div slot="headline">Your file stays in this browser</div>
        <form slot="content" method="dialog">
          <p>Only this browser reads your file. Mud Buddy never sends or stores it, adds it to a web address, or shows its name or your account details in the report.</p>
          <p>Sign in on EBMUD's own site to get your file. Mud Buddy never asks for your password or sign-in code, uses your EBMUD sign-in, or changes your account, bill, or settings.</p>
        </form>
        <div slot="actions"><md-text-button id="closeChecklist">Close</md-text-button></div>
      </md-dialog>
    `;
  }

  bind() {
    this.querySelector('#openChecklist').addEventListener('click', () => this.querySelector('#checklistDialog').show());
    this.querySelector('#closeChecklist').addEventListener('click', () => this.querySelector('#checklistDialog').close());
    const input = this.querySelector('#csvInput');
    const openPicker = () => input.click();
    this.querySelector('#chooseCsv').addEventListener('click', openPicker);
    this.querySelector('#dropzone').addEventListener('click', openPicker);
    this.querySelector('#trySample').addEventListener('click', () => this.loadSample());
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) this.analyzeFile(file);
    });

    const pasteInput = this.querySelector('#pasteCsv');
    pasteInput.addEventListener('beforeinput', (event) => event.preventDefault());
    pasteInput.addEventListener('input', () => { pasteInput.value = ''; });
    pasteInput.addEventListener('paste', (event) => {
      event.preventDefault();
      this.analysisRequest += 1;
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (new Blob([text]).size > MAX_USAGE_BYTES) this.setUploadState(TOO_LARGE, 0, true);
      else this.analyzeUploadCsv(text);
    });

    const dropzone = this.querySelector('#dropzone');
    dropzone.addEventListener('dragover', (event) => {
      event.preventDefault();
      dropzone.classList.add('is-dragging');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
    dropzone.addEventListener('drop', async (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-dragging');
      const file = event.dataTransfer?.files?.[0];
      if (file) await this.analyzeFile(file);
    });
  }

  setUploadState(status, progress = 0, isError = false) {
    const statusNode = this.querySelector('#uploadStatus');
    statusNode.textContent = status;
    statusNode.classList.toggle('is-error', isError);
    const progressBar = this.querySelector('#uploadProgress');
    progressBar.value = progress;
    progressBar.hidden = progress === 0 || progress === 1;
  }

  async analyzeFile(file) {
    const request = ++this.analysisRequest;
    if (/\.xlsx?$/i.test(file.name) || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
      this.setUploadState('Choose the file EBMUD gives you (a CSV file) under “Billing Period Data” in My Water Report.', 0, true);
      return;
    }
    const pdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    if (!pdf && !/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      this.setUploadState('Choose the water use file from EBMUD because Mud Buddy cannot read this kind of file.', 0, true);
      return;
    }
    if (file.size > MAX_USAGE_BYTES) {
      this.setUploadState(TOO_LARGE, 0, true);
      return;
    }
    this.setUploadState('Please wait while Mud Buddy reads your file in this browser.', 0.35);
    let text;
    try {
      if (pdf) {
        const { extractPdfAsCsvText } = await import('./ebmud-pdf.js');
        text = await extractPdfAsCsvText(await file.arrayBuffer());
      } else {
        text = await file.text();
      }
    } catch {
      if (request === this.analysisRequest) {
        const message = pdf
          ? 'Choose the file from “Billing Period Data” in My Water Report because Mud Buddy could not read the billing table in this saved copy.'
          : 'Download the water use file from EBMUD again because Mud Buddy could not open this copy.';
        this.showUploadError(new Error(message));
      }
      return;
    }
    if (request === this.analysisRequest) this.analyzeUploadCsv(text);
  }

  async loadSample() {
    const request = ++this.analysisRequest;
    this.setUploadState('Please wait while Mud Buddy opens the sample report.', 0.3);
    try {
      const response = await fetch('examples/sample-ebmud-usage.csv', { cache: 'no-store' });
      if (!response.ok) throw new Error('Sample unavailable');
      const text = await response.text();
      if (request === this.analysisRequest) this.analyzeCsvText(text, { sample: true });
    } catch {
      if (request === this.analysisRequest) this.showUploadError(new Error('Choose “Try sample report” again or pick your own water use file.'));
    }
  }

  analyzeUploadCsv(text) {
    try {
      this.analyzeCsvText(text, { sample: false });
    } catch (error) {
      this.showUploadError(error);
    }
  }

  analyzeCsvText(text, options) {
    this.setUploadState('Please wait while Mud Buddy looks for patterns in your water use.', 0.72);
    const parsed = parseEbmudCsv(text, { maxRows: MAX_CSV_ROWS + 1 });
    const analysis = analyzeWaterUse(parsed.rows, parsed.invalidRows, parsed.warnings);
    this.lastShareText = buildShareText(analysis);
    renderBrowserReport(this.querySelector('#browserReport'), analysis, options);
    this.classList.add('has-browser-report');
    this.querySelector('.upload-options').open = false;
    this.querySelector('#resourceNav').setAttribute('href', '#report-resources');
    this.querySelector('#analyzeAnother')?.addEventListener('click', () => this.querySelector('#csvInput').click());
    this.querySelector('#printReport')?.addEventListener('click', () => window.print());
    this.querySelectorAll('[data-share-report="true"]').forEach((node) => {
      node.addEventListener('click', () => this.shareReport());
    });
    this.querySelectorAll('[data-copy-summary="true"]').forEach((node) => {
      node.addEventListener('click', () => this.copyShareSummary());
    });
    this.setUploadState('Your report is ready to read below.', 1);
    this.querySelector('#browserReport').scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  async shareReport() {
    const text = this.lastShareText || buildShareText();
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Mud Buddy water use summary',
          text,
          url: window.location.href
        });
        this.setUploadState('Choose “Share summary” again to send it somewhere else.', 1);
        return;
      }
      await this.copyShareSummary();
    } catch (error) {
      if (error?.name === 'AbortError') return;
      await this.copyShareSummary();
    }
  }

  async copyShareSummary() {
    const text = this.lastShareText || buildShareText();
    try {
      await navigator.clipboard.writeText(text);
      this.setUploadState('Paste the copied summary wherever you want to share it.', 1);
    } catch {
      this.setUploadState('Choose “Print or save a copy” for yourself if your browser won’t copy the summary.', 1, true);
    }
  }

  showUploadError(error) {
    this.querySelector('#browserReport').replaceChildren();
    this.classList.remove('has-browser-report');
    this.querySelector('.upload-options').open = true;
    this.querySelector('#resourceNav').setAttribute('href', '#resources');
    this.setUploadState(error instanceof Error ? error.message : 'Choose the water use file from EBMUD again to try another report.', 0, true);
  }
}

customElements.define('mud-buddy-app', MudBuddyApp);
