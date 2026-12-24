/**
 * Procedural Popcorn Ceiling Texture Generator
 *
 * Generates two mathematically seamless (toroidally periodic) plaster textures
 * at co-prime display sizes so the layered pattern effectively never repeats
 * (~112,500 px period) and never shows tile seams or lighting gradients.
 */
(function () {
  'use strict';

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Periodic 2D value noise grid with smoothstep interpolation.
   */
  function makePeriodicNoise(gridSize, rand) {
    var g = new Float32Array(gridSize * gridSize);
    for (var i = 0; i < g.length; i++) {
      g[i] = rand();
    }
    return function sample(u, v) {
      // u, v in [0, 1)
      var fx = u * gridSize;
      var fy = v * gridSize;
      var x0 = Math.floor(fx) % gridSize;
      var y0 = Math.floor(fy) % gridSize;
      if (x0 < 0) x0 += gridSize;
      if (y0 < 0) y0 += gridSize;
      var x1 = (x0 + 1) % gridSize;
      var y1 = (y0 + 1) % gridSize;

      var tx = fx - Math.floor(fx);
      var ty = fy - Math.floor(fy);
      // Quintic fade for smoother derivatives
      var sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
      var sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);

      var r0 = y0 * gridSize;
      var r1 = y1 * gridSize;
      var v00 = g[r0 + x0];
      var v10 = g[r0 + x1];
      var v01 = g[r1 + x0];
      var v11 = g[r1 + x1];

      var nx0 = v00 + (v10 - v00) * sx;
      var nx1 = v01 + (v11 - v01) * sx;
      return nx0 + (nx1 - nx0) * sy;
    };
  }

  /**
   * Stamps organic irregular popcorn/stipple blobs onto a toroidal heightmap.
   */
  function addPopcornBlobs(height, size, count, minR, maxR, amp, rand) {
    var blobCount = count;
    for (var i = 0; i < blobCount; i++) {
      var cx = rand() * size;
      var cy = rand() * size;
      var r = minR + Math.pow(rand(), 1.4) * (maxR - minR);
      var h = amp * (0.55 + rand() * 0.65);

      // Slight organic elongation & orientation so lumps are not perfect circles
      var angle = rand() * Math.PI * 2;
      var cosA = Math.cos(angle);
      var sinA = Math.sin(angle);
      var aspect = 0.72 + rand() * 0.56;
      var invRx2 = 1 / (r * r);
      var invRy2 = 1 / (r * aspect * r * aspect);
      var maxExtent = Math.ceil(r * Math.max(1, aspect)) + 1;

      var ix0 = Math.floor(cx) - maxExtent;
      var ix1 = Math.floor(cx) + maxExtent;
      var iy0 = Math.floor(cy) - maxExtent;
      var iy1 = Math.floor(cy) + maxExtent;

      for (var y = iy0; y <= iy1; y++) {
        var wy = ((y % size) + size) % size;
        var dy = y - cy;
        var rowOffset = wy * size;
        for (var x = ix0; x <= ix1; x++) {
          var dx = x - cx;
          var rx = dx * cosA + dy * sinA;
          var ry = -dx * sinA + dy * cosA;
          var d2 = rx * rx * invRx2 + ry * ry * invRy2;
          if (d2 < 1) {
            // Slightly flattened-top acoustic/painted plaster profile
            var falloff = 1 - d2;
            var bump = h * falloff * falloff * (1.25 - 0.35 * falloff);
            var wx = ((x % size) + size) % size;
            var idx = rowOffset + wx;
            // Soft max / accumulation so overlapping clusters merge like sprayed plaster
            height[idx] = height[idx] + bump * (1 - Math.min(0.65, height[idx] * 0.45));
          }
        }
      }
    }
  }

  /**
   * Generates the opaque base plaster + popcorn tile (size x size).
   */
  function generateBaseTile(size, seed) {
    var rand = mulberry32(seed);
    var height = new Float32Array(size * size);

    // Multi-scale periodic noise for organic plaster surface
    var nCoarse = makePeriodicNoise(16, rand);
    var nMed = makePeriodicNoise(48, rand);
    var nFine = makePeriodicNoise(128, rand);

    var invSize = 1 / size;
    for (var y = 0; y < size; y++) {
      var v = y * invSize;
      var row = y * size;
      for (var x = 0; x < size; x++) {
        var u = x * invSize;
        // Keep macro undulation very gentle so no dark blotches reveal tiling
        var base =
          nCoarse(u, v) * 0.12 +
          nMed(u, v) * 0.28 +
          nFine(u, v) * 0.32 +
          rand() * 0.08;
        height[row + x] = base;
      }
    }

    // Layered sprayed-plaster aggregate clumps: large, medium, and fine grit
    addPopcornBlobs(height, size, Math.floor(size * size * 0.0042), 4.0, 9.5, 0.72, rand);
    addPopcornBlobs(height, size, Math.floor(size * size * 0.0125), 2.0, 5.2, 0.52, rand);
    addPopcornBlobs(height, size, Math.floor(size * size * 0.022), 1.1, 2.6, 0.28, rand);

    // Subtle height-modulated cragginess so bumps feel chalky, not glossy
    for (var i = 0; i < height.length; i++) {
      height[i] += (rand() - 0.5) * 0.07;
    }

    // Render with directional raking light + soft crevice ambient occlusion
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(size, size);
    var data = img.data;

    // Light direction from upper-left (classic ceiling raking light)
    var lx = -0.58;
    var ly = -0.62;
    var lz = 0.52;
    var bumpStrength = 2.15;

    for (var py = 0; py < size; py++) {
      var ym = (py - 1 + size) % size;
      var yp = (py + 1) % size;
      var rC = py * size;
      var rM = ym * size;
      var rP = yp * size;

      for (var px = 0; px < size; px++) {
        var xm = (px - 1 + size) % size;
        var xp = (px + 1) % size;

        var hC = height[rC + px];
        var hL = height[rC + xm];
        var hR = height[rC + xp];
        var hU = height[rM + px];
        var hD = height[rP + px];

        // Sobel-like gradient for crisp normals
        var gx = (hR - hL) * bumpStrength;
        var gy = (hD - hU) * bumpStrength;
        var invLen = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        var nx = -gx * invLen;
        var ny = -gy * invLen;
        var nz = invLen;

        var ndotl = nx * lx + ny * ly + nz * lz;
        // Neutral plane dot product is lz (~0.52); compute relative shading delta
        var diffuse = (ndotl - lz) * 26;

        // Soft crevice ambient occlusion where neighbors are taller than center
        var avgNeighbor =
          (hL + hR + hU + hD +
            height[rM + xm] + height[rM + xp] +
            height[rP + xm] + height[rP + xp]) * 0.125;
        var crevice = Math.max(0, avgNeighbor - hC);
        var ao = crevice * 19;

        // Subtle lift on raised popcorn peaks
        var peakLift = (hC - 0.85) * 3.5;

        // Warm matte off-white ceiling base matching IMG-9677's lit plaster tone
        var shade = diffuse - ao + peakLift;
        var r = 243 + shade * 1.01;
        var g = 242 + shade * 1.0;
        var b = 238 + shade * 0.96;

        var out = (rC + px) * 4;
        data[out] = r < 204 ? 204 : r > 253 ? 253 : r;
        data[out + 1] = g < 203 ? 203 : g > 252 ? 252 : g;
        data[out + 2] = b < 199 ? 199 : b > 250 ? 250 : b;
        data[out + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /**
   * Generates a sparse, transparent co-prime popcorn cluster overlay tile
   * to break up any residual macro-periodicity.
   */
  function generateOverlayTile(size, seed) {
    var rand = mulberry32(seed);
    var height = new Float32Array(size * size);

    addPopcornBlobs(height, size, Math.floor(size * size * 0.0022), 3.5, 8.5, 0.7, rand);
    addPopcornBlobs(height, size, Math.floor(size * size * 0.0045), 1.8, 4.2, 0.45, rand);

    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(size, size);
    var data = img.data;

    var lx = -0.58;
    var ly = -0.62;
    var lz = 0.52;
    var bumpStrength = 2.0;

    for (var py = 0; py < size; py++) {
      var ym = (py - 1 + size) % size;
      var yp = (py + 1) % size;
      var rC = py * size;
      var rM = ym * size;
      var rP = yp * size;

      for (var px = 0; px < size; px++) {
        var xm = (px - 1 + size) % size;
        var xp = (px + 1) % size;

        var hC = height[rC + px];
        var hL = height[rC + xm];
        var hR = height[rC + xp];
        var hU = height[rM + px];
        var hD = height[rP + px];

        if (hC === 0 && hL === 0 && hR === 0 && hU === 0 && hD === 0) {
          continue;
        }

        var gx = (hR - hL) * bumpStrength;
        var gy = (hD - hU) * bumpStrength;
        var invLen = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        var ndotl = (-gx * lx - gy * ly + lz) * invLen;
        var delta = ndotl - lz;

        var out = (rC + px) * 4;
        if (delta >= 0) {
          // Soft warm highlight on lit face
          data[out] = 255;
          data[out + 1] = 254;
          data[out + 2] = 250;
          data[out + 3] = Math.min(50, Math.round(delta * 96));
        } else {
          // Soft neutral-cool shadow on opposite face
          data[out] = 148;
          data[out + 1] = 147;
          data[out + 2] = 141;
          data[out + 3] = Math.min(46, Math.round(-delta * 92));
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function applyPopcornBackground() {
    try {
      // Base: 512px canvas rendered at 384px CSS (crisp 1.33x oversampling)
      // Overlay: 389px canvas rendered at 293px CSS (gcd(293, 384) = 1 -> 112,512px period!)
      var baseCanvas = generateBaseTile(512, 20230519);
      var overlayCanvas = generateOverlayTile(389, 19060131);

      var baseUrl = baseCanvas.toDataURL('image/png');
      var overlayUrl = overlayCanvas.toDataURL('image/png');

      var root = document.documentElement;
      root.style.setProperty(
        '--popcorn-bg',
        'url("' + overlayUrl + '"), url("' + baseUrl + '")'
      );
      root.classList.add('has-popcorn');
    } catch (e) {
      // Graceful fallback to solid warm plaster color defined in CSS
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyPopcornBackground);
  } else {
    applyPopcornBackground();
  }
})();
