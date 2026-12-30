# Spreadsheet CMS Guide (Paolo Mentasti Website)

This branch (`spreadsheet`) powers the entire website directly from a Google Sheet—no code edits are needed to add artworks, update text, swap photos, or publish brand-new exhibition pages.

## Spreadsheet Link

- **Google Sheet:** https://docs.google.com/spreadsheets/d/18mxcIScAbgnPS9f8qNUgf-GWGcBgmnMfETlUSTmNaKE/edit
- Configured in `config.js` (`SITE_CONFIG.spreadsheetId`).

## One-Time Setup to Go Live

1. Open the Google Sheet above.
2. Click **Share** (top-right) → under **General access**, choose **Anyone with the link** as **Viewer**.
3. Reload the website (or visit `?refresh=1` to bypass the 2-minute session cache immediately).

*(Until the sheet is shared publicly, or if Google Sheets is temporarily unreachable, the site automatically falls back to `data/site-data.json` so nothing ever breaks.)*

## How Paolo Updates the Website

### Add a New Artwork or Carousel
Open any gallery tab (e.g., `Heaven` or `Immigration Forms`) and add a new row:
- **`images`**: Paste **one** image path or Google Drive link for a single static artwork, or put **multiple images on separate lines** (`Alt+Enter` / `Option+Enter` inside the cell) to automatically create an arrow-driven carousel.
- **`title`**, **`medium`**, **`description`**: Standard artwork caption (blank line inside `description` starts a new paragraph).
- **`section`** *(optional)*: Group works under subsections like `Sculpture`, `Drawing`, `Photo`—the sidebar sublinks and mobile section bar appear automatically.
- **`layout`** *(optional)*: `side` (default), `narrow` (tall portrait piece beside caption), `stacked` (full-width photo above caption), or `thanks`.
- **`aspect`** *(optional)*: `standard` (4:3), `wide` (3:2), or `portrait` (3:4).
- **`link_label` / `link_url`** *(optional)*: Video or PDF handout link.
- **`collapsible`** *(optional)*: Set to `yes` for a `read more / read less` toggle on long essays.

### Use Photos from Google Drive
1. Upload the photo to Google Drive.
2. Right-click → **Share** → **Anyone with the link (Viewer)** → **Copy link**.
3. Paste the link directly into the `images` cell. The website automatically converts Drive links (`drive.google.com/file/d/...`) into fast direct image URLs.

### Add a Brand-New Exhibition Page (New Tab!)
1. In Google Sheets, duplicate an existing gallery tab (like `Heaven`) and rename it (e.g., `New Show 2027`).
2. Add one row to the **`Pages`** tab:
   - `slug`: URL slug (e.g. `new-show-2027`)
   - `title`: Sidebar label (e.g. `New Show 2027`)
   - `type`: `gallery`
   - `tab`: Exact tab name (`New Show 2027`)
   - `visible`: `yes` (set to `no` to hide without deleting)
   - `favicon`: `resources/amphora.png`

### Other Tabs
- **`Home`**: Add/remove rows to control which artworks appear randomly on the home page.
- **`About`**: One row per paragraph. Keep `shape = amphora` on the first row for the vase silhouette, or change to `plain` for a standard text column.
- **`Contact`**: Update email text, optional note, or photo.
- **`CV`**: Add rows with `category`, `year`, `entry`, and optional `link_label` / `link_url`. Wrap exhibition titles in `*asterisks*` to italicize them. Keep the `Media` row for the sidebar video.
