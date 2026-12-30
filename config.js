/**
 * Google Sheets CMS Configuration for Paolo Mentasti's Website
 *
 * To connect your live Google Sheet:
 * 1. Open https://docs.google.com/spreadsheets/d/18mxcIScAbgnPS9f8qNUgf-GWGcBgmnMfETlUSTmNaKE/edit
 * 2. Click Share -> General access -> "Anyone with the link" (Viewer).
 * 3. Edit rows or add new exhibition tabs in the sheet—changes appear automatically!
 *
 * Tip: Append ?refresh=1 to the URL to bypass the 2-minute session cache immediately.
 */
window.SITE_CONFIG = {
  spreadsheetId: '18mxcIScAbgnPS9f8qNUgf-GWGcBgmnMfETlUSTmNaKE',
  pagesTab: 'Pages',
  fallbackDataUrl: 'data/site-data.json',
  cacheTtlMs: 120000
};
