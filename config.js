/**
 * Google Sheets CMS Configuration for Paolo Mentasti's Website
 *
 * PRIVATE SHEET MODE (Recommended — keep your Google Sheet Restricted!):
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Paste scripts/apps-script.gs and Deploy -> New deployment -> Web app
 *    (Execute as: Me, Who has access: Anyone).
 * 3. Paste the deployed https://script.google.com/macros/s/.../exec URL below.
 * 4. Change your Google Sheet sharing back to "Restricted"!
 *
 * Tip: Append ?refresh=1 to any URL to bypass the 2-minute session cache immediately.
 */
window.SITE_CONFIG = {
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbx47CVooGYacLs60YKEMRY1t4NWVIV2D18oPROjWHq34hFjKtrWh7_IpqGvdoOWNqOV/exec',
  spreadsheetId: '18mxcIScAbgnPS9f8qNUgf-GWGcBgmnMfETlUSTmNaKE',
  pagesTab: 'Pages',
  fallbackDataUrl: 'data/site-data.json',
  cacheTtlMs: 120000
};
