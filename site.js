/**
 * Site interactions:
 * 1. Mobile navigation drawer & scroll-spy for exhibition subsections
 * 2. Static, arrow-driven artwork carousels (never auto-advances; touch swipe + keyboard)
 * 3. Expandable artist text ("read more" / "read less")
 * 4. Minimalist click-to-enlarge lightbox for artwork inspection
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * 1. Mobile Navigation Drawer
   * --------------------------------------------------------------------- */
  function initMobileNav() {
    var toggle = document.querySelector('[data-nav-toggle]');
    var drawer = document.querySelector('[data-nav-drawer]');
    if (!toggle || !drawer) return;

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      drawer.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
    }

    toggle.addEventListener('click', function () {
      var isOpen = toggle.getAttribute('aria-expanded') === 'true';
      setOpen(!isOpen);
    });

    // Close drawer when any link inside is tapped (especially in-page anchors)
    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        setOpen(false);
      }
    });

    // Close on Escape
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });

    // Close if resized to desktop
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 900 && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
      }
    });
  }

  /* ------------------------------------------------------------------------
   * 2. Subsection Scroll-Spy (Immigration Forms: Sculpture / Drawing / Photo)
   * --------------------------------------------------------------------- */
  function initScrollSpy() {
    var sectionIds = ['sculpture', 'drawing', 'photo'];
    var sections = sectionIds
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);
    if (!sections.length) return;

    var links = Array.prototype.slice.call(
      document.querySelectorAll('[data-section-link]')
    );
    if (!links.length) return;

    function setActive(id) {
      links.forEach(function (link) {
        var active = link.getAttribute('data-section-link') === id;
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
      var current = sections[0].id;
      for (var i = 0; i < sections.length; i++) {
        var rect = sections[i].getBoundingClientRect();
        if (rect.top <= offset) {
          current = sections[i].id;
        }
      }
      setActive(current);
    }

    // Intercept section link clicks so repeated clicks and mobile drawer collapses
    // always land accurately on the target section.
    links.forEach(function (link) {
      link.addEventListener('click', function (e) {
        var id = link.getAttribute('data-section-link');
        var target = id ? document.getElementById(id) : null;
        if (!target) return;
        e.preventDefault();
        window.requestAnimationFrame(function () {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', '#' + id);
          }
          setActive(id);
        });
      });
    });

    var ticking = false;
    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(function () {
            updateFromScroll();
            ticking = false;
          });
        }
      },
      { passive: true }
    );
    updateFromScroll();
  }

  /* ------------------------------------------------------------------------
   * 3. Static, Arrow-Driven Artwork Carousels (Zero Auto-Play)
   * --------------------------------------------------------------------- */
  function initCarousels() {
    var carousels = document.querySelectorAll('[data-carousel]');
    carousels.forEach(function (carousel) {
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
        prevBtn.addEventListener('click', function () {
          goTo(index - 1);
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          goTo(index + 1);
        });
      }

      // Keyboard navigation when carousel has focus
      carousel.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goTo(index - 1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goTo(index + 1);
        }
      });

      // Touch swipe support on mobile (horizontal swipes only; vertical scroll stays smooth)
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
              if (dx < 0) {
                goTo(index + 1);
              } else {
                goTo(index - 1);
              }
            }
          },
          { passive: true }
        );
      }

      // Expose current index for lightbox sync
      carousel._getIndex = function () { return index; };
      carousel._goTo = goTo;

      update();
    });
  }

  /* ------------------------------------------------------------------------
   * 4. Expandable Artist Statement ("read more" / "read less")
   * --------------------------------------------------------------------- */
  function initReadMore() {
    var toggles = document.querySelectorAll('[data-readmore-toggle]');
    toggles.forEach(function (btn) {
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
   * 5. Minimalist Lightbox (Click any artwork image to view full-screen)
   * --------------------------------------------------------------------- */
  function initLightbox() {
    var galleryImgs = document.querySelectorAll('.artwork-img');
    if (!galleryImgs.length) return;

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

    function openLightbox(group, idx, carousel, trigger) {
      activeGroup = group;
      activeIndex = idx;
      activeCarousel = carousel || null;
      triggerEl = trigger || null;
      renderLightbox();
      overlay.classList.add('is-open');
      document.body.classList.add('lightbox-open');
      lbClose.focus();
    }

    function closeLightbox() {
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

    lbClose.addEventListener('click', closeLightbox);
    lbPrev.addEventListener('click', function () { step(-1); });
    lbNext.addEventListener('click', function () { step(1); });

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.classList.contains('lightbox-stage')) {
        closeLightbox();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!overlay.classList.contains('is-open')) return;
      if (e.key === 'Escape') {
        closeLightbox();
      } else if (e.key === 'ArrowLeft') {
        step(-1);
      } else if (e.key === 'ArrowRight') {
        step(1);
      }
    });

    // Touch swipe in lightbox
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

    galleryImgs.forEach(function (img) {
      img.addEventListener('click', function () {
        var carousel = img.closest('[data-carousel]');
        if (carousel) {
          var imgs = Array.prototype.slice.call(
            carousel.querySelectorAll('.artwork-img')
          );
          var idx = imgs.indexOf(img);
          openLightbox(imgs, idx >= 0 ? idx : 0, carousel, img);
        } else {
          openLightbox([img], 0, null, img);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 6. Amphora Text Fitter (About page — keeps text filling from rim to foot)
   * --------------------------------------------------------------------- */
  function initAmphoraFit() {
    var vessel = document.querySelector('[data-amphora]');
    if (!vessel) return;

    function lastParagraphBottom() {
      var paras = vessel.querySelectorAll('p');
      if (!paras.length) return 0;
      var lastP = paras[paras.length - 1];
      return lastP.getBoundingClientRect().bottom - vessel.getBoundingClientRect().top;
    }

    function fit() {
      var low = 420;
      var high = 1400;
      // Binary search for the smallest height where the final paragraph ends inside the foot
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
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(fit, 80);
    });
  }

  function init() {
    initMobileNav();
    initScrollSpy();
    initCarousels();
    initReadMore();
    initLightbox();
    initAmphoraFit();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
