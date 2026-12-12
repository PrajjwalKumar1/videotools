/* Word diff used by the fast check and as the safety net. */
(function (root) {
  'use strict';

  function ops(a, b) {
    var start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    var endA = a.length, endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    var A = a.slice(start, endA);
    var B = b.slice(start, endB);
    var out = [];
    for (var p = 0; p < start; p++) out.push({ type: 'same', a: p, b: p });

    if (A.length * B.length > 4000000) {
      A.forEach(function (_, i) { out.push({ type: 'del', a: start + i }); });
      B.forEach(function (_, i) { out.push({ type: 'add', b: start + i }); });
    } else {
      var n = A.length, m = B.length;
      var dp = new Uint32Array((n + 1) * (m + 1));
      for (var i = n - 1; i >= 0; i--) {
        for (var j = m - 1; j >= 0; j--) {
          dp[i * (m + 1) + j] = A[i] === B[j]
            ? dp[(i + 1) * (m + 1) + j + 1] + 1
            : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1]);
        }
      }
      var x = 0, y = 0;
      while (x < n && y < m) {
        if (A[x] === B[y]) {
          out.push({ type: 'same', a: start + x, b: start + y });
          x++; y++;
        } else if (dp[(x + 1) * (m + 1) + y] >= dp[x * (m + 1) + y + 1]) {
          out.push({ type: 'del', a: start + x });
          x++;
        } else {
          out.push({ type: 'add', b: start + y });
          y++;
        }
      }
      while (x < n) { out.push({ type: 'del', a: start + x }); x++; }
      while (y < m) { out.push({ type: 'add', b: start + y }); y++; }
    }
    for (var q = endA; q < a.length; q++) out.push({ type: 'same', a: q, b: endB + (q - endA) });
    return out;
  }

  /* Groups of neighbouring changes with the token indexes on both sides. */
  function clusters(aWords, bWords) {
    var list = ops(aWords, bWords);
    var result = [];
    var cur = null;
    list.forEach(function (op) {
      if (op.type === 'same') { cur = null; return; }
      if (!cur) { cur = { del: [], add: [] }; result.push(cur); }
      if (op.type === 'del') cur.del.push(op.a);
      else cur.add.push(op.b);
    });
    return result;
  }

  function hasSeq(hay, needle) {
    if (!needle.length || needle.length > hay.length) return false;
    for (var i = 0; i + needle.length <= hay.length; i++) {
      var ok = true;
      for (var j = 0; j < needle.length; j++) {
        if (hay[i + j] !== needle[j]) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }

  /*
    A long change is not a real difference when the moved words are still
    present on the other side (a repeated sentence, a reordered block, a
    line break that shifts the matching). Small wording changes are kept.
  */
  function isMovedNoise(cluster, aWords, bWords) {
    if (cluster.del.length + cluster.add.length < 6) return false;
    var gone = cluster.del.map(function (i) { return aWords[i]; });
    var added = cluster.add.map(function (i) { return bWords[i]; });
    if (gone.length && hasSeq(bWords, gone)) return true;
    if (added.length && hasSeq(aWords, added)) return true;
    return false;
  }

  /* Real differences only: drop the moved/duplicate noise clusters. */
  function realClusters(clusters, aWords, bWords) {
    return clusters.filter(function (c) { return !isMovedNoise(c, aWords, bWords); });
  }

  root.SCMDiff = { ops: ops, clusters: clusters, realClusters: realClusters, isMovedNoise: isMovedNoise };
})(window);
