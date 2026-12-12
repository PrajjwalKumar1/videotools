/* UI wiring: inputs, pipeline, rendering and export. */
(function () {
  'use strict';
  var N = window.SCMNormalize;
  var L = window.SCMLocate;
  var D = window.SCMDiff;
  var AI = window.SCMAI;
  var Ingest = window.SCMIngest;
  var Store = window.SCMStore;

  var LS = {
    ref: 'scm.reference.v1',
    label: 'scm.pageLabel.v1',
    settings: 'scm.settings.v1',
    mode: 'scm.mode.v1',
    geminiKey: 'scm.key.gemini.v1',
    groqKey: 'scm.key.groq.v1'
  };
  var DEFAULTS = {
    provider: 'gemini',
    strictness: 'normal',
    gemini: { key: '', model: 'gemini-3.5-flash-lite' },
    groq: { key: '', model: 'openai/gpt-oss-120b' }
  };

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    fileInput: $('file-input'), refText: $('ref-text'), refStatus: $('ref-status'), refCount: $('ref-count'),
    webText: $('web-text'), webStatus: $('web-status'), webCount: $('web-count'), pageLabel: $('page-label'),
    compare: $('btn-compare'), cancel: $('btn-cancel'), clearRef: $('btn-clear-ref'),
    progressWrap: $('progress-wrap'), progressText: $('progress-text'), progressBar: $('progress-bar'),
    summary: $('summary'), notices: $('notices'), results: $('results'),
    fileView: $('file-view'), webView: $('web-view'), issueList: $('issue-list'),
    greyWrap: $('grey-wrap'), greyList: $('grey-list'), issuesTitle: $('issues-title'),
    copy: $('btn-copy'), csv: $('btn-csv'), settings: $('btn-settings'), dialog: $('settings-dialog')
  };

  function loadSettings() {
    var saved = {};
    try { saved = JSON.parse(Store.get(LS.settings) || '{}') || {}; } catch (e) { saved = {}; }
    var out = JSON.parse(JSON.stringify(DEFAULTS));
    if (saved.provider === 'groq' || saved.provider === 'gemini') out.provider = saved.provider;
    if (saved.strictness === 'strict' || saved.strictness === 'normal') out.strictness = saved.strictness;
    ['gemini', 'groq'].forEach(function (name) {
      var s = saved[name] || {};
      if (typeof s.key === 'string') out[name].key = s.key;
      if (typeof s.model === 'string' && s.model.trim()) out[name].model = s.model.trim();
    });
    /* Each key also has a plain copy, in case the settings JSON breaks. */
    if (!out.gemini.key) out.gemini.key = Store.get(LS.geminiKey) || '';
    if (!out.groq.key) out.groq.key = Store.get(LS.groqKey) || '';
    return out;
  }

  var state = {
    mode: Store.get(LS.mode) === 'fast' ? 'fast' : 'smart',
    settings: loadSettings(),
    running: false,
    cancelled: false,
    controller: null,
    aiChecked: false,
    issues: [],
    grey: [],
    notes: [],
    fileText: '',
    webText: '',
    label: ''
  };

  /* ---------- settings ---------- */

  function updateKeyState() {
    var node = $('key-state');
    if (!node) return;
    var s = state.settings;
    var say = function (name, key) {
      return key ? name + ' key saved (ends ' + key.slice(-4) + ')' : name + ' key not set';
    };
    node.textContent = 'This browser has: ' + say('Gemini', s.gemini.key) + '; ' + say('Groq', s.groq.key) + '.';
  }

  function openSettings() {
    $('set-provider').value = state.settings.provider;
    $('set-gemini-key').value = state.settings.gemini.key;
    $('set-gemini-model').value = state.settings.gemini.model;
    $('set-groq-key').value = state.settings.groq.key;
    $('set-groq-model').value = state.settings.groq.model;
    $('set-strictness').value = state.settings.strictness;
    updateKeyState();
    el.dialog.showModal();
  }

  function readSettingsForm() {
    return {
      provider: $('set-provider').value === 'groq' ? 'groq' : 'gemini',
      strictness: $('set-strictness').value === 'strict' ? 'strict' : 'normal',
      gemini: {
        key: $('set-gemini-key').value.trim(),
        model: $('set-gemini-model').value.trim() || DEFAULTS.gemini.model
      },
      groq: {
        key: $('set-groq-key').value.trim(),
        model: $('set-groq-model').value.trim() || DEFAULTS.groq.model
      }
    };
  }

  function saveSettings() {
    state.settings = readSettingsForm();
    /* A full or blocked localStorage must not throw here: the key is also kept in IndexedDB. */
    Store.set(LS.settings, JSON.stringify(state.settings));
    Store.set(LS.geminiKey, state.settings.gemini.key);
    Store.set(LS.groqKey, state.settings.groq.key);
    updateKeyState();
    return state.settings;
  }

  var settingsTimer = null;
  function saveSettingsSoon() {
    clearTimeout(settingsTimer);
    settingsTimer = setTimeout(saveSettings, 300);
  }

  function testAi() {
    var button = $('btn-test-ai');
    var out = $('test-result');
    var settings = saveSettings();
    var providerName = settings.provider === 'groq' ? 'Groq' : 'Google Gemini';
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 45000);

    out.className = 'hint';
    out.textContent = 'Calling ' + providerName + '...';
    button.disabled = true;

    AI.testConnection(settings, controller.signal).then(function (res) {
      var seconds = (res.ms / 1000).toFixed(1);
      out.className = 'hint ok';
      out.textContent = res.warning
        ? 'Connected to ' + providerName + ' (' + res.model + ') in ' + seconds + ' s. ' + res.warning
        : 'Connected to ' + providerName + ' (' + res.model + ') in ' + seconds + ' s. The key and model work.';
    }).catch(function (err) {
      out.className = 'hint err';
      out.textContent = 'Not connected. ' + AI.friendlyError(err);
    }).then(function () {
      clearTimeout(timer);
      button.disabled = false;
    });
  }

  function apiKey() {
    var s = state.settings;
    return (s.provider === 'groq' ? s.groq.key : s.gemini.key) || s.gemini.key || s.groq.key;
  }

  /* ---------- mode ---------- */

  function setMode(mode) {
    state.mode = mode === 'fast' ? 'fast' : 'smart';
    Store.set(LS.mode, state.mode);
    Array.prototype.forEach.call(document.querySelectorAll('.seg'), function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === state.mode);
    });
  }

  /* ---------- inputs ---------- */

  function updateCounts() {
    var refWords = N.wordCount(el.refText.value);
    var webWords = N.wordCount(el.webText.value);
    el.refCount.textContent = refWords ? refWords + ' words' : '';
    el.webCount.textContent = webWords ? webWords + ' words' : '';
    el.refStatus.textContent = refWords ? 'Reference loaded (' + refWords + ' words)' : 'No reference yet';
  }

  var saveTimer = null;
  function saveReferenceSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      Store.set(LS.ref, el.refText.value);
    }, 400);
  }

  function setReference(text, note) {
    el.refText.value = text || '';
    updateCounts();
    saveReferenceSoon();
    if (note) el.refStatus.textContent = note;
  }

  /* ---------- progress ---------- */

  function showProgress(text, pct) {
    el.progressWrap.hidden = false;
    el.progressText.textContent = text;
    el.progressBar.style.width = Math.max(0, Math.min(100, pct || 0)) + '%';
  }

  function hideProgress() {
    el.progressWrap.hidden = true;
    el.progressBar.style.width = '0%';
  }

  /* ---------- diff helpers ---------- */

  function buildDiff(fileText, webText) {
    var fileTok = N.tokenize(fileText);
    var webTok = N.tokenize(webText);
    var fileWords = fileTok.map(function (t) { return t.t; });
    var webWords = webTok.map(function (t) { return t.t; });
    var clusters = D.realClusters(D.clusters(fileWords, webWords), fileWords, webWords);
    return { fileText: fileText, webText: webText, fileTok: fileTok, webTok: webTok, clusters: clusters };
  }

  /* Show a little context around a change so the quote reads as words, not single tokens. */
  function rangeOf(tokens, idx) {
    if (!idx.length) return null;
    var from = Math.max(0, idx[0] - 2);
    var to = Math.min(tokens.length - 1, idx[idx.length - 1] + 1);
    if (to - from + 1 > 25) {
      from = Math.max(0, idx[0] - 1);
      to = Math.min(tokens.length - 1, idx[idx.length - 1] + 1);
    }
    if (to - from + 1 > 25) to = from + 24;
    return { s: tokens[from].s, e: tokens[to].e, i: from, n: to - from + 1 };
  }

  function clusterItem(cluster, diff, source, index) {
    var fileRange = rangeOf(diff.fileTok, cluster.del);
    var webRange = rangeOf(diff.webTok, cluster.add);
    var fileQuote = fileRange ? diff.fileText.slice(fileRange.s, fileRange.e) : '';
    var webQuote = webRange ? diff.webText.slice(webRange.s, webRange.e) : '';
    var type = 'changed';
    var severity = 'medium';
    if (!cluster.add.length) { type = 'missing_on_website'; severity = 'high'; }
    if (!cluster.del.length) { type = 'extra_on_website'; severity = 'high'; }
    return {
      id: source + '-' + index,
      source: source,
      type: type,
      severity: severity,
      file_quote: fileQuote,
      website_quote: webQuote,
      reason: source === 'fast' ? 'Words differ here (fast check).' : 'The AI did not explain this difference.',
      fileRange: fileRange,
      webRange: webRange
    };
  }

  /* ---------- checks ---------- */

  function fastCheck() {
    var diff = buildDiff(state.fileText, state.webText);
    var issues = [];
    diff.clusters.forEach(function (c, idx) {
      if (issues.length >= 80) return;
      issues.push(clusterItem(c, diff, 'fast', idx));
    });
    state.issues = issues;
    state.aiChecked = false;
    if (issues.length >= 80) {
      state.notes.push({ kind: 'grey', text: 'The fast check stops at 80 differences. Use the smart check for a short list of real problems.' });
    }
  }

  function shortText(s, words) {
    var list = String(s).split(/\s+/).filter(Boolean).slice(0, words || 8);
    return list.join(' ') + (String(s).split(/\s+/).filter(Boolean).length > (words || 8) ? '...' : '');
  }

  async function smartCheck(win, web) {
    var settings = state.settings;
    var passages = L.splitPassages(web);
    var pairs = [];
    var noRef = [];

    passages.forEach(function (p) {
      var loc = L.locateWindow(win.text, p);
      if (!loc) { noRef.push(p); return; }
      pairs.push({ web: N.clampWords(p, 250), ref: N.clampWords(loc.text, 250) });
    });

    if (noRef.length) {
      state.notes.push({
        kind: 'grey',
        text: 'The file has no content for ' + noRef.length + ' part(s) of this page, starting with "' + shortText(noRef[0]) + '". No comparison was made for those parts.'
      });
    }

    if (!pairs.length) {
      state.notes.push({ kind: 'grey', text: 'The page text does not match the reference part, so no AI comparison was done.' });
      state.issues = [];
      state.aiChecked = true;
      return;
    }

    state.issues = [];
    state.aiChecked = true;
    state.controller = new AbortController();
    var found = [];
    var unchecked = 0;
    var lastError = '';

    for (var i = 0; i < pairs.length; i++) {
      if (state.cancelled) break;
      showProgress('Checking part ' + (i + 1) + ' of ' + pairs.length + '...', (i / pairs.length) * 100);
      var pair = pairs[i];
      try {
        var answer = await AI.askWithFailover(
          settings,
          AI.SYSTEM_PROMPT,
          AI.buildUserMessage(state.label, pair.ref, pair.web),
          state.controller.signal
        );
        AI.verifyIssues(answer.issues, pair.ref, pair.web).forEach(function (issue) { found.push(issue); });
      } catch (err) {
        if (err && err.name === 'AbortError') {
          state.notes.push({ kind: 'grey', text: 'The check was cancelled before it finished.' });
          break;
        }
        unchecked++;
        lastError = err && err.message ? err.message : 'unknown error';
      }
    }

    state.issues = dropFalseMissing(AI.mergeIssues(found), state.fileText, state.webText);
    if (settings.strictness === 'strict') {
      state.issues = state.issues.filter(function (x) { return x.severity !== 'low'; });
    }
    if (state.cancelled) {
      state.notes.push({ kind: 'grey', text: 'Result is partial: the check was cancelled.' });
    }
    if (unchecked) {
      state.notes.push({
        kind: 'warn',
        text: unchecked + ' part(s) could not be checked by the AI (' + lastError + '). Those parts appear in the manual list below.'
      });
    }
  }

  /* The same words on the other side are never a missing or extra text. */
  function dropFalseMissing(issues, fileText, webText) {
    return issues.filter(function (issue) {
      if (issue.type === 'missing_on_website' && issue.file_quote &&
          N.containsQuote(webText, issue.file_quote)) return false;
      if (issue.type === 'extra_on_website' && issue.website_quote &&
          N.containsQuote(fileText, issue.website_quote)) return false;
      return true;
    });
  }

  async function runCompare() {
    if (state.running) return;
    var refText = el.refText.value.trim();
    var web = el.webText.value.trim();
    state.label = el.pageLabel.value.trim();
    state.notes = [];
    state.issues = [];
    state.grey = [];
    state.aiChecked = false;
    Store.set(LS.label, state.label);

    if (!refText || !web) {
      state.fileText = '';
      state.webText = '';
      state.notes.push({ kind: 'warn', text: 'Add the reference file and the website text first.' });
      render();
      return;
    }

    state.running = true;
    state.cancelled = false;
    el.compare.disabled = true;
    showProgress('Finding the matching part of the file...', 0);

    try {
      var win = L.locateWindow(refText, web);
      if (!win) {
        state.fileText = refText;
        state.webText = web;
        state.notes.push({ kind: 'grey', text: 'No reference found. The file has no content that matches this page.' });
        return;
      }

      state.fileText = win.text;
      state.webText = web;
      var totalLines = win.totalLines || 1;
      var windowLines = win.endLine - win.startLine + 1;
      if (totalLines > 25 && windowLines / totalLines < 0.5) {
        state.notes.push({
          kind: 'grey',
          text: 'This page matches only part of the file (lines ' + (win.startLine + 1) + ' to ' + (win.endLine + 1) + ' of ' + totalLines + '). The rest of the file is not on this page.'
        });
      }

      if (state.mode === 'fast') {
        fastCheck();
        return;
      }

      if (!apiKey()) {
        state.notes.push({ kind: 'warn', text: 'No API key set. Add a Gemini key in Settings. The fast check result is shown below.' });
        fastCheck();
        return;
      }

      await smartCheck(win, web);
      if (!state.cancelled) showProgress('Done', 100);
    } catch (err) {
      state.notes.push({ kind: 'warn', text: 'The check stopped: ' + (err && err.message ? err.message : 'unknown error') });
    } finally {
      state.running = false;
      state.cancelled = false;
      el.compare.disabled = false;
      hideProgress();
      render();
    }
  }

  /* ---------- rendering ---------- */

  function renderNotices() {
    if (!state.notes.length) { el.notices.hidden = true; el.notices.innerHTML = ''; return; }
    el.notices.hidden = false;
    el.notices.innerHTML = state.notes.map(function (n) {
      return '<div class="notice ' + (n.kind === 'warn' ? 'warn' : '') + '">' + N.escapeHtml(n.text) + '</div>';
    }).join('');
  }

  function renderSummary() {
    var counts = { high: 0, medium: 0, low: 0 };
    state.issues.forEach(function (i) { counts[i.severity] = (counts[i.severity] || 0) + 1; });
    var total = state.issues.length;
    var html = '';
    html += '<span class="chip ' + (total ? '' : 'ok') + '">' + (total ? total + ' issue' + (total === 1 ? '' : 's') : 'No issues found') + '</span>';
    if (counts.high) html += '<span class="chip high">' + counts.high + ' high</span>';
    if (counts.medium) html += '<span class="chip medium">' + counts.medium + ' medium</span>';
    if (counts.low) html += '<span class="chip low">' + counts.low + ' low</span>';
    if (state.grey.length) html += '<span class="chip">' + state.grey.length + ' to check manually</span>';
    html += '<span class="chip">' + (state.mode === 'smart' && state.aiChecked ? 'Smart check' : 'Fast check') +
      (state.label ? ' | ' + N.escapeHtml(state.label) : '') + '</span>';
    el.summary.hidden = false;
    el.summary.innerHTML = html;
  }

  function renderView(container, text, ranges, cls) {
    ranges = ranges.filter(function (r) { return r && r.e > r.s; })
      .sort(function (a, b) { return a.s - b.s; });
    var html = '';
    var pos = 0;
    var i = 0;
    while (i < ranges.length) {
      var cur = { s: ranges[i].s, e: ranges[i].e, ids: [ranges[i].id] };
      i++;
      while (i < ranges.length && ranges[i].s <= cur.e) {
        cur.e = Math.max(cur.e, ranges[i].e);
        cur.ids.push(ranges[i].id);
        i++;
      }
      if (cur.s < pos) cur.s = pos;
      if (cur.s > pos) html += N.escapeHtml(text.slice(pos, cur.s));
      if (cur.e > cur.s) {
        html += '<mark class="' + cls + '" data-ids="' + cur.ids.join(' ') + '">' +
          N.escapeHtml(text.slice(cur.s, cur.e)) + '</mark>';
      }
      pos = Math.max(pos, cur.e);
    }
    html += N.escapeHtml(text.slice(pos));
    container.innerHTML = html || '<span class="hint">(empty)</span>';
  }

  var TYPE_LABEL = {
    changed: 'Changed',
    missing_on_website: 'Missing on website',
    extra_on_website: 'Extra on website',
    possible_typo_in_file: 'Possible typo in file',
    possible_typo_on_website: 'Possible typo on website'
  };

  function renderCards() {
    if (!state.issues.length) {
      el.issuesTitle.textContent = 'Issues (none)';
      el.issueList.innerHTML = '<p class="hint">No real content differences were found in the compared parts.</p>';
      return;
    }
    el.issuesTitle.textContent = 'Issues';
    el.issueList.innerHTML = state.issues.map(function (issue) {
      var quote = function (label, value) {
        if (!value) return '<p><span class="label">' + label + '</span><em>nothing on this side</em></p>';
        return '<p><span class="label">' + label + '</span><q>' + N.escapeHtml(value) + '</q></p>';
      };
      return '<article class="card sev-' + issue.severity + '" data-issue-id="' + issue.id + '">' +
        '<header>' +
        '<span class="badge">' + N.escapeHtml(TYPE_LABEL[issue.type] || issue.type) + '</span>' +
        '<span class="badge sev-' + issue.severity + '">' + issue.severity + '</span>' +
        (state.label ? '<span class="page-label">' + N.escapeHtml(state.label) + '</span>' : '') +
        '</header>' +
        '<p class="reason">' + N.escapeHtml(issue.reason) + '</p>' +
        '<div class="quotes">' + quote('File:', issue.file_quote) + quote('Website:', issue.website_quote) + '</div>' +
        '</article>';
    }).join('');
  }

  function renderGrey() {
    if (!state.grey.length) { el.greyWrap.hidden = true; el.greyList.innerHTML = ''; return; }
    el.greyWrap.hidden = false;
    el.greyList.innerHTML = state.grey.map(function (item) {
      var parts = [];
      if (item.file_quote) parts.push('<strong>File:</strong> ' + N.escapeHtml(item.file_quote));
      if (item.website_quote) parts.push('<strong>Website:</strong> ' + N.escapeHtml(item.website_quote));
      return '<li data-grey-id="' + item.id + '">' + parts.join(' &rarr; ') +
        ' <span class="where">(' + (TYPE_LABEL[item.type] || item.type) + ')</span></li>';
    }).join('');
  }

  function computeGrey(diff, coveredFile, coveredWeb) {
    var out = [];
    diff.clusters.forEach(function (c, idx) {
      if (out.length >= 100) return;
      var covered = c.del.some(function (i) { return coveredFile.has(i); }) ||
        c.add.some(function (i) { return coveredWeb.has(i); });
      if (covered) return;
      out.push(clusterItem(c, diff, 'grey', idx));
    });
    return out;
  }

  function render() {
    renderNotices();
    if (!state.fileText || !state.webText) {
      el.results.hidden = true;
      el.summary.hidden = true;
      hideProgress();
      return;
    }

    var diff = buildDiff(state.fileText, state.webText);
    var fileRanges = [];
    var webRanges = [];
    var coveredFile = new Set();
    var coveredWeb = new Set();

    state.issues.forEach(function (issue, idx) {
      if (!issue.id) issue.id = 'iss-' + idx;
      var fq = N.tokenWords(issue.file_quote);
      var wq = N.tokenWords(issue.website_quote);
      issue.fileRange = fq.length ? N.findTokenRange(diff.fileTok, fq) : null;
      issue.webRange = wq.length ? N.findTokenRange(diff.webTok, wq) : null;
      if (issue.fileRange) {
        fileRanges.push({ s: issue.fileRange.s, e: issue.fileRange.e, id: issue.id });
        for (var i = 0; i < issue.fileRange.n; i++) coveredFile.add(issue.fileRange.i + i);
      }
      if (issue.webRange) {
        webRanges.push({ s: issue.webRange.s, e: issue.webRange.e, id: issue.id });
        for (var j = 0; j < issue.webRange.n; j++) coveredWeb.add(issue.webRange.i + j);
      }
    });

    state.grey = (state.aiChecked && state.mode === 'smart') ? computeGrey(diff, coveredFile, coveredWeb) : [];
    state.grey.forEach(function (item) {
      if (item.fileRange) fileRanges.push({ s: item.fileRange.s, e: item.fileRange.e, id: item.id });
      if (item.webRange) webRanges.push({ s: item.webRange.s, e: item.webRange.e, id: item.id });
    });

    el.results.hidden = false;
    renderSummary();
    renderView(el.fileView, state.fileText, fileRanges, 'file-mark');
    renderView(el.webView, state.webText, webRanges, 'web-mark');
    renderCards();
    renderGrey();
  }

  function clearMarks() {
    Array.prototype.forEach.call(document.querySelectorAll('mark.active'), function (m) {
      m.classList.remove('active');
    });
  }

  function jumpTo(id) {
    clearMarks();
    var marks = Array.prototype.slice.call(document.querySelectorAll('mark[data-ids]')).filter(function (m) {
      return (m.getAttribute('data-ids') || '').split(' ').indexOf(id) !== -1;
    });
    if (!marks.length) return;
    marks.forEach(function (m) { m.classList.add('active'); });
    marks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ---------- export ---------- */

  function issueLines() {
    var header = ['Smart Content Matcher', state.label ? 'Page: ' + state.label : 'Page: (no label)',
      state.mode === 'smart' && state.aiChecked ? 'Mode: Smart check' : 'Mode: Fast check',
      'Issues: ' + state.issues.length, ''];
    var body = state.issues.map(function (issue, idx) {
      return (idx + 1) + '. [' + issue.severity.toUpperCase() + '] ' + (TYPE_LABEL[issue.type] || issue.type) + '\n' +
        '   File: ' + (issue.file_quote || '(nothing)') + '\n' +
        '   Website: ' + (issue.website_quote || '(nothing)') + '\n' +
        '   Reason: ' + issue.reason;
    });
    var grey = state.grey.length ? ['', 'To check manually: ' + state.grey.length + ' difference(s).'] : [];
    return header.concat(body, grey).join('\n');
  }

  function copyReport() {
    var text = issueLines();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        el.copy.textContent = 'Copied';
        setTimeout(function () { el.copy.textContent = 'Copy issue list'; }, 1500);
      }, function () { window.prompt('Copy the text below:', text); });
    } else {
      window.prompt('Copy the text below:', text);
    }
  }

  function downloadCsv() {
    var rows = [['page label', 'severity', 'type', 'file text', 'website text', 'reason']];
    state.issues.forEach(function (issue) {
      rows.push([state.label, issue.severity, TYPE_LABEL[issue.type] || issue.type,
        issue.file_quote, issue.website_quote, issue.reason]);
    });
    var csv = '\ufeff' + rows.map(function (row) {
      return row.map(function (cell) {
        return '"' + String(cell == null ? '' : cell).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'content-match-' + (state.label || 'page').replace(/[^\w-]+/g, '-').toLowerCase() + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- events ---------- */

  Array.prototype.forEach.call(document.querySelectorAll('.seg'), function (btn) {
    btn.addEventListener('click', function () { setMode(btn.getAttribute('data-mode')); });
  });

  el.compare.addEventListener('click', runCompare);
  el.cancel.addEventListener('click', function () {
    state.cancelled = true;
    if (state.controller) state.controller.abort();
  });

  el.fileInput.addEventListener('change', function () {
    var file = el.fileInput.files && el.fileInput.files[0];
    if (!file) return;
    el.refStatus.textContent = 'Reading ' + file.name + '...';
    Ingest.readFile(file).then(function (text) {
      if (!text || !text.trim()) {
        el.refStatus.textContent = 'The file has no text. Try a paste.';
        return;
      }
      setReference(text, 'Reference loaded from ' + file.name);
      updateCounts();
    }).catch(function (err) {
      el.refStatus.textContent = err && err.message ? err.message : 'Could not read the file.';
    });
    el.fileInput.value = '';
  });

  el.refText.addEventListener('input', function () {
    updateCounts();
    saveReferenceSoon();
  });

  el.clearRef.addEventListener('click', function () {
    el.refText.value = '';
    Store.remove(LS.ref);
    updateCounts();
    state.fileText = '';
    el.results.hidden = true;
    el.summary.hidden = true;
    state.notes = [];
    renderNotices();
  });

  var webTimer = null;
  el.webText.addEventListener('input', updateCounts);
  el.webText.addEventListener('paste', function () {
    clearTimeout(webTimer);
    webTimer = setTimeout(function () {
      updateCounts();
      if (el.refText.value.trim() && el.webText.value.trim()) runCompare();
    }, 300);
  });

  el.pageLabel.addEventListener('input', function () {
    Store.set(LS.label, el.pageLabel.value.trim());
  });

  el.settings.addEventListener('click', openSettings);
  $('btn-settings-cancel').addEventListener('click', function () { el.dialog.close(); });
  $('btn-test-ai').addEventListener('click', testAi);
  /* Save as the key is typed, so a closed window or a reload keeps it. */
  $('settings-form').addEventListener('input', saveSettingsSoon);
  $('settings-form').addEventListener('change', saveSettingsSoon);
  $('settings-form').addEventListener('submit', function (event) {
    event.preventDefault();
    clearTimeout(settingsTimer);
    saveSettings();
    el.dialog.close();
  });

  $('btn-forget-keys').addEventListener('click', function () {
    state.settings.gemini.key = '';
    state.settings.groq.key = '';
    Store.remove(LS.settings);
    Store.remove(LS.geminiKey);
    Store.remove(LS.groqKey);
    $('set-gemini-key').value = '';
    $('set-groq-key').value = '';
    saveSettings();
    $('test-result').className = 'hint';
    $('test-result').textContent = 'Saved keys were removed from this browser.';
  });

  el.copy.addEventListener('click', copyReport);
  el.csv.addEventListener('click', downloadCsv);

  el.issueList.addEventListener('click', function (event) {
    var card = event.target.closest('.card');
    if (card) jumpTo(card.getAttribute('data-issue-id'));
  });

  el.greyList.addEventListener('click', function (event) {
    var li = event.target.closest('li[data-grey-id]');
    if (li) jumpTo(li.getAttribute('data-grey-id'));
  });

  /* ---------- start ---------- */

  (function init() {
    setMode(state.mode);
    setReference(Store.get(LS.ref) || '', '');
    el.pageLabel.value = Store.get(LS.label) || '';
    updateCounts();
    if (!Store) return;

    /* If localStorage was cleared or full, copy the saved settings back from IndexedDB. */
    Store.hydrate([LS.settings, LS.geminiKey, LS.groqKey, LS.mode]).then(function (restored) {
      if (!Object.keys(restored).length) return;
      state.settings = loadSettings();
      if (restored[LS.mode]) setMode(restored[LS.mode]);
      if (!el.dialog.open) $('test-result').textContent = '';
      updateKeyState();
    });
  })();
})();
