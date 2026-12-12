/* AI layer: prompt, provider calls, retry/failover, verification and merge. */
(function (root) {
  'use strict';
  var N = root.SCMNormalize;

  var SYSTEM_PROMPT = [
    'You are a meticulous proofreader comparing a WEBSITE passage against its REFERENCE passage.',
    'The REFERENCE is the source of truth, but say so when the reference itself looks wrong.',
    '',
    'REPORT: wrong or missing facts (dates, days, times incl. AM/PM, venues, rooms, fees, deadlines, numbers, class ranges, phone digits, emails, URLs, names, designations, event and theme names); a sentence, bullet or table row present on only one side; wording changes that alter meaning or tone (for example "will" vs "would", an added phrase); order changes in schedules; an obvious typo on either side that causes a mismatch.',
    'IGNORE: punctuation-only differences, quote and dash styles, spacing, line breaks, bullets vs numbering, markdown symbols, case in headings, "a.m." vs "AM", "19th" vs superscript "19th" when the value is the same, phone number formatting with identical digits, editor notes in the reference (Img Link, Folder Link, Read More tags, section labels such as "1) Home Page"), and website menu, cookie, admin bar or footer chrome.',
    '',
    'RULES: Quote exactly. file_quote must be copied character-for-character from the REFERENCE text and website_quote from the WEBSITE text, each at most 25 words. Use "" if there is nothing on that side. Never invent text. If the passages match, return {"issues": []}. Do not comment on grammar or style unless it makes the two texts differ. If the reference itself looks wrong (for example PM where AM is clearly intended), use type possible_typo_in_file.',
    'Before you report missing_on_website or extra_on_website, read the other passage again and look for the same words. Line breaks, extra spaces and split labels (a heading on its own line, a value on the next line) are not a missing text. Report it only if the words really are not there.',
    '',
    'Return ONLY JSON in this shape:',
    '{"issues":[{"type":"changed|missing_on_website|extra_on_website|possible_typo_in_file|possible_typo_on_website","severity":"high|medium|low","file_quote":"...","website_quote":"...","reason":"one short sentence"}]}',
    '',
    'Examples from real reviews:',
    '1) REFERENCE "This event will help participants showcase not only brilliance and creativity but also camaraderie and collaboration." WEBSITE "This event would help participants showcase not only brilliance and creativity but also a spirit of camaraderie and collaboration." -> two issues: will/would (low) and the added phrase "a spirit of" (medium).',
    '2) REFERENCE "Day 3 Breakfast 7:15 PM to 8:00 PM" WEBSITE "Breakfast 7:15 a.m. - 8:00 a.m." -> one issue, high, possible_typo_in_file: breakfast cannot be in the evening, the website is likely right.',
    '3) REFERENCE "Classes 6 to 8 (up to 6 students)." WEBSITE "Classes 6 to 8 - up to 6 students." -> no issues, punctuation only.',
    '4) REFERENCE "Ms Surbhi Gond - Mobile: +91 86046 39343" WEBSITE "Ms Surbhi Gond Mobile No.: +91-8604639343" -> no issues, same digits.',
    '5) REFERENCE "Registration fee: 2,500 per participant." WEBSITE "Registration fee: 2,000 per participant." -> one issue, high, changed (number).'
  ].join('\n');

  function buildUserMessage(label, refChunk, webChunk) {
    return 'PAGE LABEL: ' + (label || '(none)') +
      '\n\nREFERENCE:\n<<<\n' + refChunk + '\n>>>\n\nWEBSITE:\n<<<\n' + webChunk + '\n>>>';
  }

  function sleep(ms, signal) {
    return new Promise(function (resolve, reject) {
      var id = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener('abort', function () {
          clearTimeout(id);
          var e = new Error('aborted');
          e.name = 'AbortError';
          reject(e);
        }, { once: true });
      }
    });
  }

  function parseJson(text) {
    var s = String(text || '').trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start !== -1 && end > start) s = s.slice(start, end + 1);
    var data = JSON.parse(s);
    if (!data || !Array.isArray(data.issues)) data = { issues: [] };
    return data;
  }

  function httpError(status, retryAfter) {
    var err = new Error('HTTP ' + status);
    err.status = status;
    err.retryAfter = retryAfter;
    err.retryable = status === 429 || status === 503 || status === 500;
    return err;
  }

  var PROVIDERS = {
    gemini: {
      label: 'Google Gemini',
      defaultModel: 'gemini-3.8-flash',
      pauseMs: 6000,
      call: function (key, model, system, user, signal) {
        var url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
        return fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: user }] }],
            generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 1600 }
          })
        }).then(function (r) {
          if (!r.ok) throw httpError(r.status, Number(r.headers.get('retry-after')) || 0);
          return r.json();
        }).then(function (j) {
          var parts = j && j.candidates && j.candidates[0] && j.candidates[0].content &&
            j.candidates[0].content.parts;
          var text = (parts || []).map(function (p) { return p.text || ''; }).join('');
          if (!text) throw new Error('Empty answer from Gemini');
          return parseJson(text);
        });
      }
    },
    groq: {
      label: 'Groq',
      defaultModel: 'openai/gpt-oss-120b',
      pauseMs: 20000,
      call: function (key, model, system, user, signal) {
        return fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + key
          },
          signal: signal,
          body: JSON.stringify({
            model: model,
            temperature: 0,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user }
            ]
          })
        }).then(function (r) {
          if (!r.ok) throw httpError(r.status, Number(r.headers.get('retry-after')) || 0);
          return r.json();
        }).then(function (j) {
          var text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
          if (!text) throw new Error('Empty answer from Groq');
          return parseJson(text);
        });
      }
    }
  };

  var lastCall = { gemini: 0, groq: 0 };

  async function pace(name, signal) {
    var wait = lastCall[name] + (PROVIDERS[name].pauseMs || 6000) - Date.now();
    if (wait > 0) await sleep(wait, signal);
    lastCall[name] = Date.now();
  }

  /* Ask the first provider, retry once on 429/5xx, then fail over. */
  async function askWithFailover(settings, system, user, signal) {
    var first = settings.provider === 'groq' ? 'groq' : 'gemini';
    var order = [first, first === 'gemini' ? 'groq' : 'gemini'];
    var lastErr = null;
    for (var i = 0; i < order.length; i++) {
      var name = order[i];
      var cfg = settings[name] || {};
      if (!cfg.key) continue;
      var model = cfg.model || PROVIDERS[name].defaultModel;
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          await pace(name, signal);
          return await PROVIDERS[name].call(cfg.key, model, system, user, signal);
        } catch (err) {
          if (err && err.name === 'AbortError') throw err;
          lastErr = err;
          var retry = err && err.retryable;
          if (retry && attempt === 0) {
            await sleep(Math.min(30000, (err.retryAfter || 20) * 1000), signal);
            continue;
          }
          if (retry) await sleep(1500, signal);
          break;
        }
      }
    }
    throw lastErr || new Error('No API key set');
  }

  var SEVERITY = { high: 3, medium: 2, low: 1 };
  var TYPES = ['changed', 'missing_on_website', 'extra_on_website', 'possible_typo_in_file', 'possible_typo_on_website'];

  function cleanIssue(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var type = String(raw.type || 'changed').toLowerCase();
    if (TYPES.indexOf(type) === -1) type = 'changed';
    var severity = String(raw.severity || 'medium').toLowerCase();
    if (!SEVERITY[severity]) severity = 'medium';
    var fileQuote = String(raw.file_quote == null ? '' : raw.file_quote).trim();
    var webQuote = String(raw.website_quote == null ? '' : raw.website_quote).trim();
    var reason = String(raw.reason == null ? '' : raw.reason).trim();
    if (!fileQuote && !webQuote) return null;
    return {
      type: type,
      severity: severity,
      file_quote: truncate(fileQuote, 25),
      website_quote: truncate(webQuote, 25),
      reason: reason || 'The two passages differ here.',
      source: 'ai'
    };
  }

  function truncate(text, maxWords) {
    var words = String(text).split(/\s+/).filter(Boolean);
    return words.length > maxWords ? words.slice(0, maxWords).join(' ') : String(text);
  }

  /* Anti-hallucination gate: drop anything that the sources do not contain. */
  function verifyIssues(list, refChunk, webChunk) {
    var kept = [];
    (list || []).forEach(function (raw) {
      var issue = cleanIssue(raw);
      if (!issue) return;
      if (issue.file_quote && !N.containsQuote(refChunk, issue.file_quote)) return;
      if (issue.website_quote && !N.containsQuote(webChunk, issue.website_quote)) return;
      /* The same words on the other side are never a missing or extra text. */
      if (issue.type === 'missing_on_website' && issue.file_quote &&
          N.containsQuote(webChunk, issue.file_quote)) return;
      if (issue.type === 'extra_on_website' && issue.website_quote &&
          N.containsQuote(refChunk, issue.website_quote)) return;
      /* Both quotes with the same words are a punctuation or spacing difference. */
      if (issue.file_quote && issue.website_quote) {
        var a = N.tokenWords(issue.file_quote).join(' ');
        var b = N.tokenWords(issue.website_quote).join(' ');
        if (a === b) return;
      }
      kept.push(issue);
    });
    return kept;
  }

  function mergeIssues(list) {
    var seen = new Map();
    list.forEach(function (issue) {
      var key = N.normalize(issue.file_quote).toLowerCase() + '|' + N.normalize(issue.website_quote).toLowerCase();
      var before = seen.get(key);
      if (!before) { seen.set(key, issue); return; }
      if (SEVERITY[issue.severity] > SEVERITY[before.severity]) before.severity = issue.severity;
    });
    return Array.from(seen.values()).sort(function (a, b) {
      return (SEVERITY[b.severity] - SEVERITY[a.severity]) || a.type.localeCompare(b.type);
    });
  }

  /* One small real call, to show if the key and model work. */
  async function testConnection(settings, signal) {
    var name = settings.provider === 'groq' ? 'groq' : 'gemini';
    var cfg = settings[name] || {};
    var model = cfg.model || PROVIDERS[name].defaultModel;
    if (!cfg.key) {
      var e = new Error('No API key yet. Paste a key in this window first.');
      e.userMessage = true;
      throw e;
    }
    var started = Date.now();
    var answer;
    try {
      answer = await PROVIDERS[name].call(
        cfg.key, model,
        'You are a connection test. Reply with JSON only: {"ok": true}',
        'Reply with JSON only: {"ok": true}',
        signal
      );
    } catch (err) {
      if (err && err.name === 'SyntaxError') {
        lastCall[name] = Date.now();
        return {
          ok: true,
          warning: 'The model answered, but the answer was not JSON.',
          ms: Date.now() - started,
          provider: name,
          model: model
        };
      }
      throw err;
    }
    lastCall[name] = Date.now();
    return {
      ok: true,
      ms: Date.now() - started,
      provider: name,
      model: model
    };
  }

  function friendlyError(err) {
    if (!err) return 'Unknown error.';
    if (err.userMessage) return err.message;
    if (err.name === 'AbortError') return 'The test timed out. Check your internet connection.';
    var status = err.status;
    if (status === 400) return 'The API key is not valid (HTTP 400). Copy it again from AI Studio.';
    if (status === 401) return 'The key was refused (HTTP 401). Make a new key.';
    if (status === 403) return 'This project is not allowed to use the free tier (HTTP 403). Verify the project in AI Studio.';
    if (status === 404) return 'The model id was not found (HTTP 404). Use a current free model id.';
    if (status === 429) return 'The free limit is used up (HTTP 429). Wait, or use the other provider.';
    if (status >= 500) return 'The provider had a server error (HTTP ' + status + '). Try again later.';
    if (err instanceof TypeError) return 'Could not reach the provider. Check the internet connection.';
    return err.message ? err.message : 'Unknown error.';
  }

  root.SCMAI = {
    testConnection: testConnection,
    friendlyError: friendlyError,
    SYSTEM_PROMPT: SYSTEM_PROMPT,
    buildUserMessage: buildUserMessage,
    askWithFailover: askWithFailover,
    verifyIssues: verifyIssues,
    mergeIssues: mergeIssues,
    cleanIssue: cleanIssue,
    PROVIDERS: PROVIDERS,
    SEVERITY: SEVERITY,
    sleep: sleep
  };
})(window);
