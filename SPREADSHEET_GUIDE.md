# Spreadsheet CMS Guide (Paolo Mentasti Website)

This branch (`spreadsheet`) powers the entire website directly from a Google Sheet—with **live photo thumbnails right inside the spreadsheet**, dropdown menus, and zero code needed to edit artworks, swap photos, or add brand-new exhibition pages.

## Spreadsheet Link

- **Google Sheet:** https://docs.google.com/spreadsheets/d/18mxcIScAbgnPS9f8qNUgf-GWGcBgmnMfETlUSTmNaKE/edit
- Configured in `config.js` (`SITE_CONFIG.spreadsheetId`).

## One-Time Setup to Go Live

1. Open the Google Sheet above.
2. Click **Share** (top-right) → under **General access**, choose **Anyone with the link** as **Viewer**.
3. Reload the website (or visit `?refresh=1` to bypass the 2-minute session cache immediately).

*(Until it is shared publicly, or if Google Sheets is offline, the site automatically falls back to `data/site-data.json`.)*

## How Paolo Updates the Website

### Why Photos Use Live Formula Thumbnails (Not Copy-Pasted Images)
Google Sheets does not allow external websites to read images pasted directly via *Insert → Image in cell*. Instead, every image row has a **`Photo`** column that automatically renders the real photograph right inside Google Sheets from the **`Photo Link (or Drive URL)`** column—so Paolo sees every single artwork photo visually while the live website loads full-resolution images reliably.

### Add a Photo from Google Drive
1. Upload the photo to Google Drive.
2. Right-click → **Share** → **Anyone with the link (Viewer)** → **Copy link**.
3. Paste that link into **`Photo Link (or Drive URL)`**. Both the spreadsheet thumbnail and the website update automatically!

### Add an Artwork or Multi-Photo Carousel
In any exhibition tab (`Heaven`, `Immigration Forms`, or any new tab):
- **New artwork (tinted row):** Fill in `Artwork Title`, `Medium`, `Description`, `Photo Link (or Drive URL)`, and pick options from the `Layout` / `Frame Shape` / `Read More?` dropdowns.
- **Additional carousel slides (white rows directly below):** Insert a row underneath the artwork, paste the next photo URL in `Photo Link (or Drive URL)`, and **leave `Artwork Title` blank**. The spreadsheet immediately displays its thumbnail and the website automatically groups it into the artwork's static arrow-driven carousel!

### Add a Brand-New Exhibition Page (New Tab)
1. Right-click the `Heaven` tab → **Duplicate** → rename it (e.g., `New Show 2027`).
2. Add one row in the **`Pages`** tab with `Page Name`, `Page Type = Exhibition Gallery`, `Spreadsheet Tab = New Show 2027`, `Show on Site? = Yes`, and a short `URL Slug` (e.g., `new-show-2027`).

### Other Tabs
- **`Start Here`**: Built-in plain-English cheat sheet right inside the spreadsheet.
- **`Home`**: Add/remove rows to control the random home-page hero photo pool (each row shows its real photo thumbnail).
- **`About`**: One row per paragraph; pick `Amphora Vase` or `Plain Column` from the `Bio Style` dropdown.
- **`Contact`**: Update email text, optional note, or photo link (with live thumbnail preview).
- **`CV`**: Add rows under any category; wrap exhibition titles in `*asterisks*` for italics. Keep the `Media` row for the sidebar video.
