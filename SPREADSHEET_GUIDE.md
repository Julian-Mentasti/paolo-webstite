# Spreadsheet CMS Guide (Paolo Mentasti Website)

This branch (`spreadsheet`) powers the website directly from a **private** Google Sheet—with native `Show?` checkboxes on every row, live photo thumbnails inside the sheet, and a separate staging site (`test.mentasti.art`) so you can test edits without touching `mentasti.art`.

## Links
- **Google Sheet CMS:** https://docs.google.com/spreadsheets/d/18mxcIScAbgnPS9f8qNUgf-GWGcBgmnMfETlUSTmNaKE/edit
- **Staging Site:** https://test.mentasti.art *(hosted via `Julian-Mentasti/paolo-website-test`)*

---

## 1. Keep Your Google Sheet 100% Private (One-Time Apps Script Setup)

Instead of sharing your Google Sheet publicly, attach a tiny Google Apps Script Web App that runs as you and serves only the checked (`Show? = TRUE`) rows as JSON:

1. Open your Google Sheet → **Extensions → Apps Script**.
2. Replace the default code in `Code.gs` with the full contents of `scripts/apps-script.gs`.
3. Click **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Click **Deploy**, authorize once, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
5. Paste that URL into `config.js` as `appsScriptUrl` (and push to `spreadsheet` / `paolo-website-test`).
6. In Google Sheets, click **Share → General access → Restricted**. Your spreadsheet is now completely private—nobody can open or view the Sheet, and unchecked rows are never even returned by the API!

---

## 2. Connect `test.mentasti.art` DNS (One-Time Record)

At your domain registrar for `mentasti.art`, add one DNS record:
- **Type:** `CNAME`
- **Host / Name:** `test`
- **Value / Target:** `julian-mentasti.github.io`

GitHub Pages (`Julian-Mentasti/paolo-website-test`) will automatically verify `test.mentasti.art` and provision HTTPS.

---

## 3. Show / Hide Any Artwork, Carousel Slide, or Page

Every tab has native **`Show?` checkboxes**:
- **Hide a whole artwork:** Uncheck `Show?` on the tinted artwork row—it hides the artwork and all of its carousel photos below it.
- **Hide a single carousel photo:** Uncheck `Show?` on just that white photo row—the rest of the carousel stays visible.
- **Hide a page, Home hero photo, About paragraph, or CV entry:** Uncheck `Show?` / `Show on Site?` on that row.

---

## 4. See Photo Thumbnails Inside Google Sheets

If Column A shows `#REF!`, open the spreadsheet in a desktop browser, click cell `A2` on `Home` or `Heaven`, and click **"Allow access"** once. All photo thumbnails will immediately render inside the cells.
