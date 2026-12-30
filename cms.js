/**
 * Google Sheets CMS Engine for Paolo Mentasti's Portfolio
 *
 * Reads all pages, navigation tabs, galleries, home random hero images,
 * amphora About bio, Contact info, and CV rows directly from a Google Sheet.
 * Supports both human-friendly headers ("Artwork Title", "Photo Link (or Drive URL)")
 * and multi-row carousels (consecutive rows with blank title append photos to the
 * artwork above, so every single photo displays a live thumbnail in Google Sheets).
 * Falls back gracefully to data/site-data.json if the sheet is private or offline.
 */
(function () {
  'use strict';

  var cfg = window.SITE_CONFIG || {};
  var tabCache = {};
  var fallbackPromise = null;
  var pagesList = [];
  var forceRefresh = /[?&]refresh=1\b/.test(window.location.search);

  /* ------------------------------------------------------------------------
   * Utilities: RFC-4180 CSV Parser, Header Helpers, Google Drive URL Resolver
   * --------------------------------------------------------------------- */
  function parseCsv(text) {
    var rows = [];
    var row = [];
    var cell = '';
    var inQuotes = false;

    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cell);
          cell = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(cell);
          rows.push(row);
          row = [];
          cell = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(cell);
          rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }

    if (cell.length > 0 || row.length > 0) {
      row.push(cell);
      rows.push(row);
    }

    if (!rows.length) return [];
    var headers = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    var objects = [];

    for (var r = 1; r < rows.length; r++) {
      var cells = rows[r];
      var isEmpty = true;
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        var key = headers[c];
        if (!key) continue;
        var val = c < cells.length ? cells[c].trim() : '';
        if (val !== '') isEmpty = false;
        obj[key] = val;
      }
      if (!isEmpty) objects.push(obj);
    }
    return objects;
  }

  function pick(row, keys) {
    if (!row) return '';
    for (var i = 0; i < keys.length; i++) {
      var v = row[keys[i]];
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        return String(v).trim();
      }
    }
    return '';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatInlineItalics(str) {
    return escapeHtml(str).replace(/\*([^*]+)\*/g, '<i>$1</i>');
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function extractDriveId(url) {
    var s = String(url || '').trim();
    var m =
      s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      s.match(/drive\.google\.com\/open\?[^#]*id=([a-zA-Z0-9_-]+)/) ||
      s.match(/drive\.google\.com\/uc\?[^#]*id=([a-zA-Z0-9_-]+)/) ||
      s.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
    return m ? m[1] : null;
  }

  function resolveImageInfo(raw) {
    var url = String(raw || '').trim();
    if (!url) return null;
    var driveId = extractDriveId(url);
    if (driveId) {
      return {
        src: 'https://lh3.googleusercontent.com/d/' + driveId + '=w2000',
        fallbackSrc: 'https://drive.google.com/thumbnail?id=' + driveId + '&sz=w2000'
      };
    }
    return { src: url, fallbackSrc: '' };
  }

  function resolveLinkUrl(raw) {
    var url = String(raw || '').trim();
    if (!url) return '';
    var driveId = extractDriveId(url);
    if (driveId && url.indexOf('drive.google.com') !== -1) {
      return 'https://drive.google.com/file/d/' + driveId + '/view';
    }
    return url;
  }

  function splitImages(raw) {
    return String(raw || '')
      .split(/\r?\n|\|/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  function isTruthy(val, defaultVal) {
    var v = String(val || '').trim().toLowerCase();
    if (!v) return !!defaultVal;
    return v === 'yes' || v === 'true' || v === '1' || v === 'y';
  }

  function normalizePageType(raw) {
    var v = String(raw || '').trim().toLowerCase();
    if (v === 'home') return 'home';
    if (v === 'about') return 'about';
    if (v === 'contact') return 'contact';
    if (v === 'cv') return 'cv';
    return 'gallery';
  }

  function normalizeLayout(raw) {
    var v = String(raw || '').trim().toLowerCase();
    if (v.indexOf('full') !== -1 || v === 'stacked') return 'stacked';
    if (v.indexOf('tall') !== -1 || v.indexOf('portrait') !== -1 || v === 'narrow') return 'narrow';
    if (v.indexOf('closing') !== -1 || v === 'thanks') return 'thanks';
    return 'side';
  }

  function normalizeAspect(raw) {
    var v = String(raw || '').trim().toLowerCase();
    if (v.indexOf('wide') !== -1 || v.indexOf('3:2') !== -1) return 'wide';
    if (v.indexOf('tall') !== -1 || v.indexOf('portrait') !== -1 || v.indexOf('3:4') !== -1) return 'portrait';
    return 'standard';
  }

  function normalizeRows(raw) {
    if (Array.isArray(raw)) return raw;
    return raw ? [raw] : [];
  }

  /* ------------------------------------------------------------------------
   * Data Layer: Live Google Sheets CSV + Session Cache + JSON Fallback
   * --------------------------------------------------------------------- */
  function loadFallbackData() {
    if (!fallbackPromise) {
      var url = cfg.fallbackDataUrl || 'data/site-data.json';
      fallbackPromise = fetch(url)
        .then(function (res) {
          if (!res.ok) throw new Error('Fallback JSON unavailable');
          return res.json();
        })
        .catch(function () { return { tabs: {} }; });
    }
    return fallbackPromise;
  }

  function readSessionCache(key) {
    if (forceRefresh || !cfg.cacheTtlMs) return null;
    try {
      var raw = sessionStorage.getItem(key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (Date.now() - parsed.ts < cfg.cacheTtlMs) {
        return parsed.rows;
      }
    } catch (e) {}
    return null;
  }

  function writeSessionCache(key, rows) {
    if (!cfg.cacheTtlMs) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), rows: rows }));
    } catch (e) {}
  }

  function fetchTab(tabName) {
    if (tabCache[tabName]) {
      return Promise.resolve(tabCache[tabName]);
    }

    var cacheKey = 'paolo_sheet_v2_' + (cfg.spreadsheetId || 'local') + '_' + tabName;
    var cached = readSessionCache(cacheKey);
    if (cached) {
      tabCache[tabName] = cached;
      return Promise.resolve(cached);
    }

    var sheetId = cfg.spreadsheetId;
    if (!sheetId) {
      return loadFallbackData().then(function (fb) {
        var rows = normalizeRows(fb.tabs && fb.tabs[tabName]);
        tabCache[tabName] = rows;
        return rows;
      });
    }

    var gvizUrl =
      'https://docs.google.com/spreadsheets/d/' +
      encodeURIComponent(sheetId) +
      '/gviz/tq?tqx=out:csv&sheet=' +
      encodeURIComponent(tabName);

    return fetch(gvizUrl, { mode: 'cors' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('text/html') !== -1) {
          throw new Error('Sheet is private (returned HTML login page)');
        }
        return res.text();
      })
      .then(function (csvText) {
        if (/^\s*<!doctype\s+html/i.test(csvText) || /^\s*<html/i.test(csvText)) {
          throw new Error('Sheet returned HTML instead of CSV');
        }
        var rows = parseCsv(csvText);
        tabCache[tabName] = rows;
        writeSessionCache(cacheKey, rows);
        return rows;
      })
      .catch(function (err) {
        if (window.console && console.info) {
          console.info(
            '[CMS] Using bundled fallback for tab "' + tabName + '" (' + err.message + ')'
          );
        }
        return loadFallbackData().then(function (fb) {
          var rows = normalizeRows(fb.tabs && fb.tabs[tabName]);
          tabCache[tabName] = rows;
          return rows;
        });
      });
  }

  /* ------------------------------------------------------------------------
   * Navigation Renderer
   * --------------------------------------------------------------------- */
  function renderNav(activePage, sections) {
    var desktopNav = document.querySelector('[data-desktop-nav]');
    var mobileNav = document.querySelector('[data-mobile-nav]');
    var mobileBrand = document.querySelector('[data-mobile-brand]');
    var desktopBrand = document.querySelector('[data-desktop-brand]');
    var mobileSecBar = document.querySelector('[data-mobile-section-bar]');

    var homePage = pagesList.find(function (p) { return p.type === 'home'; }) || pagesList[0];
    var siteName = (homePage && homePage.title) || 'Paolo Mentasti';
    var isHome = activePage && homePage && activePage.slug === homePage.slug;

    var brandHtml = isHome ? '<s>' + escapeHtml(siteName) + '</s>' : escapeHtml(siteName);
    if (desktopBrand) {
      desktopBrand.innerHTML = brandHtml;
      desktopBrand.setAttribute('href', '#' + (homePage ? homePage.slug : 'home'));
    }
    if (mobileBrand) {
      mobileBrand.innerHTML = brandHtml;
      mobileBrand.setAttribute('href', '#' + (homePage ? homePage.slug : 'home'));
    }

    var navPages = pagesList.filter(function (p) { return p.type !== 'home'; });

    function buildItems(includeSublist) {
      return navPages
        .map(function (page) {
          var isCurrent = activePage && page.slug === activePage.slug;
          var label = isCurrent
            ? '<s>' + escapeHtml(page.title) + '</s>'
            : escapeHtml(page.title);
          var ariaCurrent = isCurrent ? ' aria-current="page"' : '';
          var subHtml = '';

          if (includeSublist && isCurrent && sections && sections.length > 0) {
            subHtml =
              '<ul class="nav-sublist">' +
              sections
                .map(function (sec, idx) {
                  var cls = idx === 0 ? ' class="is-active"' : '';
                  return (
                    '<li><a href="#' +
                    escapeHtml(page.slug) +
                    '/' +
                    escapeHtml(sec.slug) +
                    '" data-section-link="' +
                    escapeHtml(sec.slug) +
                    '"' +
                    cls +
                    '>' +
                    escapeHtml(sec.name) +
                    '</a></li>'
                  );
                })
                .join('') +
              '</ul>';
          }

          return (
            '<li><a href="#' +
            escapeHtml(page.slug) +
            '"' +
            ariaCurrent +
            '>' +
            label +
            '</a>' +
            subHtml +
            '</li>'
          );
        })
        .join('');
    }

    if (desktopNav) desktopNav.innerHTML = buildItems(true);
    if (mobileNav) mobileNav.innerHTML = buildItems(false);

    if (mobileSecBar) {
      if (sections && sections.length > 0) {
        mobileSecBar.innerHTML = sections
          .map(function (sec, idx) {
            var cls = idx === 0 ? ' class="is-active"' : '';
            return (
              '<a href="#' +
              escapeHtml(activePage.slug) +
              '/' +
              escapeHtml(sec.slug) +
              '" data-section-link="' +
              escapeHtml(sec.slug) +
              '"' +
              cls +
              '>' +
              escapeHtml(sec.name) +
              '</a>'
            );
          })
          .join('');
        mobileSecBar.hidden = false;
      } else {
        mobileSecBar.innerHTML = '';
        mobileSecBar.hidden = true;
      }
    }
  }

  /* ------------------------------------------------------------------------
   * Page Type Renderers
   * --------------------------------------------------------------------- */
  function imgTagHtml(rawUrl, altText, lazy) {
    var info = resolveImageInfo(rawUrl);
    if (!info) return '';
    var fallbackAttr = info.fallbackSrc
      ? ' data-fallback-src="' + escapeHtml(info.fallbackSrc) + '"'
      : '';
    var lazyAttr = lazy ? ' loading="lazy"' : '';
    return (
      '<img class="artwork-img" src="' +
      escapeHtml(info.src) +
      '"' +
      fallbackAttr +
      ' alt="' +
      escapeHtml(altText || 'Artwork') +
      '"' +
      lazyAttr +
      ' decoding="async">'
    );
  }

  function bindImageFallbacks(container) {
    var imgs = container.querySelectorAll('img[data-fallback-src]');
    imgs.forEach(function (img) {
      img.addEventListener('error', function () {
        var fb = img.getAttribute('data-fallback-src');
        if (fb && img.src !== fb) {
          img.removeAttribute('data-fallback-src');
          img.src = fb;
        }
      });
    });
  }

  function renderHome(mainEl, rows) {
    var items = rows
      .map(function (r) {
        return {
          image: pick(r, ['photo link (or drive url)', 'photo link', 'image']),
          alt: pick(r, ['caption / alt text', 'caption', 'alt']),
          creditText: pick(r, ['website credit name', 'credit_text']),
          creditUrl: pick(r, ['website credit url', 'credit_url'])
        };
      });

    var images = items.filter(function (r) { return r.image; });
    var creditRow = items.find(function (r) { return r.creditText; });

    var chosen = images[0] || null;
    if (images.length > 1) {
      var lastSrc = '';
      try {
        lastSrc = sessionStorage.getItem('paolo_last_hero') || '';
      } catch (e) {}
      var pool = images.filter(function (r) { return r.image !== lastSrc; });
      if (!pool.length) pool = images;
      chosen = pool[Math.floor(Math.random() * pool.length)];
      try {
        sessionStorage.setItem('paolo_last_hero', chosen.image);
      } catch (e) {}
    }

    var heroHtml = chosen ? imgTagHtml(chosen.image, chosen.alt || 'Paolo Mentasti artwork', false) : '';
    var creditHtml = '';
    if (creditRow && creditRow.creditText) {
      var creditLink = creditRow.creditUrl
        ? '<a href="' + escapeHtml(creditRow.creditUrl) + '" target="_blank" rel="noopener">' + escapeHtml(creditRow.creditText) + '</a>'
        : escapeHtml(creditRow.creditText);
      creditHtml = '<p class="site-credit">Website by ' + creditLink + '</p>';
    }

    mainEl.innerHTML = '<div class="home-hero">' + heroHtml + creditHtml + '</div>';
    bindImageFallbacks(mainEl);
  }

  /**
   * Groups gallery rows into artworks:
   * - A row with title, medium, description, or layout starts a new artwork.
   * - Subsequent rows with blank metadata append their photo(s) to the previous artwork's carousel!
   */
  function groupGalleryRows(rows) {
    var artworks = [];

    rows.forEach(function (r) {
      var title = pick(r, ['artwork title', 'title']);
      var medium = pick(r, ['medium', 'medium / materials']);
      var description = pick(r, ['description']);
      var section = pick(r, ['section']);
      var layoutRaw = pick(r, ['layout']);
      var aspectRaw = pick(r, ['frame shape', 'aspect']);
      var collapsible = pick(r, ['read more?', 'collapse long text?', 'collapsible']);
      var linkLabel = pick(r, ['extra link label', 'link label', 'link_label']);
      var linkUrl = pick(r, ['extra link url', 'link url', 'link_url']);
      var imgRaw = pick(r, ['photo link (or drive url)', 'photo link', 'images', 'image']);
      var imgs = splitImages(imgRaw);

      var startsNew = Boolean(title || medium || description || layoutRaw || section || linkLabel);
      if (!startsNew && artworks.length > 0 && imgs.length > 0) {
        artworks[artworks.length - 1].images = artworks[artworks.length - 1].images.concat(imgs);
        return;
      }

      if (!startsNew && imgs.length === 0) return;

      artworks.push({
        section: section,
        title: title,
        medium: medium,
        description: description,
        images: imgs,
        layout: normalizeLayout(layoutRaw),
        aspect: normalizeAspect(aspectRaw),
        collapsible: isTruthy(collapsible, false),
        linkLabel: linkLabel,
        linkUrl: linkUrl
      });
    });

    return artworks;
  }

  function renderGallery(mainEl, rows, pageSlug) {
    var artworks = groupGalleryRows(rows);
    var sections = [];
    var seenSections = {};

    var html = artworks
      .map(function (art, idx) {
        var secName = art.section;
        var secSlug = secName ? slugify(secName) : '';
        var anchorAttr = '';
        if (secSlug && !seenSections[secSlug]) {
          seenSections[secSlug] = true;
          sections.push({ name: secName, slug: secSlug });
          anchorAttr = ' id="section-' + escapeHtml(secSlug) + '" data-section-anchor="' + escapeHtml(secSlug) + '"';
        }

        var rowClasses = ['artwork-row'];
        if (art.layout === 'stacked') rowClasses.push('artwork-row--stacked');
        else if (art.layout === 'narrow' || art.layout === 'thanks') rowClasses.push('artwork-row--narrow');
        if (anchorAttr) rowClasses.push('gallery-section-anchor');

        var imgs = art.images;
        var mediaHtml = '';
        var altBase = art.title || 'Artwork';

        if (imgs.length > 1) {
          var carClasses = ['artwork-carousel'];
          if (art.aspect === 'wide') carClasses.push('artwork-carousel--wide');
          else if (art.aspect === 'portrait') carClasses.push('artwork-carousel--portrait');

          var slidesHtml = imgs
            .map(function (u, sIdx) {
              var lazy = !(idx === 0 && sIdx === 0);
              return (
                '<div class="carousel-slide">' +
                imgTagHtml(u, altBase + ' view ' + (sIdx + 1), lazy) +
                '</div>'
              );
            })
            .join('');

          mediaHtml =
            '<div class="' + carClasses.join(' ') + '" data-carousel tabindex="0" aria-label="' + escapeHtml(altBase) + '">' +
              '<div class="carousel-viewport">' +
                '<div class="carousel-track">' + slidesHtml + '</div>' +
              '</div>' +
              '<div class="carousel-controls">' +
                '<button type="button" class="carousel-btn" data-prev aria-label="Previous image">&lt;</button>' +
                '<span class="carousel-counter" aria-live="polite">1 / ' + imgs.length + '</span>' +
                '<button type="button" class="carousel-btn" data-next aria-label="Next image">&gt;</button>' +
              '</div>' +
            '</div>';
        } else if (imgs.length === 1) {
          mediaHtml =
            '<div class="artwork-single">' +
            imgTagHtml(imgs[0], altBase, false) +
            '</div>';
        }

        var captionInner = '';
        if (art.layout === 'thanks') {
          captionInner = '<p class="artwork-thanks">' + escapeHtml(art.description || art.title) + '</p>';
        } else {
          if (art.title) {
            captionInner += '<div class="artwork-title">' + escapeHtml(art.title) + '</div>';
          }
          if (art.medium) {
            captionInner += '<div class="artwork-medium">' + escapeHtml(art.medium) + '</div>';
          }
          if (art.description) {
            var paras = art.description.split(/\r?\n\s*\r?\n/);
            captionInner += paras
              .map(function (p) { return '<p>' + escapeHtml(p.trim()) + '</p>'; })
              .join('');
          }
          if (art.linkLabel && art.linkUrl) {
            captionInner +=
              '<div class="artwork-links"><a href="' +
              escapeHtml(resolveLinkUrl(art.linkUrl)) +
              '" target="_blank" rel="noopener">' +
              escapeHtml(art.linkLabel) +
              '</a></div>';
          }
        }

        var captionHtml = '';
        if (art.collapsible) {
          var bodyId = 'readmore-' + pageSlug + '-' + idx;
          captionHtml =
            '<div class="artwork-caption">' +
              '<div id="' + escapeHtml(bodyId) + '" class="readmore-body">' +
                captionInner +
              '</div>' +
              '<button type="button" class="readmore-btn" data-readmore-toggle aria-expanded="false" aria-controls="' + escapeHtml(bodyId) + '">read more</button>' +
            '</div>';
        } else {
          captionHtml = '<div class="artwork-caption">' + captionInner + '</div>';
        }

        return (
          '<section' + anchorAttr + ' class="' + rowClasses.join(' ') + '">' +
            mediaHtml +
            captionHtml +
          '</section>'
        );
      })
      .join('');

    mainEl.innerHTML = '<div class="artwork-list">' + html + '</div>';
    bindImageFallbacks(mainEl);
    return sections;
  }

  function renderAbout(mainEl, rows) {
    var paras = rows.map(function (r) { return pick(r, ['paragraph']); }).filter(Boolean);
    var shapeRaw = pick(rows[0], ['bio style', 'shape']).toLowerCase();
    var isPlain = shapeRaw.indexOf('plain') !== -1;
    var pHtml = paras.map(function (p) { return '<p>' + escapeHtml(p) + '</p>'; }).join('');

    if (isPlain) {
      mainEl.innerHTML = '<article class="text-column">' + pHtml + '</article>';
    } else {
      mainEl.innerHTML =
        '<div class="amphora-stage">' +
          '<article class="amphora-vessel" data-amphora lang="en">' +
            '<div class="amphora-wall amphora-wall--left" aria-hidden="true"></div>' +
            '<div class="amphora-wall amphora-wall--right" aria-hidden="true"></div>' +
            pHtml +
          '</article>' +
        '</div>';
    }
  }

  function renderContact(mainEl, rows) {
    var row = rows[0] || {};
    var email = pick(row, ['email display', 'email_display', 'email']);
    var note = pick(row, ['optional note', 'note']);
    var image = pick(row, ['photo link (or drive url)', 'photo link', 'image']);
    var alt = pick(row, ['photo alt text', 'image_alt', 'alt']) || 'Contact image';

    var leftHtml = '<div class="contact-email">' + escapeHtml(email) + '</div>';
    if (note) {
      leftHtml += '<p class="contact-note">' + escapeHtml(note) + '</p>';
    }
    var photoHtml = image
      ? '<div class="contact-photo">' + imgTagHtml(image, alt, false) + '</div>'
      : '';

    mainEl.innerHTML =
      '<div class="contact-grid">' +
        '<div>' + leftHtml + '</div>' +
        photoHtml +
      '</div>';
    bindImageFallbacks(mainEl);
  }

  function renderCv(mainEl, rows) {
    var normalized = rows.map(function (r) {
      return {
        category: pick(r, ['category']) || 'Other',
        year: pick(r, ['year']),
        entry: pick(r, ['entry (wrap *italics* in asterisks)', 'entry']),
        linkLabel: pick(r, ['link label', 'link_label']),
        linkUrl: pick(r, ['link url', 'link_url'])
      };
    });

    var mediaRows = normalized.filter(function (r) {
      return r.category.toLowerCase() === 'media';
    });
    var entryRows = normalized.filter(function (r) {
      return r.category.toLowerCase() !== 'media';
    });

    var groups = [];
    var groupMap = {};
    entryRows.forEach(function (r) {
      if (!groupMap[r.category]) {
        groupMap[r.category] = [];
        groups.push({ name: r.category, items: groupMap[r.category] });
      }
      groupMap[r.category].push(r);
    });

    var cvHtml = groups
      .map(function (group) {
        var lower = group.name.toLowerCase();
        var useYearSubheadings = lower.indexOf('group') !== -1 || lower.indexOf('press') !== -1;

        var bodyHtml = '';
        if (useYearSubheadings) {
          var byYear = [];
          var yearMap = {};
          group.items.forEach(function (item) {
            if (!yearMap[item.year]) {
              yearMap[item.year] = [];
              byYear.push({ year: item.year, entries: yearMap[item.year] });
            }
            yearMap[item.year].push(item);
          });

          bodyHtml = byYear
            .map(function (yg) {
              var yHeader = yg.year ? '<div class="cv-year">' + escapeHtml(yg.year) + '</div>' : '';
              var listItems = yg.entries
                .map(function (item) {
                  var link = item.linkUrl
                    ? ' <a href="' + escapeHtml(resolveLinkUrl(item.linkUrl)) + '" target="_blank" rel="noopener">' + escapeHtml(item.linkLabel || item.linkUrl) + '</a>'
                    : '';
                  return '<li>' + formatInlineItalics(item.entry) + link + '</li>';
                })
                .join('');
              return yHeader + '<ul class="cv-list">' + listItems + '</ul>';
            })
            .join('');
        } else {
          var flatItems = group.items
            .map(function (item) {
              var prefix = item.year ? escapeHtml(item.year) + ' &mdash; ' : '';
              var link = item.linkUrl
                ? ' <a href="' + escapeHtml(resolveLinkUrl(item.linkUrl)) + '" target="_blank" rel="noopener">' + escapeHtml(item.linkLabel || item.linkUrl) + '</a>'
                : '';
              return '<li>' + prefix + formatInlineItalics(item.entry) + link + '</li>';
            })
            .join('');
          bodyHtml = '<ul class="cv-list">' + flatItems + '</ul>';
        }

        return '<h2 class="cv-heading">' + escapeHtml(group.name) + '</h2>' + bodyHtml;
      })
      .join('');

    var mediaHtml = '';
    if (mediaRows.length) {
      var mediaSrc = mediaRows[0].entry;
      if (/\.(mp4|webm|ogg)(\?|$)/i.test(mediaSrc)) {
        mediaHtml =
          '<div class="cv-video-wrap">' +
            '<video controls playsinline preload="metadata">' +
              '<source src="' + escapeHtml(mediaSrc) + '" type="video/mp4">' +
              'Your browser does not support the video tag.' +
            '</video>' +
          '</div>';
      } else if (mediaSrc) {
        mediaHtml = '<div class="cv-video-wrap">' + imgTagHtml(mediaSrc, 'CV image', false) + '</div>';
      }
    }

    mainEl.innerHTML =
      '<div class="cv-grid">' +
        '<article class="cv-content">' + cvHtml + '</article>' +
        mediaHtml +
      '</div>';
    bindImageFallbacks(mainEl);
  }

  /* ------------------------------------------------------------------------
   * Router & Bootstrap
   * --------------------------------------------------------------------- */
  function parseRoute() {
    var rawHash = (window.location.hash || '').replace(/^#\/?/, '');
    if (!rawHash) {
      var m = window.location.search.match(/[?&]page=([^&]+)/);
      if (m) rawHash = decodeURIComponent(m[1]);
    }
    var parts = rawHash.split('/').filter(Boolean);
    return {
      pageSlug: (parts[0] || '').toLowerCase(),
      sectionSlug: (parts[1] || '').toLowerCase()
    };
  }

  function updateHead(page) {
    var homePage = pagesList.find(function (p) { return p.type === 'home'; });
    var siteName = (homePage && homePage.title) || 'Paolo Mentasti';
    document.title = page.type === 'home' ? siteName : page.title + ' — ' + siteName;

    if (page.favicon) {
      var link = document.querySelector('link[rel="icon"]');
      if (link) link.setAttribute('href', page.favicon);
    }
  }

  var currentRenderedSlug = '';

  function renderCurrentRoute() {
    var mainEl = document.querySelector('[data-cms-main]');
    if (!mainEl || !pagesList.length) return;

    var route = parseRoute();
    var homePage = pagesList.find(function (p) { return p.type === 'home'; }) || pagesList[0];
    var page =
      pagesList.find(function (p) { return p.slug === route.pageSlug; }) ||
      homePage;

    if (currentRenderedSlug === page.slug && route.sectionSlug) {
      var secEl = document.querySelector('[data-section-anchor="' + route.sectionSlug + '"]');
      if (secEl) {
        secEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    currentRenderedSlug = page.slug;
    updateHead(page);
    renderNav(page, []);
    mainEl.innerHTML = '<div class="cms-loading" aria-live="polite">Loading&hellip;</div>';

    fetchTab(page.tab).then(function (rows) {
      if (currentRenderedSlug !== page.slug) return;

      var sections = [];
      if (page.type === 'home') {
        renderHome(mainEl, rows);
      } else if (page.type === 'gallery') {
        sections = renderGallery(mainEl, rows, page.slug);
      } else if (page.type === 'about') {
        renderAbout(mainEl, rows);
      } else if (page.type === 'contact') {
        renderContact(mainEl, rows);
      } else if (page.type === 'cv') {
        renderCv(mainEl, rows);
      } else {
        sections = renderGallery(mainEl, rows, page.slug);
      }

      renderNav(page, sections);

      if (window.SiteUI) {
        window.SiteUI.initCarousels(mainEl);
        window.SiteUI.initReadMore(mainEl);
        window.SiteUI.initLightbox(mainEl);
        window.SiteUI.initScrollSpy(page.slug);
        window.SiteUI.initAmphoraFit(mainEl);
      }

      if (route.sectionSlug) {
        var target = document.querySelector('[data-section-anchor="' + route.sectionSlug + '"]');
        if (target) {
          window.requestAnimationFrame(function () {
            target.scrollIntoView({ behavior: 'auto', block: 'start' });
          });
          return;
        }
      }
      window.scrollTo(0, 0);
    });
  }

  function start() {
    if (!document.querySelector('[data-cms-app]')) return;

    fetchTab(cfg.pagesTab || 'Pages').then(function (rows) {
      pagesList = rows
        .map(function (r) {
          var tab = pick(r, ['spreadsheet tab', 'tab']);
          var title = pick(r, ['page name', 'title']) || tab;
          var slug = slugify(pick(r, ['url slug', 'slug']) || title);
          return {
            slug: slug,
            title: title,
            type: normalizePageType(pick(r, ['page type', 'type'])),
            tab: tab,
            visible: isTruthy(pick(r, ['show on site?', 'visible']), true),
            favicon: pick(r, ['icon link', 'favicon']) || 'resources/amphora.png'
          };
        })
        .filter(function (p) { return p.visible && p.slug && p.tab; });

      window.addEventListener('hashchange', renderCurrentRoute);
      renderCurrentRoute();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
