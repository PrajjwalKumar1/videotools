/* Text helpers: normalisation and tokenisation with character offsets. */
(function (root) {
  'use strict';

  var SUP = {
    'ᵃ': 'a', 'ᵇ': 'b', 'ᶜ': 'c', 'ᵈ': 'd', 'ᵉ': 'e', 'ᶠ': 'f', 'ᵍ': 'g', 'ʰ': 'h',
    'ⁱ': 'i', 'ʲ': 'j', 'ᵏ': 'k', 'ˡ': 'l', 'ᵐ': 'm', 'ⁿ': 'n', 'ᵒ': 'o', 'ᵖ': 'p',
    'ʳ': 'r', 'ˢ': 's', 'ᵗ': 't', 'ᵘ': 'u', 'ᵛ': 'v', 'ʷ': 'w', 'ˣ': 'x', 'ʸ': 'y', 'ᶻ': 'z'
  };
  var SUP_RE = new RegExp('[' + Object.keys(SUP).join('') + ']', 'g');

  /* Human/compare normalisation: quotes, dashes, brackets, markdown, list markers. */
  function normalize(input) {
    if (input == null) return '';
    var t = String(input).normalize('NFKC');
    t = t
      .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '')
      .replace(/([\p{L}])-[ \t]*\r?\n[ \t]*(?=[\p{L}])/gu, '$1');
    t = t.split(/\r?\n/).map(function (line) {
      return line
        .replace(/^\s*#{1,6}\s+/, '')
        .replace(/^\s*(?:[-*•–—]|\d{1,2}[.)])\s+/, '');
    }).join(' ');
    t = t
      .replace(/([\p{L}])-[ \t]+(?=[\p{L}])/gu, '$1')
      .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
      .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
      .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, '-')
      .replace(/[()[\]{}]/g, ' ')
      .replace(/,/g, '')
      .replace(/[:;]/g, ' ')
      .replace(/[*_`#>|~^]/g, ' ')
      .replace(/[\u2022\u25CF\u25AA\u25E6\u2023\u00B7]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return t;
  }

  function cleanToken(raw) {
    var t = raw.replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '')
      .replace(SUP_RE, function (ch) { return SUP[ch] || ''; }).toLowerCase();
    t = t.replace(/[\u2019]/g, "'");
    var m = t.match(/^(\d+)(st|nd|rd|th)$/);
    if (m) t = m[1];
    return t;
  }

  /* Tokens with offsets into the original text. */
  function tokenize(text) {
    var out = [];
    if (!text) return out;
    var re = /[\p{L}\p{N}]+(?:['\u2019][\p{L}\p{N}]+)*/gu;
    var m;
    while ((m = re.exec(text)) !== null) {
      out.push({ raw: m[0], s: m.index, e: m.index + m[0].length, t: cleanToken(m[0]) });
    }
    var merged = [];
    for (var i = 0; i < out.length; i++) {
      var cur = out[i], next = out[i + 1];
      /* Join words broken by a line break or an invisible character. */
      if (next) {
        var gap0 = text.slice(cur.e, next.s);
        if (/^[\u00AD\u200B-\u200D\uFEFF]+$/.test(gap0) ||
            (/^-[ \t]*\r?\n[ \t]*$/.test(gap0) && /^\p{L}+$/u.test(cur.t) && /^\p{L}+$/u.test(next.t))) {
          merged.push({ raw: text.slice(cur.s, next.e), s: cur.s, e: next.e, t: cur.t + next.t });
          i++;
          continue;
        }
      }
      if (next && /^[ap]$/.test(cur.t) && next.t === 'm') {
        var gap = text.slice(cur.e, next.s);
        if (/^[.\s]{1,3}$/.test(gap) && gap.indexOf('.') !== -1) {
          merged.push({ raw: text.slice(cur.s, next.e), s: cur.s, e: next.e, t: cur.t + 'm' });
          i++;
          continue;
        }
      }
      merged.push(cur);
    }
    return merged;
  }

  function tokenWords(text) {
    return tokenize(text).map(function (t) { return t.t; });
  }

  function wordCount(text) {
    return tokenWords(text).length;
  }

  function clampWords(text, max) {
    var lines = text.split(/\r?\n/);
    var kept = [];
    var count = 0;
    for (var i = 0; i < lines.length; i++) {
      var w = wordCount(lines[i]);
      if (kept.length && count + w > max) break;
      if (!kept.length && w > max) { kept.push(lines[i]); count = w; break; }
      kept.push(lines[i]);
      count += w;
    }
    var out = kept.join('\n');
    if (wordCount(out) > max * 1.6) {
      var toks = tokenize(out);
      if (toks.length > max) out = out.slice(0, toks[max - 1].e);
    }
    return out;
  }

  function findTokenRange(tokens, want) {
    if (!want || !want.length) return null;
    for (var i = 0; i + want.length <= tokens.length; i++) {
      var ok = true;
      for (var j = 0; j < want.length; j++) {
        if (tokens[i + j].t !== want[j]) { ok = false; break; }
      }
      if (ok) {
        return { s: tokens[i].s, e: tokens[i + want.length - 1].e, i: i, n: want.length };
      }
    }
    return null;
  }

  function seqContains(hay, needle) {
    if (!needle.length) return true;
    for (var i = 0; i + needle.length <= hay.length; i++) {
      var ok = true;
      for (var j = 0; j < needle.length; j++) {
        if (hay[i + j] !== needle[j]) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }

  /* True if the quote really exists in the chunk. */
  function containsQuote(chunk, quote) {
    var q = String(quote == null ? '' : quote).trim();
    if (!q) return false;
    var a = normalize(chunk).toLowerCase();
    var b = normalize(q).toLowerCase();
    if (b && a.indexOf(b) !== -1) return true;
    return seqContains(tokenWords(chunk), tokenWords(q));
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  root.SCMNormalize = {
    normalize: normalize,
    tokenize: tokenize,
    tokenWords: tokenWords,
    wordCount: wordCount,
    clampWords: clampWords,
    findTokenRange: findTokenRange,
    containsQuote: containsQuote,
    escapeHtml: escapeHtml
  };
})(window);
