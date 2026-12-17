# Browser-Assisted EBMUD Workflow

Use this workflow only when the user explicitly asks an agent to help fetch their
EBMUD data ("go grab my water usage"). Normal people do not know what a CSV is;
the agent's job is to do the clicking and hand back plain English. The trust
boundary stays simple: human-authenticated, agent-operated. The user owns the
login; the agent drives only after sign-in.

Verified live Dec 17, 2026, end to end on a real account: cloud browser,
sign-in via secure entry, export downloaded, file parsed by Mud Buddy,
identifiers absent from the rendered report.

## The verified click path

1. ebmud.com > top menu "Customers" > "Your account" box > "See Your Water
   Report". Shortcut: `ebmud.watersmart.com/index.php/trackUsage` redirects to
   the same login. Trap: homepage "Sign in" and "Manage your account" land in
   the billing portal (ess.ebmud.com), not Track Usage. There is no
   water-report link on the homepage.
2. Sign in at cas.ebmud.com. "EBMUD ID (email address)" is just the user's
   email address, not the account number. Use the saved login from the user's
   secure vault; if none exists, show the secure entry card so the user
   provides it there. Ask before controlling the browser session unless the
   user already told you to go. Never ask for a password in chat, never see or
   hold it. The manual fallback always works: the user logs in themselves and
   confirms, then the agent resumes.
3. In WaterSmart ("My Water Report Program"), do not hunt for a download
   button on the Track page; there is none. Click "Settings" (gear) in the top
   menu > "Download Your Data" at the very bottom of the dropdown > blue
   "Download" button under "Billing Period Data". One click downloads the full
   history as a usage file. No date-range, format, or column choices. This is
   the only export route.
4. Optional statement PDF: ebmud.com > "Manage your account" tile > sign in >
   close the "Confirm Your Contact Information" popup > "Statements" tab >
   document icon on the newest row. It saves as `download.pdf`; rename it with
   the statement date. A bill PDF is not a usage table and Mud Buddy rejects
   it with guidance instead of producing garbage.

## Store, parse, report

- The raw usage file is the record: store it append-only in the household's
  own storage, never on a Mud Buddy server, never in a public repo. The
  downloaded file name contains the account number
  (`Billing_Usage_for_<account>.csv`); rename on store, for example
  `ebmud-usage-export-YYYY-MM-DD.csv`.
- Columns: Account Number, Reading Date, Days in Read Period, Meter Reading,
  CCF, Customer GPD, Average Households GPD, Top 20% GPD, WaterScore, Meter
  Class, Meter. Customer GPD is the primary trend metric; 1 CCF = 748 gallons.
- Parse into a longitudinal store; agents default to parsed data. Raw access
  is a separate, explicit, logged call. Raw rows never appear in digests,
  charts, or public artifacts.
- Report in plain English as heuristic pattern clues: normal daily use,
  seasonal pattern, peak period, what changed since last period, first checks
  if a pattern looks off. Educate and entertain; never shame, never diagnose
  a leak. Billing totals cannot separate irrigation from pool fills from
  occupancy; say so. With 1-3 periods, snapshot only, no invented baseline.
  Generate a local private report first; `--public` only when the user asks
  to share or publish.
- Cadence by meter type: no "Hourly" tab in Track Usage means a manually read
  meter and new data about every two months, so check per billing period, not
  daily. An "Hourly" tab means a smart meter; a monthly check is reasonable,
  and EBMUD's own leak alerts already cover hourly anomalies.

## Browser-Control Script Contract

- Automation may open the portal and navigate after sign-in.
- Sign-in is human-authenticated: saved login from the user's secure vault or
  a secure entry card the user fills in. The agent never sees the password.
- The human completes MFA, CAPTCHA, security questions, consent screens, and
  "remember this device" choices. If MFA appears, pause and hand that step to
  the user; never guess a code.
- Prefer the official download over scraping tables from authenticated pages.
- Process the downloaded usage file with the same report generator used by
  manual workflows.
- At the end, remind the user to log out of EBMUD if this is a shared computer.

## Hard Stops

- Don't ask for or store usernames, passwords, MFA codes, cookies, localStorage, sessionStorage, auth headers, or session tokens.
- Don't bypass CAPTCHA, MFA, rate limits, bot detection, or access controls.
- Don't scrape account pages if the official usage export is available.
- Don't alter billing, autopay, contact, household-profile, service, or account settings. Read-only, always.
- Don't publish or commit raw usage files, screenshots of logged-in pages, account numbers, meter IDs, service addresses, or exact absence/vacation patterns. The WaterSmart header band shows service address and account number on every page; blur or crop it in any image, or describe the screen instead.
- If the portal layout changes or a page is unclear, stop and walk the user through the manual download in plain words. Never say CSV or PDF without "the file EBMUD gives you" beside it.

## Public Sharing Checklist

Before publishing or sharing a report, verify:

- No name.
- No service address.
- No account number.
- No meter ID.
- No raw usage-file.
- No local file paths.
- No exact absence/vacation pattern.
- Footer says the report isn't affiliated with EBMUD and isn't a formal water audit.

## Official Resource Routing

If the issue looks urgent, billing-related, pressure/outage-related, water-quality-related, rebate-related, or assistance-related, direct the user to official EBMUD resources instead of over-interpreting Mud Buddy data. Mud Buddy helps interpret exported usage patterns. Official account, billing, emergency, rebate, conservation, outage, pressure, assistance, and water-quality actions happen on EBMUD's site.

Use public EBMUD pages only, not authenticated or session-specific URLs.
