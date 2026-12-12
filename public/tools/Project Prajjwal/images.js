/* ===========================================================================
   Images  ->  resized, re-encoded images, entirely in the browser
   ---------------------------------------------------------------------------
   No server, no upload, no library. The browser already does every part of
   this job:

     createImageBitmap(file, { imageOrientation: 'from-image' })   EXIF rotation
     canvas.drawImage(...)                                         resizing
     canvas.toBlob(cb, 'image/webp', 0.82)                         WebP encoding

   Only one image is held in memory at a time, and each bitmap is closed as
   soon as it has been drawn — fifty 24-megapixel photos will otherwise take
   the tab down with them.
   =========================================================================== */

const ImageTool = (function () {
  'use strict';

  /* ---------------------------------------------------------- capability -- */

  let webpCache = null;

  // Chrome and Edge both encode WebP; the check is one pixel and is cached.
  function supportsWebP() {
    if (webpCache !== null) return webpCache;
    try {
      const c = document.createElement('canvas');
      c.width = 1; c.height = 1;
      webpCache = c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) {
      webpCache = false;
    }
    return webpCache;
  }

  /* ---------------------------------------------------------------- names -- */

  // DSC_6924.JPG        -> dsc-6924.webp
  // 1 -  7x5 8 copy.jpeg -> 1-7x5-8-copy.webp
  function cleanName(name, ext, keepOriginal) {
    const dot = name.lastIndexOf('.');
    let base = dot > 0 ? name.slice(0, dot) : name;
    if (!keepOriginal) {
      base = base
        .toLowerCase()
        .replace(/[\s_]+/g, '-')
        .replace(/[^a-z0-9.-]+/g, '-')
        .replace(/-{2,}/g, '-')
        .replace(/^[-.]+|[-.]+$/g, '');
    }
    return (base || 'image') + '.' + ext;
  }

  // The same tidying, but keeping the file's own extension — used when the
  // original turns out to be smaller than anything we can re-encode.
  function keepExtName(name, keepOriginal) {
    const dot = name.lastIndexOf('.');
    let ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : 'jpg';
    if (ext === 'jpeg') ext = 'jpg';
    return cleanName(name, ext, keepOriginal);
  }

  // Two files can clean down to the same name, and a zip would then keep only
  // the last one.
  function uniqueName(name, taken) {
    if (!taken[name]) { taken[name] = 1; return name; }
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let n = 2;
    while (taken[base + '-' + n + ext]) n += 1;
    const out = base + '-' + n + ext;
    taken[out] = 1;
    return out;
  }

  /* --------------------------------------------------------------- canvas -- */

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function context(canvas) {
    const cx = canvas.getContext('2d');
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    return cx;
  }

  function release(canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }

  // Going from 6000px straight to 1600px aliases badly. Halving repeatedly
  // until the source is within 2x of the target and only then drawing the
  // final size is what the browser's own smoothing is good at.
  function drawScaled(bitmap, w, h) {
    let source = bitmap;
    let step = null;
    let curW = bitmap.width, curH = bitmap.height;

    while (curW > w * 2 && curH > h * 2) {
      const nw = Math.max(w, Math.round(curW / 2));
      const nh = Math.max(h, Math.round(curH / 2));
      const half = makeCanvas(nw, nh);
      context(half).drawImage(source, 0, 0, nw, nh);
      if (step) release(step);
      step = half;
      source = half;
      curW = nw; curH = nh;
    }

    const out = makeCanvas(w, h);
    context(out).drawImage(source, 0, 0, w, h);
    if (step) release(step);
    return out;
  }

  function toBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode this image.'));
      }, type, quality);
    });
  }

  /* --------------------------------------------------------------- decode -- */

  function looksLikeHeic(file) {
    return /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  }

  async function decode(file) {
    try {
      // The orientation flag on a phone or DSLR photo is applied here, so no
      // EXIF parsing of our own is needed.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      try {
        return await createImageBitmap(file);
      } catch (e2) {
        if (looksLikeHeic(file)) {
          throw new Error('HEIC is not supported by this browser — save it as JPEG first.');
        }
        throw new Error('Could not read this file as an image.');
      }
    }
  }

  /* ---------------------------------------------------------------- sizes -- */

  function targetSize(w, h, maxEdge) {
    const longEdge = Math.max(w, h);
    // Never upscale: a small image stays small.
    if (!maxEdge || longEdge <= maxEdge) return { w: w, h: h };
    const k = maxEdge / longEdge;
    return {
      w: Math.max(1, Math.round(w * k)),
      h: Math.max(1, Math.round(h * k)),
    };
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  /* --------------------------------------------------------------- public -- */

  // opts: { resize, maxEdge, webp, quality (60-95), keepNames }
  async function process(file, opts) {
    const bmp = await decode(file);
    let canvas = null;
    try {
      const size = targetSize(bmp.width, bmp.height, opts.resize ? opts.maxEdge : 0);
      canvas = drawScaled(bmp, size.w, size.h);
      const useWebp = !!opts.webp && supportsWebP();
      const type = useWebp ? 'image/webp' : 'image/jpeg';
      const blob = await toBlob(canvas, type, Math.min(95, Math.max(60, opts.quality)) / 100);

      // A small flat PNG re-encoded as lossy WebP can come out *bigger*.
      // Handing back a larger file is never what anyone wanted, so when
      // nothing was resized and nothing was saved, the original wins.
      const noGain = blob.size >= file.size &&
        size.w === bmp.width && size.h === bmp.height;

      return {
        blob: noGain ? file : blob,
        name: noGain
          ? keepExtName(file.name, opts.keepNames)
          : cleanName(file.name, useWebp ? 'webp' : 'jpg', opts.keepNames),
        keptOriginal: noGain,
        width: size.w,
        height: size.h,
        sourceWidth: bmp.width,
        sourceHeight: bmp.height,
      };
    } finally {
      // Both of these matter at fifty files; neither is optional.
      if (bmp.close) bmp.close();
      if (canvas) release(canvas);
    }
  }

  return {
    process: process,
    supportsWebP: supportsWebP,
    cleanName: cleanName,
    keepExtName: keepExtName,
    uniqueName: uniqueName,
    targetSize: targetSize,
    formatBytes: formatBytes,
  };
})();
