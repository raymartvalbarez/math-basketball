/* Math Basketball — covered-court shooter for Bago NHS General Mathematics.
   Score path follows the Integer Archer pattern (Nov 2026): one try, demo
   does not save, pending upload queue retries when the phone is back online.
   Wrong shots never reveal the correct hoop. */
(function () {
  'use strict';

  var API_NS = 'bnhs-mbasket-nov2026';
  var API = 'https://mantledb.sh/v2/' + API_NS;
  var API_EXPORT = 'https://mantledb.sh/v2/export/' + API_NS;
  var ADM_API = 'https://script.google.com/macros/s/AKfycbwGMSP8NmPT4GYMJZTw4qruizfFd5wzORZHZRM-HOUJOSQyyg3Gx20L5MEWsqT5EFdl-w/exec';

  var LEVELS = 5;
  var ITEMS = 10;
  var LIVES = 3;
  var MAX_ATTEMPTS = 1;
  var BASE_PTS = [0, 18, 24, 30, 36, 42];
  var MAX_TIME_BONUS = 6;
  var ITEM_SEC = [0, 18, 16, 18, 14, 16];
  var MAX_PLAUSIBLE = 2000;
  var LEVEL_TITLE = ['', 'Linear values', 'Harder values', 'Piecewise', 'Find the input', 'Tables & composition'];
  var LEVEL_SHORT = ['', 'Linear', 'Harder', 'Piecewise', 'Find x', 'Mixed'];
  var G = 1150;
  var DRAG_SCALE = 10.5;
  var DEMO = /(?:\?|&)(?:demo|test)=1(?:&|$)/.test(location.search || '') || location.hash === '#demo';

  if (DEMO && window.fetch) {
    var nativeFetch = window.fetch.bind(window);
    window.fetch = function (url, opts) {
      var method = ((opts && opts.method) || 'GET').toUpperCase();
      if (method !== 'GET' && String(url).indexOf('mantledb.sh') !== -1) {
        window.__MB_BLOCKED_WRITES = (window.__MB_BLOCKED_WRITES || 0) + 1;
        return Promise.resolve(new Response(JSON.stringify({ success: false, blocked: 'demo' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' }
        }));
      }
      return nativeFetch(url, opts);
    };
  }

  if (DEMO) document.body.classList.add('demo');

  var reduceMotion = false;
  try {
    reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {}

  function $(id) { return document.getElementById(id); }

  var Sound = (function () {
    var ctx = null, master = null, sfx = null, unlocked = false;
    var enabled = true;
    try { enabled = localStorage.getItem('mb-sound') !== '0'; } catch (e) {}

    function ensure() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.8 : 0;
      master.connect(ctx.destination);
      sfx = ctx.createGain();
      sfx.gain.value = 0.7;
      sfx.connect(master);
      return ctx;
    }
    function unlock() {
      var c = ensure();
      if (!c) return;
      if (c.state === 'suspended') c.resume().catch(function () {});
      unlocked = true;
    }
    function setEnabled(on) {
      enabled = !!on;
      try { localStorage.setItem('mb-sound', enabled ? '1' : '0'); } catch (e) {}
      ensure();
      if (master && ctx) master.gain.setTargetAtTime(enabled ? 0.8 : 0, ctx.currentTime, 0.05);
      paint();
    }
    function toggle() { setEnabled(!enabled); }
    function paint() {
      var b = $('btn-sound');
      if (!b) return;
      b.textContent = enabled ? 'Sound on' : 'Sound off';
      b.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
    function tone(freq, dur, type, gain, when) {
      var c = ensure();
      if (!c || !enabled || !unlocked) return;
      var t0 = when != null ? when : c.currentTime;
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.2), t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(sfx);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
    function noise(dur, freq, gain) {
      var c = ensure();
      if (!c || !enabled || !unlocked) return;
      var n = Math.max(1, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, n, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = c.createBufferSource();
      src.buffer = buf;
      var filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      var g = c.createGain();
      g.gain.value = gain;
      src.connect(filter); filter.connect(g); g.connect(sfx);
      src.start();
    }
    function ding() {
      var c = ensure(); if (!c) return;
      var t = c.currentTime;
      tone(784, 0.1, 'sine', 0.28, t);
      tone(1175, 0.16, 'sine', 0.2, t + 0.06);
    }
    function buzz() {
      var c = ensure(); if (!c) return;
      tone(150, 0.22, 'sawtooth', 0.16, c.currentTime);
      tone(90, 0.26, 'square', 0.08, c.currentTime + 0.03);
    }
    function swish() { noise(0.18, 1800, 0.35); }
    function bounce() { noise(0.08, 420, 0.28); tone(180, 0.09, 'triangle', 0.12); }
    function release() { noise(0.1, 900, 0.18); }
    return { unlock: unlock, toggle: toggle, paint: paint, ding: ding, buzz: buzz, swish: swish, bounce: bounce, release: release };
  })();

  var screens = {
    start: $('screen-start'),
    game: $('screen-game'),
    summary: $('screen-summary'),
    board: $('screen-board')
  };
  function show(name) {
    Object.keys(screens).forEach(function (k) {
      if (screens[k]) screens[k].classList.toggle('active', k === name);
    });
  }
  function announce(text) {
    var el = $('live');
    if (!el) return;
    el.textContent = '';
    setTimeout(function () { el.textContent = text; }, 30);
  }
  function buzzHaptic(ok) {
    if (reduceMotion || !navigator.vibrate) return;
    try { navigator.vibrate(ok ? 18 : 35); } catch (e) {}
  }

  var learners = [];
  var player = { name: '', grade: '', section: '' };
  var progress = blankProgress();
  var attempt = null;
  var run = null;
  var raf = 0;
  var particles = [];
  var shakeT = 0;
  var remoteConfirmed = false;
  var flushing = false;
  var W = 360, H = 520, dpr = 1;
  var tapAim = true;
  try { if (localStorage.getItem('mb-tap') === '0') tapAim = false; } catch (e) {}
  var bgCache = null;
  var bgKey = '';

  function blankProgress() {
    return { attemptsUsed: 0, bestTotal: 0, bestLevel: 0, attemptScores: [] };
  }
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 48) || 'anon';
  }
  function keyOf(p) {
    return norm(p.name) + '-g' + String(p.grade).replace(/\D/g, '');
  }
  function gradeNum(g) {
    var m = String(g || '').match(/(\d+)/);
    return m ? m[1] : String(g || '');
  }
  function clampLevel(n) {
    n = Math.max(1, Math.min(LEVELS, Number(n) || 1));
    return n | 0;
  }
  function shotPoints(level, timeLeft, timeMax) {
    var base = BASE_PTS[level] || 0;
    var frac = timeMax > 0 ? Math.max(0, Math.min(1, timeLeft / timeMax)) : 0;
    return base + Math.round(frac * MAX_TIME_BONUS);
  }
  function levelMax(level) {
    return ITEMS * ((BASE_PTS[level] || 0) + MAX_TIME_BONUS);
  }

  function loadLocal() {
    if (DEMO) return;
    try {
      var raw = localStorage.getItem('mb-progress-' + keyOf(player));
      if (!raw) return;
      var p = JSON.parse(raw);
      progress.attemptsUsed = Math.max(0, Number(p.attemptsUsed) || 0);
      progress.bestTotal = Math.max(0, Number(p.bestTotal) || 0);
      progress.bestLevel = Math.max(0, Number(p.bestLevel) || 0);
      progress.attemptScores = Array.isArray(p.attemptScores) ? p.attemptScores : [];
      if (p.openAttempt && typeof p.openAttempt === 'object') {
        progress.openAttempt = {
          num: Math.max(1, Number(p.openAttempt.num) || 1),
          score: Math.max(0, Number(p.openAttempt.score) || 0),
          bestLevel: Math.max(0, Number(p.openAttempt.bestLevel) || 0),
          totalCorrect: Math.max(0, Number(p.openAttempt.totalCorrect) || 0),
          nextLevel: clampLevel(p.openAttempt.nextLevel),
          awaitingNext: !!p.openAttempt.awaitingNext
        };
      } else {
        clearOpen();
      }
    } catch (e) {}
  }
  function saveLocal() {
    if (DEMO) return;
    try { localStorage.setItem('mb-progress-' + keyOf(player), JSON.stringify(progress)); } catch (e) {}
  }
  function clearOpen() {
    if (progress && progress.openAttempt) delete progress.openAttempt;
  }
  function snapshotOpenAttempt(opts) {
    opts = opts || {};
    if (DEMO || !attempt || !attempt.active || !player || !player.name) return;
    progress.openAttempt = {
      num: attempt.num,
      score: Math.max(0, Number(attempt.score) || 0),
      bestLevel: Math.max(0, Number(attempt.bestLevel) || 0),
      totalCorrect: Math.max(0, Number(attempt.totalCorrect) || 0),
      nextLevel: clampLevel(opts.nextLevel != null ? opts.nextLevel : 1),
      awaitingNext: !!opts.awaitingNext
    };
    saveLocal();
  }
  function persistOnHide() {
    if (DEMO || !attempt || !attempt.active) return;
    if (run && run.over) {
      if (run.level < LEVELS) snapshotOpenAttempt({ nextLevel: run.level + 1, awaitingNext: true });
    } else if (run && !run.over) {
      snapshotOpenAttempt({ nextLevel: run.level, awaitingNext: false });
    } else {
      snapshotOpenAttempt({ nextLevel: 1, awaitingNext: false });
    }
  }

  async function fetchRemoteRecord() {
    if (DEMO) return null;
    try {
      var r = await fetch(API + '/scores/' + keyOf(player) + '?t=' + Date.now());
      if (!r.ok) return null;
      var j = await r.json();
      if (j && j.error) return null;
      if (j && j.name) return j;
      return null;
    } catch (e) { return null; }
  }
  function mergeRemote(rec) {
    if (DEMO || !rec) return;
    var keep = progress.openAttempt;
    progress.attemptsUsed = Math.max(progress.attemptsUsed, Math.max(0, Number(rec.attempts) || 0));
    progress.bestTotal = Math.max(progress.bestTotal, Math.max(0, Number(rec.total) || 0));
    progress.bestLevel = Math.max(progress.bestLevel, Math.max(0, Number(rec.bestLevel) || 0));
    if (Array.isArray(rec.attemptScores) && rec.attemptScores.length) {
      var set = new Set(progress.attemptScores.concat(rec.attemptScores.map(Number)));
      progress.attemptScores = Array.from(set).filter(function (n) { return Number.isFinite(n); });
    }
    if (progress.attemptsUsed >= MAX_ATTEMPTS) clearOpen();
    else if (keep) progress.openAttempt = keep;
    saveLocal();
  }
  async function fetchBoard() {
    try {
      var r = await fetch(API_EXPORT + '?t=' + Date.now(), { cache: 'no-store' });
      var j = await r.json();
      var entries = [];
      var bag = (j && j.entries) || {};
      Object.keys(bag).forEach(function (path) {
        if (path.indexOf('scores/') === 0 && bag[path] && bag[path].name) entries.push(bag[path]);
      });
      return entries.filter(function (e) { return Number(e.total) <= MAX_PLAUSIBLE && Number(e.total) >= 0; });
    } catch (e) {
      try { return JSON.parse(localStorage.getItem('mb-local-board') || '[]'); }
      catch (e2) { return []; }
    }
  }
  function entryPayload(src) {
    return {
      name: src.name,
      grade: String(src.grade),
      section: src.section || '',
      total: Number(src.total) || 0,
      bestLevel: Number(src.bestLevel) || 0,
      attempts: Math.min(MAX_ATTEMPTS, Math.max(0, Number(src.attempts) || 0)),
      attemptScores: (Array.isArray(src.attemptScores) ? src.attemptScores : []).map(Number).filter(function (n) { return Number.isFinite(n); }).slice(-4),
      ts: Number(src.ts) || Date.now()
    };
  }
  async function submitRecord(entry) {
    if (DEMO) return false;
    var payload = entryPayload(entry);
    if (!Number.isFinite(payload.total) || payload.total < 0 || payload.total > MAX_PLAUSIBLE) return false;
    try {
      var local = JSON.parse(localStorage.getItem('mb-local-board') || '[]');
      var idx = local.findIndex(function (e) {
        return norm(e.name) === norm(payload.name) && String(e.grade) === String(payload.grade);
      });
      if (idx >= 0) local[idx] = payload; else local.push(payload);
      localStorage.setItem('mb-local-board', JSON.stringify(local));
    } catch (e) {}
    try {
      var path = API + '/scores/' + keyOf(payload);
      var best = entryPayload(payload);
      try {
        var prev = await (await fetch(path + '?t=' + Date.now())).json();
        if (prev && prev.name) {
          best.total = Math.max(Number(prev.total) || 0, Number(payload.total) || 0);
          best.bestLevel = Math.max(Number(prev.bestLevel) || 0, Number(payload.bestLevel) || 0);
          best.attempts = Math.min(MAX_ATTEMPTS, Math.max(Number(prev.attempts) || 0, Number(payload.attempts) || 0));
          var scores = []
            .concat(Array.isArray(prev.attemptScores) ? prev.attemptScores : [])
            .concat(Array.isArray(payload.attemptScores) ? payload.attemptScores : [])
            .map(Number).filter(function (n) { return Number.isFinite(n); });
          best.attemptScores = Array.from(new Set(scores)).slice(-4);
          if ((Number(prev.attempts) || 0) >= MAX_ATTEMPTS) {
            best.attempts = MAX_ATTEMPTS;
            if (Array.isArray(prev.attemptScores) && prev.attemptScores.length >= MAX_ATTEMPTS) {
              best.attemptScores = prev.attemptScores.slice(0, MAX_ATTEMPTS);
            }
          }
          if ((Number(prev.total) || 0) > (Number(payload.total) || 0)) {
            best.name = prev.name;
            best.section = prev.section || payload.section;
            best.ts = Number(prev.ts) || best.ts;
          }
        }
      } catch (e) {}
      best = entryPayload(best);
      if (best.total > MAX_PLAUSIBLE) return false;
      var postRes = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(best)
      });
      if (!postRes || !postRes.ok) return false;
      try {
        var pj = await postRes.clone().json();
        if (pj && pj.success === false) return false;
      } catch (e2) {}
      return true;
    } catch (e3) { return false; }
  }

  function pendingKey(p) { return 'mb-pending-' + keyOf(p); }
  function setPending(entry) {
    if (DEMO) return;
    try { localStorage.setItem(pendingKey(entry), JSON.stringify(entryPayload(entry))); } catch (e) {}
  }
  function clearPending(entry) {
    try { localStorage.removeItem(pendingKey(entry)); } catch (e) {}
  }
  function hasPending() {
    try { return !!(player && player.name && localStorage.getItem(pendingKey(player))); } catch (e) { return false; }
  }
  function sleepMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function submitWithRetry(entry) {
    if (DEMO) return false;
    var waits = [0, 1500, 4000, 9000];
    for (var i = 0; i < waits.length; i++) {
      if (waits[i]) await sleepMs(waits[i]);
      var ok = false;
      try { ok = await submitRecord(entry); } catch (e) { ok = false; }
      if (ok) { clearPending(entry); remoteConfirmed = true; return true; }
    }
    return false;
  }
  async function flushPending() {
    if (DEMO || flushing) return;
    flushing = true;
    var keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('mb-pending-') === 0) keys.push(k);
      }
      for (var j = 0; j < keys.length; j++) {
        var e = null;
        try { e = JSON.parse(localStorage.getItem(keys[j]) || 'null'); } catch (x) {}
        if (!e || !e.name) { try { localStorage.removeItem(keys[j]); } catch (x2) {} continue; }
        await submitWithRetry(e);
      }
    } finally { flushing = false; }
    try { if (keys.length && player && progress && screens.start.classList.contains('active')) paintLobby(); } catch (e3) {}
  }
  function afterRemote(rec) {
    if (DEMO || !player || !player.name) return;
    remoteConfirmed = !!(rec && rec.name && Number(rec.total) >= Number(progress.bestTotal || 0) && Number(rec.attempts) >= 1);
    if (!remoteConfirmed && progress.attemptsUsed >= MAX_ATTEMPTS && !hasPending()) {
      setPending({
        name: player.name, grade: player.grade, section: player.section || '',
        total: progress.bestTotal, bestLevel: progress.bestLevel,
        attempts: progress.attemptsUsed, attemptScores: (progress.attemptScores || []).slice(-4),
        ts: Date.now()
      });
    }
    if (hasPending()) flushPending();
  }
  function boardNote() {
    if (DEMO) return 'Demo mode does not save scores.';
    if (hasPending()) return 'Saved on this phone only — not yet on the leaderboard. It will upload automatically when you are online (reopen this page with internet).';
    if (remoteConfirmed) return 'That score is on the leaderboard.';
    return 'Checking the leaderboard… open this page with internet to confirm.';
  }
  if (!DEMO) {
    window.addEventListener('online', function () { flushPending(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) flushPending(); });
    setInterval(function () { if (navigator.onLine !== false) flushPending(); }, 30000);
    setTimeout(flushPending, 1500);
  }

  var MEDALS = ['', '🥇', '🥈', '🥉'];
  function sortBoard(list) {
    return list.slice().sort(function (a, b) {
      var pt = Number(b.total) - Number(a.total);
      if (pt) return pt;
      var lv = Number(b.bestLevel || 0) - Number(a.bestLevel || 0);
      if (lv) return lv;
      var ta = Number(a.ts) || Number.MAX_SAFE_INTEGER;
      var tb = Number(b.ts) || Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function renderBoard(entries, filter) {
    var tb = $('board-body');
    tb.innerHTML = '';
    var list = entries.slice();
    if (filter === '11' || filter === '12') {
      list = list.filter(function (e) { return String(e.grade) === filter; });
    }
    list = sortBoard(list);
    if (!list.length) {
      tb.innerHTML = '<tr><td colspan="5" class="muted">No scores yet</td></tr>';
      return;
    }
    list.forEach(function (e, i) {
      var rank = i + 1;
      var tr = document.createElement('tr');
      if (rank <= 3) tr.className = 'rank-' + rank;
      var medal = MEDALS[rank] || '';
      var gs = 'G' + esc(e.grade) + (e.section ? ' · ' + esc(e.section) : '');
      tr.innerHTML =
        '<td class="rank-cell">' + (medal ? medal + ' ' : '') + rank + '</td>' +
        '<td>' + esc(e.name) + '</td>' +
        '<td>' + gs + '</td>' +
        '<td class="pts">' + Number(e.total) + '</td>' +
        '<td>L' + Number(e.bestLevel || 0) + '</td>';
      tb.appendChild(tr);
    });
  }
  async function reloadBoard() {
    $('board-body').innerHTML = '<tr><td colspan="5" class="muted">Loading…</td></tr>';
    var note = $('board-note');
    try {
      var rows = await fetchBoard();
      renderBoard(rows, $('board-filter').value);
      if (note) note.textContent = 'Top 3 get medals. Ties: points, then level, then earliest time. No answers are shown.';
    } catch (e) {
      renderBoard([], $('board-filter').value);
      if (note) note.textContent = 'Could not load scores. Check the connection and try again.';
    }
  }

  async function loadLearners() {
    var status = $('load-status');
    status.classList.remove('err');
    $('btn-reload').hidden = true;
    status.textContent = 'Loading class list…';
    try {
      var r = await fetch(ADM_API + '?action=config&t=' + Date.now());
      var j = await r.json();
      learners = Array.isArray(j.learners) ? j.learners.filter(function (x) { return x && x.n && x.g && x.s; }) : [];
      if (!learners.length) {
        status.textContent = 'Class list is empty. Ask your teacher.';
        status.classList.add('err');
        $('btn-reload').hidden = false;
        return;
      }
      var grades = Array.from(new Set(learners.map(function (x) { return gradeNum(x.g); }))).sort();
      var gSel = $('inp-grade');
      gSel.innerHTML = '<option value="">Select grade</option>';
      grades.forEach(function (g) {
        var o = document.createElement('option');
        o.value = g;
        o.textContent = 'Grade ' + g;
        gSel.appendChild(o);
      });
      var g11 = learners.filter(function (x) { return gradeNum(x.g) === '11'; }).length;
      var g12 = learners.filter(function (x) { return gradeNum(x.g) === '12'; }).length;
      status.textContent = 'Loaded ' + learners.length + ' learners (G11: ' + g11 + ', G12: ' + g12 + ').';
      if (!DEMO) $('btn-play').disabled = true;
    } catch (e) {
      status.textContent = 'Could not load the class list. Check the connection and try again.';
      status.classList.add('err');
      $('inp-grade').innerHTML = '<option value="">Unavailable</option>';
      $('btn-reload').hidden = false;
    }
  }
  function fillSections() {
    var g = $('inp-grade').value;
    var sSel = $('inp-section');
    var nSel = $('inp-name');
    nSel.innerHTML = '<option value="">Select section first</option>';
    nSel.disabled = true;
    if (!DEMO) $('btn-play').disabled = true;
    if (!g) {
      sSel.innerHTML = '<option value="">Select grade first</option>';
      sSel.disabled = true;
      return;
    }
    var secs = Array.from(new Set(learners.filter(function (x) { return gradeNum(x.g) === g; }).map(function (x) { return x.s; })));
    secs.sort(function (a, b) { return String(a).localeCompare(String(b)); });
    sSel.innerHTML = '<option value="">Select section</option>';
    secs.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s; o.textContent = s;
      sSel.appendChild(o);
    });
    sSel.disabled = false;
  }
  function fillNames() {
    var g = $('inp-grade').value;
    var s = $('inp-section').value;
    var nSel = $('inp-name');
    if (!DEMO) $('btn-play').disabled = true;
    if (!g || !s) {
      nSel.innerHTML = '<option value="">Select section first</option>';
      nSel.disabled = true;
      return;
    }
    var names = learners.filter(function (x) { return gradeNum(x.g) === g && x.s === s; }).map(function (x) { return x.n; });
    names.sort(function (a, b) { return String(a).localeCompare(String(b)); });
    nSel.innerHTML = '<option value="">Select your name</option>';
    names.forEach(function (n) {
      var o = document.createElement('option');
      o.value = n; o.textContent = n;
      nSel.appendChild(o);
    });
    nSel.disabled = false;
  }
  $('inp-grade').onchange = fillSections;
  $('inp-section').onchange = fillNames;
  $('inp-name').onchange = function () { if (!DEMO) $('btn-play').disabled = !$('inp-name').value; };

  var canvas = $('game');
  var ctx = canvas.getContext('2d');

  function resize() {
    var wrap = $('game-wrap');
    if (!wrap) return false;
    var rect = wrap.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return false;
    W = rect.width;
    H = rect.height;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgCache = null;
    bgKey = '';
    if (run && run.phase === 'aim' && !run.resolved) layoutCurrent();
    return true;
  }

  function layoutHoopsIn(w, h, labels) {
    var n = labels.length;
    var margin = Math.max(4, w * 0.012);
    var slot = (w - margin * 2) / n;
    var boardW = Math.min(slot * 0.9, 120);
    var boardH = Math.max(40, Math.min(boardW * 0.72, h * 0.2));
    var top = Math.max(6, h * 0.02);
    return labels.map(function (label, i) {
      var cx = margin + slot * (i + 0.5);
      var rimR = Math.max(13, Math.min(boardW * 0.28, 28));
      return {
        label: label,
        index: i,
        x: cx,
        slotW: slot,
        backTop: top,
        backW: boardW,
        backH: boardH,
        rimY: top + boardH + 3,
        rimR: rimR,
        net: 0,
        flash: 0,
        flashGood: false
      };
    });
  }
  function handIn(w, h, rimY) {
    return {
      x: w * 0.5,
      y: Math.min(h - 26, Math.max(rimY + 58, h * 0.73))
    };
  }
  function handPoint() {
    var rimY = (run && run.hoops && run.hoops[0]) ? run.hoops[0].rimY : H * 0.28;
    return handIn(W, H, rimY);
  }
  function layoutCurrent() {
    if (!run) return;
    var q = run.questions[run.qIndex];
    if (!q) return;
    run.hoops = layoutHoopsIn(W, H, q.options);
    var h = handPoint();
    run.ball.x = h.x;
    run.ball.y = h.y;
    run.ball.vx = 0;
    run.ball.vy = 0;
    run.ball.alive = false;
    run.ball.spin = 0;
    run.ball.trail = [];
    run.ball.r = Math.max(12, Math.min(22, 14 * courtScale()));
  }

  function sampleCross(x0, y0, x1, y1, hoops) {
    var best = null;
    var bestD = 1e9;
    for (var i = 0; i < hoops.length; i++) {
      var h = hoops[i];
      if (!(y0 < h.rimY && y1 >= h.rimY)) continue;
      var dy = (y1 - y0) || 0.0001;
      var t = (h.rimY - y0) / dy;
      if (t < 0 || t > 1) continue;
      var cx = x0 + (x1 - x0) * t;
      var dist = Math.abs(cx - h.x);
      if (dist < bestD) {
        bestD = dist;
        best = { hoop: h, dist: dist, x: cx, y: h.rimY };
      }
    }
    if (!best) return null;
    if (best.dist <= best.hoop.rimR * 0.62) return { type: 'swish', hoop: best.hoop, x: best.x, y: best.y };
    if (best.dist <= best.hoop.rimR * 1.15) return { type: 'clank', hoop: best.hoop, x: best.x, y: best.y };
    return null;
  }

  function simulateFlight(x, y, vx, vy, hoops, maxT) {
    var step = 1 / 120;
    var t = 0;
    var limit = maxT || 2.4;
    while (t < limit) {
      var px = x, py = y;
      vy += G * step;
      x += vx * step;
      y += vy * step;
      t += step;
      var hit = sampleCross(px, py, x, y, hoops);
      if (hit) return hit;
      if (y > H + 30 || x < -50 || x > W + 50) return null;
    }
    return null;
  }

  function hoopAt(x, y) {
    if (!run) return null;
    var best = null;
    var bestD = 1e9;
    for (var i = 0; i < run.hoops.length; i++) {
      var h = run.hoops[i];
      var top = h.backTop - 10;
      var bot = h.rimY + h.rimR + 30;
      var left = h.x - h.slotW / 2;
      var right = h.x + h.slotW / 2;
      if (x >= left && x <= right && y >= top && y <= bot) {
        var d = Math.hypot(x - h.x, y - h.rimY);
        if (d < bestD) { best = h; bestD = d; }
      }
    }
    return best;
  }

  function updateHud() {
    if (!run) return;
    $('hud-attempt').textContent = DEMO ? 'DEMO · not saved' : '1 try only';
    $('hud-level').textContent = 'L' + run.level + ' ' + (LEVEL_SHORT[run.level] || '');
    $('hud-q').textContent = (run.qIndex + 1) + '/' + ITEMS;
    $('hud-score').textContent = String((attempt ? attempt.score : 0) + run.score);
    var hearts = '';
    for (var i = 0; i < LIVES; i++) hearts += i < run.lives ? '🏀' : '○';
    $('hud-lives').textContent = hearts;
    $('hud-lives').setAttribute('aria-label', run.lives + ' lives left');
  }
  function updateTimer() {
    if (!run) return;
    var frac = Math.max(0, Math.min(1, run.itemT / run.itemMax));
    $('timer-bar').style.width = (frac * 100) + '%';
    var left = Math.max(0, run.itemT);
    $('timer-label').textContent = left.toFixed(1) + 's';
    var wrap = $('timer-wrap');
    wrap.classList.toggle('urgent', frac < 0.28 && run.phase === 'aim');
    wrap.setAttribute('aria-valuemax', String(Math.round(run.itemMax)));
    wrap.setAttribute('aria-valuenow', String(Math.round(left)));
    if (frac < 0.28) $('timer-bar').style.background = '#ef4444';
    else if (frac < 0.55) $('timer-bar').style.background = '#f59e0b';
    else $('timer-bar').style.background = '#22c55e';
  }

  function beginQuestion() {
    var q = run.questions[run.qIndex];
    run.phase = 'aim';
    run.resolved = false;
    run.release = 0;
    run.drag = null;
    run.tapShot = null;
    run.pendingEnd = false;
    if (run.ball) {
      run.ball.sink = null;
      run.ball.ricochet = null;
      run.ball.hidden = false;
      run.ball.alive = false;
    }
    run.itemT = ITEM_SEC[run.level] || 15;
    run.itemMax = run.itemT;
    run.introT = run.qIndex === 0 ? 0.55 : 0;
    run.flash = null;
    layoutCurrent();
    var prompt = $('hud-prompt');
    prompt.textContent = q.prompt;
    prompt.classList.toggle('long', q.prompt.length > 96);
    $('choices').textContent = 'Hoops from left to right: ' + q.options.join(', ') + '.';
    announce('Question ' + (run.qIndex + 1) + ' of ' + ITEMS + '. ' + q.prompt);
    updateHud();
    updateTimer();
  }

  function startLevel(level) {
    if (!attempt || !attempt.active) return;
    if (!window.MBQuestions) {
      alert('Questions did not load. Reload the page.');
      return;
    }
    var questions;
    try {
      questions = MBQuestions.generateLevel(level, ITEMS).map(function (q) {
        if (!MBQuestions.verify(q).ok) throw new Error('bad item');
        return { prompt: q.prompt, options: q.options.slice(), answer: q.answer, kind: q.kind };
      });
    } catch (e) {
      alert('Could not build this level. Reload and try again.');
      return;
    }
    run = {
      level: level,
      questions: questions,
      qIndex: 0,
      lives: LIVES,
      correct: 0,
      score: 0,
      over: false,
      endedByLives: false,
      phase: 'aim',
      resolved: false,
      hoops: [],
      ball: { x: 0, y: 0, vx: 0, vy: 0, r: 12, alive: false, spin: 0, trail: [], sink: null, ricochet: null, hidden: false },
      release: 0,
      drag: null,
      tapShot: null,
      introT: 0.55,
      flash: null,
      pendingEnd: false,
      clock: 0,
      itemT: ITEM_SEC[level] || 15,
      itemMax: ITEM_SEC[level] || 15
    };
    particles = [];
    show('game');
    requestAnimationFrame(function () {
      resize();
      if (run) beginQuestion();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    });
    if (!DEMO && attempt && attempt.active) snapshotOpenAttempt({ nextLevel: level, awaitingNext: false });
  }

  function startAttempt() {
    return (async function () {
      if (!DEMO) {
        var rec = await fetchRemoteRecord();
        mergeRemote(rec);
        afterRemote(rec);
        if (progress.attemptsUsed >= MAX_ATTEMPTS) {
          clearOpen();
          saveLocal();
          paintLobby();
          return;
        }
      }
      Sound.unlock();
      if (!DEMO && progress.openAttempt && progress.attemptsUsed < MAX_ATTEMPTS) {
        var oa = progress.openAttempt;
        var lvl = clampLevel(oa.nextLevel);
        attempt = {
          num: Math.max(1, Number(oa.num) || (progress.attemptsUsed + 1)),
          score: Math.max(0, Number(oa.score) || 0),
          bestLevel: Math.max(0, Number(oa.bestLevel) || 0),
          totalCorrect: Math.max(0, Number(oa.totalCorrect) || 0),
          active: true
        };
        snapshotOpenAttempt({ nextLevel: lvl, awaitingNext: false });
        startLevel(lvl);
        return;
      }
      attempt = {
        num: DEMO ? 1 : progress.attemptsUsed + 1,
        score: 0,
        bestLevel: 0,
        totalCorrect: 0,
        active: true
      };
      if (!DEMO) snapshotOpenAttempt({ nextLevel: 1, awaitingNext: false });
      startLevel(1);
    })();
  }

  function burst(x, y, good) {
    var n = reduceMotion ? 6 : 14;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n;
      var sp = 50 + Math.random() * 130;
      particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        t: 0.4 + Math.random() * 0.25,
        color: good ? (Math.random() < 0.5 ? '#fde68a' : '#fff') : '#fecaca',
        r: 2 + Math.random() * 2.5
      });
    }
  }

  function markResolved() {
    run.resolved = true;
    run.phase = 'resolve';
    run.drag = null;
    run.tapShot = null;
  }

  function popLives() {
    var livesEl = $('hud-lives');
    if (!livesEl) return;
    livesEl.classList.remove('pop');
    void livesEl.offsetWidth;
    livesEl.classList.add('pop');
  }

  function failLife(message, spoken) {
    if (!run || run.resolved || run.over) return;
    markResolved();
    run.ball.alive = false;
    run.ball.hidden = true;
    run.ball.sink = null;
    run.ball.ricochet = null;
    run.lives--;
    run.flash = { text: message, sub: 'Life lost', good: false, t: 0.85 };
    shakeT = reduceMotion ? 0 : 0.28;
    Sound.buzz();
    buzzHaptic(false);
    announce(spoken || (message + '. A life was lost.'));
    popLives();
    if (run.lives <= 0) {
      run.endedByLives = true;
      run.pendingEnd = true;
    }
    updateHud();
  }

  function awardMake(hoop) {
    if (!run || run.resolved || run.over || !hoop) return;
    markResolved();
    var gained = shotPoints(run.level, run.lockedTime, run.itemMax);
    var cap = levelMax(run.level);
    if (run.score + gained > cap) gained = Math.max(0, cap - run.score);
    run.score += gained;
    run.correct++;
    if (attempt) attempt.totalCorrect++;
    hoop.flash = 0.65;
    hoop.flashGood = true;
    hoop.net = 1.45;
    run.ball.alive = true;
    run.ball.hidden = false;
    run.ball.sink = {
      hoop: hoop,
      t: 0,
      T: reduceMotion ? 0.42 : 0.72,
      x0: run.ball.x,
      y0: hoop.rimY
    };
    run.ball.x = hoop.x;
    run.ball.y = hoop.rimY + 1;
    run.flash = { text: 'SWISH', sub: '+' + gained, good: true, t: 1.2 };
    burst(hoop.x, hoop.rimY + 4, true);
    Sound.swish();
    Sound.ding();
    buzzHaptic(true);
    announce('Swish. Plus ' + gained + ' points.');
    updateHud();
  }

  function awardMissAtHoop(hoop) {
    if (!run || run.resolved || run.over || !hoop) return;
    markResolved();
    hoop.flash = 0.45;
    hoop.flashGood = false;
    var side = run.ball.x < hoop.x ? -1 : 1;
    if (Math.abs(run.ball.x - hoop.x) < 4) side = run.ball.vx < 0 ? -1 : 1;
    run.ball.alive = true;
    run.ball.hidden = false;
    run.ball.sink = null;
    run.ball.ricochet = {
      t: 0,
      T: reduceMotion ? 0.28 : 0.48,
      x: hoop.x + side * hoop.rimR * 0.3,
      y: hoop.rimY - 2,
      vx: side * (150 + Math.abs(run.ball.vx) * 0.15),
      vy: -220
    };
    run.ball.x = run.ball.ricochet.x;
    run.ball.y = run.ball.ricochet.y;
    run.lives--;
    run.flash = { text: 'NO GOOD', sub: 'Life lost', good: false, t: 1.05 };
    shakeT = reduceMotion ? 0 : 0.22;
    burst(hoop.x, hoop.rimY, false);
    Sound.bounce();
    Sound.buzz();
    buzzHaptic(false);
    announce('No good. A life was lost.');
    popLives();
    if (run.lives <= 0) {
      run.endedByLives = true;
      run.pendingEnd = true;
    }
    updateHud();
  }

  function beginRimContact(hoop) {
    if (!run || run.resolved || run.over || !hoop) return;
    var q = run.questions[run.qIndex];
    if (q && String(hoop.label) === String(q.answer)) awardMake(hoop);
    else awardMissAtHoop(hoop);
  }

  function resolveMiss(kind) {
    if (kind === 'time') failLife('TIME UP', 'Time up. A life was lost.');
    else failLife('MISS', 'Missed the rim. A life was lost.');
  }

  function advanceQuestion() {
    if (!run || run.over) return;
    run.qIndex++;
    if (run.qIndex >= ITEMS) {
      endLevel(true);
      return;
    }
    beginQuestion();
  }

  function endLevel(finished) {
    if (!run || run.over) return;
    run.over = true;
    cancelAnimationFrame(raf);
    if (attempt) {
      attempt.score += run.score;
      attempt.bestLevel = Math.max(attempt.bestLevel, run.level);
    }
    var isLast = run.level >= LEVELS;
    var died = !!run.endedByLives;
    var seen = died ? Math.min(ITEMS, run.qIndex + 1) : ITEMS;
    $('sum-title').textContent = isLast ? 'Run complete' : (died ? 'Out of lives' : 'Level ' + run.level + ' clear');
    $('sum-detail').textContent =
      'Shots made this level: ' + run.correct + ' of ' + seen +
      '. Level points: ' + run.score +
      '. Run total: ' + (attempt ? attempt.score : 0) + '.' +
      (died && !isLast ? ' Next level starts with 3 fresh lives.' : '') +
      (!died && !isLast ? ' Next level starts with 3 fresh lives.' : '') +
      (isLast ? ' All 5 levels are done.' : '');
    if (isLast) {
      finishAttempt().then(function () { paintSummaryButtons(false); });
    } else {
      if (!DEMO) snapshotOpenAttempt({ nextLevel: run.level + 1, awaitingNext: true });
      $('sum-sync').textContent = (DEMO ? 'Demo · ' : '1 try · ') + 'Level ' + (run.level + 1) + ' is next.';
      paintSummaryButtons(true);
    }
    show('summary');
  }

  async function finishAttempt() {
    if (!attempt || !attempt.active) return;
    var score = attempt.score;
    var bestLevel = attempt.bestLevel;
    attempt.active = false;
    if (DEMO) {
      $('sum-sync').textContent = 'Demo mode — ' + score + ' pts were not saved. No try was used.';
      return;
    }
    if (!Number.isFinite(score) || score < 0 || score > MAX_PLAUSIBLE) {
      progress.attemptsUsed = Math.max(progress.attemptsUsed + 1, attempt.num);
      clearOpen();
      saveLocal();
      $('sum-sync').textContent = 'This total cannot be saved. Ask your teacher if this looks wrong.';
      return;
    }
    progress.attemptsUsed = Math.max(progress.attemptsUsed + 1, attempt.num);
    progress.attemptScores = (progress.attemptScores || []).concat([score]);
    progress.bestTotal = Math.max(progress.bestTotal, score);
    progress.bestLevel = Math.max(progress.bestLevel, bestLevel);
    clearOpen();
    saveLocal();
    var entry = {
      name: player.name,
      grade: player.grade,
      section: player.section || '',
      total: progress.bestTotal,
      bestLevel: progress.bestLevel,
      attempts: progress.attemptsUsed,
      attemptScores: progress.attemptScores.slice(-4),
      ts: Date.now()
    };
    $('sum-sync').textContent = 'Saving your score…';
    setPending(entry);
    var ok = await submitWithRetry(entry);
    $('sum-sync').textContent = ok
      ? 'Saved online — on the leaderboard. Your total: ' + progress.bestTotal + '. Tries used: ' + progress.attemptsUsed + '/' + MAX_ATTEMPTS + '.'
      : 'No internet — saved on this phone only. It will upload automatically when you are online (keep or reopen this page). Total: ' + progress.bestTotal + '. Tries: ' + progress.attemptsUsed + '/' + MAX_ATTEMPTS + '.';
  }

  function paintSummaryButtons(canNext) {
    var left = MAX_ATTEMPTS - progress.attemptsUsed;
    $('btn-next').hidden = !canNext;
    $('btn-next').style.display = canNext ? '' : 'none';
    if (!canNext && (DEMO || left > 0)) {
      $('btn-retry').hidden = false;
      $('btn-retry').style.display = '';
      $('btn-retry').textContent = DEMO ? 'Play demo again' : 'Start run (1 try)';
    } else {
      $('btn-retry').hidden = true;
      $('btn-retry').style.display = 'none';
    }
  }

  function launch(vx, vy, from, tapHoop) {
    if (!run || run.phase !== 'aim' || run.resolved) return;
    run.phase = 'flight';
    run.lockedTime = run.itemT;
    run.release = 0.42;
    run.ball.x = from.x;
    run.ball.y = from.y;
    run.ball.vx = vx;
    run.ball.vy = vy;
    run.ball.alive = true;
    run.ball.hidden = false;
    run.ball.sink = null;
    run.ball.ricochet = null;
    run.ball.trail = [];
    run.drag = null;
    run.tapShot = tapHoop ? { hoop: tapHoop, t: 0, T: 0.85, arc: tapArc(from, tapHoop) } : null;
    if (run.tapShot) run.tapShot.T = run.tapShot.arc.T;
    Sound.release();
  }

  function tapArc(from, hoop) {
    var drop = Math.max(40, from.y - hoop.rimY);
    var lift = Math.max(78, drop * 0.48);
    return {
      T: Math.max(0.78, Math.min(1.2, 0.58 + drop / 860)),
      p0: { x: from.x, y: from.y },
      p1: { x: (from.x + hoop.x) / 2, y: Math.max(8, hoop.rimY - lift) },
      p2: { x: hoop.x, y: hoop.rimY + 4 }
    };
  }
  function bezierPoint(arc, u) {
    var o = 1 - u;
    return {
      x: o * o * arc.p0.x + 2 * o * u * arc.p1.x + u * u * arc.p2.x,
      y: o * o * arc.p0.y + 2 * o * u * arc.p1.y + u * u * arc.p2.y
    };
  }

  function shootTap(hoop) {
    var from = playerLayout({ arm: 1, crouch: 0, jump: 6, aim: (hoop.x - W * 0.5) / Math.max(1, W) }).hand;
    launch(0, -40, from, hoop);
  }

  function idleHand() {
    return playerLayout({ arm: 0, crouch: 0, jump: 0, aim: 0 }).hand;
  }

  function pulledPoint() {
    var o = idleHand();
    if (!run || !run.drag) return o;
    var dx = run.drag.x - o.x;
    var dy = run.drag.y - o.y;
    var len = Math.hypot(dx, dy) || 1;
    var max = Math.min(118, H * 0.18);
    var k = Math.min(max, len) / len;
    return { x: o.x + dx * k, y: o.y + dy * k };
  }

  function pointerPos(ev) {
    var r = canvas.getBoundingClientRect();
    var src = ev;
    if (ev.touches && ev.touches[0]) src = ev.touches[0];
    else if (ev.changedTouches && ev.changedTouches[0]) src = ev.changedTouches[0];
    return {
      x: ((src.clientX - r.left) / Math.max(1, r.width)) * W,
      y: ((src.clientY - r.top) / Math.max(1, r.height)) * H
    };
  }

  function onDown(ev) {
    if (!run || run.over) return;
    if (ev.cancelable) ev.preventDefault();
    Sound.unlock();
    if (run.introT > 0) { run.introT = 0; return; }
    if (run.phase !== 'aim' || run.resolved) return;
    var p = pointerPos(ev);
    if (tapAim) {
      var hoop = hoopAt(p.x, p.y);
      if (hoop) { shootTap(hoop); return; }
    }
    var o = idleHand();
    var feet = playerLayout({ arm: 0, crouch: 0, jump: 0, aim: 0 });
    if (Math.hypot(p.x - o.x, p.y - o.y) < Math.max(78, W * 0.22) || Math.hypot(p.x - feet.feetX, p.y - feet.feetY) < 90 * feet.s || p.y > H * 0.58) {
      run.drag = { x: p.x, y: p.y, id: ev.pointerId };
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
    }
  }
  function onMove(ev) {
    if (!run || !run.drag) return;
    if (ev.pointerId != null && run.drag.id != null && ev.pointerId !== run.drag.id) return;
    if (ev.cancelable) ev.preventDefault();
    var p = pointerPos(ev);
    run.drag.x = p.x;
    run.drag.y = p.y;
  }
  function onUp(ev) {
    if (!run || !run.drag) return;
    if (ev.pointerId != null && run.drag.id != null && ev.pointerId !== run.drag.id) return;
    if (ev.cancelable) ev.preventDefault();
    var p = pointerPos(ev);
    run.drag.x = p.x;
    run.drag.y = p.y;
    var o = idleHand();
    var v = pulledPoint();
    var dx = o.x - v.x;
    var dy = o.y - v.y;
    run.drag = null;
    if (Math.hypot(dx, dy) < 20) return;
    var vx = dx * DRAG_SCALE;
    var vy = dy * DRAG_SCALE;
    var sp = Math.hypot(vx, vy);
    var max = 1700;
    if (sp > max) { vx *= max / sp; vy *= max / sp; }
    launch(vx, vy, v, null);
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  $('chk-tap').checked = tapAim;
  $('chk-tap').onchange = function (e) {
    tapAim = !!e.target.checked;
    try { localStorage.setItem('mb-tap', tapAim ? '1' : '0'); } catch (err) {}
    $('ctrl-hint').textContent = tapAim
      ? 'Tap a hoop to shoot · or drag the ball back and release'
      : 'Drag the ball back, then release to shoot';
  };
  $('ctrl-hint').textContent = tapAim
    ? 'Tap a hoop to shoot · or drag the ball back and release'
    : 'Drag the ball back, then release to shoot';

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function paintBackground(c, w, h) {
    var sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.28, '#bae6fd');
    sky.addColorStop(0.48, '#fde68a');
    sky.addColorStop(0.62, '#86efac');
    sky.addColorStop(1, '#14532d');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    c.fillStyle = '#166534';
    c.beginPath();
    c.moveTo(0, h * 0.58);
    c.quadraticCurveTo(w * 0.3, h * 0.5, w * 0.55, h * 0.56);
    c.quadraticCurveTo(w * 0.8, h * 0.62, w, h * 0.5);
    c.lineTo(w, h * 0.66);
    c.lineTo(0, h * 0.7);
    c.fill();

    function palm(x, base) {
      c.fillStyle = '#78350f';
      c.fillRect(x - 4, base - 70, 8, 74);
      c.fillStyle = '#15803d';
      for (var i = 0; i < 5; i++) {
        c.beginPath();
        c.ellipse(x + Math.cos(i) * 16, base - 74, 28, 8, (i - 2) * 0.45, 0, Math.PI * 2);
        c.fill();
      }
    }
    palm(w * 0.08, h * 0.62);
    palm(w * 0.92, h * 0.6);

    c.fillStyle = '#5d4037';
    c.fillRect(0, 0, w, Math.max(18, h * 0.055));
    c.fillStyle = 'rgba(255,255,255,.08)';
    for (var s = 0; s < w; s += 14) c.fillRect(s, 0, 7, Math.max(18, h * 0.055));
    c.strokeStyle = 'rgba(93,64,55,.35)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, h * 0.055);
    c.lineTo(w, h * 0.055);
    c.stroke();

    c.fillStyle = '#6d4c41';
    c.fillRect(8, h * 0.04, 10, h * 0.62);
    c.fillRect(w - 18, h * 0.04, 10, h * 0.62);

    var top = h * 0.56;
    c.fillStyle = '#1f8a3b';
    c.beginPath();
    c.moveTo(w * 0.06, top);
    c.lineTo(w * 0.94, top);
    c.lineTo(w * 1.08, h + 2);
    c.lineTo(-w * 0.08, h + 2);
    c.fill();
    var shade = c.createLinearGradient(0, top, 0, h);
    shade.addColorStop(0, 'rgba(0,0,0,.18)');
    shade.addColorStop(0.4, 'rgba(0,0,0,0)');
    c.fillStyle = shade;
    c.fillRect(0, top, w, h - top);

    c.strokeStyle = 'rgba(255,255,255,.85)';
    c.lineWidth = 2;
    c.strokeRect(w * 0.1, top + 4, w * 0.8, 2);
    c.beginPath();
    c.moveTo(w * 0.32, top);
    c.lineTo(w * 0.28, h);
    c.moveTo(w * 0.68, top);
    c.lineTo(w * 0.72, h);
    c.moveTo(w * 0.32, top + (h - top) * 0.42);
    c.lineTo(w * 0.68, top + (h - top) * 0.42);
    c.stroke();
    c.beginPath();
    c.arc(w * 0.5, h * 0.98, Math.min(w, h) * 0.18, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();

    c.fillStyle = 'rgba(255,255,255,.9)';
    c.font = '800 ' + Math.max(12, w * 0.04) + 'px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('BNHS', w * 0.5, top - 8);
  }

  function ensureBg() {
    var key = Math.round(W) + 'x' + Math.round(H) + '@' + dpr;
    if (bgCache && bgKey === key) return;
    var cnv = document.createElement('canvas');
    cnv.width = Math.max(1, Math.round(W * dpr));
    cnv.height = Math.max(1, Math.round(H * dpr));
    var c = cnv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBackground(c, W, H);
    bgCache = cnv;
    bgKey = key;
  }

  function netDepth(h) {
    return Math.max(36, h.rimR * 1.9);
  }

  function poseNow() {
    var aim = 0;
    var pull = 0;
    if (run && run.tapShot && run.tapShot.hoop) {
      aim = (run.tapShot.hoop.x - W * 0.5) / Math.max(1, W);
    } else if (run && run.ball && run.ball.sink) {
      aim = (run.ball.sink.hoop.x - W * 0.5) / Math.max(1, W);
    } else if (run && run.ball && run.phase === 'flight') {
      aim = Math.max(-1, Math.min(1, (run.ball.vx || 0) / 700));
    }
    if (run && run.drag) {
      var o = playerLayout({ arm: 0, crouch: 0, jump: 0, aim: 0 }).hand;
      pull = Math.min(1, Math.hypot(run.drag.x - o.x, run.drag.y - o.y) / 100);
      return { arm: 0.08, crouch: 0.2 + pull * 0.75, jump: 0, aim: aim, pull: pull };
    }
    var arm = run && run.release ? Math.min(1, run.release) : 0;
    return {
      arm: arm,
      crouch: (1 - arm) * 0.08,
      jump: Math.sin(Math.min(1, arm) * Math.PI) * 11,
      aim: aim,
      pull: 0
    };
  }

  function courtScale() {
    var s = Math.max(0.95, Math.min(1.55, H / 480));
    if (W > 760) s = Math.min(2.05, s * 1.45);
    return s;
  }

  function playerLayout(pose) {
    pose = pose || { arm: 0, crouch: 0, jump: 0, aim: 0 };
    var s = courtScale();
    var feetY = Math.min(H - 4, H * 0.94);
    var feetX = W * 0.5;
    var rimClear = H * 0.46;
    if (run && run.hoops && run.hoops[0]) rimClear = run.hoops[0].rimY + run.hoops[0].rimR + netDepth(run.hoops[0]) + 28;
    var height = 124 * s;
    if (feetY - height < rimClear) s = Math.max(0.58, (feetY - rimClear) / 124);
    var jump = (pose.jump || 0) * s;
    var crouch = (pose.crouch || 0) * 14 * s;
    var arm = pose.arm || 0;
    var aim = pose.aim || 0;
    var chest = { x: feetX + 16 * s, y: feetY - 70 * s + crouch - jump };
    var ext = { x: feetX + (6 + aim * 34) * s, y: feetY - 118 * s - jump };
    return {
      s: s,
      feetX: feetX,
      feetY: feetY,
      crouch: crouch,
      jump: jump,
      arm: arm,
      aim: aim,
      hand: {
        x: chest.x + (ext.x - chest.x) * arm,
        y: chest.y + (ext.y - chest.y) * arm
      }
    };
  }

  function drawHoop(h, glow) {
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(h.x - 10, 8);
    ctx.lineTo(h.x - h.backW * 0.28, h.backTop);
    ctx.moveTo(h.x + 10, 8);
    ctx.lineTo(h.x + h.backW * 0.28, h.backTop);
    ctx.stroke();

    ctx.fillStyle = glow ? '#fef3c7' : '#f8fafc';
    ctx.strokeStyle = glow ? '#f59e0b' : '#334155';
    ctx.lineWidth = glow ? 4 : 3;
    roundRect(ctx, h.x - h.backW / 2, h.backTop, h.backW, h.backH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(51,65,85,.45)';
    ctx.lineWidth = 1.5;
    var iw = h.backW * 0.46;
    var ih = h.backH * 0.42;
    ctx.strokeRect(h.x - iw / 2, h.backTop + h.backH * 0.38, iw, ih);

    if (h.flash > 0) {
      ctx.fillStyle = h.flashGood ? 'rgba(250, 204, 21, .45)' : 'rgba(239, 68, 68, .4)';
      roundRect(ctx, h.x - h.backW / 2, h.backTop, h.backW, h.backH, 4);
      ctx.fill();
    }

    ctx.fillStyle = '#1c1917';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var size = Math.max(11, Math.min(22, h.backW * 0.28));
    ctx.font = '800 ' + size + 'px system-ui, sans-serif';
    while (size > 10 && ctx.measureText(h.label).width > h.backW - 10) {
      size -= 1;
      ctx.font = '800 ' + size + 'px system-ui, sans-serif';
    }
    ctx.fillText(h.label, h.x, h.backTop + h.backH * 0.38);
  }

  function drawRim(h) {
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = Math.max(3, h.rimR * 0.2);
    ctx.beginPath();
    ctx.ellipse(h.x, h.rimY, h.rimR, Math.max(4, h.rimR * 0.34), 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(3.5, h.rimR * 0.24);
    ctx.beginPath();
    ctx.ellipse(h.x, h.rimY, h.rimR, Math.max(4, h.rimR * 0.34), 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  function drawNet(h, layer) {
    var depth = netDepth(h);
    var amp = Math.min(1.2, h.net || 0);
    var clock = (run && run.clock) || 0;
    var sway = Math.sin(clock * 21) * amp * h.rimR * (layer === 'front' ? 0.62 : 0.28);
    var bulge = 0;
    if (run && run.ball && run.ball.sink && run.ball.sink.hoop === h) {
      var u = Math.min(1, run.ball.sink.t / run.ball.sink.T);
      bulge = Math.sin(u * Math.PI) * h.rimR * (layer === 'front' ? 0.28 : 0.1);
    }
    ctx.strokeStyle = layer === 'front' ? 'rgba(255,255,255,.96)' : 'rgba(255,255,255,.42)';
    ctx.lineWidth = layer === 'front' ? 1.7 : 1.05;
    ctx.lineCap = 'round';
    var strands = layer === 'front' ? [-2.2, -1.1, 0, 1.1, 2.2] : [-1.6, -0.5, 0.6, 1.7];
    for (var i = 0; i < strands.length; i++) {
      var k = strands[i];
      var spread = layer === 'front' ? 0.34 : 0.22;
      ctx.beginPath();
      ctx.moveTo(h.x + k * h.rimR * spread, h.rimY + 2);
      ctx.quadraticCurveTo(
        h.x + k * h.rimR * (spread + 0.08) + sway + bulge * (k === 0 ? 0.2 : Math.sign(k)),
        h.rimY + depth * 0.55,
        h.x + sway * 0.45,
        h.rimY + depth
      );
      ctx.stroke();
    }
    if (layer === 'front') {
      ctx.lineWidth = 1.15;
      for (var band = 1; band <= 3; band++) {
        var by = h.rimY + depth * (0.22 * band);
        var narrow = 1 - band * 0.16;
        ctx.beginPath();
        ctx.moveTo(h.x - h.rimR * 0.7 * narrow + sway * 0.3, by);
        ctx.quadraticCurveTo(h.x + sway * 0.4, by + 3 + bulge, h.x + h.rimR * 0.7 * narrow + sway * 0.3, by);
        ctx.stroke();
      }
    }
  }

  function drawPlayer(L) {
    var s = L.s;
    var x = L.feetX;
    var y = L.feetY - L.jump;
    var knee = L.crouch;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath();
    ctx.ellipse(x, L.feetY + 3, 30 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#d7a56d';
    ctx.lineWidth = 7.2 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    function leg(x0, y0, x1, y1, x2, y2) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    leg(x - 7 * s, y - 48 * s + knee * 0.3, x - 13 * s, y - 24 * s + knee, x - 15 * s, y - 2);
    leg(x + 7 * s, y - 48 * s + knee * 0.3, x + 15 * s, y - 22 * s + knee * 0.7, x + 16 * s, y - 2);

    ctx.fillStyle = '#f8fafc';
    roundRect(ctx, x - 22 * s, y - 5, 14 * s, 6 * s, 2 * s);
    ctx.fill();
    roundRect(ctx, x + 8 * s, y - 5, 14 * s, 6 * s, 2 * s);
    ctx.fill();
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(x - 21 * s, y - 3, 12 * s, 2.4 * s);
    ctx.fillRect(x + 9 * s, y - 3, 12 * s, 2.4 * s);

    ctx.fillStyle = '#166534';
    roundRect(ctx, x - 16 * s, y - 56 * s + knee * 0.25, 32 * s, 16 * s, 4 * s);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - 16 * s, y - 56 * s + knee * 0.25, 32 * s, 2.2 * s);

    ctx.fillStyle = '#ea580c';
    roundRect(ctx, x - 16 * s, y - 86 * s + knee * 0.15, 32 * s, 32 * s, 7 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.fillRect(x - 2 * s, y - 84 * s + knee * 0.15, 4 * s, 28 * s);
    ctx.fillStyle = '#fff7ed';
    ctx.font = '800 ' + Math.max(10, 13 * s) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7', x + 7 * s, y - 70 * s + knee * 0.15);

    ctx.fillStyle = '#e7b98a';
    ctx.beginPath();
    ctx.arc(x, y - 100 * s + knee * 0.1, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a211c';
    ctx.beginPath();
    ctx.arc(x, y - 104 * s + knee * 0.1, 13 * s, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.fillRect(x - 12 * s, y - 106 * s, 24 * s, 4 * s);
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(x - 4.2 * s, y - 100 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.arc(x + 4.2 * s, y - 100 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(x, y - 95 * s, 3.2 * s, 0.15, Math.PI - 0.15);
    ctx.stroke();

    ctx.strokeStyle = '#e7b98a';
    ctx.lineWidth = 6.4 * s;
    var guide = { x: x - 16 * s, y: y - 62 * s + knee * 0.2 };
    ctx.beginPath();
    ctx.moveTo(x - 10 * s, y - 78 * s);
    ctx.quadraticCurveTo(x - 22 * s, y - 70 * s, guide.x, guide.y);
    ctx.stroke();
    ctx.fillStyle = '#e7b98a';
    ctx.beginPath();
    ctx.arc(guide.x, guide.y, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();

    var shoulder = { x: x + 10 * s, y: y - 80 * s + knee * 0.12 };
    var hand = L.hand;
    var elbow = {
      x: shoulder.x + (hand.x - shoulder.x) * 0.55 + (1 - L.arm) * 8 * s,
      y: shoulder.y + (hand.y - shoulder.y) * 0.42 + (1 - L.arm) * 6 * s
    };
    ctx.strokeStyle = '#e7b98a';
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.quadraticCurveTo(elbow.x, elbow.y, hand.x, hand.y);
    ctx.stroke();
    ctx.fillStyle = '#f0c79a';
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 4.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBall(x, y, r, spin) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.2, 0, 0, r);
    g.addColorStop(0, '#ffedd5');
    g.addColorStop(0.45, '#f97316');
    g.addColorStop(1, '#c2410c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = Math.max(1.2, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0.4, 2.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 3.5, 5.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    if (W < 40) return;
    ensureBg();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var sx = 0, sy = 0;
    if (shakeT > 0) {
      sx = (Math.random() - 0.5) * 8 * shakeT;
      sy = (Math.random() - 0.5) * 6 * shakeT;
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.drawImage(bgCache, 0, 0, W, H);

    var t = (run && run.clock) || 0;
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.ellipse((W * 0.2 + t * 12) % (W + 80) - 40, H * 0.16, 36, 14, 0, 0, Math.PI * 2);
    ctx.ellipse((W * 0.65 + t * 8) % (W + 100) - 50, H * 0.12, 28, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    var glow = null;
    if (run && run.drag && run.phase === 'aim') {
      var pv = previewVelocity();
      if (pv) {
        var pred = simulateFlight(pv.from.x, pv.from.y, pv.vx, pv.vy, run.hoops, 1.8);
        if (pred && pred.type === 'swish') glow = pred.hoop;
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        var x = pv.from.x, y = pv.from.y, vx = pv.vx, vy = pv.vy;
        for (var i = 0; i < 16; i++) {
          vy += G * 0.045;
          x += vx * 0.045;
          y += vy * 0.045;
          ctx.globalAlpha = 0.85 - i * 0.045;
          ctx.beginPath();
          ctx.arc(x, y, 3.2, 0, Math.PI * 2);
          ctx.fill();
          if (y > H) break;
        }
        ctx.globalAlpha = 1;
      }
    }

    var pose = poseNow();
    var player = playerLayout(pose);
    if (run && run.drag) player.hand = pulledPoint();
    var ballDraw = ballOnScreen(player);
    var through = ballDraw && ballInNet(ballDraw);

    if (run && run.hoops) {
      for (var hi = 0; hi < run.hoops.length; hi++) drawHoop(run.hoops[hi], glow === run.hoops[hi]);
      for (var nb = 0; nb < run.hoops.length; nb++) drawNet(run.hoops[nb], 'back');
    }
    if (through) drawBall(ballDraw.x, ballDraw.y, ballDraw.r, ballDraw.spin);
    if (run && run.hoops) {
      for (var ri = 0; ri < run.hoops.length; ri++) drawRim(run.hoops[ri]);
      for (var nf = 0; nf < run.hoops.length; nf++) drawNet(run.hoops[nf], 'front');
    }

    drawPlayer(player);

    if (ballDraw && !through) {
      if (run.ball.trail && (run.phase === 'flight' || run.ball.ricochet)) {
        for (var ti = 0; ti < run.ball.trail.length; ti++) {
          var tr = run.ball.trail[ti];
          ctx.globalAlpha = 0.12 + ti * 0.07;
          drawBall(tr.x, tr.y, run.ball.r * 0.65, tr.spin || 0);
        }
        ctx.globalAlpha = 1;
      }
      drawBall(ballDraw.x, ballDraw.y, ballDraw.r, ballDraw.spin);
    }

    for (var pi = 0; pi < particles.length; pi++) {
      var p = particles[pi];
      ctx.globalAlpha = Math.max(0, p.t * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (run && run.flash) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(15, 41, 24, .75)';
      ctx.fillStyle = run.flash.good ? '#fef3c7' : '#fee2e2';
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.strokeText(run.flash.text, W / 2, H * 0.48);
      ctx.fillText(run.flash.text, W / 2, H * 0.48);
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.strokeText(run.flash.sub, W / 2, H * 0.48 + 32);
      ctx.fillText(run.flash.sub, W / 2, H * 0.48 + 32);
    }

    if (run && run.introT > 0) {
      ctx.fillStyle = 'rgba(15, 41, 24, .45)';
      ctx.fillRect(0, H * 0.4, W, 64);
      ctx.fillStyle = '#fff7ed';
      ctx.textAlign = 'center';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText('Level ' + run.level + ' · ' + (LEVEL_TITLE[run.level] || ''), W / 2, H * 0.4 + 26);
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText('3 lives · tap to start the clock', W / 2, H * 0.4 + 48);
    }
    ctx.restore();
  }

  function previewVelocity() {
    if (!run || !run.drag) return null;
    var o = idleHand();
    var v = pulledPoint();
    var dx = o.x - v.x;
    var dy = o.y - v.y;
    if (Math.hypot(dx, dy) < 20) return null;
    var vx = dx * DRAG_SCALE;
    var vy = dy * DRAG_SCALE;
    var sp = Math.hypot(vx, vy);
    var max = 1700;
    if (sp > max) { vx *= max / sp; vy *= max / sp; }
    return { vx: vx, vy: vy, from: v };
  }

  function ballOnScreen(player) {
    if (!run || !run.ball || run.ball.hidden) return null;
    var b = run.ball;
    var x = b.x;
    var y = b.y;
    var r = b.r;
    var spin = b.spin || 0;
    if (run.phase === 'aim' && !run.drag && player) {
      var bob = Math.abs(Math.sin((run.clock || 0) * 5.2)) * 6 * player.s;
      x = player.hand.x;
      y = player.hand.y + bob;
    } else if (run.phase === 'aim' && run.drag) {
      var pp = pulledPoint();
      x = pp.x;
      y = pp.y;
    }
    if (b.sink) {
      var u = Math.min(1, b.sink.t / b.sink.T);
      r = b.r * (1 - u * 0.2);
    }
    return { x: x, y: y, r: r, spin: spin };
  }

  function ballInNet(drawPos) {
    if (!run || !run.hoops || !drawPos) return false;
    if (run.phase === 'aim') return false;
    for (var i = 0; i < run.hoops.length; i++) {
      var h = run.hoops[i];
      var depth = netDepth(h);
      if (Math.abs(drawPos.x - h.x) <= h.rimR * 0.98 && drawPos.y >= h.rimY - 1 && drawPos.y <= h.rimY + depth + 2) {
        return true;
      }
    }
    return false;
  }

  function stepSink(dt) {
    var s = run.ball.sink;
    if (!s) return;
    s.t += dt;
    var u = Math.min(1, s.t / s.T);
    var depth = netDepth(s.hoop);
    var ease = u * (2 - u);
    run.ball.x = s.hoop.x + (s.x0 - s.hoop.x) * (1 - Math.min(1, u * 3));
    run.ball.y = s.y0 + ease * depth;
    run.ball.spin += dt * 9;
    if (s.hoop.net < 0.35) s.hoop.net = 0.9;
    if (u >= 1) {
      run.ball.sink = null;
      run.ball.alive = false;
      run.ball.hidden = true;
    }
  }

  function stepRicochet(dt) {
    var r = run.ball.ricochet;
    if (!r) return;
    r.t += dt;
    r.vy += G * 0.65 * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    run.ball.x = r.x;
    run.ball.y = r.y;
    run.ball.spin += dt * 7;
    run.ball.vx = r.vx;
    run.ball.vy = r.vy;
    if (r.t >= r.T || r.y > H - 6) {
      run.ball.ricochet = null;
      run.ball.alive = false;
      run.ball.hidden = true;
    }
  }

  function stepBall(dt) {
    var ball = run.ball;
    var left = Math.min(dt, 0.05);
    var step = 1 / 120;
    while (left > 0 && ball.alive && !run.resolved) {
      var h = Math.min(step, left);
      var px = ball.x;
      var py = ball.y;
      if (run.tapShot) {
        run.tapShot.t += h;
        var u = Math.max(0, Math.min(1, run.tapShot.t / run.tapShot.T));
        var pos = bezierPoint(run.tapShot.arc, u);
        ball.x = pos.x;
        ball.y = pos.y;
        ball.vx = (ball.x - px) / h;
        ball.vy = (ball.y - py) / h;
        ball.spin += ball.vx * h * 0.01;
        var tapCross = sampleCross(px, py, ball.x, ball.y, run.hoops);
        if (tapCross && tapCross.hoop === run.tapShot.hoop) {
          ball.x = run.tapShot.hoop.x;
          ball.y = run.tapShot.hoop.rimY;
          beginRimContact(run.tapShot.hoop);
          return;
        }
        if (u >= 1 && !run.resolved) {
          ball.x = run.tapShot.hoop.x;
          ball.y = run.tapShot.hoop.rimY;
          beginRimContact(run.tapShot.hoop);
          return;
        }
        left -= h;
        continue;
      }
      ball.vy += G * h;
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;
      ball.spin += ball.vx * h * 0.01;
      var cross = sampleCross(px, py, ball.x, ball.y, run.hoops);
      if (cross && (cross.type === 'swish' || cross.type === 'clank')) {
        ball.x = cross.x;
        ball.y = cross.y;
        beginRimContact(cross.hoop);
        return;
      }
      if (ball.y > H - 8) {
        Sound.bounce();
        resolveMiss('floor');
        return;
      }
      if (ball.x < -40 || ball.x > W + 40) {
        resolveMiss('out');
        return;
      }
      left -= h;
    }
  }

  function loop(ts) {
    if (!run || run.over) return;
    if (!run.lastTs) run.lastTs = ts;
    var dt = Math.min(0.05, (ts - run.lastTs) / 1000 || 0.016);
    run.lastTs = ts;
    run.clock += dt;
    if (W < 40 || Math.abs($('game-wrap').getBoundingClientRect().width - W) > 3) resize();

    if (run.introT > 0) {
      run.introT -= dt;
      draw();
      raf = requestAnimationFrame(loop);
      return;
    }

    if (run.release > 0 && run.release < 1) {
      run.release = Math.min(1, run.release + dt / 0.24);
    }

    if (run.phase === 'aim' && !run.resolved) {
      run.itemT -= dt;
      if (run.itemT <= 0) {
        run.itemT = 0;
        resolveMiss('time');
      }
      updateTimer();
    }

    if (run.phase === 'flight' && run.ball && run.ball.alive && !run.resolved) {
      run.ball.trail.push({ x: run.ball.x, y: run.ball.y, spin: run.ball.spin });
      if (run.ball.trail.length > 6) run.ball.trail.shift();
      stepBall(dt);
    }
    if (run.ball && run.ball.sink) stepSink(dt);
    if (run.ball && run.ball.ricochet) {
      run.ball.trail.push({ x: run.ball.x, y: run.ball.y, spin: run.ball.spin });
      if (run.ball.trail.length > 6) run.ball.trail.shift();
      stepRicochet(dt);
    }

    if (shakeT > 0) shakeT -= dt;
    for (var i = 0; i < run.hoops.length; i++) {
      if (run.hoops[i].flash > 0) run.hoops[i].flash -= dt;
      if (run.hoops[i].net > 0) run.hoops[i].net -= dt;
    }
    for (var p = particles.length - 1; p >= 0; p--) {
      particles[p].t -= dt;
      particles[p].x += particles[p].vx * dt;
      particles[p].y += particles[p].vy * dt;
      particles[p].vy += 280 * dt;
      if (particles[p].t <= 0) particles.splice(p, 1);
    }

    if (run.flash) {
      run.flash.t -= dt;
      var ballBusy = run.ball && (run.ball.sink || run.ball.ricochet);
      if (run.flash.t <= 0 && !ballBusy) {
        run.flash = null;
        if (run.pendingEnd) endLevel(false);
        else if (run.resolved && !run.over) advanceQuestion();
      }
    }

    if (run.phase === 'aim') {
      var bobNow = Math.sin(run.clock * 5.5);
      if (!run.drag && bobNow > 0.92 && !run._bounced) {
        run._bounced = true;
      }
      if (bobNow < 0) run._bounced = false;
    }

    draw();
    if (!run.over) raf = requestAnimationFrame(loop);
  }

  function paintLobby() {
    var wrap = $('levels-wrap');
    wrap.hidden = false;
    var left = MAX_ATTEMPTS - progress.attemptsUsed;
    $('player-label').textContent = player.name + ' · G' + player.grade +
      (player.section ? ' · ' + player.section : '') +
      (DEMO ? ' · Demo' : ' · Total ' + progress.bestTotal);
    var box = $('level-btns');
    box.innerHTML = '';
    if (!DEMO && left <= 0) {
      var msg = document.createElement('div');
      msg.className = 'no-tries';
      msg.innerHTML = '<strong>No tries left</strong><br>Your total: <b>' + progress.bestTotal + '</b>' +
        (progress.bestLevel ? ' (reached L' + progress.bestLevel + ')' : '') +
        '<br><span class="note">' + esc(boardNote()) + '</span>';
      box.appendChild(msg);
      return;
    }
    var oa = DEMO ? null : progress.openAttempt;
    var resumeLvl = oa ? clampLevel(oa.nextLevel) : 0;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'lvl';
    b.textContent = DEMO ? 'Play demo' : (oa ? ('Resume level ' + resumeLvl) : 'Start run (1 try)');
    b.onclick = function () { startAttempt(); };
    box.appendChild(b);
    var hint = document.createElement('p');
    hint.className = 'note';
    hint.textContent = DEMO
      ? 'Demo does not save a score and does not use your official try.'
      : (oa
        ? 'This phone saved your place. You continue this same try. You cannot restart from Level 1.'
        : '1 try only. Levels go 1 to 5. Each level gives 3 new lives. The leaderboard keeps your best total.');
    box.appendChild(hint);
  }

  $('btn-play').onclick = async function () {
    Sound.unlock();
    if (DEMO) {
      player = { name: 'Demo Player', grade: '11', section: 'DEMO' };
      progress = blankProgress();
      startAttempt();
      return;
    }
    var name = $('inp-name').value;
    var grade = $('inp-grade').value;
    var section = $('inp-section').value;
    if (!name || !grade || !section) {
      alert('Select your grade, section, and name from the class list.');
      return;
    }
    var ok = learners.some(function (x) {
      return x.n === name && gradeNum(x.g) === grade && x.s === section;
    });
    if (!ok) { alert('That name is not on the class list.'); return; }
    player = { name: name, grade: grade, section: section };
    try {
      localStorage.setItem('mb-name', name);
      localStorage.setItem('mb-grade', grade);
      localStorage.setItem('mb-section', section);
    } catch (e) {}
    progress = blankProgress();
    loadLocal();
    $('btn-play').disabled = true;
    $('btn-play').textContent = 'Checking tries…';
    var rec = await fetchRemoteRecord();
    mergeRemote(rec);
    afterRemote(rec);
    $('btn-play').disabled = false;
    $('btn-play').textContent = 'Continue';
    paintLobby();
  };

  $('btn-reload').onclick = function () { loadLearners(); };
  $('btn-go-board').onclick = function () { show('board'); reloadBoard(); };
  $('board-filter').onchange = function () { reloadBoard(); };
  $('btn-board-back').onclick = function () { show('start'); };
  setInterval(function () {
    if (screens.board.classList.contains('active')) reloadBoard();
  }, 18000);

  $('btn-next').onclick = function () {
    if (attempt && attempt.active && run) startLevel(run.level + 1);
  };
  $('btn-retry').onclick = function () { startAttempt(); };
  function exitToLobby() {
    if (attempt && attempt.active) {
      if (run && !run.over) {
        run.over = true;
        cancelAnimationFrame(raf);
        if (!DEMO) snapshotOpenAttempt({ nextLevel: run.level, awaitingNext: false });
      } else if (run && run.over && run.level < LEVELS) {
        if (!DEMO) snapshotOpenAttempt({ nextLevel: run.level + 1, awaitingNext: true });
      }
      attempt = null;
      run = null;
    }
    show('start');
    if (player && player.name) paintLobby();
  }
  $('btn-menu').onclick = exitToLobby;
  $('btn-exit').onclick = exitToLobby;

  window.addEventListener('pagehide', persistOnHide);
  window.addEventListener('beforeunload', persistOnHide);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') persistOnHide();
  });

  function forceDemoStart(level) {
    player = { name: 'Demo Player', grade: '11', section: 'DEMO' };
    progress = blankProgress();
    attempt = { num: 1, score: 0, bestLevel: 0, totalCorrect: 0, active: true };
    Sound.unlock();
    startLevel(level || 1);
  }

  window.__MB_TEST__ = {
    DEMO: DEMO,
    MAX_ATTEMPTS: MAX_ATTEMPTS,
    MAX_PLAUSIBLE: MAX_PLAUSIBLE,
    BASE_PTS: BASE_PTS,
    MAX_TIME_BONUS: MAX_TIME_BONUS,
    ITEM_SEC: ITEM_SEC,
    LEVELS: LEVELS,
    ITEMS: ITEMS,
    LIVES: LIVES,
    shotPoints: shotPoints,
    levelMax: levelMax,
    sortBoard: sortBoard,
    layoutHoopsIn: layoutHoopsIn,
    handIn: handIn,
    sampleCross: sampleCross,
    simulateTap: function (w, h, index) {
      var hoops = layoutHoopsIn(w, h, ['A', 'B', 'C', 'D']);
      var hoop = hoops[index];
      var hand = handIn(w, h, hoops[0].rimY);
      var arc = tapArc(hand, hoop);
      var prev = bezierPoint(arc, 0);
      var hit = null;
      for (var s = 1; s <= 48; s++) {
        var p = bezierPoint(arc, s / 48);
        hit = sampleCross(prev.x, prev.y, p.x, p.y, hoops);
        if (hit) break;
        prev = p;
      }
      return {
        type: hit ? hit.type : 'none',
        index: hit ? hit.hoop.index : -1,
        hand: hand,
        rimY: hoop.rimY
      };
    },
    getRun: function () { return run; },
    getAttempt: function () { return attempt; },
    getProgress: function () { return progress; },
    forceDemoStart: forceDemoStart,
    finishDemo: async function () {
      if (!DEMO) return { error: 'not-demo' };
      player = player && player.name ? player : { name: 'Demo Player', grade: '11', section: 'DEMO' };
      attempt = { num: 1, score: 1500, bestLevel: 5, totalCorrect: 40, active: true };
      if (!run) run = { level: 5, over: true, score: 0, correct: 10, qIndex: 9, endedByLives: false, lives: 3 };
      await finishAttempt();
      var keys = [];
      try {
        for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      } catch (e) {}
      return {
        blockedWrites: window.__MB_BLOCKED_WRITES || 0,
        sync: $('sum-sync') ? $('sum-sync').textContent : '',
        storageKeys: keys.filter(function (k) { return k && k.indexOf('mb-') === 0; }),
        attemptsUsed: progress.attemptsUsed
      };
    }
  };

  Sound.paint();
  $('btn-sound').onclick = function () { Sound.unlock(); Sound.toggle(); };
  window.addEventListener('resize', function () {
    if (screens.game.classList.contains('active')) resize();
  });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });

  if (DEMO) {
    $('load-status').textContent = 'Demo mode — scores are not saved and no try is used.';
    $('btn-play').disabled = false;
    $('btn-play').textContent = 'Play demo';
    setTimeout(function () {
      if (!attempt) forceDemoStart(1);
    }, 400);
  }
  loadLearners();
  show('start');
})();
