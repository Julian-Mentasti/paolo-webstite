/**
 * Private Google Sheet Web App for Paolo Mentasti's Website
 *
 * Keeps your Google Sheet 100% PRIVATE ("Restricted") while serving only the
 * visible rows as fast JSON to mentasti.art and test.mentasti.art.
 *
 * One-time setup (takes ~1 minute):
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Delete any placeholder code in Code.gs and paste this entire file.
 * 3. Click Deploy -> New deployment -> Select type: "Web app".
 *    - Description: "Paolo Website CMS"
 *    - Execute as: "Me"
 *    - Who has access: "Anyone"
 * 4. Click Deploy, authorize once, and copy the Web App URL (ends in /exec).
 * 5. Paste that URL into config.js as `appsScriptUrl`.
 * 6. In Google Sheets, click Share -> set General access back to "Restricted"!
 */

function isRowShown(val) {
  if (val === false) return false;
  if (val === true) return true;
  var s = String(val === null || val === undefined ? '' : val).trim().toLowerCase();
  if (!s) return true;
  return s === 'true' || s === 'yes' || s === '1' || s === 'y';
}

function sheetToObjects(sheet) {
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];

  var headers = values[0].map(function (h) {
    return String(h || '').trim().toLowerCase();
  });

  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowVals = values[r];
    var obj = {};
    var hasAnyValue = false;

    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key || key === 'photo' || key === 'icon') continue;
      var raw = rowVals[c];
      var val = typeof raw === 'boolean'
        ? (raw ? 'TRUE' : 'FALSE')
        : String(raw === null || raw === undefined ? '' : raw).trim();
      if (val !== '' && val !== 'TRUE' && val !== 'FALSE') {
        hasAnyValue = true;
      }
      obj[key] = val;
    }

    if (hasAnyValue) {
      rows.push(obj);
    }
  }
  return rows;
}

function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var pagesSheet = ss.getSheetByName('Pages');
  var allPages = sheetToObjects(pagesSheet);

  // Only expose pages where "Show on Site?" is checked
  var visiblePages = allPages.filter(function (p) {
    var showVal = p['show on site?'] !== undefined ? p['show on site?'] : p['visible'];
    return isRowShown(showVal);
  });

  var tabs = { Pages: visiblePages };
  var seen = { Pages: true };

  visiblePages.forEach(function (p) {
    var tabName = p['spreadsheet tab'] || p['tab'];
    if (!tabName || seen[tabName]) return;
    seen[tabName] = true;

    var rawRows = sheetToObjects(ss.getSheetByName(tabName));

    // Strip hidden rows on the server so unpublished drafts never leave your private sheet
    var pageType = String(p['page type'] || p['type'] || '').toLowerCase();
    if (pageType.indexOf('gallery') !== -1 || pageType === '') {
      var filtered = [];
      var hidingArtwork = false;
      rawRows.forEach(function (row) {
        var title = row['artwork title'] || row['title'] || '';
        var medium = row['medium'] || row['medium / materials'] || '';
        var desc = row['description'] || '';
        var layout = row['layout'] || '';
        var section = row['section'] || '';
        var linkLabel = row['extra link label'] || row['link label'] || row['link_label'] || '';
        var startsNew = Boolean(title || medium || desc || layout || section || linkLabel);
        var shown = isRowShown(row['show?']);

        if (startsNew) {
          hidingArtwork = !shown;
          if (!hidingArtwork) filtered.push(row);
        } else if (!hidingArtwork && shown) {
          filtered.push(row);
        }
      });
      tabs[tabName] = filtered;
    } else {
      tabs[tabName] = rawRows.filter(function (row) {
        return row['show?'] === undefined ? true : isRowShown(row['show?']);
      });
    }
  });

  var payload = {
    updatedAt: new Date().toISOString(),
    tabs: tabs
  };

  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
