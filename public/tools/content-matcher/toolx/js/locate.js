/* Locate the matching part of the reference, then split the page into passages. */
(function (root) {
  'use strict';
  var N = root.SCMNormalize;

  function densestCluster(hits, gap, span) {
    hits.sort(function (a, b) { return a - b; });
    var best = { count: 0, start: 0, end: 0 };
    var i = 0;
    for (var j = 0; j < hits.length; j++) {
      while (hits[j] - hits[i] > gap) i++;
      if (j - i + 1 > best.count) {
        best = { count: j - i + 1, start: hits[i], end: hits[j] + span };
      }
    }
    return best;
  }

  function locateWindow(refText, webText) {
    if (!refText || !webText) return null;
    var refLines = String(refText).split(/\r?\n/);
    var flat = [];
    var lineOf = [];
    refLines.forEach(function (line, li) {
      N.tokenize(line).forEach(function (tok) {
        flat.push(tok.t);
        lineOf.push(li);
      });
    });
    var webToks = N.tokenWords(webText);
    if (!flat.length || !webToks.length) return null;

    var hits = [];
    var bestN = 3;
    var sizes = [5, 4, 3, 2];
    for (var si = 0; si < sizes.length; si++) {
      var n = sizes[si];
      if (flat.length < n || webToks.length < n) continue;
      bestN = n;
      hits = [];
      var index = new Map();
      for (var i = 0; i + n <= flat.length; i++) {
        var key = flat.slice(i, i + n).join(' ');
        var arr = index.get(key);
        if (!arr) { arr = []; index.set(key, arr); }
        if (arr.length < 8) arr.push(i);
      }
      for (var w = 0; w + n <= webToks.length; w++) {
        var found = index.get(webToks.slice(w, w + n).join(' '));
        if (found) {
          for (var k = 0; k < found.length; k++) hits.push(found[k]);
        }
      }
      var need = Math.max(1, Math.min(4, Math.floor(webToks.length / 60)));
      if (hits.length >= need) break;
    }
    if (!hits.length) return null;

    var cluster = densestCluster(hits, 500, bestN);
    var startLine = lineOf[Math.min(Math.max(cluster.start, 0), lineOf.length - 1)];
    var endLine = lineOf[Math.min(flat.length - 1, Math.max(cluster.end - 1, 0))];
    var from = Math.max(0, startLine - 1);
    var to = Math.min(refLines.length - 1, endLine + 1);

    return {
      text: refLines.slice(from, to + 1).join('\n'),
      startLine: from,
      endLine: to,
      totalLines: refLines.length,
      matchedWords: cluster.count,
      windowWords: flat.length ? N.wordCount(refLines.slice(from, to + 1).join('\n')) : 0
    };
  }

  function splitLong(text, max) {
    max = max || 230;
    var sentences = String(text).split(/(?<=[.!?])\s+|\n+/).filter(function (s) { return s.trim(); });
    var out = [];
    var buf = [];
    var count = 0;
    for (var i = 0; i < sentences.length; i++) {
      var w = N.wordCount(sentences[i]);
      if (count + w > max && buf.length) {
        out.push(buf.join(' '));
        buf = [buf[buf.length - 1]];
        count = N.wordCount(buf[0]);
      }
      buf.push(sentences[i]);
      count += w;
    }
    if (buf.length) out.push(buf.join(' '));
    return out;
  }

  function splitPassages(text) {
    var trimmed = String(text || '').trim();
    if (!trimmed) return [];
    var blocks = trimmed.split(/\n\s*\n+/).map(function (b) { return b.trim(); }).filter(Boolean);
    var grouped = [];
    var buf = '';
    blocks.forEach(function (b) {
      if (!buf) { buf = b; return; }
      var w = N.wordCount(buf);
      if (w < 15 && w + N.wordCount(b) <= 150) { buf += '\n\n' + b; return; }
      grouped.push(buf);
      buf = b;
    });
    if (buf) grouped.push(buf);

    var chunks = [];
    grouped.forEach(function (b) {
      if (N.wordCount(b) <= 260) chunks.push(b);
      else splitLong(b).forEach(function (c) { chunks.push(c); });
    });
    return chunks.length ? chunks : [trimmed];
  }

  root.SCMLocate = { locateWindow: locateWindow, splitPassages: splitPassages, splitLong: splitLong };
})(window);
