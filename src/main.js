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
const TOO_LARGE = 'That usage file is too large for the browser app. Please use an EBMUD billing usage export under 5 MB.';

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
          <a href="#home">Home</a>
          <a href="#analyze">Analyze</a>
          <a href="#how">Get data</a>
          <a href="#resources">Official links</a>
          <a href="#privacy">Privacy</a>
        </nav>
        <md-filled-button id="topAnalyze">Analyze usage</md-filled-button>
      </header>

      <main id="top">
        <section class="landing shell" id="home">
          <div class="landing-copy reveal">
            <p class="overline">Save money. Save water. Learn what changed fast.</p>
            <h1>Find the water use that is quietly costing you.</h1>
            <p class="lede">Upload your EBMUD usage data. Mud Buddy turns it into a private, plain-English briefing: what changed, what it may mean, and the first checks that can save money and gallons.</p>
            <div class="landing-actions">
              <md-filled-button id="heroAnalyze">Start my water check</md-filled-button>
              <md-filled-tonal-button id="heroSample">Try sample report</md-filled-tonal-button>
              <md-text-button data-file-guide="true">How to get the file</md-text-button>
            </div>
            <div class="trust-row" aria-label="Trust promises">
              <md-assist-chip label="Private in your browser"></md-assist-chip>
              <md-assist-chip label="No EBMUD login needed"></md-assist-chip>
              <md-assist-chip label="Built for homeowners"></md-assist-chip>
            </div>
          </div>

          <div class="landing-product reveal delay-1">
            <div class="material-card upload-card">
              <div class="card-toolbar">
                <span>Create a private water-saving briefing</span>
                <md-icon-button aria-label="Open privacy boundary" id="openChecklist"><span class="icon-glyph" aria-hidden="true" data-icon="shield"></span></md-icon-button>
              </div>
              <md-divider></md-divider>
              <input id="csvInput" class="sr-only-file" type="file" accept=".csv,.pdf,text/csv,application/pdf" />
              <button class="dropzone" id="dropzone" type="button">
                <span class="icon-glyph" aria-hidden="true" data-icon="upload_file"></span>
                <strong>Drop your EBMUD usage data here</strong>
                <span>or choose a CSV or PDF from My Water Report</span>
              </button>
              <div class="upload-actions">
                <md-filled-button id="chooseCsv">Choose usage file</md-filled-button>
                <md-filled-tonal-button id="trySample">Try sample report</md-filled-tonal-button>
                <md-text-button data-file-guide="true">Where do I get this file?</md-text-button>
              </div>
              <details class="paste-csv">
                <summary>Paste CSV</summary>
                <textarea id="pasteCsv" rows="2" aria-label="Paste billing CSV text" placeholder="Paste your billing CSV here" autocomplete="off" spellcheck="false"></textarea>
              </details>
              <div class="local-proof" id="privacy">
                <span class="icon-glyph" aria-hidden="true" data-icon="verified_user"></span>
                <p>Runs in this browser. Your usage file is not uploaded, stored, or added to the URL. Not affiliated with EBMUD.</p>
              </div>
              <md-linear-progress id="uploadProgress" value="0"></md-linear-progress>
              <p id="uploadStatus" class="upload-status" aria-live="polite">Waiting for your usage file. Nothing has been uploaded or stored.</p>
            </div>
            <figure class="mascot-card material-card">
              <img src="assets/mud-buddy-kawaii-mascot.webp" alt="Cute Mud Buddy mascot holding a small water meter clipboard" />
              <figcaption>
                <strong>A friendly water detective for your home.</strong>
                <span>Built with love in Lafayette, CA.</span>
              </figcaption>
            </figure>
          </div>
        </section>

        <section class="shell analyzer-section" id="analyze">
          <div class="analyzer-intro">
            <p class="overline">What you get</p>
            <h2>A useful water briefing, not a dashboard.</h2>
            <p>In about 30 seconds, Mud Buddy gives you likely drivers, water-saving opportunities, official EBMUD next steps, and a simple first thing to check before the next bill.</p>
          </div>

          <div class="analyzer-grid">
            <aside class="material-card analyzer-helper">
              <p class="overline">What Mud Buddy does</p>
              <h3>A useful answer, not a homework assignment.</h3>
              <ul>
                <li>What changed since your normal daily use.</li>
                <li>Whether outdoor watering is the obvious suspect.</li>
                <li>What to check first to save money and water.</li>
                <li>When to use EBMUD directly instead of guessing.</li>
              </ul>
              <md-divider></md-divider>
              <p>Tip: this helps separate normal outdoor watering from patterns worth checking.</p>
            </aside>
            <aside class="material-card analyzer-helper">
              <p class="overline">Privacy boundary</p>
              <h3>Your browser does the work.</h3>
              <ul>
                <li>No EBMUD password.</li>
                <li>No server upload.</li>
                <li>No browser storage.</li>
                <li>No account, billing, or settings changes.</li>
              </ul>
              <md-divider></md-divider>
              <p>Use EBMUD directly for billing, emergency, pressure, outage, rebate, assistance, or water-quality issues.</p>
            </aside>
          </div>
        </section>

        <section class="shell browser-result-section" id="browserReport" aria-live="polite"></section>

        <section class="shell get-file-section" id="how">
          <article class="material-card helper-card">
            <p class="overline">Get your usage file</p>
            <h2>Download from EBMUD, then create your report.</h2>
            <p>Getting the file usually takes about 3 minutes. Once you have it, Mud Buddy creates a private report in your browser. Log into EBMUD yourself, open Track Usage or My Water Report, and download your billing usage file. Look for a Download your data or Export button.</p>
            <p class="helper-reassurance">This will not change your EBMUD account. Mud Buddy never needs your login, MFA code, or browser session.</p>
            <div class="mini-steps">
              <span><strong>1</strong> Log into EBMUD yourself</span>
              <span><strong>2</strong> Open Track Usage or My Water Report</span>
              <span><strong>3</strong> Download your usage file</span>
              <span><strong>4</strong> Come back and choose the file</span>
            </div>
            <div class="helper-actions">
              <md-filled-tonal-button data-file-guide="true">Show me the steps</md-filled-tonal-button>
              <md-outlined-button href="https://www.ebmud.com/customers/account" target="_blank" rel="noreferrer">Open EBMUD account page</md-outlined-button>
            </div>
          </article>
        </section>

        <section class="shell resource-strip" id="resources">
          <div class="section-head compact-head">
            <p class="overline">Official EBMUD resources</p>
            <h2>Use EBMUD directly when the next step is official.</h2>
            <p>Mud Buddy explains your usage file. EBMUD handles billing, emergencies, rebates, outages, pressure, assistance, and water quality.</p>
          </div>
          <div class="resource-grid" aria-label="Official EBMUD resources">${resourceCards}</div>
        </section>
      </main>

      <footer>
        <div class="shell footer-grid">
            <p><strong>Mud Buddy</strong><br />Private water-saving briefings for EBMUD customers.</p>
          <p>Not affiliated with EBMUD. Not a formal water audit, leak detector, plumbing inspection, billing tool, or official utility analysis.</p>
          <p>Built with love in Lafayette, CA. Goal: help neighbors save money and millions of gallons, one home at a time. <a href="docs/methodology.md">Methodology</a> | <a href="docs/privacy.md">Privacy</a> | <a href="docs/browser-control-safety.md">Browser safety</a> | <a href="https://x.com/danieloleary" target="_blank" rel="noreferrer">X</a> | <a href="https://www.linkedin.com/in/danieloleary/" target="_blank" rel="noreferrer">LinkedIn</a> | <a href="https://olearygood.com/" target="_blank" rel="noreferrer">O'Leary Good</a></p>
        </div>
      </footer>

      <md-dialog id="checklistDialog" aria-label="Privacy boundary dialog">
        <div slot="headline">Your usage file stays in the browser</div>
        <form slot="content" method="dialog">
          <p>The analyzer reads the selected usage file with your browser's file picker. It does not post the file, store it in browser storage, put it in a URL, or show the filename in the report.</p>
        </form>
        <div slot="actions"><md-text-button id="closeChecklist">Close</md-text-button></div>
      </md-dialog>

      <md-dialog id="usageFileDialog" aria-label="How to get your EBMUD usage file">
        <div slot="headline">How to get your EBMUD usage file</div>
        <form slot="content" method="dialog">
          <p class="dialog-lede">You do not need to understand the file. Just download it from EBMUD and drop it into Mud Buddy.</p>
          <ol class="dialog-steps">
            <li>Log into your EBMUD account yourself.</li>
            <li>Open Track Usage or My Water Report.</li>
            <li>Look for Download your data or Export.</li>
            <li>Save the usage file, then come back here and choose the file.</li>
          </ol>
          <p class="dialog-note">Mud Buddy does not change your EBMUD account and never needs your password, MFA code, cookies, or browser session.</p>
        </form>
        <div slot="actions">
          <md-text-button id="closeUsageFileGuide">Close</md-text-button>
          <md-filled-tonal-button href="https://www.ebmud.com/customers/account" target="_blank" rel="noreferrer">Open EBMUD</md-filled-tonal-button>
        </div>
      </md-dialog>
    `;
  }

  bind() {
    this.querySelector('#openChecklist').addEventListener('click', () => this.querySelector('#checklistDialog').show());
    this.querySelector('#closeChecklist').addEventListener('click', () => this.querySelector('#checklistDialog').close());
    this.querySelector('#closeUsageFileGuide').addEventListener('click', () => this.querySelector('#usageFileDialog').close());
    this.querySelectorAll('[data-file-guide="true"]').forEach((node) => {
      node.addEventListener('click', (event) => {
        event.preventDefault();
        this.querySelector('#usageFileDialog').show();
      });
    });

    const input = this.querySelector('#csvInput');
    const openPicker = () => input.click();
    const moveToAnalyzer = () => this.showAnalyzer(true);
    this.querySelector('#topAnalyze').addEventListener('click', moveToAnalyzer);
    this.querySelector('#heroAnalyze').addEventListener('click', moveToAnalyzer);
    this.querySelector('#chooseCsv').addEventListener('click', openPicker);
    this.querySelector('#dropzone').addEventListener('click', openPicker);
    this.querySelector('#trySample').addEventListener('click', () => this.loadSample());
    this.querySelector('#heroSample').addEventListener('click', () => {
      this.showAnalyzer(false);
      this.loadSample();
    });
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

  showAnalyzer(focusAction = false) {
    this.classList.add('has-opened-analyzer');
    this.querySelector('.upload-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (focusAction) {
      window.setTimeout(() => this.querySelector('#chooseCsv')?.focus(), 320);
    }
  }

  setUploadState(status, progress = 0, isError = false) {
    const statusNode = this.querySelector('#uploadStatus');
    statusNode.textContent = status;
    statusNode.classList.toggle('is-error', isError);
    this.querySelector('#uploadProgress').value = progress;
  }

  async analyzeFile(file) {
    const request = ++this.analysisRequest;
    if (/\.xlsx?$/i.test(file.name) || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
      this.setUploadState('Choose CSV in My Water Report, then open that CSV here.', 0, true);
      return;
    }
    const pdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    if (!pdf && !/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      this.setUploadState('That does not look like EBMUD usage data. Please choose the billing usage export from EBMUD.', 0, true);
      return;
    }
    if (file.size > MAX_USAGE_BYTES) {
      this.setUploadState(TOO_LARGE, 0, true);
      return;
    }
    this.setUploadState('Reading the selected usage file locally in your browser...', 0.35);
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
          ? 'Could not read an EBMUD billing table in that PDF. Choose CSV in My Water Report and try again.'
          : 'Could not read that usage file.';
        this.showUploadError(new Error(message));
      }
      return;
    }
    if (request === this.analysisRequest) this.analyzeUploadCsv(text);
  }

  async loadSample() {
    const request = ++this.analysisRequest;
    this.setUploadState('Loading a sample report...', 0.3);
    try {
      const response = await fetch('examples/sample-ebmud-usage.csv', { cache: 'no-store' });
      if (!response.ok) throw new Error('Sample usage file was not available. Try the sample report instead.');
      const text = await response.text();
      if (request === this.analysisRequest) this.analyzeCsvText(text, { sample: true });
    } catch (error) {
      if (request === this.analysisRequest) this.showUploadError(error);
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
    this.showAnalyzer(false);
    this.setUploadState('Analyzing water-use patterns locally...', 0.72);
    const parsed = parseEbmudCsv(text, { maxRows: MAX_CSV_ROWS + 1 });
    const analysis = analyzeWaterUse(parsed.rows, parsed.invalidRows, parsed.warnings);
    this.lastShareText = buildShareText(analysis);
    renderBrowserReport(this.querySelector('#browserReport'), analysis, options);
    this.classList.add('has-browser-report');
    this.querySelector('#analyzeAnother')?.addEventListener('click', () => this.querySelector('#csvInput').click());
    this.querySelector('#printReport')?.addEventListener('click', () => window.print());
    this.querySelectorAll('[data-share-report="true"]').forEach((node) => {
      node.addEventListener('click', () => this.shareReport());
    });
    this.querySelectorAll('[data-copy-summary="true"]').forEach((node) => {
      node.addEventListener('click', () => this.copyShareSummary());
    });
    this.setUploadState('Report ready. Your usage file was analyzed in this browser.', 1);
    this.querySelector('#browserReport').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async shareReport() {
    const text = this.lastShareText || 'Mud Buddy helped me turn EBMUD usage data into practical water-saving checks. Runs locally in the browser. Not affiliated with EBMUD.';
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Mud Buddy water-saving hunt',
          text,
          url: window.location.href
        });
        this.setUploadState('Share sheet opened. Public-safe summary only.', 1);
        return;
      }
      await this.copyShareSummary('Share text copied. Public-safe summary only.');
    } catch (error) {
      if (error?.name === 'AbortError') return;
      await this.copyShareSummary('Share was not available, so the summary was copied instead.');
    }
  }

  async copyShareSummary(message = 'Share text copied. Public-safe summary only.') {
    const text = this.lastShareText || 'Mud Buddy helped me turn EBMUD usage data into practical water-saving checks. Runs locally in the browser. Not affiliated with EBMUD.';
    try {
      await navigator.clipboard.writeText(text);
      this.setUploadState(message, 1);
    } catch {
      this.setUploadState('Copy was blocked by the browser. You can still print or save the report as a PDF.', 1, true);
    }
  }

  showUploadError(error) {
    this.querySelector('#browserReport').replaceChildren();
    this.classList.remove('has-browser-report');
    this.setUploadState(error instanceof Error ? error.message : 'Could not analyze that usage file.', 0, true);
  }
}

customElements.define('mud-buddy-app', MudBuddyApp);
