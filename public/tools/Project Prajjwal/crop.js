/* ===========================================================================
   Crop Tool  ->  Interactive cropping, resizing, rotation, and WebP export
   ---------------------------------------------------------------------------
   Pure in-browser image cropping engine:
     - EXIF-aware decoding with createImageBitmap
     - Multi-step bilinear downsampling for crisp output without aliasing
     - Arbitrary angle rotation (90° steps and fine tilt straightening)
     - Full bounding-box coverage calculation (no empty corners when rotated)
     - Interactive pan offset (-1 to +1 normalized ratios)
     - WebP encoding with quality control
     - High-resolution rendering to exact target width and height
   =========================================================================== */

var CropTool = (function () {
  'use strict';

  /* ---------------------------------------------------------- capability -- */

  var webpCache = null;

  function supportsWebP() {
    if (webpCache !== null) return webpCache;
    try {
      var c = document.createElement('canvas');
      c.width = 1; c.height = 1;
      webpCache = c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) {
      webpCache = false;
    }
    return webpCache;
  }

  /* ---------------------------------------------------------------- names -- */

  function cleanName(name, ext) {
    var dot = name.lastIndexOf('.');
    var base = dot > 0 ? name.slice(0, dot) : name;
    base = base
      .toLowerCase()
      .replace(/[\s_]+/g, '-')
      .replace(/[^a-z0-9.-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '');
    return (base || 'cropped-image') + '.' + (ext || 'webp');
  }

  function uniqueName(name, taken) {
    if (!taken[name]) { taken[name] = 1; return name; }
    var dot = name.lastIndexOf('.');
    var base = dot > 0 ? name.slice(0, dot) : name;
    var ext = dot > 0 ? name.slice(dot) : '';
    var n = 2;
    while (taken[base + '-' + n + ext]) n += 1;
    var out = base + '-' + n + ext;
    taken[out] = 1;
    return out;
  }

  /* --------------------------------------------------------- math helpers -- */

  function gcd(a, b) {
    return b === 0 ? a : gcd(b, a % b);
  }

  function formatRatio(w, h) {
    if (!w || !h) return '';
    var divisor = gcd(Math.round(w), Math.round(h));
    var rw = Math.round(w) / divisor;
    var rh = Math.round(h) / divisor;
    if (rw <= 32 && rh <= 32) {
      return rw + ':' + rh;
    }
    return (w / h).toFixed(2) + ':1';
  }

  /* --------------------------------------------------------------- decode -- */

  function looksLikeHeic(file) {
    return /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  }

  async function decode(file) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      try {
        return await createImageBitmap(file);
      } catch (e2) {
        if (looksLikeHeic(file)) {
          throw new Error('HEIC is not supported by this browser — save it as JPEG first.');
        }
        return await new Promise(function (resolve, reject) {
          var url = URL.createObjectURL(file);
          var img = new Image();
          img.onload = function () {
            URL.revokeObjectURL(url);
            resolve(img);
          };
          img.onerror = function () {
            URL.revokeObjectURL(url);
            reject(new Error('Could not read this file as an image.'));
          };
          img.src = url;
        });
      }
    }
  }

  /* ------------------------------------------------------- crop geometry -- */

  function calculateCrop(srcW, srcH, targetW, targetH, offsetX, offsetY) {
    var targetRatio = targetW / targetH;
    var sourceRatio = srcW / srcH;
    var ox = typeof offsetX === 'number' ? Math.max(0, Math.min(1, offsetX)) : 0.5;
    var oy = typeof offsetY === 'number' ? Math.max(0, Math.min(1, offsetY)) : 0.5;

    var sw, sh, sx, sy;
    var isTaller = sourceRatio < targetRatio - 0.0001;
    var isWider = sourceRatio > targetRatio + 0.0001;

    if (sourceRatio <= targetRatio) {
      sw = srcW;
      sh = srcW / targetRatio;
      sx = 0;
      sy = oy * (srcH - sh);
    } else {
      sh = srcH;
      sw = srcH * targetRatio;
      sx = ox * (srcW - sw);
      sy = 0;
    }

    sx = Math.max(0, Math.min(srcW - sw, sx));
    sy = Math.max(0, Math.min(srcH - sh, sy));

    return {
      sx: sx,
      sy: sy,
      sw: sw,
      sh: sh,
      isTaller: isTaller,
      isWider: isWider,
      slackX: Math.max(0, srcW - sw),
      slackY: Math.max(0, srcH - sh)
    };
  }

  /* --------------------------------------------------------------- canvas -- */

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function context(canvas) {
    var cx = canvas.getContext('2d');
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    return cx;
  }

  function release(canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }

  function renderCroppedCanvas(source, targetW, targetH, opts) {
    opts = opts || {};
    var srcW = source.naturalWidth || source.width;
    var srcH = source.naturalHeight || source.height;

    var angleDeg = opts.angle || 0;
    var theta = (angleDeg % 360) * Math.PI / 180;

    var cosT = Math.abs(Math.cos(theta));
    var sinT = Math.abs(Math.sin(theta));
    var wNeeded = targetW * cosT + targetH * sinT;
    var hNeeded = targetW * sinT + targetH * cosT;

    var zoom = typeof opts.zoom === 'number' && opts.zoom >= 1 ? Math.min(10, opts.zoom) : 1;
    var scale = Math.max(wNeeded / srcW, hNeeded / srcH) * zoom;
    var wDraw = srcW * scale;
    var hDraw = srcH * scale;

    var maxSlackX = Math.max(0, (wDraw - wNeeded) / 2);
    var maxSlackY = Math.max(0, (hDraw - hNeeded) / 2);

    var panXRatio = typeof opts.panXRatio === 'number'
      ? Math.max(-1, Math.min(1, opts.panXRatio))
      : (typeof opts.offsetX === 'number' ? (opts.offsetX - 0.5) * 2 : 0);

    var panYRatio = typeof opts.panYRatio === 'number'
      ? Math.max(-1, Math.min(1, opts.panYRatio))
      : (typeof opts.offsetY === 'number' ? (opts.offsetY - 0.5) * 2 : 0);

    var panX = panXRatio * maxSlackX;
    var panY = panYRatio * maxSlackY;

    var renderSource = source;
    var curW = srcW;
    var curH = srcH;
    var tempCanvases = [];

    // Repeated halving if image is more than 2x larger than target draw size
    while (curW > wDraw * 2 && curH > hDraw * 2) {
      var nw = Math.max(Math.round(wDraw), Math.round(curW / 2));
      var nh = Math.max(Math.round(hDraw), Math.round(curH / 2));
      var half = makeCanvas(nw, nh);
      context(half).drawImage(renderSource, 0, 0, nw, nh);
      tempCanvases.push(half);
      renderSource = half;
      curW = nw;
      curH = nh;
    }

    var outCanvas = makeCanvas(targetW, targetH);
    var cx = context(outCanvas);

    cx.translate(targetW / 2, targetH / 2);
    cx.rotate(theta);
    cx.drawImage(renderSource, -wDraw / 2 + panX, -hDraw / 2 + panY, wDraw, hDraw);

    tempCanvases.forEach(function (c) { release(c); });

    return outCanvas;
  }

  function toBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode this image.'));
      }, type, quality);
    });
  }

  /* ------------------------------------------------------------- process -- */

  // opts: { width, height, angle, panXRatio, panYRatio, quality (60-95) }
  async function processCrop(file, opts) {
    var bmp = await decode(file);
    var srcW = bmp.naturalWidth || bmp.width;
    var srcH = bmp.naturalHeight || bmp.height;

    var canvas = null;
    try {
      canvas = renderCroppedCanvas(bmp, opts.width, opts.height, opts);

      var useWebp = supportsWebP();
      var type = useWebp ? 'image/webp' : 'image/jpeg';
      var quality = Math.min(95, Math.max(60, opts.quality || 82)) / 100;
      var blob = await toBlob(canvas, type, quality);

      return {
        blob: blob,
        name: cleanName(file.name, useWebp ? 'webp' : 'jpg'),
        width: opts.width,
        height: opts.height,
        sourceWidth: srcW,
        sourceHeight: srcH
      };
    } finally {
      if (bmp.close) bmp.close();
      if (canvas) release(canvas);
    }
  }

  return {
    supportsWebP: supportsWebP,
    cleanName: cleanName,
    uniqueName: uniqueName,
    calculateCrop: calculateCrop,
    renderCroppedCanvas: renderCroppedCanvas,
    formatRatio: formatRatio,
    decode: decode,
    processCrop: processCrop
  };
})();
