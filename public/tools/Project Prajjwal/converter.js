/* ===========================================================================
   Stitch HTML  ->  Elementor Free section templates
   ---------------------------------------------------------------------------
   Takes a Stitch / Tailwind HTML export, splits it at the top-level blocks
   (<header>, <section>, <footer>) and emits one importable Elementor template
   per block.

   The output uses the legacy Section -> Column -> Widget tree, which pastes
   into both section-based and container-based sites.

   Only widgets that exist in Elementor Free are produced:
     heading, text-editor, image, button, divider, icon-box,
     image-carousel, google_maps, spacer
   =========================================================================== */

const Converter = (function () {
  'use strict';

  /* ------------------------------------------------------------------ ids -- */

  let idSeed = 0;
  function newId() {
    idSeed += 1;
    return 'e' + ((idSeed * 2654435761) & 0xfffff).toString(16).padStart(6, '0');
  }

  /* -------------------------------------------------------------- controls -- */

  const sz = (n, u) => ({ unit: u || 'px', size: n, sizes: [] });
  // Line heights are ratios; Elementor needs 'em' or it reads 1.7 as 1.7px.
  const lh = (n) => (n < 4 ? sz(n, 'em') : sz(n));
  const box = (t, r, b, l, linked) => ({
    unit: 'px', top: String(t), right: String(r), bottom: String(b), left: String(l),
    isLinked: !!linked,
  });

  function widget(type, settings) {
    return { id: newId(), elType: 'widget', widgetType: type, settings: settings, elements: [] };
  }

  // Elementor lets any colour control be bound to one of the site's Global
  // Colours, and a widget that says nothing can pick up the kit's default
  // binding — at which point the site's palette paints straight over the
  // colour this template set, and the page imports in the wrong colours
  // however carefully they were read out of the HTML. Declaring the binding
  // empty is how Elementor itself records "this one is not global".
  function unbind(settings, keys) {
    const g = settings.__globals__ || {};
    keys.forEach(function (k) { if (settings[k]) g[k] = ''; });
    if (Object.keys(g).length) settings.__globals__ = g;
    return settings;
  }
  function column(settings, elements, inner) {
    return { id: newId(), elType: 'column', isInner: !!inner, settings: settings, elements: elements || [] };
  }
  function section(settings, elements, inner) {
    return { id: newId(), elType: 'section', isInner: !!inner, settings: settings, elements: elements || [] };
  }

  // sizes / lineHeights are { d, t, m } triples; t and m may be null.
  function typo(prefix, family, sizes, weight, heights, extra) {
    const o = {};
    o[prefix + 'typography'] = 'custom';
    if (family) o[prefix + 'font_family'] = family;
    if (sizes) {
      if (sizes.d) o[prefix + 'font_size'] = sz(sizes.d);
      if (sizes.t) o[prefix + 'font_size_tablet'] = sz(sizes.t);
      if (sizes.m) o[prefix + 'font_size_mobile'] = sz(sizes.m);
    }
    if (weight) o[prefix + 'font_weight'] = String(weight);
    if (heights) {
      if (heights.d) o[prefix + 'line_height'] = lh(heights.d);
      if (heights.t) o[prefix + 'line_height_tablet'] = lh(heights.t);
      if (heights.m) o[prefix + 'line_height_mobile'] = lh(heights.m);
    }
    if (extra) {
      if (extra.transform) o[prefix + 'text_transform'] = extra.transform;
      if (extra.style) o[prefix + 'font_style'] = extra.style;
      if (extra.spacing) o[prefix + 'letter_spacing'] = sz(extra.spacing);
    }
    return o;
  }

  /* ------------------------------------------------- tailwind.config reader -- */

  // Stitch ships the config minified on one line, so a regex that stops at a
  // newline finds nothing. Everything below is brace-matched instead.

  function sliceBalanced(src, openIdx, open, close) {
    let depth = 0, q = null;
    for (let i = openIdx; i < src.length; i += 1) {
      const c = src[i];
      if (q) {
        if (c === '\\') { i += 1; continue; }
        if (c === q) q = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if (c === open) depth += 1;
      else if (c === close) {
        depth -= 1;
        if (depth === 0) return src.slice(openIdx, i + 1);
      }
    }
    return null;
  }

  // Split `{ a: 1, b: { ... }, c: [ ... ] }` into [key, rawValue] pairs.
  function parseEntries(objSrc) {
    const out = [];
    const body = objSrc.trim().replace(/^\{/, '').replace(/\}$/, '');
    let i = 0;
    while (i < body.length) {
      while (i < body.length && /[\s,]/.test(body[i])) i += 1;
      if (i >= body.length) break;

      let key = '';
      if (body[i] === '"' || body[i] === "'") {
        const q = body[i];
        i += 1;
        while (i < body.length && body[i] !== q) { key += body[i]; i += 1; }
        i += 1;
      } else {
        while (i < body.length && /[A-Za-z0-9_$-]/.test(body[i])) { key += body[i]; i += 1; }
      }
      while (i < body.length && /\s/.test(body[i])) i += 1;
      if (body[i] !== ':') { i += 1; continue; }
      i += 1;
      while (i < body.length && /\s/.test(body[i])) i += 1;

      let val = '';
      const c = body[i];
      if (c === '{' || c === '[') {
        val = sliceBalanced(body, i, c, c === '{' ? '}' : ']') || '';
        i += val.length;
      } else if (c === '"' || c === "'") {
        const q = c;
        i += 1;
        while (i < body.length && body[i] !== q) {
          if (body[i] === '\\') { val += body[i + 1] || ''; i += 2; continue; }
          val += body[i]; i += 1;
        }
        i += 1;
        val = '"' + val + '"';
      } else {
        while (i < body.length && body[i] !== ',') { val += body[i]; i += 1; }
        val = val.trim();
      }
      if (key) out.push([key, val]);
    }
    return out;
  }

  const isQuoted = (v) => /^["'`]/.test(v);
  const unquote = (v) => (isQuoted(v) ? v.slice(1, -1) : v);

  // "1.5rem" / "24px" / "0.25rem" -> px
  function cssLen(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    let m = s.match(/^(-?[\d.]+)px$/);
    if (m) return parseFloat(m[1]);
    m = s.match(/^(-?[\d.]+)r?em$/);
    if (m) return Math.round(parseFloat(m[1]) * 16);
    m = s.match(/^(-?[\d.]+)%$/);
    if (m) return parseFloat(m[1]);
    const n = parseFloat(s);
    return isNaN(n) ? null : n;
  }

  function readConfig(html) {
    const cfg = {
      colors: {}, spacing: {}, radius: {}, fontFamily: {}, fontSize: {}, vars: {},
      css: readStyles(html),
    };

    // ---- CSS custom properties from any <style> block or inline style ----
    const varRe = /--([A-Za-z0-9_-]+)\s*:\s*([^;}{]+)/g;
    let vm;
    while ((vm = varRe.exec(html)) !== null) cfg.vars[vm[1]] = vm[2].trim();

    const at = html.indexOf('tailwind.config');
    if (at === -1) return cfg;
    const brace = html.indexOf('{', at);
    if (brace === -1) return cfg;
    const src = sliceBalanced(html, brace, '{', '}');
    if (!src) return cfg;

    // theme.extend.* and theme.* both work; just search the whole config for
    // the keys we care about.
    function grab(key) {
      const re = new RegExp('["\']?' + key + '["\']?\\s*:\\s*\\{');
      const m = re.exec(src);
      if (!m) return null;
      return sliceBalanced(src, src.indexOf('{', m.index + m[0].length - 1), '{', '}');
    }

    const colorSrc = grab('colors');
    if (colorSrc) {
      const flatten = function (objSrc, prefix) {
        parseEntries(objSrc).forEach(function (pair) {
          const key = pair[0], raw = pair[1];
          const name = key === 'DEFAULT' ? prefix : (prefix ? prefix + '-' + key : key);
          if (raw.indexOf('{') === 0) flatten(raw, name);
          else if (isQuoted(raw)) cfg.colors[name] = unquote(raw);
        });
      };
      flatten(colorSrc, '');
    }

    const spaceSrc = grab('spacing');
    if (spaceSrc) {
      parseEntries(spaceSrc).forEach(function (p) {
        const px = cssLen(unquote(p[1]));
        if (px !== null) cfg.spacing[p[0]] = px;
      });
    }

    const radSrc = grab('borderRadius');
    if (radSrc) {
      parseEntries(radSrc).forEach(function (p) {
        const px = cssLen(unquote(p[1]));
        if (px !== null) cfg.radius[p[0] === 'DEFAULT' ? '' : p[0]] = px;
      });
    }

    const famSrc = grab('fontFamily');
    if (famSrc) {
      parseEntries(famSrc).forEach(function (p) {
        const raw = p[1];
        const first = raw.match(/["']([^"']+)["']/);
        if (first) cfg.fontFamily[p[0]] = first[1];
      });
    }

    // fontSize: "headline-lg": ["32px", { lineHeight:"44px", fontWeight:"700" }]
    const fsSrc = grab('fontSize');
    if (fsSrc) {
      parseEntries(fsSrc).forEach(function (p) {
        const raw = p[1];
        const size = raw.match(/["']([\d.]+(?:px|rem|em))["']/);
        if (!size) return;
        const px = cssLen(size[1]);
        const lhM = raw.match(/lineHeight["']?\s*:\s*["']([^"']+)["']/);
        const fwM = raw.match(/fontWeight["']?\s*:\s*["']?(\d+)/);
        const lhPx = lhM ? cssLen(lhM[1]) : null;
        cfg.fontSize[p[0]] = {
          size: px,
          lh: lhPx && px ? Math.round((lhPx / px) * 100) / 100 : null,
          weight: fwM ? parseInt(fwM[1], 10) : null,
        };
      });
    }

    return cfg;
  }

  /* ------------------------------------------------------ the style block -- */

  // Stitch keeps a real stylesheet in the page — `.editorial-card`,
  // `.eyebrow-label`, `.section-py`, `h1,h2,h3,h4` — and that is where most of
  // the design lives. Ignoring it is why cards came in flat and unpadded.
  // Only flat selectors are read: one tag or one class, no states, no
  // descendants, no media queries.

  function parseDecls(src) {
    const out = {};
    src.split(';').forEach(function (d) {
      const c = d.indexOf(':');
      if (c === -1) return;
      const k = d.slice(0, c).trim().toLowerCase();
      const v = d.slice(c + 1).trim();
      if (k && v) out[k] = v;
    });
    return out;
  }

  function stripAtRules(css) {
    let out = '', i = 0;
    while (i < css.length) {
      const at = css.indexOf('@', i);
      if (at === -1) { out += css.slice(i); break; }
      out += css.slice(i, at);
      const brace = css.indexOf('{', at);
      const semi = css.indexOf(';', at);
      if (brace === -1 || (semi !== -1 && semi < brace)) {
        i = semi === -1 ? css.length : semi + 1;
        continue;
      }
      const block = sliceBalanced(css, brace, '{', '}');
      i = brace + (block ? block.length : 1);
    }
    return out;
  }

  function readStyles(html) {
    const out = { tags: {}, classes: {} };
    function merge(map, key, decls) {
      map[key] = Object.assign(map[key] || {}, decls);
    }
    const blocks = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    let b;
    while ((b = blocks.exec(html)) !== null) {
      const css = stripAtRules(b[1].replace(/\/\*[\s\S]*?\*\//g, ''));
      let i = 0;
      while (i < css.length) {
        const brace = css.indexOf('{', i);
        if (brace === -1) break;
        const sel = css.slice(i, brace).trim();
        const block = sliceBalanced(css, brace, '{', '}');
        if (!block) break;
        const decls = parseDecls(block.slice(1, -1));
        sel.split(',').forEach(function (one) {
          const s = one.trim();
          if (!s || /[:>\[\]+~*\s]/.test(s)) return;
          if (s.charAt(0) === '.') {
            if (/^[A-Za-z0-9_-]+$/.test(s.slice(1))) merge(out.classes, s.slice(1), decls);
          } else if (/^[A-Za-z][A-Za-z0-9]*$/.test(s)) {
            merge(out.tags, s.toLowerCase(), decls);
          }
        });
        i = brace + block.length;
      }
    }
    return out;
  }

  const SHADOWS = {
    'shadow-sm': '0 1px 2px rgba(0,0,0,0.05)',
    shadow: '0 1px 3px rgba(0,0,0,0.10)',
    'shadow-md': '0 4px 6px rgba(0,0,0,0.10)',
    'shadow-lg': '0 10px 15px rgba(0,0,0,0.10)',
    'shadow-xl': '0 20px 25px rgba(0,0,0,0.10)',
    'shadow-2xl': '0 25px 50px rgba(0,0,0,0.25)',
  };

  // "0 8px 30px rgba(31, 58, 61, 0.08)" -> Elementor's box-shadow control
  function parseShadow(v) {
    if (!v || v === 'none') return null;
    const colour = (v.match(/(rgba?\([^)]*\)|#[0-9A-Fa-f]{3,8})/) || [])[1] || 'rgba(0,0,0,0.12)';
    const nums = v.replace(/(rgba?\([^)]*\)|#[0-9A-Fa-f]{3,8})/g, '')
      .match(/-?[\d.]+(?:px|rem|em)?/g) || [];
    const px = nums.map(cssLen);
    if (!px.length) return null;
    return {
      horizontal: px[0] || 0,
      vertical: px[1] || 0,
      blur: px[2] === undefined ? 10 : px[2],
      spread: px[3] || 0,
      color: colour,
    };
  }

  /* --------------------------------------------------------------- palette -- */

  // A usable slice of the default Tailwind palette. Custom colours from the
  // pasted file's tailwind.config are merged over this.
  // Stock Tailwind, shade by shade. A page that writes `bg-sky-100` or
  // `border-rose-500` is not using anything exotic, and leaving a family out
  // means every one of those colours silently resolves to nothing and the
  // page imports without them.
  const TW_SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900'];
  const TW_FAMILIES = {
    slate: 'f8fafc f1f5f9 e2e8f0 cbd5e1 94a3b8 64748b 475569 334155 1e293b 0f172a',
    gray: 'f9fafb f3f4f6 e5e7eb d1d5db 9ca3af 6b7280 4b5563 374151 1f2937 111827',
    zinc: 'fafafa f4f4f5 e4e4e7 d4d4d8 a1a1aa 71717a 52525b 3f3f46 27272a 18181b',
    neutral: 'fafafa f5f5f5 e5e5e5 d4d4d4 a3a3a3 737373 525252 404040 262626 171717',
    stone: 'fafaf9 f5f5f4 e7e5e4 d6d3d1 a8a29e 78716c 57534e 44403c 292524 1c1917',
    red: 'fef2f2 fee2e2 fecaca fca5a5 f87171 ef4444 dc2626 b91c1c 991b1b 7f1d1d',
    orange: 'fff7ed ffedd5 fed7aa fdba74 fb923c f97316 ea580c c2410c 9a3412 7c2d12',
    amber: 'fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b d97706 b45309 92400e 78350f',
    yellow: 'fefce8 fef9c3 fef08a fde047 facc15 eab308 ca8a04 a16207 854d0e 713f12',
    lime: 'f7fee7 ecfccb d9f99d bef264 a3e635 84cc16 65a30d 4d7c0f 3f6212 365314',
    green: 'f0fdf4 dcfce7 bbf7d0 86efac 4ade80 22c55e 16a34a 15803d 166534 14532d',
    emerald: 'ecfdf5 d1fae5 a7f3d0 6ee7b7 34d399 10b981 059669 047857 065f46 064e3b',
    teal: 'f0fdfa ccfbf1 99f6e4 5eead4 2dd4bf 14b8a6 0d9488 0f766e 115e59 134e4a',
    cyan: 'ecfeff cffafe a5f3fc 67e8f9 22d3ee 06b6d4 0891b2 0e7490 155e75 164e63',
    sky: 'f0f9ff e0f2fe bae6fd 7dd3fc 38bdf8 0ea5e9 0284c7 0369a1 075985 0c4a6e',
    blue: 'eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a',
    indigo: 'eef2ff e0e7ff c7d2fe a5b4fc 818cf8 6366f1 4f46e5 4338ca 3730a3 312e81',
    violet: 'f5f3ff ede9fe ddd6fe c4b5fd a78bfa 8b5cf6 7c3aed 6d28d9 5b21b6 4c1d95',
    purple: 'faf5ff f3e8ff e9d5ff d8b4fe c084fc a855f7 9333ea 7e22ce 6b21a8 581c87',
    fuchsia: 'fdf4ff fae8ff f5d0fe f0abfc e879f9 d946ef c026d3 a21caf 86198f 701a75',
    pink: 'fdf2f8 fce7f3 fbcfe8 f9a8d4 f472b6 ec4899 db2777 be185d 9d174d 831843',
    rose: 'fff1f2 ffe4e6 fecdd3 fda4af fb7185 f43f5e e11d48 be123c 9f1239 881337',
  };

  const BASE_COLORS = (function () {
    const out = {};
    Object.keys(TW_FAMILIES).forEach(function (family) {
      TW_FAMILIES[family].split(' ').forEach(function (hex, i) {
        out[family + '-' + TW_SHADES[i]] = ('#' + hex).toUpperCase();
      });
    });
    return out;
  })();

  Object.assign(BASE_COLORS, {
    white: '#FFFFFF', black: '#000000', transparent: 'transparent',
  });

  // Resolve a Tailwind colour token ("surface", "primary/40", "[#F8FAFC]",
  // "var(--brand)") against the config. Used by the engine and by the
  // page-background probe below.
  function lookupColor(token, cfg) {
    if (!token) return null;
    const palette = Object.assign({}, BASE_COLORS, cfg.colors);
    let name = token, alpha = null;
    const slash = token.lastIndexOf('/');
    if (slash > -1 && /^\d+$/.test(token.slice(slash + 1))) {
      name = token.slice(0, slash);
      alpha = parseInt(token.slice(slash + 1), 10) / 100;
    }
    if (name.indexOf('[') === 0) name = name.slice(1, -1);
    const v = name.match(/^var\(--([A-Za-z0-9_-]+)\)$/);
    if (v) name = cfg.vars[v[1]] || '';
    let hex = /^(#|rgb|hsl)/.test(name) ? name : palette[name];
    if (!hex && cfg.vars[name]) hex = cfg.vars[name];
    if (!hex) return null;
    if (alpha !== null && hex.indexOf('#') === 0) return hexToRgba(hex, alpha);
    return hex;
  }

  // The page background lives on <body> (or <main>); without it the sections
  // import onto whatever the theme paints and the design looks washed out.
  function pageBackground(doc, cfg) {
    const bodyRule = cfg.css.tags.body || {};
    const nodes = [doc.body, doc.body.querySelector('main')];
    for (let i = 0; i < nodes.length; i += 1) {
      if (!nodes[i]) continue;
      const cls = (nodes[i].getAttribute('class') || '').split(/\s+/).filter(Boolean);
      for (let j = 0; j < cls.length; j += 1) {
        const p = splitBp(cls[j]);
        if (p.bp === '!') continue;
        const body = p.body;
        if (body.indexOf('bg-') !== 0) continue;
        if (/^bg-(cover|contain|center|top|bottom|left|right|no-repeat|repeat|fixed|local|scroll|clip|origin|blend|gradient|none)/.test(body)) continue;
        const c = lookupColor(body.slice(3), cfg);
        if (c) return c;
      }
      const inline = (nodes[i].getAttribute('style') || '').match(/background(?:-color)?:\s*(#[0-9A-Fa-f]{3,8}|rgba?\([^)]*\))/);
      if (inline) return inline[1];
    }
    return firstColor(bodyRule['background-color'] || bodyRule.background, cfg);
  }

  // A declaration's colour, whether it is written out or held in a variable.
  function firstColor(raw, cfg) {
    if (!raw) return null;
    const direct = String(raw).match(/(rgba?\([^)]*\)|#[0-9A-Fa-f]{3,8})/);
    if (direct) return direct[1];
    const v = String(raw).match(/var\(--([A-Za-z0-9_-]+)\)/);
    if (v) return lookupColor('var(--' + v[1] + ')', cfg);
    return lookupColor(String(raw).trim().split(/\s+/)[0], cfg);
  }

  // The colour body text inherits when nothing closer says otherwise.
  function pageInk(doc, cfg) {
    const bodyRule = cfg.css.tags.body || {};
    const cls = (doc.body.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    for (let i = 0; i < cls.length; i += 1) {
      const p = splitBp(cls[i]);
      if (p.bp === '!' || p.body.indexOf('text-') !== 0) continue;
      const c = lookupColor(p.body.slice(5), cfg);
      if (c) return c;
    }
    return firstColor(bodyRule.color, cfg);
  }

  function hexToRgba(hex, alpha) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  /* ------------------------------------------------------------ class help -- */

  const BPS = ['sm', 'md', 'lg', 'xl', '2xl'];

  function classList(el) {
    if (!el || !el.getAttribute) return [];
    return (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
  }

  // Split "lg:w-1/2" into { bp: 'lg', body: 'w-1/2' }.
  // A state variant — `hover:`, `focus:`, `selection:`, `group-hover:`,
  // `dark:` — is not a breakpoint and must never be read as a plain class:
  // `selection:bg-sage/20` on <body> is not the page background, and
  // `hover:bg-deep-slate/5` is not the button's colour.
  function splitBp(cls) {
    const bracket = cls.indexOf('[');
    const scan = bracket === -1 ? cls : cls.slice(0, bracket);
    const cut = scan.lastIndexOf(':');
    if (cut === -1) return { bp: '', body: cls };
    const mods = cls.slice(0, cut).split(':');
    const body = cls.slice(cut + 1);
    let bp = '';
    for (let i = 0; i < mods.length; i += 1) {
      if (BPS.indexOf(mods[i]) === -1) return { bp: '!', body: body };
      bp = mods[i];
    }
    return { bp: bp, body: body };
  }

  // Every class body at a breakpoint, in source order.
  function bodiesAt(el, bp) {
    const out = [];
    classList(el).forEach(function (c) {
      const p = splitBp(c);
      if (p.bp === bp) out.push(p.body);
    });
    return out;
  }

  function hasClass(el, name) {
    return classList(el).some(function (c) {
      const p = splitBp(c);
      return p.bp !== '!' && p.body === name;
    });
  }
  function hasClassAt(el, name, bp) {
    return classList(el).some(function (c) {
      const p = splitBp(c);
      return p.body === name && p.bp === bp;
    });
  }


  /* ----------------------------------------------------------- the engine -- */

  function makeEngine(opts) {
    const cfg = opts.cfg;
    const notes = [];

    function note(t) { if (notes.indexOf(t) === -1) notes.push(t); }

    /* ---- values ---- */

    // Tailwind size value -> px. Handles "14", "[96px]", "1/2", "full",
    // and the custom names from the config's `spacing` scale.
    function sizeValue(raw) {
      if (!raw) return null;
      if (raw === 'full') return 100;
      if (raw === 'px') return 1;
      if (raw.indexOf('[') === 0) return cssLen(raw.slice(1, -1));
      const frac = raw.match(/^(\d+)\/(\d+)$/);
      if (frac) return Math.round((parseInt(frac[1], 10) / parseInt(frac[2], 10)) * 10000) / 100;
      if (Object.prototype.hasOwnProperty.call(cfg.spacing, raw)) return cfg.spacing[raw];
      const n = parseFloat(raw);
      if (!isNaN(n) && /^[\d.]+$/.test(raw)) return n * 4; // Tailwind's 4px step
      return null;
    }

    function resolveColor(token) {
      return lookupColor(token, cfg);
    }

    /* ---- the page's own stylesheet ---- */

    const cssCache = new Map();

    // Every declaration that applies to this element at one breakpoint: its
    // tag rule, then each of its class rules, then its inline style. A
    // stylesheet class can carry a breakpoint too — `md:section-py`.
    function cssAt(el, bp) {
      if (!el || !el.tagName) return {};
      const key = bp || '';
      let perEl = cssCache.get(el);
      if (perEl && perEl[key]) return perEl[key];
      if (!perEl) { perEl = {}; cssCache.set(el, perEl); }

      const out = {};
      if (key === '') {
        const tagRule = cfg.css.tags[el.tagName.toLowerCase()];
        if (tagRule) Object.assign(out, tagRule);
      }
      classList(el).forEach(function (c) {
        const p = splitBp(c);
        if (p.bp !== key) return;
        const r = cfg.css.classes[p.body];
        if (r) Object.assign(out, r);
      });
      if (key === '') {
        const inline = el.getAttribute('style');
        if (inline) Object.assign(out, parseDecls(inline));
      }
      perEl[key] = out;
      return out;
    }

    function cssOf(el) { return cssAt(el, ''); }

    function cssColor(v) {
      if (!v) return null;
      const first = String(v).trim().split(/\s+/)[0];
      if (/^(#|rgb|hsl)/.test(first)) return first.replace(/[,;]$/, '');
      if (/^(rgba?|hsla?)\(/.test(String(v).trim())) {
        return (String(v).match(/^(?:rgba?|hsla?)\([^)]*\)/) || [])[0];
      }
      return resolveColor(first);
    }

    // Scan *every* matching class and keep the first that resolves, so that
    // `bg-cover bg-center bg-surface` still finds the colour.
    function colorFrom(el, prefix, bp) {
      let hit = null;
      bodiesAt(el, bp === undefined ? '' : bp).forEach(function (body) {
        if (hit) return;
        if (body.indexOf(prefix + '-') !== 0) return;
        const c = resolveColor(body.slice(prefix.length + 1));
        if (c) hit = c;
      });
      return hit;
    }

    // A utility class wins over the stylesheet; the stylesheet wins over
    // nothing at all.
    // `text-center` nearly always sits on the wrapper, not on the heading
    // inside it, so alignment has to be inherited or every centred block
    // imports left-aligned.
    const ALIGN = { 'text-center': 'center', 'text-right': 'right', 'text-justify': 'justify', 'text-left': 'left' };

    function alignOf(el, stop) {
      let n = el, guard = 0;
      while (n && guard < 8) {
        const bodies = bodiesAt(n, '');
        for (let i = 0; i < bodies.length; i += 1) {
          if (ALIGN[bodies[i]]) return ALIGN[bodies[i]];
        }
        const ta = cssOf(n)['text-align'];
        if (ta && ALIGN['text-' + ta.trim()]) return ALIGN['text-' + ta.trim()];
        // Which axis `items-center` and `justify-center` act on depends on
        // which way the container runs *on desktop*, and that is not the same
        // as which way it runs at the base breakpoint.
        //
        //   flex flex-col lg:flex-row items-center  -> a row; items-center is
        //       vertical and says nothing about text. Reading it as centring
        //       is what centred the whole Managing Director message.
        //   flex flex-col sm:flex-row justify-center -> a row; justify-center
        //       is the horizontal one, and does centre its children.
        if (isFlexBox(n) || isGridBox(n)) {
          const runsAcross = isRowAtDesktop(n);
          if (!runsAcross && bodies.indexOf('items-center') > -1) return 'center';
          if (runsAcross && bodies.indexOf('justify-center') > -1) return 'center';
        }
        if (n === stop) break;
        n = n.parentElement;
        guard += 1;
      }
      return 'left';
    }

    function textColorOf(el) {
      return colorFrom(el, 'text') || cssColor(cssOf(el).color);
    }

    function inheritedTextColor(el, stop) {
      let n = el, guard = 0;
      while (n && guard < 10) {
        const c = textColorOf(n);
        if (c) return c;
        if (n === stop) break;
        n = n.parentElement;
        guard += 1;
      }
      return opts.pageInk || null;
    }

    function bgOf(el) {
      const tw = colorFrom(el, 'bg');
      if (tw) return tw;
      const css = cssOf(el);
      return cssColor(css['background-color']) || cssColor(css.background);
    }

    function shadowOf(el) {
      let hit = null;
      bodiesAt(el, '').forEach(function (b) {
        if (Object.prototype.hasOwnProperty.call(SHADOWS, b)) hit = SHADOWS[b];
        if (b === 'shadow-none') hit = null;
      });
      return parseShadow(hit || cssOf(el)['box-shadow']);
    }

    function bgImageOf(el) {
      const s = (el.getAttribute && el.getAttribute('style')) || '';
      const m = s.match(/background-image:\s*url\(\s*['"]?([^'")]+)/);
      if (m) return m[1];
      const cls = bodiesAt(el, '').find(function (b) { return /^bg-\[url\(/.test(b); });
      if (cls) {
        const u = cls.match(/url\(['"]?([^'")]+)/);
        if (u) return u[1];
      }
      return null;
    }

    // Split on the commas that are not inside brackets.
    function topLevelParts(s) {
      const out = [];
      let depth = 0, cur = '';
      for (let i = 0; i < s.length; i += 1) {
        const c = s[i];
        if (c === '(') depth += 1;
        if (c === ')') depth -= 1;
        if (c === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
        cur += c;
      }
      if (cur.trim()) out.push(cur);
      return out.map(function (x) { return x.trim(); });
    }

    const TO_ANGLE = {
      top: 0, 'top right': 45, right: 90, 'bottom right': 135,
      bottom: 180, 'bottom left': 225, left: 270, 'top left': 315,
    };

    function cssGradient(el) {
      const css = cssOf(el);
      const raw = css['background-image'] || css.background;
      if (!raw || !/linear-gradient\(/.test(raw)) return null;
      const inner = raw.slice(raw.indexOf('linear-gradient(') + 16);
      const body = sliceBalanced('(' + inner, 0, '(', ')');
      const parts = topLevelParts((body || inner).replace(/^\(|\)$/g, ''));
      if (!parts.length) return null;
      let angle = 180;
      const first = parts[0];
      const deg = first.match(/^(-?[\d.]+)deg$/);
      if (deg) { angle = ((parseFloat(deg[1]) % 360) + 360) % 360; parts.shift(); }
      else if (/^to\s+/.test(first)) {
        const dir = first.replace(/^to\s+/, '').trim().split(/\s+/).sort().join(' ');
        const key = Object.keys(TO_ANGLE).find(function (k) {
          return k.split(' ').sort().join(' ') === dir;
        });
        if (key) angle = TO_ANGLE[key];
        parts.shift();
      }
      const from = firstColor(parts[0], cfg);
      const to = firstColor(parts[parts.length - 1], cfg);
      if (!from && !to) return null;
      return { from: from || to, to: to || from, angle: angle };
    }

    function gradientOf(el) {
      const bodies = bodiesAt(el, '');
      if (!bodies.some(function (b) { return /^bg-gradient-to-/.test(b); })) return cssGradient(el);
      let from = null, to = null;
      bodies.forEach(function (b) {
        if (b.indexOf('from-') === 0) from = from || resolveColor(b.slice(5));
        if (b.indexOf('to-') === 0) to = to || resolveColor(b.slice(3));
      });
      if (!from && !to) return null;
      const dir = bodies.find(function (b) { return /^bg-gradient-to-/.test(b); }).replace('bg-gradient-to-', '');
      const angle = { t: 0, tr: 45, r: 90, br: 135, b: 180, bl: 225, l: 270, tl: 315 }[dir];
      return { from: from || '#FFFFFF', to: to || from, angle: angle === undefined ? 180 : angle };
    }

    const RADIUS = {
      none: 0, sm: 2, '': 4, md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24, full: 999,
    };

    const SIDE = { t: 'top', r: 'right', b: 'bottom', l: 'left' };

    // `border-l` on each key figure is the hairline between them in the
    // design. Elementor can draw it from the column, so it is worth keeping.
    function edgeBorders(el) {
      const w = { top: 0, right: 0, bottom: 0, left: 0 };
      let any = false;
      ['', 'sm', 'md', 'lg'].forEach(function (bp) {
        bodiesAt(el, bp).forEach(function (b) {
          const m = b.match(/^border(?:-([trblxy]))?(?:-(\d+))?$/);
          if (!m) return;
          const px = m[2] ? parseInt(m[2], 10) : 1;
          if (m[1] === 'x') { w.left = px; w.right = px; }
          else if (m[1] === 'y') { w.top = px; w.bottom = px; }
          else if (m[1]) w[SIDE[m[1]]] = px;
          else { w.top = px; w.right = px; w.bottom = px; w.left = px; }
          any = true;
        });
      });
      if (any) return w;
      // `border: 1px solid #E4DED0` from the stylesheet.
      const css = cssOf(el);
      const shorthand = css.border || css['border-width'];
      if (shorthand) {
        const px = cssLen((String(shorthand).match(/^[\d.]+(?:px|rem|em)/) || [])[0]);
        if (px) return { top: px, right: px, bottom: px, left: px };
      }
      let found = false;
      const sides = { top: 0, right: 0, bottom: 0, left: 0 };
      ['top', 'right', 'bottom', 'left'].forEach(function (s) {
        const v = css['border-' + s] || css['border-' + s + '-width'];
        if (!v) return;
        const px = cssLen((String(v).match(/^[\d.]+(?:px|rem|em)/) || [])[0]);
        if (px) { sides[s] = px; found = true; }
      });
      return found ? sides : null;
    }

    function borderColorOf(el) {
      const tw = colorFrom(el, 'border');
      if (tw) return tw;
      const css = cssOf(el);
      const raw = css['border-color'] || css.border ||
        css['border-top'] || css['border-bottom'] || css['border-left'] || css['border-right'];
      if (!raw) return null;
      const m = String(raw).match(/(rgba?\([^)]*\)|#[0-9A-Fa-f]{3,8})/);
      return m ? m[1] : null;
    }

    function radiusOf(el) {
      let value = null;
      bodiesAt(el, '').forEach(function (body) {
        if (body === 'rounded') value = Object.prototype.hasOwnProperty.call(cfg.radius, '') ? cfg.radius[''] : RADIUS[''];
        const m = body.match(/^rounded-(?:[tblr][lr]?-)?(.+)$/);
        if (!m) return;
        const k = m[1];
        if (k.indexOf('[') === 0) value = cssLen(k.slice(1, -1));
        else if (Object.prototype.hasOwnProperty.call(cfg.radius, k)) value = cfg.radius[k];
        else if (Object.prototype.hasOwnProperty.call(RADIUS, k)) value = RADIUS[k];
      });
      if (value !== null) return value;
      const r = cssOf(el)['border-radius'];
      if (r) {
        const px = cssLen(String(r).trim().split(/\s+/)[0]);
        if (px !== null) return px;
      }
      return null;
    }

    /* ---- typography ---- */

    const TEXT_SIZES = {
      xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30,
      '4xl': 36, '5xl': 48, '6xl': 60, '7xl': 72, '8xl': 96, '9xl': 128,
    };

    // -> { size, lh, weight } or null
    function textStepAt(el, bp) {
      let hit = null;
      bodiesAt(el, bp).forEach(function (body) {
        if (body.indexOf('text-') !== 0) return;
        const k = body.slice(5);
        if (k.indexOf('[') === 0) {
          const px = cssLen(k.slice(1, -1));
          if (px !== null && px >= 6 && px <= 200) hit = { size: px, lh: null, weight: null };
          return;
        }
        if (Object.prototype.hasOwnProperty.call(cfg.fontSize, k)) { hit = cfg.fontSize[k]; return; }
        if (Object.prototype.hasOwnProperty.call(TEXT_SIZES, k)) { hit = { size: TEXT_SIZES[k], lh: null, weight: null }; }
      });
      if (hit || bp !== '') return hit;
      // `.eyebrow-label { font-size: 13px; font-weight: 600 }`
      const css = cssOf(el);
      const px = cssLen(css['font-size']);
      if (px === null) return null;
      const lhRaw = css['line-height'];
      const lhNum = lhRaw ? (/^[\d.]+$/.test(lhRaw.trim())
        ? parseFloat(lhRaw) : (cssLen(lhRaw) || 0) / px) : null;
      return {
        size: px,
        lh: lhNum && lhNum > 0.5 && lhNum < 4 ? Math.round(lhNum * 100) / 100 : null,
        weight: css['font-weight'] ? parseInt(css['font-weight'], 10) || null : null,
      };
    }

    // What a heading of this level should look like when nothing says.
    const TAG_SIZE = { H1: 44, H2: 36, H3: 24, H4: 20, H5: 18, H6: 16 };

    const LEADING = {
      none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2,
    };

    // `leading-[1.08]` on a 76px headline is the difference between a display
    // line and a loose paragraph, so it has to come across.
    function leadingAt(el, bp, fontPx) {
      let v = null;
      bodiesAt(el, bp).forEach(function (b) {
        const m = b.match(/^leading-(.+)$/);
        if (!m) return;
        const k = m[1];
        if (Object.prototype.hasOwnProperty.call(LEADING, k)) { v = LEADING[k]; return; }
        if (k.indexOf('[') === 0) {
          const raw = k.slice(1, -1);
          if (/^[\d.]+$/.test(raw)) { v = parseFloat(raw); return; }
          const px = cssLen(raw);
          if (px && fontPx) v = Math.round((px / fontPx) * 100) / 100;
          return;
        }
        const px = sizeValue(k);
        if (px && fontPx) v = Math.round((px / fontPx) * 100) / 100;
      });
      return v;
    }

    function leadingFor(el, device, fontPx) {
      const order = device === 'd' ? ['2xl', 'xl', 'lg', 'md', 'sm', ''] : [''];
      for (let i = 0; i < order.length; i += 1) {
        const v = leadingAt(el, order[i], fontPx);
        if (v) return v;
      }
      return null;
    }

    // Tailwind breakpoints -> Elementor devices.
    function stepFor(el, device) {
      const order = device === 'd' ? ['2xl', 'xl', 'lg', 'md', 'sm', '']
        : device === 't' ? ['md', 'sm', '']
          : [''];
      for (let i = 0; i < order.length; i += 1) {
        const s = textStepAt(el, order[i]);
        if (s) return s;
      }
      return null;
    }

    const WEIGHTS = {
      thin: 100, extralight: 200, light: 300, normal: 400, medium: 500,
      semibold: 600, bold: 700, extrabold: 800, black: 900,
    };

    function fontWeight(el) {
      let w = null;
      ['', 'sm', 'md', 'lg'].forEach(function (bp) {
        bodiesAt(el, bp).forEach(function (body) {
          const m = body.match(/^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/);
          if (m) w = WEIGHTS[m[1]];
        });
      });
      if (w === null && el.parentElement) {
        bodiesAt(el.parentElement, '').forEach(function (body) {
          const m = body.match(/^font-(semibold|bold|extrabold|black)$/);
          if (m) w = WEIGHTS[m[1]];
        });
      }
      if (w === null) {
        const css = cssOf(el)['font-weight'];
        if (css) w = WEIGHTS[css.trim()] || parseInt(css, 10) || null;
      }
      return w;
    }

    const BRAND = { head: 'Lora', title: 'Open Sans', body: 'Carlito' };
    const GENERIC = { serif: 'Georgia', sans: 'Open Sans', mono: 'Courier New', display: 'Lora' };

    // The family the markup actually asks for. A name from the config wins,
    // then the stylesheet (`h1,h2,h3,h4 { font-family: 'Playfair Display' }`),
    // and only then the vague `font-serif` / `font-sans`.
    function detectedFont(el) {
      let n = el, guard = 0;
      while (n && guard < 6) {
        let named = null, generic = null;
        bodiesAt(n, '').forEach(function (body) {
          if (body.indexOf('font-') !== 0) return;
          const k = body.slice(5);
          if (Object.prototype.hasOwnProperty.call(cfg.fontFamily, k)) named = cfg.fontFamily[k];
          else if (Object.prototype.hasOwnProperty.call(GENERIC, k)) generic = GENERIC[k];
        });
        if (named) return named;
        const css = cssOf(n)['font-family'];
        if (css) {
          const first = css.split(',')[0].trim().replace(/^['"]|['"]$/g, '');
          if (first) return first;
        }
        if (generic) return generic;
        n = n.parentElement;
        guard += 1;
      }
      return null;
    }

    function fontFor(role, el) {
      if (opts.brandFonts) return BRAND[role];
      return detectedFont(el) || null;
    }

    function extrasOf(el, fontPx) {
      const bodies = bodiesAt(el, '');
      const css = cssOf(el);
      const e = {};
      if (css['text-transform']) e.transform = css['text-transform'].trim();
      if (css['font-style'] === 'italic') e.style = 'italic';
      if (bodies.indexOf('uppercase') > -1) e.transform = 'uppercase';
      if (bodies.indexOf('capitalize') > -1) e.transform = 'capitalize';
      if (bodies.indexOf('lowercase') > -1) e.transform = 'lowercase';
      if (bodies.indexOf('normal-case') > -1) delete e.transform;
      if (bodies.indexOf('italic') > -1) e.style = 'italic';

      // Letter spacing is often an em value; Elementor wants px.
      const toPx = function (raw) {
        const em = String(raw).match(/^(-?[\d.]+)em$/);
        if (em) return Math.round(parseFloat(em[1]) * (fontPx || 16) * 100) / 100;
        return cssLen(raw);
      };
      if (css['letter-spacing']) {
        const v = toPx(css['letter-spacing']);
        if (v) e.spacing = v;
      }
      const tr = bodies.find(function (b) { return /^tracking-/.test(b); });
      if (tr) {
        const k = tr.slice(9);
        const map = { tighter: -0.8, tight: -0.4, normal: 0, wide: 0.4, wider: 0.8, widest: 1.6 };
        if (Object.prototype.hasOwnProperty.call(map, k)) { if (map[k]) e.spacing = map[k]; }
        else if (k.indexOf('[') === 0) e.spacing = toPx(k.slice(1, -1));
      }
      return e;
    }

    /* ---- padding / margin ---- */

    function paddingAt(el, bp) {
      let t = null, r = null, b = null, l = null;
      bodiesAt(el, bp).forEach(function (body) {
        let m;
        if ((m = body.match(/^p-(.+)$/))) { t = r = b = l = sizeValue(m[1]); }
        if ((m = body.match(/^py-(.+)$/))) { t = b = sizeValue(m[1]); }
        if ((m = body.match(/^px-(.+)$/))) { r = l = sizeValue(m[1]); }
        if ((m = body.match(/^pt-(.+)$/))) { t = sizeValue(m[1]); }
        if ((m = body.match(/^pb-(.+)$/))) { b = sizeValue(m[1]); }
        if ((m = body.match(/^pl-(.+)$/))) { l = sizeValue(m[1]); }
        if ((m = body.match(/^pr-(.+)$/))) { r = sizeValue(m[1]); }
      });
      if (t === null && r === null && b === null && l === null) {
        // `.section-py { padding-top: 120px }` and friends, at any breakpoint.
        const css = cssAt(el, bp);
        // `padding: 9px 5%` — a percentage is of the page, not 5 pixels.
        const padLen = function (raw) {
          const pct = String(raw).trim().match(/^([\d.]+)%$/);
          if (pct) return Math.round((opts.contentWidth || 1440) * parseFloat(pct[1]) / 100);
          return cssLen(raw);
        };
        const short = css.padding ? String(css.padding).trim().split(/\s+/).map(padLen) : null;
        if (short && short.length) {
          t = short[0]; r = short.length > 1 ? short[1] : short[0];
          b = short.length > 2 ? short[2] : short[0];
          l = short.length > 3 ? short[3] : r;
        }
        const each = { top: 'padding-top', right: 'padding-right', bottom: 'padding-bottom', left: 'padding-left' };
        if (css[each.top] !== undefined) t = padLen(css[each.top]);
        if (css[each.right] !== undefined) r = padLen(css[each.right]);
        if (css[each.bottom] !== undefined) b = padLen(css[each.bottom]);
        if (css[each.left] !== undefined) l = padLen(css[each.left]);
        if (t === null && r === null && b === null && l === null) return null;
      }
      return box(t || 0, r || 0, b || 0, l || 0, false);
    }

    function paddingFor(el, device) {
      const order = device === 'd' ? ['2xl', 'xl', 'lg', 'md', 'sm', '']
        : device === 't' ? ['md', 'sm', ''] : [''];
      for (let i = 0; i < order.length; i += 1) {
        const p = paddingAt(el, order[i]);
        if (p) return p;
      }
      return null;
    }

    function marginSide(el, prefix, cssKey) {
      let v = null;
      ['', 'sm', 'md', 'lg'].forEach(function (bp) {
        bodiesAt(el, bp).forEach(function (body) {
          const m = body.match(new RegExp('^' + prefix + '-(.+)$'));
          if (m) v = sizeValue(m[1]);
          const both = body.match(/^my-(.+)$/);
          if (both) v = sizeValue(both[1]);
        });
      });
      if (v === null) v = cssLen(cssOf(el)[cssKey]);
      return v || 0;
    }

    function marginBottom(el) { return marginSide(el, 'mb', 'margin-bottom'); }
    function marginTop(el) { return marginSide(el, 'mt', 'margin-top'); }

    function gapOf(el) {
      let g = null;
      ['', 'sm', 'md', 'lg'].forEach(function (bp) {
        bodiesAt(el, bp).forEach(function (body) {
          const m = body.match(/^gap(?:-x)?-(.+)$/);
          if (m) { const v = sizeValue(m[1]); if (v !== null) g = v; }
        });
      });
      if (g === null) {
        const css = cssOf(el);
        const raw = css['column-gap'] || css.gap;
        if (raw) g = cssLen(String(raw).trim().split(/\s+/).pop());
      }
      return g === null ? 24 : g;
    }

    // `space-y-6` and `.stack > * + * { margin-top }` both mean the same
    // thing: put air between the children.
    function spaceYOf(el) {
      let v = null;
      ['', 'sm', 'md', 'lg'].forEach(function (bp) {
        bodiesAt(el, bp).forEach(function (body) {
          const m = body.match(/^space-y-(.+)$/);
          if (m) { const n = sizeValue(m[1]); if (n !== null) v = n; }
        });
      });
      return v;
    }

    /* ---- visibility / skipping ---- */

    // Form parts are skipped because Free has no Form widget. With Pro the
    // <form> itself becomes one, so it is walked; its fields are still
    // skipped individually, since the widget consumes them.
    const SKIP_TAGS = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'SVG', 'PATH',
      'INPUT', 'TEXTAREA', 'SELECT', 'LABEL'].concat(opts.pro ? [] : ['FORM']);

    function isIconEl(el) {
      const cls = (el.getAttribute && el.getAttribute('class') || '');
      return /material-symbols|material-icons|\bfa-|\bicon-font\b/.test(cls);
    }

    // `hidden` with no desktop override, or `lg:hidden`, means it is not part
    // of the desktop design — usually a mobile drawer duplicate.
    function hiddenOnDesktop(el) {
      const cls = classList(el);
      if (cls.some(function (c) { return /^(md|lg|xl|2xl):hidden$/.test(c); })) return true;
      if (cls.indexOf('hidden') === -1) return false;
      return !cls.some(function (c) {
        return /^(sm|md|lg|xl|2xl):(block|flex|grid|inline|inline-flex|inline-block|table|contents)$/.test(c);
      });
    }

    function isDecoration(el) {
      const cls = classList(el);
      if (cls.indexOf('fixed') > -1 || cls.indexOf('sticky') > -1) return true;
      if (cls.indexOf('absolute') > -1) {
        if (el.querySelector('h1,h2,h3,h4,p,img')) return false;
        return (el.textContent || '').trim().length < 40;
      }
      return false;
    }

    function skippable(el) {
      if (SKIP_TAGS.indexOf(el.tagName) > -1) return true;
      if (isIconEl(el)) return true;
      if (hiddenOnDesktop(el)) return true;
      if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return true;
      return false;
    }

    /* ---- inline html cleanup ---- */

    const KEEP = { STRONG: 'strong', B: 'strong', EM: 'em', I: 'em', U: 'u', SUP: 'sup', SUB: 'sub', BR: 'br', A: 'a' };

    const INLINE_TAGS = {
      SPAN: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, SMALL: 1, SUP: 1, SUB: 1,
      BR: 1, A: 1, CODE: 1, TIME: 1, MARK: 1, ABBR: 1,
    };

    function formatOrdinals(s) {
      if (!s || !/\d/.test(s)) return s;
      return s.replace(/\b(\d+)(st|nd|rd|th)\b/gi, function (_, num, sfx) {
        return num + '<sup>' + sfx.toLowerCase() + '</sup>';
      });
    }

    function escText(s) {
      const escaped = s.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
      return formatOrdinals(escaped);
    }

    // A WordPress theme styles `a` itself, and that beats the colour the text
    // widget sets on its paragraph — which is how a royal-blue "Read More"
    // arrives in the theme's crimson with an underline it never had. The link
    // carries its own look inline instead. `color`, `font-weight` and
    // `text-decoration` all survive `wp_kses_post`, so this needs no
    // `unfiltered_html` and no stylesheet.
    function linkStyle(a) {
      const bits = [];
      const colour = colorFrom(a, 'text') || cssColor(cssOf(a).color);
      if (colour) bits.push('color:' + colour);

      let weight = null;
      bodiesAt(a, '').forEach(function (b) {
        const m = b.match(/^font-(semibold|bold|extrabold|black)$/);
        if (m) weight = WEIGHTS[m[1]];
      });
      if (!weight) {
        const css = cssOf(a)['font-weight'];
        if (css) weight = WEIGHTS[String(css).trim()] || parseInt(css, 10) || null;
      }
      if (weight && weight >= 600) bits.push('font-weight:' + weight);

      // Tailwind's reset leaves links unstyled; a theme almost always
      // underlines them, so say plainly that this one is not underlined.
      const underlined = bodiesAt(a, '').indexOf('underline') > -1 ||
        /underline/.test(cssOf(a)['text-decoration'] || '');
      bits.push('text-decoration:' + (underlined ? 'underline' : 'none'));

      return bits.length ? ' style="' + bits.join(';') + '"' : '';
    }

    function inlineHtml(node) {
      let out = '';
      Array.prototype.forEach.call(node.childNodes, function (ch) {
        if (ch.nodeType === 3) { out += escText(ch.nodeValue); return; }
        if (ch.nodeType !== 1) return;
        if (SKIP_TAGS.indexOf(ch.tagName) > -1 || isIconEl(ch)) return;
        const keep = KEEP[ch.tagName];
        if (keep === 'br') { out += '<br>'; return; }
        if (keep === 'a') {
          const href = ch.getAttribute('href') || '';
          if (!href || href === '#') { out += inlineHtml(ch); return; }
          const ext = ch.getAttribute('target') === '_blank' ? ' target="_blank" rel="noopener"' : '';
          out += '<a href="' + href.replace(/"/g, '&quot;') + '"' + ext + linkStyle(ch) + '>' +
            inlineHtml(ch) + '</a>';
          return;
        }
        if (keep) { out += '<' + keep + '>' + inlineHtml(ch) + '</' + keep + '>'; return; }
        // A styled <span>/<div> around part of a line: keep an italic hint,
        // drop the rest of the markup.
        if (hasClass(ch, 'italic')) { out += '<em>' + inlineHtml(ch) + '</em>'; return; }
        out += inlineHtml(ch);
      });
      return out.replace(/\s+/g, ' ').trim();
    }

    /* ---- widget builders ---- */

    function headingWidget(el, role, host) {
      const tag = el.tagName.toLowerCase();
      const d = stepFor(el, 'd');
      const t = stepFor(el, 't');
      const m = stepFor(el, 'm');
      const sizeD = (d && d.size) || TAG_SIZE[el.tagName] || 28;
      const sizeT = t && t.size && t.size !== sizeD ? t.size : Math.round(sizeD * 0.86);
      const sizeM = m && m.size && m.size !== sizeD ? m.size
        : Math.round(sizeD * (sizeD > 36 ? 0.7 : 0.88));
      const lhD = leadingFor(el, 'd', sizeD) || (d && d.lh) || (sizeD > 40 ? 1.15 : 1.3);
      const align = alignOf(el, host);

      const s = Object.assign(
        {
          title: inlineHtml(el),
          header_size: /^h[1-6]$/.test(tag) ? tag : 'h3',
          align: align,
          align_mobile: align,
          _margin: box(marginTop(el), 0, marginBottom(el), 0),
        },
        typo('typography_', fontFor(role, el), { d: sizeD, t: sizeT, m: Math.max(20, sizeM) },
          fontWeight(el) || (d && d.weight) || 700,
          { d: lhD, m: lhD < 1.25 ? 1.2 : 1.3 }, extrasOf(el, sizeD))
      );
      const c = inheritedTextColor(el, host);
      if (c) s.title_color = c;
      return widget('heading', unbind(s, ['title_color']));
    }

    function textWidget(el, host, roleHint, override) {
      const isQuote = el.tagName === 'BLOCKQUOTE';
      const d = stepFor(el, 'd');
      const t = stepFor(el, 't');
      const m = stepFor(el, 'm');
      const sizeD = (d && d.size) || 16;
      const sizeT = t && t.size && t.size !== sizeD ? t.size
        : (sizeD > 24 ? Math.round(sizeD * 0.9) : null);
      const sizeM = m && m.size && m.size !== sizeD ? m.size : Math.max(14, Math.round(sizeD * 0.92));
      const lhD = leadingFor(el, 'd', sizeD) || (d && d.lh) || (sizeD > 22 ? 1.45 : 1.7);
      let inner = override === undefined ? inlineHtml(el) : override;
      if (!inner) return null;
      // A bare <a> (a phone number, an e-mail) keeps its link.
      if (el.tagName === 'A') {
        const href = el.getAttribute('href') || '';
        if (href && href !== '#') {
          const ext = el.getAttribute('target') === '_blank' ? ' target="_blank" rel="noopener"' : '';
          inner = '<a href="' + href.replace(/"/g, '&quot;') + '"' + ext + linkStyle(el) + '>' +
            inner + '</a>';
        }
      }

      const align = alignOf(el, host);
      const s = Object.assign(
        {
          editor: '<p>' + inner + '</p>',
          align: align,
          align_mobile: align,
          _margin: box(marginTop(el), 0, marginBottom(el), 0),
        },
        typo('typography_', fontFor(roleHint || (isQuote ? 'head' : 'body'), el),
          { d: sizeD, t: sizeT, m: sizeM },
          fontWeight(el) || (d && d.weight) || 400,
          { d: lhD, m: Math.min(lhD, 1.65) }, extrasOf(el, sizeD))
      );
      if (isQuote) s.typography_font_style = 'italic';
      const c = inheritedTextColor(el, host);
      if (c) s.text_color = c;
      return widget('text-editor', unbind(s, ['text_color']));
    }

    function listWidget(el, host) {
      const items = Array.prototype.map.call(el.children, function (li) {
        if (li.tagName !== 'LI') return '';
        const t = inlineHtml(li);
        return t ? '<li>' + t + '</li>' : '';
      }).join('');
      if (!items) return null;
      const tag = el.tagName.toLowerCase();
      const d = stepFor(el, 'd');
      const sizeD = (d && d.size) || 16;
      const s = Object.assign(
        {
          editor: '<' + tag + '>' + items + '</' + tag + '>',
          align: 'left',
          _margin: box(0, 0, marginBottom(el) || 16, 0),
        },
        typo('typography_', fontFor('body', el), { d: sizeD, m: Math.max(14, sizeD - 2) }, 400, { d: 1.7 })
      );
      const c = inheritedTextColor(el, host);
      if (c) s.text_color = c;
      return widget('text-editor', unbind(s, ['text_color']));
    }

    // The width the current column gives its contents, used to turn an
    // aspect ratio into the pixel height Elementor needs.
    let availPx = 1200;

    function fixedHeight(el) {
      const nodes = [];
      let n = el;
      for (let i = 0; i < 3 && n; i += 1) { nodes.push(n); n = n.parentElement; }
      for (let i = 0; i < nodes.length; i += 1) {
        const bodies = bodiesAt(nodes[i], '');
        for (let j = 0; j < bodies.length; j += 1) {
          const b = bodies[j];
          let m = b.match(/^aspect-\[(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\]$/);
          if (m) return Math.round(availPx * (parseFloat(m[2]) / parseFloat(m[1])));
          if (b === 'aspect-video') return Math.round(availPx * 9 / 16);
          if (b === 'aspect-square') return Math.round(availPx);
          m = b.match(/^h-(\[.+\]|\d+)$/);
          if (m) {
            const px = sizeValue(m[1]);
            if (px !== null && px > 40 && px <= 1200) return Math.round(px);
          }
        }
      }
      return null;
    }

    function imageWidget(el, url) {
      const s = {
        image_size: 'full',
        align: 'center',
        align_mobile: 'center',
        _margin: box(0, 0, 0, 0, true),
      };
      const h = el ? fixedHeight(el) : null;
      if (h) {
        s.width = sz(100, '%');
        s.height = sz(h);
        s.height_tablet = sz(Math.round(h * 0.85));
        s.height_mobile = sz(Math.max(180, Math.round(h * 0.7)));
        s['object-fit'] = 'cover';
        s['object-position'] = 'center center';
      }
      const src = url || (el && el.getAttribute('src'));
      if (opts.keepImageUrls && src && /^https?:/.test(src)) {
        s.image = { url: src, id: '', alt: (el && el.getAttribute('alt')) || '', source: 'library' };
      } else {
        note('Image widgets come in empty — pick each photo from the Media Library.');
      }
      const r = el ? (radiusOf(el) !== null ? radiusOf(el) : radiusOf(el.parentElement)) : null;
      if (r !== null) s.image_border_radius = box(r, r, r, r, true);
      return widget('image', s);
    }

    function isButtonish(el) {
      if (el.tagName !== 'A' && el.tagName !== 'BUTTON') return false;
      const bodies = bodiesAt(el, '');
      const css = cssOf(el);
      // `.btn { background: …; border-radius: 99px; padding: 12px 19px }`
      const cssLooks = !!(css.background || css['background-color']) &&
        !!(css['border-radius'] || css.padding);
      const looks = cssLooks ||
        bodies.some(function (b) { return /^(bg-|btn-)/.test(b); }) ||
        bodies.some(function (b) { return /^rounded/.test(b); }) ||
        bodies.some(function (b) { return /^border$/.test(b); });
      const txt = (el.textContent || '').trim();
      return looks && txt.length > 0 && txt.length < 48;
    }

    function buttonWidget(el, host) {
      const cls = classList(el).join(' ');
      const grad = gradientOf(el);
      let bg = colorFrom(el, 'bg') || bgOf(el) || (grad ? grad.from : null);
      let ink = colorFrom(el, 'text') || cssColor(cssOf(el).color);
      // The older Stitch exports use .btn-royal / .btn-beige helper classes
      // with no stylesheet this tool could read, so CONCORD's own colours
      // stood in for them. Now that the `<style>` block *is* read, those
      // stand-ins must only apply when the page itself says nothing —
      // otherwise a page whose `.btn-royal` is #0B5FA8 imports CONCORD's
      // #0B57A8 instead, which is a different blue on every button.
      if (!bg && /btn-royal/.test(cls)) {
        bg = opts.buttonPrimary || '#0B57A8';
        ink = ink || '#FFFFFF';
      }
      if (!bg && /btn-beige/.test(cls)) {
        bg = opts.buttonSecondary || '#C9AE86';
        ink = ink || '#08285A';
      }

      const outline = !bg && bodiesAt(el, '').some(function (b) { return /^border/.test(b); });
      const href = el.getAttribute('href') || '';
      const r = radiusOf(el);
      const rr = r === null ? 4 : r;
      const pad = paddingFor(el, 'd');

      // A button follows the same alignment as everything else around it —
      // a centred pair of buttons was coming in left no matter what the
      // markup said, because this used to be hardcoded.
      const align = alignOf(el, host);
      const s = Object.assign(
        {
          text: formatOrdinals((el.textContent || '').trim().replace(/\s+/g, ' ')),
          align: align,
          align_mobile: align === 'left' ? 'center' : align,
          border_radius: box(rr, rr, rr, rr, true),
          text_padding: pad || box(14, 30, 14, 30),
          _margin: box(0, 10, 10, 0),
        },
        typo('typography_', fontFor('title', el), { d: 16, m: 15 }, 600, { d: 1.2 })
      );
      if (outline) {
        s.background_color = 'rgba(0,0,0,0)';
        s.button_text_color = ink || colorFrom(el, 'border') || '#1F2937';
        s.border_border = 'solid';
        s.border_width = box(1, 1, 1, 1, true);
        s.border_color = colorFrom(el, 'border') || s.button_text_color;
      } else {
        s.background_color = bg || '#0B57A8';
        s.button_text_color = ink || '#FFFFFF';
      }
      if (href && href !== '#') {
        s.link = {
          url: href,
          is_external: el.getAttribute('target') === '_blank' ? 'true' : '',
          nofollow: '', custom_attributes: '',
        };
      }
      return widget('button', unbind(s, ['background_color', 'button_text_color', 'border_color']));
    }

    function mapWidget(el) {
      const src = el.getAttribute('src') || '';
      let address = '';
      const q = src.match(/[?&]q=([^&]+)/);
      if (q) { try { address = decodeURIComponent(q[1].replace(/\+/g, ' ')); } catch (e) { address = q[1]; } }
      return widget('google_maps', {
        address: address || 'Lucknow, India',
        zoom: sz(15),
        height: sz(320),
        height_mobile: sz(220),
        _border_radius: box(8, 8, 8, 8, true),
        _margin: box(0, 0, 0, 0, true),
      });
    }

    function dividerWidget(el) {
      const c = colorFrom(el, 'bg') || colorFrom(el, 'border') || '#D1D5DB';
      const full = hasClass(el, 'w-full');
      return widget('divider', unbind({
        style: 'solid', weight: sz(full ? 1 : 4), color: c,
        width: full ? sz(100, '%') : sz(96),
        align: alignOf(el.parentElement || el) === 'center' ? 'center' : 'left',
        gap: sz(0),
        _margin: box(16, 0, 16, 0),
      }, ['color']));
    }

    function carouselWidget(urls) {
      const s = {
        slides_to_show: '1', slides_to_scroll: '1',
        navigation: 'both', autoplay: 'yes', autoplay_speed: 4500,
        pause_on_hover: 'yes', infinite: 'yes', effect: 'fade', speed: 600,
        image_size: 'full', image_stretch: 'yes', caption_type: '',
        arrows_color: '#FFFFFF', dots_color: '#FFFFFF',
        _margin: box(0, 0, 0, 0, true),
      };
      if (opts.keepImageUrls && urls && urls.length) {
        s.carousel = urls.map(function (u) { return { id: '', url: u }; });
      } else {
        note('The Image Carousel comes in empty — add the slides from the Media Library, all cropped to the same size.');
      }
      return widget('image-carousel', s);
    }

    /* ---- Elementor Pro only ---- */

    // The label that belongs to a field: a <label> before it, one inside its
    // wrapper, one pointing at its id, or failing all that the placeholder.
    function labelFor(form, field) {
      let n = field.previousElementSibling;
      while (n) {
        if (n.tagName === 'LABEL') return (n.textContent || '').trim().replace(/\s+/g, ' ');
        n = n.previousElementSibling;
      }
      const id = field.getAttribute('id');
      if (id) {
        const byFor = form.querySelector('label[for="' + id + '"]');
        if (byFor) return (byFor.textContent || '').trim().replace(/\s+/g, ' ');
      }
      const parent = field.parentElement;
      if (parent) {
        const own = parent.querySelector('label');
        if (own) return (own.textContent || '').trim().replace(/\s+/g, ' ');
      }
      return (field.getAttribute('aria-label') || field.getAttribute('placeholder') || '').trim();
    }

    const FIELD_TYPES = ['email', 'tel', 'number', 'date', 'time', 'url', 'password'];

    function formWidget(el) {
      const fields = [];
      Array.prototype.forEach.call(el.querySelectorAll('input, textarea, select'), function (f) {
        const type = (f.getAttribute('type') || '').toLowerCase();
        if (f.tagName === 'INPUT' &&
          ['submit', 'button', 'hidden', 'image', 'reset'].indexOf(type) > -1) return;

        let kind = 'text';
        if (f.tagName === 'TEXTAREA') kind = 'textarea';
        else if (f.tagName === 'SELECT') kind = 'select';
        else if (type === 'checkbox') kind = 'checkbox';
        else if (type === 'radio') kind = 'radio';
        else if (FIELD_TYPES.indexOf(type) > -1) kind = type;

        const label = labelFor(el, f);
        const field = {
          _id: newId().slice(1, 8),
          custom_id: 'field_' + (fields.length + 1),
          field_type: kind,
          field_label: label,
          placeholder: f.getAttribute('placeholder') || '',
          required: f.hasAttribute('required') ? 'true' : '',
          width: '100',
          width_tablet: '100',
          width_mobile: '100',
        };
        if (kind === 'textarea') {
          field.rows = parseInt(f.getAttribute('rows'), 10) || 5;
        }
        if (kind === 'select' || kind === 'radio' || kind === 'checkbox') {
          const opts2 = Array.prototype.map.call(f.querySelectorAll('option'), function (o) {
            return (o.textContent || '').trim();
          }).filter(Boolean);
          if (opts2.length) field.field_options = opts2.join('\n');
        }
        fields.push(field);
      });

      if (!fields.length) return null;

      const submit = el.querySelector('button, input[type="submit"]');
      const label = submit
        ? ((submit.textContent || '').trim() || submit.getAttribute('value') || 'Send').replace(/\s+/g, ' ')
        : 'Send';

      const sample = el.querySelector('input, textarea');
      const r = sample ? radiusOf(sample) : null;
      const btnBg = submit ? (colorFrom(submit, 'bg') || bgOf(submit)) : null;
      const btnInk = submit ? colorFrom(submit, 'text') : null;
      const btnR = submit ? radiusOf(submit) : null;

      const s = {
        form_name: 'Contact',
        form_fields: fields,
        button_text: label,
        button_size: 'md',
        button_width: submit && hasClass(submit, 'w-full') ? '100' : '100',
        submit_actions: ['email'],
        email_to: '',
        email_subject: 'New message from the website',
        email_content: '[all-fields]',
        email_from_name: '',
        email_reply_to: '',
        _margin: box(0, 0, 0, 0, true),
      };
      if (sample) {
        const fieldBg = bgOf(sample);
        const fieldBorder = borderColorOf(sample);
        if (fieldBg) s.field_background_color = fieldBg;
        if (fieldBorder) {
          s.field_border_color = fieldBorder;
          s.field_border_width = box(1, 1, 1, 1, true);
        }
        if (r !== null) s.field_border_radius = box(r, r, r, r, true);
        const step = stepFor(sample, 'd');
        if (step && step.size) Object.assign(s, typo('field_typography_', null, { d: step.size }, null, null));
      }
      if (btnBg) s.button_background_color = btnBg;
      if (btnInk) s.button_text_color = btnInk;
      if (btnR !== null) s.button_border_radius = box(btnR, btnR, btnR, btnR, true);

      note('The Form widget comes in without a recipient — open it and set ' +
        '“Email → To” before you publish, or the messages go nowhere.');
      return widget('form', s);
    }

    function navMenuWidget(el, host) {
      const labels = [];
      Array.prototype.forEach.call(el.querySelectorAll('a'), function (a) {
        const t = (a.textContent || '').trim().replace(/\s+/g, ' ');
        if (t && t.length < 32 && labels.indexOf(t) === -1) labels.push(t);
      });
      if (labels.length) {
        note('Nav Menu: build the menu first at Appearance → Menus (' +
          labels.join(', ') + '), then choose it in the widget.');
      }
      const ink = inheritedTextColor(el, host);
      const step = stepFor(el, 'd');
      const s = Object.assign(
        {
          menu: '',
          layout: 'horizontal',
          align_items: alignOf(el, host) === 'center' ? 'center' : 'end',
          pointer: 'underline',
          animation_line: 'fade',
          // Collapse to a burger below the desktop breakpoint, so the header
          // is usable on a phone without a second menu.
          dropdown: 'tablet',
          full_width: '',
          _margin: box(0, 0, 0, 0, true),
        },
        typo('menu_typography_', fontFor('title', el), { d: (step && step.size) || 16 },
          fontWeight(el) || 500, null)
      );
      if (ink) {
        s.color_menu_item = ink;
        s.color_menu_item_hover = ink;
        s.color_dropdown_item = ink;
      }
      return widget('nav-menu', s);
    }

    /* ---- icons ---- */

    // A card's icon tile is a small box holding nothing but an <svg>:
    //   <div class="w-12 h-12 rounded bg-royal flex items-center justify-center
    //               text-white mb-5"><svg class="w-6 h-6">…</svg></div>
    // The drawing itself cannot cross over, but the tile can — and a card with
    // its icon slot missing reads as broken, so it comes through as Elementor's
    // own Icon widget with a placeholder glyph to swap.
    function isIconHolder(el) {
      if (!el || !el.querySelector) return false;
      if ((el.textContent || '').trim()) return false;
      if (el.querySelector('img') || el.querySelector('iframe')) return false;
      if (bgImageOf(el)) return false;
      return !!el.querySelector('svg');
    }

    function sizeFromClasses(el, fallback) {
      let v = null;
      bodiesAt(el, '').forEach(function (b) {
        const m = b.match(/^[wh]-(\[.+\]|\d+)$/);
        if (m) { const n = sizeValue(m[1]); if (n !== null && n <= 200) v = n; }
      });
      return v === null ? fallback : v;
    }

    function iconWidget(el, host) {
      const svg = el.tagName && el.tagName.toLowerCase() === 'svg' ? el : el.querySelector('svg');
      const tile = el === svg ? (el.parentElement || el) : el;

      const glyph = sizeFromClasses(svg || el, 24);
      const boxed = sizeFromClasses(tile, 0);
      const bg = bgOf(tile);
      const ink = inheritedTextColor(tile, host) || '#FFFFFF';
      const r = radiusOf(tile);

      const s = {
        selected_icon: { value: 'fas fa-star', library: 'fa-solid' },
        size: sz(glyph),
        // The tile's own `items-center justify-center` centres the glyph
        // *inside the tile*. Where the tile itself sits is the card's business,
        // so the alignment is read from the parent.
        align: alignOf(tile.parentElement || tile, host),
        _margin: box(marginTop(tile), 0, marginBottom(tile), 0),
      };

      if (bg) {
        // Stacked draws the tile; in that view the primary colour is the box
        // and the secondary one is the glyph.
        s.view = 'stacked';
        s.shape = r !== null && r >= 999 ? 'circle' : 'square';
        s.primary_color = bg;
        s.secondary_color = ink;
        if (boxed > glyph) s.icon_padding = sz(Math.round((boxed - glyph) / 2));
        if (s.shape === 'square' && r !== null) s.border_radius = box(r, r, r, r, true);
      } else {
        s.view = 'default';
        s.primary_color = ink;
      }

      note('Icon tiles came through as Elementor Icon widgets with a placeholder ' +
        'star — open each and pick the right Font Awesome icon.');
      return widget('icon', unbind(s, ['primary_color', 'secondary_color']));
    }

    function spacerWidget(h) {
      return widget('spacer', { space: sz(h), space_mobile: sz(Math.round(h * 0.6)) });
    }

    /* ---- layout tests ---- */

    // A page that is not built with Tailwind says `display: grid` in its
    // stylesheet instead. Reading that is what lets an ordinary HTML page
    // come across with its columns instead of one long stack.
    function isGridBox(el) {
      if (cssOf(el).display === 'grid' || cssOf(el).display === 'inline-grid') return true;
      return classList(el).some(function (c) {
        const b = splitBp(c).body;
        return b === 'grid' || /^grid-cols-/.test(b);
      });
    }

    function isFlexBox(el) {
      const d = cssOf(el).display;
      if (d === 'flex' || d === 'inline-flex') return true;
      return classList(el).some(function (c) {
        const b = splitBp(c).body;
        return b === 'flex' || b === 'inline-flex';
      });
    }

    // A flex box is a *row* only if it is horizontal on desktop. `flex-col`
    // with no `lg:flex-row` is a vertical stack — building columns from it is
    // what squeezed every hero line into a 20% column.
    function isRowAtDesktop(el) {
      if (isGridBox(el)) return true;
      if (!isFlexBox(el)) return false;
      const dir = cssOf(el)['flex-direction'];
      if (dir && /column/.test(dir)) return false;
      const colAtBase = hasClassAt(el, 'flex-col', '');
      const rowLater = BPS.some(function (bp) { return hasClassAt(el, 'flex-row', bp); });
      if (colAtBase) return rowLater;
      const colLater = BPS.some(function (bp) { return hasClassAt(el, 'flex-col', bp); });
      return !colLater;
    }

    function stacksOnMobile(el) {
      if (isGridBox(el)) return gridCounts(el, liveChildren(el).length).m === 1;
      return hasClassAt(el, 'flex-col', '') || hasClass(el, 'flex-wrap') ||
        !!cssOf(el).display;
    }

    // `col-span-7` inside a `grid-cols-12` means seven twelfths, not a twelfth.
    // Missing it is what made every column 8.33% wide.
    function spanAt(kid, bp) {
      let v = null;
      bodiesAt(kid, bp).forEach(function (b) {
        const m = b.match(/^col-span-(\d+|full)$/);
        if (m) v = m[1] === 'full' ? 'full' : parseInt(m[1], 10);
      });
      return v;
    }

    function spanFor(kid, device, cols) {
      const order = device === 'd' ? ['2xl', 'xl', 'lg', 'md', 'sm', '']
        : device === 't' ? ['md', 'sm', ''] : [''];
      for (let i = 0; i < order.length; i += 1) {
        const s = spanAt(kid, order[i]);
        if (s !== null) return s === 'full' ? cols : Math.min(s, cols);
      }
      return 1;
    }

    // CSS wraps a grid onto as many lines as it needs; Elementor's row does
    // not, so each line of the grid becomes a row of its own.
    function gridChunks(kids, cols) {
      const out = [];
      let cur = [], acc = 0;
      kids.forEach(function (k) {
        const s = spanFor(k, 'd', cols);
        if (acc + s > cols && cur.length) { out.push(cur); cur = []; acc = 0; }
        cur.push(k);
        acc += s;
      });
      if (cur.length) out.push(cur);
      return out;
    }

    // `grid-template-columns: repeat(3, 1fr)` or `1fr 2fr` -> how many across.
    function cssTracks(el) {
      const v = cssOf(el)['grid-template-columns'];
      if (!v) return null;
      const rep = v.match(/repeat\(\s*(\d+)\s*,/);
      if (rep) return parseInt(rep[1], 10);
      if (/auto-fit|auto-fill/.test(v)) return null;
      const parts = v.trim().split(/\s+(?![^(]*\))/).filter(Boolean);
      return parts.length > 1 ? parts.length : null;
    }

    function gridCounts(el, kidCount) {
      function count(bp) {
        let n = null;
        bodiesAt(el, bp).forEach(function (b) {
          const m = b.match(/^grid-cols-(\d+)$/);
          if (m) n = parseInt(m[1], 10);
        });
        return n;
      }
      const sm = count('sm'), md = count('md'), lg = count('lg'), xl = count('xl'), xxl = count('2xl');
      let base = count('');
      if (base === null) {
        // No utility class, so this is a stylesheet grid. CSS carries no
        // breakpoints we can read, so the usual ladder is assumed: the full
        // count on desktop, two up on a tablet, one on a phone.
        const tracks = cssTracks(el) || (kidCount ? Math.min(kidCount, 4) : null);
        if (tracks) return { d: tracks, t: tracks >= 3 ? 2 : tracks, m: 1 };
        base = 1;
      }
      return {
        d: xxl || xl || lg || md || sm || base,
        t: md || sm || base,
        m: base,
      };
    }

    // Does this child carry enough to deserve a column of its own?
    function meaty(el) {
      if (el.tagName === 'IMG' || el.tagName === 'IFRAME') return true;
      if (/^H[1-6]$/.test(el.tagName)) return true;
      if (isButtonish(el)) return true;
      if (el.children.length) return true;
      // Long enough to be a line of content rather than a nav link.
      return (el.textContent || '').trim().length >= 12;
    }

    function liveChildren(el) {
      return Array.prototype.filter.call(el.children, function (c) {
        if (skippable(c)) return false;
        if (isDecoration(c)) return false;
        if ((c.textContent || '').trim()) return true;
        return !!(c.querySelector && (c.querySelector('img') || c.querySelector('iframe'))) ||
          c.tagName === 'IMG' || c.tagName === 'IFRAME' || !!bgImageOf(c) ||
          isDivider(c) || isIconHolder(c);
      });
    }

    function isDivider(el) {
      // A thin coloured bar used as a rule, e.g. <div class="w-24 h-1 bg-royal">
      if (el.tagName === 'HR') return true;
      if (el.tagName !== 'DIV' || el.children.length || (el.textContent || '').trim()) return false;
      let h = null;
      bodiesAt(el, '').forEach(function (b) {
        const m = b.match(/^h-(.+)$/);
        if (m) h = sizeValue(m[1]);
      });
      return !!(h !== null && h <= 8 && (colorFrom(el, 'bg') || colorFrom(el, 'border')));
    }

    function slidesOf(el) {
      const kids = Array.prototype.filter.call(el.children, function (c) { return c.tagName === 'DIV'; });
      const urls = kids.map(bgImageOf).filter(Boolean);
      return urls.length >= 2 && urls.length === kids.length ? urls : null;
    }

    /* ---- walking ---- */

    // depth 0 = inside the section's own column, so a layout box here may
    // become an inner section. Classic Elementor cannot nest an inner section
    // inside another inner section, so deeper rows are flattened.
    function walkChildren(parent, depth, host) {
      const out = [];
      Array.prototype.forEach.call(parent.children, function (el) {
        if (el.nodeType !== 1) return;
        if (SKIP_TAGS.indexOf(el.tagName) > -1) return;
        if (el.tagName === 'IFRAME') {
          if (/google\.[a-z.]+\/maps/.test(el.getAttribute('src') || '')) out.push(mapWidget(el));
          return;
        }
        if (skippable(el) || isDecoration(el)) return;
        out.push.apply(out, walkOne(el, depth, host));
      });
      return out;
    }

    function walkOne(el, depth, host) {
      const tag = el.tagName;

      if (/^H[1-6]$/.test(tag)) {
        const role = (tag === 'H1' || tag === 'H2') ? 'head' : 'title';
        return [headingWidget(el, role, host)];
      }
      if (tag === 'P' || tag === 'BLOCKQUOTE') {
        const w = textWidget(el, host);
        return w ? [w] : [];
      }
      if (tag === 'UL' || tag === 'OL') {
        const w = listWidget(el, host);
        return w ? [w] : [];
      }
      if (tag === 'IMG') return [imageWidget(el)];
      if (tag === 'HR') return [dividerWidget(el)];
      if (tag === 'IFRAME') {
        return /google\.[a-z.]+\/maps/.test(el.getAttribute('src') || '') ? [mapWidget(el)] : [];
      }
      if (tag === 'FORM' && opts.pro) {
        const f = formWidget(el);
        return f ? [f] : [];
      }
      if (tag === 'NAV' && opts.pro && el.querySelector('a')) {
        return [navMenuWidget(el, host)];
      }
      if (isButtonish(el)) return [buttonWidget(el, host)];
      if (isDivider(el)) return [dividerWidget(el)];

      if (tag === 'A' || tag === 'SPAN' || tag === 'STRONG' || tag === 'EM' || tag === 'TIME' || tag === 'SMALL') {
        if (el.querySelector('h1,h2,h3,h4,h5,h6,p,img')) return walkChildren(el, depth, host);
        const w = textWidget(el, host);
        return w ? [w] : [];
      }

      if (tag === 'BUTTON') return [];

      // An icon tile, before it is mistaken for an empty box and dropped.
      if (isIconHolder(el)) return [iconWidget(el, host)];

      // Any block-level container.
      const slides = slidesOf(el);
      if (slides) return [carouselWidget(slides)];
      if (el.querySelector('.hero-slide') || hasClass(el, 'hero-track')) {
        return [carouselWidget(null)];
      }

      const img = bgImageOf(el);
      if (img && !(el.textContent || '').trim()) return [imageWidget(el, img)];

      const kids = liveChildren(el);

      if (depth === 0 && isRowAtDesktop(el) && kids.filter(meaty).length >= 2) {
        return buildRows(el, host);
      }

      if (!kids.length) {
        const txt = (el.textContent || '').trim();
        if (!txt) return [];
        const w = textWidget(el, host);
        return w ? [w] : [];
      }

      // Text sitting directly inside a container, beside its children, used
      // to vanish — the quote box kept its footnote and lost the quote.
      const own = Array.prototype.filter.call(el.childNodes, function (n) {
        return n.nodeType === 3 && n.nodeValue.trim();
      }).map(function (n) { return n.nodeValue; }).join(' ').replace(/\s+/g, ' ').trim();

      if (own) {
        const inlineOnly = kids.every(function (k) { return INLINE_TAGS[k.tagName]; });
        if (inlineOnly) {
          const w = textWidget(el, host);
          return w ? [w] : [];
        }
        const lead = textWidget(el, host, null, escText(own));
        const rest = walkChildren(el, depth, host);
        return lead ? [lead].concat(rest) : rest;
      }

      // A vertical stack (or a row too deep to nest): emit the children in
      // order and give them the stack's gap as bottom margin.
      const out = walkChildren(el, depth, host);
      const spaced = spaceYOf(el);
      if (spaced !== null) applyStackGap(out, spaced);
      else if (isFlexBox(el) || isGridBox(el)) applyStackGap(out, gapOf(el));
      // A wrapper holding one widget and nothing else *is* that widget's box.
      if (out.length === 1 && !boxUsed.has(el)) {
        boxUsed.add(el);
        applyBoxStyle(out[0], el);
      }

      if (!padUsed.has(el)) {
        const p = paddingFor(el, 'd');
        if (p) { padUsed.add(el); applyBoxPadding(out, p); }
      }
      // The space a block keeps below itself is its own; without it every
      // section runs together.
      const mb = marginBottom(el);
      if (mb && out.length) {
        const last = out[out.length - 1];
        const key = last.elType === 'widget' ? '_margin' : 'margin';
        const m = last.settings[key] || box(0, 0, 0, 0);
        last.settings[key] = box(m.top, m.right, (Number(m.bottom) || 0) + mb, m.left);
      }
      return out;
    }

    // Padding the markup put on a wrapper has nowhere to live once that
    // wrapper becomes a run of widgets, so it is pushed onto them: the sides
    // onto every one, the top and bottom onto the first and last.
    const padUsed = new Set();
    const boxUsed = new Set();

    // A pull quote or a callout is a box: a left accent bar, a background, a
    // radius, a shadow, padding. The wrapper carrying all that collapses into
    // the one text widget inside it, so unless the box travels with the
    // widget the bar and the panel are simply gone from the page. Elementor's
    // Advanced tab takes every one of these on the widget itself.
    function applyBoxStyle(node, el) {
      if (node.elType !== 'widget') return false;
      const s = node.settings;
      const grad = gradientOf(el);
      const bg = bgOf(el);
      const edges = edgeBorders(el);
      const r = radiusOf(el);
      const shadow = shadowOf(el);
      let any = false;

      if (grad) {
        s._background_background = 'gradient';
        s._background_color = grad.from;
        s._background_color_b = grad.to;
        s._background_gradient_angle = sz(grad.angle, 'deg');
        any = true;
      } else if (bg) {
        s._background_background = 'classic';
        s._background_color = bg;
        any = true;
      }
      if (edges) {
        s._border_border = 'solid';
        s._border_width = box(edges.top, edges.right, edges.bottom, edges.left);
        s._border_color = borderColorOf(el) || 'rgba(17, 24, 39, 0.14)';
        any = true;
      }
      if (r !== null) { s._border_radius = box(r, r, r, r, true); any = true; }
      if (shadow) {
        s._box_shadow_box_shadow_type = 'yes';
        s._box_shadow_box_shadow = shadow;
        any = true;
      }
      if (!padUsed.has(el)) {
        const pad = paddingFor(el, 'd');
        if (pad) {
          padUsed.add(el);
          s._padding = pad;
          s._padding_mobile = capPad(pad, 20, 28);
          any = true;
        }
      }
      if (any) unbind(s, ['_background_color', '_border_color']);
      return any;
    }

    function applyBoxPadding(nodes, pad) {
      const t = Number(pad.top) || 0, r = Number(pad.right) || 0;
      const b = Number(pad.bottom) || 0, l = Number(pad.left) || 0;
      if (!t && !r && !b && !l) return;
      nodes.forEach(function (n, i) {
        const key = n.elType === 'widget' ? '_margin' : 'margin';
        const m = n.settings[key] || box(0, 0, 0, 0);
        const top = (Number(m.top) || 0) + (i === 0 ? t : 0);
        const bottom = (Number(m.bottom) || 0) + (i === nodes.length - 1 ? b : 0);
        n.settings[key] = box(top, (Number(m.right) || 0) + r, bottom, (Number(m.left) || 0) + l);
        // The same inset on a phone would leave the text no room.
        if (r > 20 || l > 20) {
          n.settings[key + '_mobile'] = box(top, Math.min((Number(m.right) || 0) + r, 20),
            bottom, Math.min((Number(m.left) || 0) + l, 20));
        }
      });
    }

    // The card's look often sits on a wrapper inside the grid cell:
    // <a class="group block"><div class="bg-white rounded-2xl p-8 shadow">…
    function styleHost(kid) {
      let n = kid;
      for (let i = 0; i < 3; i += 1) {
        if (bgOf(n) || gradientOf(n) || shadowOf(n)) return n;
        const kids = liveChildren(n);
        if (kids.length !== 1 || !kids[0].children.length) return kid;
        n = kids[0];
      }
      return kid;
    }

    function applyStackGap(widgets, gap) {
      if (!gap) return;
      widgets.forEach(function (w, i) {
        if (i === widgets.length - 1) return;
        if (!w.settings || w.elType !== 'widget') return;
        const m = w.settings._margin;
        if (!m || Number(m.bottom) === 0) {
          w.settings._margin = box(m ? m.top : 0, m ? m.right : 0, gap, m ? m.left : 0);
        }
      });
    }

    /* ---- a row of columns ---- */

    const STRUCTURE = { 2: '20', 3: '30', 4: '40', 5: '50', 6: '60' };

    function columnWidths(kid, count, isGrid, counts, stack) {
      if (isGrid) {
        const share = function (device) {
          const cols = counts[device];
          const pc = (spanFor(kid, device, cols) / cols) * 100;
          return Math.min(100, Math.round(pc * 100) / 100);
        };
        let m = share('m');
        // Four or more across on a phone is unreadable, whatever the markup
        // says; drop those to two up.
        if (m < 25.5) m = 50;
        return { d: share('d'), t: share('t'), m: m };
      }
      function at(bp) {
        let v = null;
        bodiesAt(kid, bp).forEach(function (b) {
          const m = b.match(/^(?:w|basis)-(\[.+\]|full|\d+\/\d+)$/);
          if (m) { const n = sizeValue(m[1]); if (n !== null && n <= 100) v = n; }
        });
        return v;
      }
      const base = at('');
      const even = Math.round((100 / count) * 100) / 100;
      const d = at('2xl') || at('xl') || at('lg') || at('md') || base || even;
      // Below the breakpoint where the row turns horizontal everything is
      // full width; otherwise give tablet a sensible two-up.
      const m = stack ? 100 : (base || (d <= 34 ? 50 : 100));
      const t = at('md') || at('sm') || (stack ? 100 : (d <= 25 ? 50 : d));
      return { d: d, t: t, m: m };
    }

    // childDepth 0 lets each column hold one inner section of its own, which
    // is what the section's own columns get; inner columns pass 1 because
    // classic Elementor cannot nest an inner section inside an inner section.
    function rowColumns(el, host, childDepth, inner, only) {
      const kids = only || liveChildren(el);
      const isGrid = isGridBox(el);
      const counts = isGrid ? gridCounts(el, (only || kids).length) : null;
      const stack = stacksOnMobile(el) || !isGrid;
      const gap = gapOf(el);
      const half = Math.round(gap / 2);
      let cards = 0;

      const widths = kids.map(function (kid) {
        return columnWidths(kid, kids.length, isGrid, counts, stack);
      });
      // Two buttons that are each `w-full` when stacked would come out as
      // 100% + 100% side by side. Elementor's row does not wrap on desktop,
      // so anything over 100% there is shared out evenly instead. Tablet and
      // mobile may legitimately exceed it — those devices do wrap.
      const total = widths.reduce(function (a, w) { return a + w.d; }, 0);
      if (total > 101) {
        const even = Math.round((100 / widths.length) * 100) / 100;
        widths.forEach(function (w) { w.d = even; });
      }

      const cols = kids.map(function (kid, i) {
        const w = widths[i];
        const cs = {
          _column_size: Math.round(w.d),
          _inline_size: w.d,
          _inline_size_tablet: w.t,
          _inline_size_mobile: w.m,
        };

        // A button or an image is its own widget — its colours and padding
        // belong to the widget, not to the column around it.
        const plain = isButtonish(kid) || kid.tagName === 'IMG';
        const sh = plain ? kid : styleHost(kid);
        const bg = plain ? null : bgOf(sh);
        const grad = plain ? null : gradientOf(sh);
        const r = plain ? null : radiusOf(sh);
        const pad = plain ? null : paddingFor(sh, 'd');
        const shadow = plain ? null : shadowOf(sh);
        const isCard = !!(bg || grad || shadow);
        if (pad) padUsed.add(sh);
        // The column has taken this element's box, so the widget inside must
        // not draw it a second time.
        if (!plain) boxUsed.add(sh);

        if (grad) {
          cs.background_background = 'gradient';
          cs.background_color = grad.from;
          cs.background_color_b = grad.to;
          cs.background_gradient_angle = sz(grad.angle, 'deg');
        } else if (bg) {
          cs.background_background = 'classic';
          cs.background_color = bg;
        }
        if (r !== null) cs.border_radius = box(r, r, r, r, true);

        if (isCard) {
          // Card styling on the column keeps every card in a row the same
          // height without a line of CSS.
          cards += 1;
          cs.padding = pad || box(0, 0, 0, 0, true);
          cs.padding_tablet = capPad(pad, 32, 40) || box(0, 0, 0, 0, true);
          cs.padding_mobile = capPad(pad, 24, 32) || box(0, 0, 0, 0, true);
          cs.margin = box(half, half, half, half, true);
          cs.margin_mobile = box(0, 0, gap, 0);
          if (shadow) {
            cs.box_shadow_box_shadow_type = 'yes';
            cs.box_shadow_box_shadow = shadow;
          }
        } else {
          // Half the gap on each facing edge; the section's own gutter already
          // covers the outside, so the outer columns get no edge padding.
          const left = inner || i > 0 ? half : 0;
          const right = inner || i < kids.length - 1 ? half : 0;
          cs.padding = box(0, right, 0, left);
          cs.padding_mobile = box(0, 0, i < kids.length - 1 ? gap : 0, 0);
          if (pad) cs.padding = box(pad.top, Number(pad.right) || right, pad.bottom, Number(pad.left) || left);
        }

        // A hairline on one side of a cell, or `divide-x` on the row, draws
        // the rule the design puts between key figures.
        let edges = plain ? null : edgeBorders(sh);
        if (!edges && i > 0 && bodiesAt(el, '').some(function (b) { return /^divide-x/.test(b); })) {
          edges = { top: 0, right: 0, bottom: 0, left: 1 };
        }
        if (edges) {
          cs.border_border = 'solid';
          cs.border_width = box(edges.top, edges.right, edges.bottom, edges.left);
          cs.border_color = borderColorOf(sh) || colorFrom(el, 'divide') ||
            'rgba(17, 24, 39, 0.14)';
          if (!isCard && (edges.left || edges.right)) {
            // The rule needs room to read as one.
            cs.padding = box(0, Math.max(Number(cs.padding.right), 16),
              Number(cs.padding.bottom), Math.max(Number(cs.padding.left), edges.left ? 16 : 0));
          }
        }

        const valign = hasClass(el, 'items-center') ? 'middle'
          : hasClass(el, 'items-end') ? 'bottom' : null;
        if (valign) cs.content_position = valign;

        // Keep track of how wide this column actually is, so an image in an
        // `aspect-[16/10]` box can be given the right height.
        const outerAvail = availPx;
        const inset = (Number(cs.padding.left) || 0) + (Number(cs.padding.right) || 0) +
          (isCard ? half * 2 : 0);
        availPx = Math.max(140, Math.round(outerAvail * w.d / 100) - inset);
        const content = walkOne(kid, childDepth, host);
        availPx = outerAvail;

        return column(cs, content, inner);
      });

      return {
        cols: cols,
        half: half,
        gap: gap,
        anyCard: cards > 0,
        middle: hasClass(el, 'items-center'),
      };
    }

    // One container can need more than one Elementor row: a `grid-cols-12`
    // holding spans of 6, 6, 4, 4, 4 is two lines in CSS and must be two rows
    // here, or the columns add up to 200% and squash each other.
    function rowsOf(el) {
      const kids = liveChildren(el);
      if (isGridBox(el)) return gridChunks(kids, gridCounts(el, kids.length).d);
      // A wrapping row of tags runs onto several lines in the browser; nine
      // equal columns in one Elementor row does not read like the design.
      if (hasClass(el, 'flex-wrap') && kids.length > 5) {
        const lines = Math.ceil(kids.length / 5);
        const per = Math.ceil(kids.length / lines);
        const out = [];
        for (let i = 0; i < kids.length; i += per) out.push(kids.slice(i, i + per));
        return out;
      }
      return [kids];
    }

    function buildRows(el, host) {
      const edges = edgeBorders(el);
      const rowPad = padUsed.has(el) ? null : paddingFor(el, 'd');
      if (rowPad) padUsed.add(el);
      const below = marginBottom(el);

      return rowsOf(el).map(function (kids, i, all) {
        const r = rowColumns(el, host, 1, true, kids);
        // Cards already hold each other apart with their own margins; plain
        // columns need the gap put between the lines.
        const bottom = i < all.length - 1 ? (r.anyCard ? 0 : r.gap) : below;
        // The pull-out that lines the columns up with the section's gutter is
        // only wanted while the columns sit side by side; once they are full
        // width it just pushes them off the screen.
        const sideBySideOnTablet = r.cols.some(function (c) {
          return Number(c.settings._inline_size_tablet) < 100;
        });
        const ss = {
          structure: STRUCTURE[r.cols.length] || 'default',
          gap: 'no',
          padding: box(0, 0, 0, 0, true),
          margin: box(0, -r.half, bottom, -r.half),
          margin_tablet: sideBySideOnTablet ? box(0, -r.half, bottom, -r.half) : box(0, 0, bottom, 0),
          margin_mobile: box(0, 0, bottom, 0),
          content_position: r.middle ? 'middle' : '',
        };
        // A rule above the row, and the breathing space under it, belong to
        // the first line only.
        if (i === 0) {
          if (rowPad) ss.padding = rowPad;
          if (edges) {
            ss.border_border = 'solid';
            ss.border_width = box(edges.top, edges.right, edges.bottom, edges.left);
            ss.border_color = borderColorOf(el) || 'rgba(17, 24, 39, 0.14)';
          }
        }
        return section(ss, r.cols, true);
      });
    }

    /* ---- readability ---- */

    function channel(v) {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }

    function luminance(colour) {
      if (!colour) return null;
      let r, g, b;
      const hex = String(colour).trim().match(/^#([0-9A-Fa-f]{3,8})$/);
      if (hex) {
        let h = hex[1];
        if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
        r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
      } else {
        const rgb = String(colour).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
        if (!rgb) return null;
        r = parseFloat(rgb[1]); g = parseFloat(rgb[2]); b = parseFloat(rgb[3]);
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    }

    function contrast(a, b) {
      const la = luminance(a), lb = luminance(b);
      if (la === null || lb === null) return null;
      const hi = Math.max(la, lb), lo = Math.min(la, lb);
      return (hi + 0.05) / (lo + 0.05);
    }

    // A stylesheet says `h2 { color: navy }` and then `.dark h2 { color: white }`
    // in a selector we deliberately do not read, so a heading can end up navy
    // on navy. Nothing about that is recoverable in Elementor, and invisible
    // text is the worst thing this tool can produce — so anything that cannot
    // be read against its own background is flipped.
    function fixContrast(node, bg) {
      const own = node.settings && node.settings.background_background === 'classic'
        ? node.settings.background_color
        : (node.settings && node.settings.background_background === 'gradient'
          ? node.settings.background_color : null);
      const here = own || bg;

      if (node.elType === 'widget' && here) {
        ['title_color', 'text_color', 'color'].forEach(function (key) {
          const c = node.settings[key];
          if (!c) return;
          // Low enough to catch navy on navy and white on near-white, high
          // enough to leave a deliberate accent like clay on cream alone.
          const ratio = contrast(c, here);
          if (ratio !== null && ratio < 1.8) {
            const lum = luminance(here);
            node.settings[key] = lum !== null && lum < 0.4 ? '#FFFFFF' : (opts.pageInk || '#1F2937');
            note('Some text was the same shade as its background and would have ' +
              'been invisible, so it was flipped to stay readable — check those sections.');
          }
        });
      }
      (node.elements || []).forEach(function (c) { fixContrast(c, here); });
    }

    /* ---- one top-level block -> one template ---- */

    // Keep whatever vertical padding the markup gave us, but make sure the
    // section always has a sensible side gutter.
    function withGutter(pad, gutter, fallbackY) {
      if (!pad) return box(fallbackY, gutter, fallbackY, gutter);
      const r = Number(pad.right) || 0;
      const l = Number(pad.left) || 0;
      const t = Number(pad.top) || 0;
      const b = Number(pad.bottom) || 0;
      return box(t, r || gutter, b, l || gutter);
    }

    // A 48px gutter is right on a 1440 canvas and wrong on a 360 one. Stitch
    // rarely writes a smaller mobile value because its CSS container has no
    // media query, so the narrow screens get a ceiling instead.
    function capPad(pad, hCap, vCap) {
      if (!pad) return pad;
      const n = function (k) { return Number(pad[k]) || 0; };
      return box(Math.min(n('top'), vCap), Math.min(n('right'), hCap),
        Math.min(n('bottom'), vCap), Math.min(n('left'), hCap));
    }

    // The section usually carries the vertical rhythm and the container the
    // side gutter; neither has the whole box.
    function mergePad(a, b) {
      if (!a && !b) return null;
      const v = function (p, k) { return p ? Number(p[k]) || 0 : 0; };
      return box(v(a, 'top') || v(b, 'top'), v(a, 'right') || v(b, 'right'),
        v(a, 'bottom') || v(b, 'bottom'), v(a, 'left') || v(b, 'left'));
    }

    const MAXW = {
      xl: 576, '2xl': 672, '3xl': 768, '4xl': 896, '5xl': 1024, '6xl': 1152, '7xl': 1280,
      'screen-sm': 640, 'screen-md': 768, 'screen-lg': 1024, 'screen-xl': 1280, 'screen-2xl': 1536,
    };

    // How wide the design's own container is, so the section matches it.
    function contentWidthOf(host) {
      let w = null;
      bodiesAt(host, '').forEach(function (b) {
        const m = b.match(/^max-w-(.+)$/);
        if (!m) return;
        const k = m[1];
        if (k.indexOf('[') === 0) { const px = cssLen(k.slice(1, -1)); if (px) w = px; }
        else if (Object.prototype.hasOwnProperty.call(MAXW, k)) w = MAXW[k];
      });
      if (w === null) w = cssLen(cssOf(host)['max-width']);
      return w && w >= 600 ? w : null;
    }

    // The container can be a stylesheet class too — Stitch's
    // `.custom-scroll-container { max-width: 1440px; padding: 0 48px }`.
    const WIDE_CLASSES = Object.keys(cfg.css.classes).filter(function (k) {
      const w = cssLen(cfg.css.classes[k]['max-width']);
      return w !== null && w >= 600;
    });

    // The 1440 container. It is often itself the row, so it is returned as an
    // element to walk, not walked past.
    function hostsOf(el) {
      let found = Array.prototype.slice.call(el.querySelectorAll('[class*="max-w-"]'))
        .filter(function (n) {
          const cls = n.getAttribute('class') || '';
          return /mx-auto/.test(cls) || n.parentElement === el;
        });
      WIDE_CLASSES.forEach(function (k) {
        found = found.concat(Array.prototype.slice.call(el.querySelectorAll('.' + k)));
      });
      const all = found.filter(function (n, i) {
        // A container holds other elements. `.intro { max-width: 700px }` on a
        // paragraph is a measure for the text, not the page container —
        // mistaking one for the other threw away whole sections.
        return found.indexOf(n) === i && n.children.length > 0 &&
          !skippable(n) && !isDecoration(n);
      });
      const tops = all.filter(function (n) {
        return !all.some(function (o) { return o !== n && o.contains(n); });
      });
      if (!tops.length) return [el];
      // Ignore a container that holds almost nothing (a stray max-w-xs badge).
      // It has to hold most of the section, or it is not the container.
      const total = (el.textContent || '').trim().length;
      const kept = tops.filter(function (n) {
        return total === 0 || (n.textContent || '').trim().length >= total * 0.5 ||
          n.querySelector('img');
      });
      return kept.length ? kept : [el];
    }

    function buildSection(el) {
      const padHosts = hostsOf(el);
      const isFullBleed = padHosts.length === 1 && padHosts[0] === el;

      function isRow(node) {
        return isRowAtDesktop(node) && liveChildren(node).filter(meaty).length >= 2;
      }

      // A container that holds nothing but one more container is just
      // packaging. Walking past it gives the row below it the section's own
      // columns, which leaves a nesting level for the rows inside *those* —
      // the hero's button pair and its key figures.
      function unwrap(node) {
        let n = node;
        for (let i = 0; i < 3; i += 1) {
          if (isRow(n)) return n;
          const kids = liveChildren(n);
          if (kids.length !== 1 || !kids[0].children.length) return n;
          if (['DIV', 'ARTICLE', 'SECTION', 'MAIN'].indexOf(kids[0].tagName) === -1) return n;
          n = kids[0];
        }
        return n;
      }

      const hosts = padHosts.map(unwrap);

      // Section padding comes first: the vertical values from the section,
      // the side gutter from whichever container carries one. The content is
      // then laid out knowing how much room it really has.
      const innerPad = padHosts[0] !== el
        ? (paddingFor(padHosts[0], 'd') || paddingFor(hosts[0], 'd')) : null;
      const ownPad = paddingFor(el, 'd');
      const merged = mergePad(ownPad, innerPad);
      const padD = withGutter(merged, 40, 80);
      const padT = capPad(
        withGutter(mergePad(paddingFor(el, 't'), paddingAt(padHosts[0], 'md')) || merged, 32, 60),
        40, 112);
      const padM = capPad(
        withGutter(mergePad(paddingAt(el, ''), paddingAt(padHosts[0], '')) || merged, 20, 48),
        24, 96);
      padHosts.forEach(function (h) { if (h !== el) padUsed.add(h); });
      hosts.forEach(function (h) { if (h !== el) padUsed.add(h); });

      const width = contentWidthOf(padHosts[0]) || contentWidthOf(hosts[0]) ||
        opts.contentWidth || 1440;
      availPx = Math.max(320, width - (Number(padD.left) || 0) - (Number(padD.right) || 0));

      function contentOf(node) {
        if (isRow(node)) return buildRows(node, el);
        return walkChildren(node, 0, el);
      }

      // When the 1440 container is itself the row, make its columns the
      // section's own columns. That spends no nesting level, so a grid inside
      // one of them can still become an inner section. A grid that needs more
      // than one line keeps the ordinary single-column shape instead.
      let columns = null;
      let structure = '';
      if (hosts.length === 1 && isRow(hosts[0]) && rowsOf(hosts[0]).length === 1) {
        const r = rowColumns(hosts[0], el, 0, false);
        columns = r.cols;
        structure = STRUCTURE[r.cols.length] || '';
      }

      let body = [];
      if (!columns) {
        hosts.forEach(function (h) { body = body.concat(contentOf(h)); });
        body = body.filter(Boolean);

        if (!body.length) {
          const imgs = el.querySelectorAll('img');
          if (imgs.length) body = [imageWidget(imgs[0])];
          else {
            const bi = bgImageOf(el) || (el.firstElementChild && bgImageOf(el.firstElementChild));
            if (bi) body = [imageWidget(null, bi)];
            else body = [spacerWidget(60)];
          }
        }
      }

      const ss = {
        layout: isFullBleed ? 'full_width' : 'boxed',
        content_width: sz(width),
        gap: 'no',
        padding: padD,
        padding_tablet: padT,
        padding_mobile: padM,
      };
      if (structure) ss.structure = structure;
      if (columns && hasClass(hosts[0], 'items-center')) ss.content_position = 'middle';

      const grad = gradientOf(el);
      const bg = bgOf(el) || opts.pageBg;
      const bgImg = bgImageOf(el);

      if (grad) {
        ss.background_background = 'gradient';
        ss.background_color = grad.from;
        ss.background_color_b = grad.to;
        ss.background_gradient_angle = sz(grad.angle, 'deg');
      } else if (bgImg && opts.keepImageUrls) {
        ss.background_background = 'classic';
        ss.background_image = { url: bgImg, id: '', source: 'library' };
        ss.background_size = 'cover';
        ss.background_position = 'center center';
        if (bg) ss.background_color = bg;
      } else if (bg) {
        ss.background_background = 'classic';
        ss.background_color = bg;
      }

      const node = section(ss, columns || [column({ _column_size: 100, _inline_size: null }, body)]);
      fixContrast(node, bg || opts.pageBg || '#FFFFFF');
      return node;
    }

    return { buildSection: buildSection, notes: notes };
  }

  /* ------------------------------------------------------- section finder -- */

  function titleCase(s) {
    if (!/[a-z]/.test(s)) {
      return s.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
    }
    return s;
  }

  function nameFromComment(node) {
    let n = node.previousSibling, guard = 0;
    while (n && guard < 4) {
      if (n.nodeType === 8) {
        const m = n.nodeValue.match(/SECTION\s*(\d+)?\s*:\s*([^\r\n(]+)/i);
        if (m) return { num: m[1] ? parseInt(m[1], 10) : null, name: titleCase(m[2].trim()) };
        const plain = n.nodeValue.replace(/[=\-*\s]+/g, ' ').trim();
        if (plain && plain.length < 60) return { num: null, name: titleCase(plain) };
      }
      if (n.nodeType === 1) break;
      n = n.previousSibling;
      guard += 1;
    }
    return null;
  }

  function blockName(node, i) {
    const tag = node.tagName;
    if (tag === 'HEADER') return { num: null, name: 'Header' };
    if (tag === 'FOOTER') return { num: null, name: 'Footer' };

    const fromComment = nameFromComment(node) ||
      (node.parentElement && node.parentElement.firstElementChild === node
        ? nameFromComment(node.parentElement) : null);
    if (fromComment) return fromComment;

    const id = node.getAttribute('id');
    if (id) return { num: null, name: titleCase(id.replace(/[-_]+/g, ' ').toUpperCase()) };

    const h = node.querySelector('h1, h2, h3');
    if (h) {
      const t = (h.textContent || '').trim().replace(/\s+/g, ' ');
      if (t && t.length <= 48) return { num: null, name: titleCase(t) };
    }
    return { num: null, name: 'Section ' + (i + 1) };
  }

  function findBlocks(doc) {
    // Stitch wraps everything in <main><div class="flex flex-col">…</div></main>,
    // so the blocks are rarely direct children of <body>. Collect every
    // outermost section / header / footer wherever it sits.
    const all = Array.prototype.slice.call(doc.body.querySelectorAll('section, header, footer'));
    let tops = all.filter(function (n) {
      return !all.some(function (o) { return o !== n && o.contains(n); });
    });

    // Content can also sit loose between the sections — a band of fact cards
    // in its own <div>. Those belong in the page too, in the order they appear.
    if (tops.length) {
      const parents = [];
      tops.forEach(function (n) {
        if (n.parentElement && parents.indexOf(n.parentElement) === -1) parents.push(n.parentElement);
      });
      const loose = [];
      parents.forEach(function (p) {
        Array.prototype.forEach.call(p.children, function (n) {
          if (tops.indexOf(n) > -1) return;
          if (['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT', 'TEMPLATE', 'NAV'].indexOf(n.tagName) > -1) return;
          if (all.some(function (o) { return o.contains(n); })) return;
          if (n.querySelectorAll('section, header, footer').length) return;
          if ((n.textContent || '').trim().length < 24 && !n.querySelector('img')) return;
          loose.push(n);
        });
      });
      if (loose.length) {
        tops = tops.concat(loose).sort(function (a, b) {
          const rel = a.compareDocumentPosition(b);
          return (rel & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1;
        });
      }
    }

    if (!tops.length) {
      let root = doc.body.querySelector('main') || doc.body;
      while (root.children.length === 1 && root.children[0].tagName === 'DIV') root = root.children[0];
      tops = Array.prototype.filter.call(root.children, function (n) {
        if (['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT', 'TEMPLATE'].indexOf(n.tagName) > -1) return false;
        return (n.textContent || '').trim().length > 0 || !!n.querySelector('img');
      });
    }

    return tops.map(function (n, i) {
      const nm = blockName(n, i);
      return { el: n, num: nm.num, name: nm.name };
    });
  }

  function slug(s) {
    return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'section';
  }

  /* -------------------------------------------------------------- public -- */

  function convert(html, options) {
    idSeed = 0;
    const opts = Object.assign({
      brandFonts: true,
      keepImageUrls: false,
      contentWidth: 1440,
      skipHeader: true,
      pro: false,
    }, options || {});

    opts.cfg = readConfig(html);
    // Free has no Nav Menu widget, so a header built here is always a mess of
    // stacked link widgets. Only Pro may build one.
    if (!opts.pro) opts.skipHeader = true;

    const doc = new DOMParser().parseFromString(html, 'text/html');

    opts.pageBg = pageBackground(doc, opts.cfg);
    opts.pageInk = pageInk(doc, opts.cfg);

    const blocks = findBlocks(doc);
    const engine = makeEngine(opts);

    const results = [];
    const nodes = [];
    // `SECTION n:` comments win; anything unnumbered carries on from the last
    // number used, so two files never share a prefix.
    let last = 0;

    blocks.forEach(function (b) {
      if (opts.skipHeader && b.el.tagName === 'HEADER') {
        results.push({
          skipped: true,
          title: b.name,
          reason: opts.pro
            ? 'Skipped by choice. Pro has a Nav Menu widget, so untick “Skip the header” to build it.'
            : 'Elementor Free has no Nav Menu widget — the header comes from the theme.',
        });
        return;
      }
      const before = engine.notes.length;
      const num = b.num !== null && b.num !== undefined ? b.num : last + 1;
      last = Math.max(last, num);
      const node = engine.buildSection(b.el);
      nodes.push(node);
      const doc2 = {
        version: '0.4',
        title: b.name,
        type: 'section',
        content: [node],
        page_settings: [],
        metadata: {},
      };
      const json = JSON.stringify(doc2);
      results.push({
        skipped: false,
        num: num,
        title: b.name,
        filename: String(num).padStart(2, '0') + '-' + slug(b.name) + '.json',
        json: json,
        pretty: JSON.stringify(doc2, null, 2),
        kb: Math.round((json.length / 1024) * 10) / 10,
        widgets: countWidgets(node),
        columns: countType(node, 'column'),
        rows: countType(node, 'section') - 1,
        notes: engine.notes.slice(before),
      });
    });

    return {
      sections: results,
      whole: wholePage(doc, nodes),
      colors: opts.cfg.colors,
      notes: engine.notes,
      pro: !!opts.pro,
    };
  }

  // Every section in one file. Elementor's importer wants `page` rather than
  // `section` once the content holds more than one top-level section.
  function wholePage(doc, nodes) {
    if (!nodes.length) return null;
    const raw = (doc.title || '').trim().replace(/\s+/g, ' ');
    const title = raw || 'Full page';
    const docOut = {
      version: '0.4',
      title: title,
      type: 'page',
      content: nodes,
      page_settings: [],
      metadata: {},
    };
    const json = JSON.stringify(docOut);
    return {
      title: title,
      filename: (slug(title).slice(0, 34).replace(/-$/, '') || 'page') + '-full-page.json',
      json: json,
      pretty: JSON.stringify(docOut, null, 2),
      kb: Math.round((json.length / 1024) * 10) / 10,
      sections: nodes.length,
      widgets: nodes.reduce(function (a, n) { return a + countWidgets(n); }, 0),
    };
  }

  function countWidgets(node) {
    let n = node.elType === 'widget' ? 1 : 0;
    (node.elements || []).forEach(function (c) { n += countWidgets(c); });
    return n;
  }
  function countType(node, type) {
    let n = node.elType === type ? 1 : 0;
    (node.elements || []).forEach(function (c) { n += countType(c, type); });
    return n;
  }

  return { convert: convert };
})();
