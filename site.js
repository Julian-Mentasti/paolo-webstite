/**
 * Reusable UI interactions (works for both static pages and dynamic CMS renders):
 * 1. Mobile navigation drawer
 * 2. Subsection scroll-spy (supports dynamic page routes like #immigration/drawing)
 * 3. Static, arrow-driven artwork carousels (never auto-advances; touch swipe + keyboard)
 * 4. Expandable artist text ("read more" / "read less")
 * 5. Minimalist click-to-enlarge lightbox
 * 6. Amphora concrete-text height fitter (About page)
 */
(function () {
  'use strict';

  var scrollSpyCleanup = null;
  var amphoraCleanup = null;
  var lightboxApi = null;
  var mobileNavInitialized = false;

  /* ------------------------------------------------------------------------
   * 1. Mobile Navigation Drawer
   * --------------------------------------------------------------------- */
  function initMobileNav() {
    if (mobileNavInitialized) return;
    var toggle = document.querySelector('[data-nav-toggle]');
    var drawer = document.querySelector('[data-nav-drawer]');
    if (!toggle || !drawer) return;
    mobileNavInitialized = true;

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      drawer.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
    }

    toggle.addEventListener('click', function () {
      var isOpen = toggle.getAttribute('aria-expanded') === 'true';
      setOpen(!isOpen);
    });

    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth >= 900 && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
      }
    });
  }

  /* ------------------------------------------------------------------------
   * 2. Subsection Scroll-Spy
   * --------------------------------------------------------------------- */
  function initScrollSpy(pageSlug) {
    if (scrollSpyCleanup) {
      scrollSpyCleanup();
      scrollSpyCleanup = null;
    }

    var anchors = Array.prototype.slice.call(
      document.querySelectorAll('[data-section-anchor]')
    );
    var links = Array.prototype.slice.call(
      document.querySelectorAll('[data-section-link]')
    );
    if (!anchors.length || !links.length) return;

    function setActive(sectionSlug) {
      links.forEach(function (link) {
        var active = link.getAttribute('data-section-link') === sectionSlug;
        link.classList.toggle('is-active', active);
        if (active) {
          link.setAttribute('aria-current', 'location');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    }

    function updateFromScroll() {
      var offset = window.innerWidth < 900 ? 150 : 120;
      var current = anchors[0].getAttribute('data-section-anchor');
      for (var i = 0; i < anchors.length; i++) {
        var rect = anchors[i].getBoundingClientRect();
        if (rect.top <= offset) {
          current = anchors[i].getAttribute('data-section-anchor');
        }
      }
      setActive(current);
    }

    var clickHandlers = [];
    links.forEach(function (link) {
      var onClick = function (e) {
        var secSlug = link.getAttribute('data-section-link');
        var target = document.querySelector('[data-section-anchor="' + secSlug + '"]');
        if (!target) return;
        e.preventDefault();
        window.requestAnimationFrame(function () {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (window.history && window.history.replaceState) {
            var hash = pageSlug ? '#' + pageSlug + '/' + secSlug : '#' + secSlug;
            window.history.replaceState(null, '', hash);
          }
          setActive(secSlug);
        });
      };
      link.addEventListener('click', onClick);
      clickHandlers.push({ el: link, fn: onClick });
    });

    var ticking = false;
    var onScroll = function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(function () {
          updateFromScroll();
          ticking = false;
        });
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    updateFromScroll();

    scrollSpyCleanup = function () {
      window.removeEventListener('scroll', onScroll);
      clickHandlers.forEach(function (item) {
        item.el.removeEventListener('click', item.fn);
      });
    };
  }

  /* ------------------------------------------------------------------------
   * 3. Static, Arrow-Driven Artwork Carousels (Zero Auto-Play)
   * --------------------------------------------------------------------- */
  function initCarousels(root) {
    var scope = root || document;
    var carousels = scope.querySelectorAll('[data-carousel]');
    carousels.forEach(function (carousel) {
      if (carousel._carouselReady) return;
      carousel._carouselReady = true;

      var track = carousel.querySelector('.carousel-track');
      var slides = carousel.querySelectorAll('.carousel-slide');
      var prevBtn = carousel.querySelector('[data-prev]');
      var nextBtn = carousel.querySelector('[data-next]');
      var counter = carousel.querySelector('.carousel-counter');
      var viewport = carousel.querySelector('.carousel-viewport');

      if (!track || slides.length === 0) return;

      var index = 0;
      var total = slides.length;

      function update() {
        track.style.transform = 'translate3d(' + -index * 100 + '%, 0, 0)';
        if (counter) {
          counter.textContent = (index + 1) + ' / ' + total;
        }
        slides.forEach(function (slide, i) {
          slide.setAttribute('aria-hidden', i === index ? 'false' : 'true');
        });
      }

      function goTo(newIndex) {
        index = ((newIndex % total) + total) % total;
        update();
      }

      if (prevBtn) {
        prevBtn.addEventListener('click', function () { goTo(index - 1); });
      }
      if (nextBtn) {
        nextBtn.addEventListener('click', function () { goTo(index + 1); });
      }

      carousel.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goTo(index - 1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goTo(index + 1);
        }
      });

      if (viewport && total > 1) {
        var startX = 0;
        var startY = 0;
        var tracking = false;

        viewport.addEventListener(
          'touchstart',
          function (e) {
            if (e.touches.length !== 1) return;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            tracking = true;
          },
          { passive: true }
        );

        viewport.addEventListener(
          'touchend',
          function (e) {
            if (!tracking || e.changedTouches.length !== 1) return;
            tracking = false;
            var dx = e.changedTouches[0].clientX - startX;
            var dy = e.changedTouches[0].clientY - startY;
            if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
              goTo(dx < 0 ? index + 1 : index - 1);
            }
          },
          { passive: true }
        );
      }

      carousel._getIndex = function () { return index; };
      carousel._goTo = goTo;
      update();
    });
  }

  /* ------------------------------------------------------------------------
   * 4. Expandable Artist Statement ("read more" / "read less")
   * --------------------------------------------------------------------- */
  function initReadMore(root) {
    var scope = root || document;
    var toggles = scope.querySelectorAll('[data-readmore-toggle]');
    toggles.forEach(function (btn) {
      if (btn._readmoreReady) return;
      btn._readmoreReady = true;
      var targetId = btn.getAttribute('aria-controls');
      var body = targetId ? document.getElementById(targetId) : null;
      if (!body) return;

      btn.addEventListener('click', function () {
        var expanded = btn.getAttribute('aria-expanded') === 'true';
        var next = !expanded;
        btn.setAttribute('aria-expanded', next ? 'true' : 'false');
        body.classList.toggle('is-expanded', next);
        btn.textContent = next ? 'read less' : 'read more';
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 5. Minimalist Lightbox (Singleton overlay, re-binds new images cleanly)
   * --------------------------------------------------------------------- */
  function ensureLightbox() {
    if (lightboxApi) return lightboxApi;

    var overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Artwork viewer');
    overlay.innerHTML =
      '<button type="button" class="lightbox-close" aria-label="Close">&times;</button>' +
      '<div class="lightbox-stage">' +
        '<img class="lightbox-img" src="" alt="">' +
      '</div>' +
      '<div class="lightbox-bar">' +
        '<button type="button" class="lightbox-btn" data-lb-prev aria-label="Previous image">&lt;</button>' +
        '<span class="lightbox-counter"></span>' +
        '<button type="button" class="lightbox-btn" data-lb-next aria-label="Next image">&gt;</button>' +
      '</div>';
    document.body.appendChild(overlay);

    var lbImg = overlay.querySelector('.lightbox-img');
    var lbClose = overlay.querySelector('.lightbox-close');
    var lbBar = overlay.querySelector('.lightbox-bar');
    var lbPrev = overlay.querySelector('[data-lb-prev]');
    var lbNext = overlay.querySelector('[data-lb-next]');
    var lbCounter = overlay.querySelector('.lightbox-counter');

    var activeGroup = [];
    var activeIndex = 0;
    var activeCarousel = null;
    var triggerEl = null;

    function renderLightbox() {
      var item = activeGroup[activeIndex];
      if (!item) return;
      lbImg.src = item.src;
      lbImg.alt = item.alt || '';
      if (activeGroup.length > 1) {
        lbBar.style.display = 'flex';
        lbCounter.textContent = (activeIndex + 1) + ' / ' + activeGroup.length;
      } else {
        lbBar.style.display = 'none';
      }
      if (activeCarousel && typeof activeCarousel._goTo === 'function') {
        activeCarousel._goTo(activeIndex);
      }
    }

    function open(group, idx, carousel, trigger) {
      activeGroup = group;
      activeIndex = idx;
      activeCarousel = carousel || null;
      triggerEl = trigger || null;
      renderLightbox();
      overlay.classList.add('is-open');
      document.body.classList.add('lightbox-open');
      lbClose.focus();
    }

    function close() {
      overlay.classList.remove('is-open');
      document.body.classList.remove('lightbox-open');
      if (triggerEl && typeof triggerEl.focus === 'function') {
        triggerEl.focus();
      }
    }

    function step(delta) {
      if (activeGroup.length <= 1) return;
      activeIndex = ((activeIndex + delta) % activeGroup.length + activeGroup.length) % activeGroup.length;
      renderLightbox();
    }

    lbClose.addEventListener('click', close);
    lbPrev.addEventListener('click', function () { step(-1); });
    lbNext.addEventListener('click', function () { step(1); });

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.classList.contains('lightbox-stage')) {
        close();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!overlay.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });

    var lbStartX = 0;
    var lbStartY = 0;
    overlay.addEventListener(
      'touchstart',
      function (e) {
        if (e.touches.length !== 1) return;
        lbStartX = e.touches[0].clientX;
        lbStartY = e.touches[0].clientY;
      },
      { passive: true }
    );
    overlay.addEventListener(
      'touchend',
      function (e) {
        if (e.changedTouches.length !== 1) return;
        var dx = e.changedTouches[0].clientX - lbStartX;
        var dy = e.changedTouches[0].clientY - lbStartY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          step(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );

    lightboxApi = { open: open, close: close };
    return lightboxApi;
  }

  function initLightbox(root) {
    var scope = root || document;
    var galleryImgs = scope.querySelectorAll('.artwork-img');
    if (!galleryImgs.length) return;
    var lb = ensureLightbox();

    galleryImgs.forEach(function (img) {
      if (img._lightboxReady) return;
      img._lightboxReady = true;
      img.addEventListener('click', function () {
        var carousel = img.closest('[data-carousel]');
        if (carousel) {
          var imgs = Array.prototype.slice.call(
            carousel.querySelectorAll('.artwork-img')
          );
          var idx = imgs.indexOf(img);
          lb.open(imgs, idx >= 0 ? idx : 0, carousel, img);
        } else {
          lb.open([img], 0, null, img);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 6. Amphora Text Fitter (About page — keeps text filling from rim to foot)
   * --------------------------------------------------------------------- */
  function initAmphoraFit(root) {
    if (amphoraCleanup) {
      amphoraCleanup();
      amphoraCleanup = null;
    }

    var scope = root || document;
    var vessel = scope.querySelector('[data-amphora]');
    if (!vessel) return;

    function lastParagraphBottom() {
      var paras = vessel.querySelectorAll('p');
      if (!paras.length) return 0;
      var lastP = paras[paras.length - 1];
      return lastP.getBoundingClientRect().bottom - vessel.getBoundingClientRect().top;
    }

    function fit() {
      var low = 420;
      var high = 1600;
      for (var i = 0; i < 12; i++) {
        var mid = Math.round((low + high) * 0.5);
        vessel.style.height = mid + 'px';
        var bottom = lastParagraphBottom();
        if (bottom > mid - 2) {
          low = mid;
        } else {
          high = mid;
        }
      }
      vessel.style.height = high + 'px';
    }

    fit();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(fit);
    }
    var resizeTimer = null;
    var onResize = function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(fit, 80);
    };
    window.addEventListener('resize', onResize);

    amphoraCleanup = function () {
      window.removeEventListener('resize', onResize);
      clearTimeout(resizeTimer);
    };
  }

  window.SiteUI = {
    initMobileNav: initMobileNav,
    initScrollSpy: initScrollSpy,
    initCarousels: initCarousels,
    initReadMore: initReadMore,
    initLightbox: initLightbox,
    initAmphoraFit: initAmphoraFit
  };

  function init() {
    initMobileNav();
    // Auto-init if static page content is already in the DOM
    if (!document.querySelector('[data-cms-app]')) {
      initScrollSpy();
      initCarousels();
      initReadMore();
      initLightbox();
      initAmphoraFit();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
