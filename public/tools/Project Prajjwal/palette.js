/* ===========================================================================
   Palette  —  brochure colours mapped onto the site's own palette
   ---------------------------------------------------------------------------
   The site layout never changes; only the colours do, and every event's
   colours live in its brochure. This works out which brochure colour takes
   the place of each colour on the site.

   Everything happens in OKLCH rather than hex, because the one rule that
   matters is that a light colour is replaced by a light colour. OKLCH keeps
   lightness (L), colourfulness (C) and hue (H) apart, so a hue can be swapped
   while the lightness ladder of the palette stays exactly where it was.

   No colour library: the sRGB -> OKLab -> OKLCH maths is about forty lines
   and is right here.
   =========================================================================== */

const Palette = (function () {
  'use strict';

  /* -------------------------------------------------------- colour maths -- */

  function clamp(n, lo, hi) { return n < lo ? lo : (n > hi ? hi : n); }

  function hexToRgb(hex) {
    let h = String(hex).trim().replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  function rgbToHex(r, g, b) {
    const to = function (n) {
      return clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    };
    return ('#' + to(r) + to(g) + to(b)).toUpperCase();
  }

  const toLinear = function (c) {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const fromLinear = function (c) {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return v * 255;
  };

  // Björn Ottosson's OKLab.
  function rgbToOklab(r, g, b) {
    const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b);
    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
    const l_ = Math.cbrt(l), m_ = Math.cbrt(m), s_ = Math.cbrt(s);
    return {
      L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
      a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
      b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
    };
  }

  function oklabToRgb(L, a, b) {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
    return {
      r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
    };
  }

  function oklabToOklch(lab) {
    const c = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
    let h = Math.atan2(lab.b, lab.a) * 180 / Math.PI;
    if (h < 0) h += 360;
    return { l: lab.L, c: c, h: c < 1e-6 ? 0 : h };
  }

  function oklchToOklab(o) {
    const rad = o.h * Math.PI / 180;
    return { L: o.l, a: Math.cos(rad) * o.c, b: Math.sin(rad) * o.c };
  }

  function rgbToOklch(r, g, b) { return oklabToOklch(rgbToOklab(r, g, b)); }

  function hexToOklch(hex) {
    const rgb = hexToRgb(hex);
    return rgb ? rgbToOklch(rgb.r, rgb.g, rgb.b) : null;
  }

  function inGamut(rgb) {
    return rgb.r >= -0.5 && rgb.r <= 255.5 &&
      rgb.g >= -0.5 && rgb.g <= 255.5 &&
      rgb.b >= -0.5 && rgb.b <= 255.5;
  }

  // Asking for a lightness and hue the screen cannot reach is normal; the way
  // out is to take colourfulness off until it fits, never to move the hue.
  function oklchToHex(o) {
    let c = Math.max(0, o.c);
    const l = clamp(o.l, 0, 1);
    for (let i = 0; i < 40; i += 1) {
      const rgb = oklabToRgb(l, Math.cos(o.h * Math.PI / 180) * c, Math.sin(o.h * Math.PI / 180) * c);
      if (inGamut(rgb)) return rgbToHex(rgb.r, rgb.g, rgb.b);
      c *= 0.92;
    }
    const rgb = oklabToRgb(l, 0, 0);
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  }

  // Lightness as 0–100, which is what the tolerance numbers are written in.
  function lightness(hex) {
    const o = hexToOklch(hex);
    return o ? o.l * 100 : 0;
  }

  function deltaOklab(a, b) {
    const dl = a.L - b.L, da = a.a - b.a, db = a.b - b.b;
    return Math.sqrt(dl * dl + da * da + db * db);
  }

  /* ------------------------------------------------------------ contrast -- */

  function relLuminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return 0;
    const f = function (c) {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(rgb.r) + 0.7152 * f(rgb.g) + 0.0722 * f(rgb.b);
  }

  function contrast(a, b) {
    const la = relLuminance(a), lb = relLuminance(b);
    const hi = Math.max(la, lb), lo = Math.min(la, lb);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  }

  /* ------------------------------------------------------------ warm/cool -- */

  const WARM_FROM = 20, WARM_TO = 110;

  function isWarm(oklch) {
    return oklch.c > 0.015 && oklch.h >= WARM_FROM && oklch.h <= WARM_TO;
  }

  /* ---------------------------------------------------------- extraction -- */

  // A brochure is mostly photographs and paper. Grass, skin, sky and shadow
  // all quantize just as happily as the brand colour does, so the noise has
  // to go before anything is counted.
  function extract(imageData, options) {
    const opts = Object.assign({
      // Sixteen buckets is too coarse for a real brochure: the large areas
      // soak up every split, and two small but distinct brand colours — a
      // lime and a gold, say — end up sharing one bucket and averaging into
      // an olive that is in neither. Cutting finer and letting the share
      // filter below trim the result keeps them apart.
      targetColours: 28,
      minChroma: 0.03,     // below this it is paper, ink or a shadow
      minShare: 0.01,      // under 1% of the coloured area is not a brand colour
      mergeBelow: 0.055,   // OKLab distance at which two colours are one colour
      mergeHue: 25,        // …but only if their hues agree this closely
      maxSamples: 45000,
    }, options || {});

    const data = imageData.data;
    const total = imageData.width * imageData.height;
    const step = Math.max(1, Math.floor(total / opts.maxSamples));

    const L = [], A = [], B = [], R = [], G = [], Bl = [];
    let sampled = 0;

    for (let i = 0; i < total; i += step) {
      const p = i * 4;
      if (data[p + 3] < 128) continue;
      sampled += 1;
      const lab = rgbToOklab(data[p], data[p + 1], data[p + 2]);
      const c = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
      if (c < opts.minChroma) continue;         // near-grey: paper and shadows
      if (lab.L > 0.97 || lab.L < 0.06) continue; // blown-out or crushed
      L.push(lab.L); A.push(lab.a); B.push(lab.b);
      R.push(data[p]); G.push(data[p + 1]); Bl.push(data[p + 2]);
    }

    const coloured = L.length;
    if (!coloured) return { colours: [], sampled: sampled, coloured: 0 };

    // ---- median cut over OKLab ----
    let buckets = [[]];
    for (let i = 0; i < coloured; i += 1) buckets[0].push(i);

    while (buckets.length < opts.targetColours) {
      let pick = -1, widest = 0, axis = 0;
      for (let b = 0; b < buckets.length; b += 1) {
        if (buckets[b].length < 2) continue;
        const chan = [L, A, B];
        for (let k = 0; k < 3; k += 1) {
          let lo = Infinity, hi = -Infinity;
          const idx = buckets[b];
          for (let j = 0; j < idx.length; j += 1) {
            const v = chan[k][idx[j]];
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
          // Lightness spreads over a wider range than a or b do, so it is
          // scaled down before the ranges are compared.
          const span = (hi - lo) * (k === 0 ? 0.6 : 1);
          if (span > widest) { widest = span; pick = b; axis = k; }
        }
      }
      if (pick === -1) break;

      const chan = [L, A, B][axis];
      const idx = buckets[pick].slice().sort(function (x, y) { return chan[x] - chan[y]; });
      const mid = Math.floor(idx.length / 2);
      buckets.splice(pick, 1, idx.slice(0, mid), idx.slice(mid));
    }

    // ---- average each bucket ----
    let out = buckets.filter(function (b) { return b.length; }).map(function (idx) {
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < idx.length; i += 1) { r += R[idx[i]]; g += G[idx[i]]; b += Bl[idx[i]]; }
      const n = idx.length;
      const hex = rgbToHex(r / n, g / n, b / n);
      return { hex: hex, count: n, oklch: hexToOklch(hex), lab: rgbToOklab(r / n, g / n, b / n) };
    });

    // ---- merge the ones that are really the same colour ----
    // Distance alone is not enough: a lime and a gold of the same lightness
    // sit close in OKLab and would average into an olive that is in neither
    // of them, which then costs the palette its only warm colour. Two colours
    // are one colour only if the hue agrees too.
    out.sort(function (a, b) { return b.count - a.count; });
    const merged = [];
    out.forEach(function (c) {
      const near = merged.find(function (m) {
        if (deltaOklab(m.lab, c.lab) >= opts.mergeBelow) return false;
        const grey = m.oklch.c < 0.03 || c.oklch.c < 0.03;
        if (grey) return true;
        let dh = Math.abs(m.oklch.h - c.oklch.h);
        if (dh > 180) dh = 360 - dh;
        return dh <= opts.mergeHue;
      });
      if (near) { near.count += c.count; return; }
      merged.push(c);
    });

    // ---- drop the slivers, and report the share of the coloured area ----
    const keep = merged
      .filter(function (c) { return c.count / coloured >= opts.minShare; })
      .sort(function (a, b) { return b.count - a.count; })
      .map(function (c) {
        return {
          hex: c.hex,
          oklch: c.oklch,
          share: c.count / coloured,
          warm: isWarm(c.oklch),
        };
      });

    return { colours: keep, sampled: sampled, coloured: coloured };
  }

  /* ------------------------------------------------------------- mapping -- */

  const DEFAULT_PALETTE = [
    { role: 'deepnavy', hex: '#08285A', where: 'Page title bar, footer, dark bands' },
    { role: 'royal', hex: '#0B57A8', where: 'Buttons, heading highlights, links, icons' },
    { role: 'skyblue', hex: '#4FA8E8', where: 'Accents, card borders, highlights on dark' },
    { role: 'lightsky', hex: '#DCEEFB', where: 'Light section background, cards' },
    { role: 'beige', hex: '#C9AE86', where: 'Secondary button, footer headings, rules' },
    { role: 'lightbeige', hex: '#F4ECDD', where: 'Warm section background' },
    { role: 'neutraltext', hex: '#2B3445', where: 'Body text' },
  ];

  /* --------------------------------------------- one palette, all pages -- */

  // A brochure's brand colours are the ones that come back page after page.
  // A colour that appears once is a photograph; a colour on twelve pages is
  // the brand. So every page is read, and the results are clustered.
  function combine(pageResults) {
    const total = pageResults.length || 1;
    const clusters = [];

    pageResults.forEach(function (page, pi) {
      (page.colours || []).forEach(function (c) {
        const rgb = hexToRgb(c.hex);
        const lab = rgbToOklab(rgb.r, rgb.g, rgb.b);
        const near = clusters.find(function (k) {
          if (deltaOklab(k.lab, lab) >= 0.09) return false;
          const grey = k.oklch.c < 0.03 || c.oklch.c < 0.03;
          if (grey) return true;
          let dh = Math.abs(k.oklch.h - c.oklch.h);
          if (dh > 180) dh = 360 - dh;
          return dh <= 30;
        });
        if (near) {
          const w = near.share + c.share;
          near.lab = {
            L: (near.lab.L * near.share + lab.L * c.share) / w,
            a: (near.lab.a * near.share + lab.a * c.share) / w,
            b: (near.lab.b * near.share + lab.b * c.share) / w,
          };
          near.share = w;
          near.pages[pi] = 1;
          near.oklch = oklabToOklch(near.lab);
          return;
        }
        const pages = {};
        pages[pi] = 1;
        clusters.push({ lab: lab, oklch: c.oklch, share: c.share, pages: pages });
      });
    });

    return clusters.map(function (k) {
      const rgb = oklabToRgb(k.lab.L, k.lab.a, k.lab.b);
      const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
      const pageCount = Object.keys(k.pages).length;
      return {
        hex: hex,
        oklch: hexToOklch(hex),
        warm: isWarm(hexToOklch(hex)),
        share: k.share / total,
        pages: pageCount,
        // Recurring across pages counts for as much as covering area does.
        score: (k.share / total) * Math.sqrt(pageCount),
      };
    }).filter(function (c) {
      // On a real brochure, a colour seen on a single page out of many is a
      // photograph, not the brand.
      if (total < 3) return true;
      return c.pages >= 2 || c.share >= 0.12;
    }).sort(function (a, b) { return b.score - a.score; });
  }

  // The dominant colourful thing in the brochure, which every derived colour
  // borrows its hue from so the result reads as one family.
  function primaryHue(extracted) {
    const best = extracted.find(function (c) { return c.oklch.c > 0.06; }) || extracted[0];
    return best ? best.oklch.h : 250;
  }

  function warmestHue(extracted) {
    const warm = extracted.filter(function (c) { return c.warm; });
    return warm.length ? warm[0].oklch.h : 75;
  }

  // How far a colour is allowed to move from the lightness it replaces.
  // A pale section background has to stay pale whatever the brochure holds,
  // or the page stops being readable; everything else can travel.
  const PALE_FROM = 85;
  const PALE_DRIFT = 8;

  function driftFor(roleL, allowance) {
    return roleL >= PALE_FROM ? Math.min(allowance, PALE_DRIFT) : allowance;
  }

  // The brochure usually yields fewer colours than the site has roles — two
  // or three is normal. Snapping each role to the nearest of them hands the
  // same hex to several roles and the site loses the distinctions it is built
  // on, so lightness is read off the ramp continuously and every role lands
  // somewhere of its own.
  //
  // Hue and colourfulness are taken whole from the nearest real colour and
  // never blended: a brochure with a green half and a red half would
  // otherwise produce the olive that lies between them, which is in neither.
  function sampleRamp(ramp, p) {
    if (ramp.length === 1) {
      return { l: ramp[0].oklch.l, c: ramp[0].oklch.c, h: ramp[0].oklch.h, near: ramp[0] };
    }
    const x = clamp(p, 0, 1) * (ramp.length - 1);
    const k = Math.min(ramp.length - 2, Math.floor(x));
    const t = x - k;
    const a = ramp[k].oklch, b = ramp[k + 1].oklch;
    const near = t < 0.5 ? ramp[k] : ramp[k + 1];
    return {
      l: a.l + (b.l - a.l) * t,
      c: near.oklch.c,
      h: near.oklch.h,
      near: near,
    };
  }

  // The brochure's colours are not searched for one role at a time — that
  // only ever finds what the site already had. Instead both palettes are put
  // in order of lightness and matched rank for rank: the brochure's darkest
  // takes the place of the site's darkest, its lightest of the site's
  // lightest, and so on down the ladder.
  function map(source, extracted, options) {
    const opts = Object.assign({ drift: 22 }, options || {});
    const notes = [];
    const hue = primaryHue(extracted);

    if (!extracted.length) {
      return { roles: source.map(function (r) {
        return { role: r.role, where: r.where, from: r.hex, to: r.hex, source: 'unchanged', share: 0 };
      }), notes: ['No colours were found in the brochure.'], hue: hue };
    }

    const ramp = extracted.slice().sort(function (a, b) { return a.oklch.l - b.oklch.l; });
    const warmRamp = ramp.filter(function (c) { return c.warm; });

    const order = source
      .map(function (r, i) { return { i: i, l: lightness(r.hex) }; })
      .sort(function (a, b) { return a.l - b.l; });

    const out = new Array(source.length);
    const exact = {};
    extracted.forEach(function (c) { exact[c.hex] = c; });

    order.forEach(function (item, rank) {
      const role = source[item.i];
      const from = hexToOklch(role.hex) || { l: 0.5, c: 0, h: 0 };
      const roleL = item.l;
      const wantWarm = isWarm(from);

      // The same position on the site's ladder, read off the brochure's.
      const p = order.length > 1 ? rank / (order.length - 1) : 0;
      let spot = sampleRamp(ramp, p);

      // A warm role takes the nearest warm colour the brochure actually has,
      // rather than whatever its position on the ladder landed on.
      if (wantWarm && warmRamp.length) {
        let best = null, bestGap = Infinity;
        warmRamp.forEach(function (c) {
          const gap = Math.abs(c.oklch.l * 100 - roleL);
          if (gap < bestGap) { bestGap = gap; best = c; }
        });
        spot = { l: best.oklch.l, c: best.oklch.c, h: best.oklch.h, near: best };
      } else if (wantWarm) {
        notes.push('The brochure has no warm colour, so ' + role.role +
          ' takes its place on the ladder instead of staying warm.');
      }

      const allowed = driftFor(roleL, opts.drift);
      const spotL = spot.l * 100;
      const finalL = clamp(spotL, roleL - allowed, roleL + allowed);

      // Body text and the like are near-neutral by design. A saturated brand
      // colour there puts a cast on every paragraph, so they keep their own
      // restraint and take only the hue.
      const nearNeutral = from.c > 0 && from.c < 0.045;
      const chroma = nearNeutral ? Math.min(from.c, spot.c) : spot.c;

      const to = oklchToHex({ l: finalL / 100, c: chroma, h: spot.h });

      if (finalL !== spotL && roleL >= PALE_FROM) {
        notes.push(role.role + ' is a pale background, so it keeps its lightness and ' +
          'takes the brochure’s hue rather than its darkness.');
      } else if (nearNeutral) {
        notes.push(role.role + ' is nearly neutral on the site, so it takes the ' +
          'brochure’s hue without the saturation.');
      }

      out[item.i] = {
        role: role.role, where: role.where, from: role.hex,
        // Only a colour lifted straight off the brochure may say so.
        to: to, source: exact[to] ? 'brochure' : 'tinted',
        share: spot.near.share, pages: spot.near.pages, pick: spot.near.hex,
      };
    });

    // Two roles sharing one hex costs the site a distinction it is built on.
    const seen = {};
    order.forEach(function (item) {
      const r = out[item.i];
      if (!seen[r.to]) { seen[r.to] = 1; return; }
      const o = hexToOklch(r.to);
      for (let step = 1; step <= 12; step += 1) {
        const moved = oklchToHex({ l: clamp(o.l + step * 0.015, 0, 1), c: o.c, h: o.h });
        if (!seen[moved]) {
          notes.push(r.role + ' was lightened a little so it does not come out the same ' +
            'colour as another role.');
          r.to = moved;
          r.source = exact[moved] ? 'brochure' : 'tinted';
          seen[moved] = 1;
          return;
        }
      }
      seen[r.to] = 1;
    });

    return { roles: out, notes: notes, hue: hue };
  }

  // deepnavy must stay darker than royal, royal darker than skyblue, and so
  // on. The order is taken from the source palette, so a different palette
  // keeps its own ladder.
  //
  // The ladder runs within a family, not across the whole palette: beige and
  // skyblue sit on different sides of the page and holding them in one order
  // would distort a warm colour to satisfy a cool one.
  function enforceOrder(source, roles) {
    const notes = [];
    const MIN_GAP = 2; // on the 0–100 lightness scale

    const families = { warm: [], cool: [] };
    source.forEach(function (r, i) {
      const o = hexToOklch(r.hex);
      families[o && isWarm(o) ? 'warm' : 'cool'].push({ i: i, l: lightness(r.hex) });
    });

    Object.keys(families).forEach(function (key) {
      const order = families[key]
        .sort(function (a, b) { return a.l - b.l; })
        .map(function (x) { return x.i; });

      for (let k = 1; k < order.length; k += 1) {
        const prev = roles[order[k - 1]];
        const cur = roles[order[k]];
        const lPrev = lightness(prev.to);
        if (lightness(cur.to) >= lPrev + MIN_GAP) continue;
        const o = hexToOklch(cur.to);
        cur.to = oklchToHex({ l: Math.min(100, lPrev + MIN_GAP) / 100, c: o.c, h: o.h });
        cur.adjusted = true;
        notes.push(cur.role + ' was lightened so it stays lighter than ' +
          prev.role + ', as it is on the site.');
      }
    });

    return notes;
  }

  /* ------------------------------------------------------------- checks -- */

  const CHECKS = [
    { fg: '#FFFFFF', bgRole: 'deepnavy', label: 'White on deepnavy' },
    { fg: '#FFFFFF', bgRole: 'royal', label: 'White on royal' },
    { fgRole: 'deepnavy', bgRole: 'beige', label: 'deepnavy on beige' },
    { fgRole: 'neutraltext', bgRole: 'lightsky', label: 'neutraltext on lightsky' },
    { fgRole: 'neutraltext', bgRole: 'lightbeige', label: 'neutraltext on lightbeige' },
    { fgRole: 'deepnavy', bg: '#FFFFFF', label: 'deepnavy on white' },
  ];

  const NEEDED = 4.5;

  function byRole(roles, name) {
    return roles.find(function (r) { return r.role === name; });
  }

  function checks(roles) {
    return CHECKS.map(function (c) {
      const fgRole = c.fgRole ? byRole(roles, c.fgRole) : null;
      const bgRole = c.bgRole ? byRole(roles, c.bgRole) : null;
      if ((c.fgRole && !fgRole) || (c.bgRole && !bgRole)) return null;
      const fg = c.fg || fgRole.to;
      const bg = c.bg || bgRole.to;
      const ratio = contrast(fg, bg);
      return {
        label: c.label, fg: fg, bg: bg, ratio: ratio, pass: ratio >= NEEDED,
        // The background is the one to move; the foreground is usually white
        // or the body text, and both of those are fixed points on the site.
        fixRole: c.bgRole || c.fgRole,
        fixIsBackground: !!c.bgRole,
      };
    }).filter(Boolean);
  }

  // Lightness only. Moving the hue would undo the whole point of the mapping.
  function fixContrast(roles, check) {
    const role = byRole(roles, check.fixRole);
    if (!role) return null;
    const other = check.fixIsBackground ? check.fg : check.bg;
    const o = hexToOklch(role.to);
    const towardsDark = relLuminance(role.to) > relLuminance(other) ? 1 : -1;

    for (let i = 1; i <= 60; i += 1) {
      const l = clamp(o.l + towardsDark * i * 0.01, 0, 1);
      const candidate = oklchToHex({ l: l, c: o.c, h: o.h });
      const fg = check.fixIsBackground ? other : candidate;
      const bg = check.fixIsBackground ? candidate : other;
      if (contrast(fg, bg) >= NEEDED) {
        const before = role.to;
        role.to = candidate;
        role.adjusted = true;
        return {
          role: role.role, from: before, to: candidate,
          moved: Math.round((l - o.l) * 100),
        };
      }
    }
    return null;
  }

  /* ------------------------------------------------------------- outputs -- */

  const PS_NAMES = {
    royal: 'Royal', deepnavy: 'DeepNavy', skyblue: 'SkyBlue', lightsky: 'LightSky',
    beige: 'Beige', lightbeige: 'LightBeige', neutraltext: 'TextBody',
  };

  function psName(role) {
    if (PS_NAMES[role]) return PS_NAMES[role];
    return role.replace(/(^|[-_\s])([a-z])/g, function (m, a, b) { return b.toUpperCase(); });
  }

  // The hover shade of the secondary button, which the generator expects.
  function darker(hex, by) {
    const o = hexToOklch(hex);
    if (!o) return hex;
    return oklchToHex({ l: Math.max(0, o.l - (by || 0.07)), c: o.c, h: o.h });
  }

  function outputs(roles) {
    const pad = function (s, n) { return (s + '                    ').slice(0, n); };

    const table = roles.map(function (r) {
      return pad(r.role, 12) + r.from + '  ->  ' + r.to +
        (r.source === 'derived' ? '   (derived)' : '');
    }).join('\n');

    const tailwind = 'colors: {\n' + roles.map(function (r) {
      return '  ' + r.role + ": '" + r.to + "',";
    }).join('\n') + '\n}';

    const findReplace = roles.map(function (r) {
      return r.from + '  ->  ' + r.to;
    }).join('\n');

    const beige = byRole(roles, 'beige');
    const lines = roles.map(function (r) {
      return '$' + pad(psName(r.role), 10) + " = '" + r.to + "'";
    });
    if (beige) {
      const at = roles.indexOf(beige) + 1;
      lines.splice(at, 0, '$' + pad('BeigeDark', 10) + " = '" + darker(beige.to) + "'");
    }
    const powershell = lines.join('\n');

    return {
      table: table,
      tailwind: tailwind,
      findReplace: findReplace,
      powershell: powershell,
      json: JSON.stringify({
        generated: new Date().toISOString().slice(0, 10),
        roles: roles.map(function (r) {
          return {
            role: r.role, where: r.where, from: r.from, to: r.to,
            source: r.source, adjusted: !!r.adjusted,
          };
        }),
        powershell: beige ? { BeigeDark: darker(beige.to) } : {},
      }, null, 2),
    };
  }

  return {
    DEFAULT_PALETTE: DEFAULT_PALETTE,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    hexToOklch: hexToOklch,
    oklchToHex: oklchToHex,
    rgbToOklch: rgbToOklch,
    lightness: lightness,
    isWarm: isWarm,
    contrast: contrast,
    extract: extract,
    combine: combine,
    map: map,
    enforceOrder: enforceOrder,
    checks: checks,
    fixContrast: fixContrast,
    outputs: outputs,
    darker: darker,
  };
})();
