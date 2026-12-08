/* Hurdle app: two tracks (C programming, data structures and algorithms), each with chapters, judged
   problems, flashcards and timed sets. Code runs in a web worker (worker.js + cinterp.js). Progress lives
   in this browser's localStorage only. */
(function () {
  'use strict';
  var D = window.HURDLE_DATA;
  var TRACKS = D.tracks, PROBLEMS = D.problems, CHAPTERS = D.chapters, CARDS = D.cards, SETS = D.sets, PR = D.practice || {};
  var BY_ID = {}, CH = {}, CARD_BY_ID = {}, SET_BY_ID = {};
  PROBLEMS.forEach(function (p) { BY_ID[p.id] = p; });
  CHAPTERS.forEach(function (c) { CH[c.num] = c; });
  CARDS.forEach(function (c) { CARD_BY_ID[c.id] = c; });
  SETS.forEach(function (s) { SET_BY_ID[s.id] = s; });
  var TRACK_IDS = ['c', 'dsa'];
  var VERDICT_NAME = { AC: 'Accepted', WA: 'Wrong answer', RE: 'Runtime error', TLE: 'Time limit exceeded', CE: 'Compilation error', LEAK: 'Memory leak' };

  // ---------------------------------------------------------------- storage (this browser only)
  var KEY = 'hurdle.v1';
  var S = { solved: {}, tried: {}, best: {}, drafts: {}, last: null, known: {}, playground: null, read: {}, lastCh: null, starred: {}, highlights: {}, set: null, setBest: {}, cardsV: 0, srs: {}, srsV: 0, qa: {}, pre: {}, built: {}, rbest: {}, cal: { sr: 0, sw: 0, ur: 0, uw: 0 }, layout: {} };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) Object.keys(S).forEach(function (k) { if (saved[k] !== undefined && saved[k] !== null) S[k] = saved[k]; }); } catch (e) { }
  // flashcards used to be keyed by position; key them by id now
  if (S.cardsV !== 2) {
    var kn = {};
    Object.keys(S.known || {}).forEach(function (k) { var id = /^\d+$/.test(k) ? D.oldCardIds[+k] : k; if (id && CARD_BY_ID[id]) kn[id] = 1; });
    S.known = kn; S.cardsV = 2;
  }
  if (S.set && !SET_BY_ID[S.set.id]) S.set = null;
  var saveTimer = null;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }, 250); }
  save();

  // ---------------------------------------------------------------- helpers
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function hashOf(id) { return 'p-' + id.replace(/_/g, '-'); }
  function idFromHash(h) { var x = h.slice(2).replace(/-/g, '_'); return BY_ID[x] ? x : null; }
  function toast(msg) { var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2000); }
  function copyText(text, btn) {
    function done() { if (btn) { var o = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = o; }, 1200); } }
    try { navigator.clipboard.writeText(text).then(done, function () { toast('Select the text and copy it'); }); } catch (e) { toast('Select the text and copy it'); }
  }
  function fmtClock(ms) { if (ms < 0) ms = 0; var s = Math.floor(ms / 1000); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0'); }
  function chapterRefs(tpl) {
    var out = [], m, re = /(?:Templates?|Template)\s+(\d+)|R(\d+)\.|Chapter\s+(\d+)/g;
    while ((m = re.exec(tpl || ''))) { var n = +(m[1] || m[2] || m[3]); if (CH[n] && out.indexOf(n) < 0) out.push(n); }
    return out;
  }
  function highlight(el) { if (window.CodeMirror && CodeMirror.runMode) { var txt = el.textContent; el.textContent = ''; el.classList.add('cm-s-hurdle'); CodeMirror.runMode(txt, 'text/x-csrc', el); } }
  function reduceMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  // ---------------------------------------------------------------- theme
  // The head script already set data-theme before first paint; this keeps the
  // toggle, the browser bar colour and the system setting in step.
  var THEME_KEY = 'hurdle.theme', darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function sysTheme() { return darkMq && darkMq.matches ? 'dark' : 'light'; }
  function curTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function storedTheme() { try { var t = localStorage.getItem(THEME_KEY); return t === 'dark' || t === 'light' ? t : null; } catch (e) { return null; } }
  function paintTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var b = $('#themeBtn'); if (b) { b.setAttribute('aria-pressed', String(t === 'dark')); b.title = t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'; }
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#0b0e22' : '#ffe102');
  }
  function setTheme(t) {
    // choosing the same theme as the system clears the override, so the page follows the system again
    try { if (t === sysTheme()) localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, t); } catch (e) { }
    if (document.startViewTransition && !reduceMotion()) document.startViewTransition(function () { paintTheme(t); }); else paintTheme(t);
  }
  paintTheme(storedTheme() || sysTheme());
  (function () {
    var b = $('#themeBtn'); if (b) b.addEventListener('click', function () { setTheme(curTheme() === 'dark' ? 'light' : 'dark'); });
    if (!darkMq) return;
    var onSys = function () { if (!storedTheme()) paintTheme(sysTheme()); };
    if (darkMq.addEventListener) darkMq.addEventListener('change', onSys); else if (darkMq.addListener) darkMq.addListener(onSys);
  })();

  // ---------------------------------------------------------------- resizable panes
  // o: axis 'x' or 'y'; host gets the CSS variable o.prop; ref is measured; for 'y' the size is
  // measured from the bottom of ref unless o.fromTop. Sizes are percentages kept in S.layout[o.key].
  function splitter(g, o) {
    if (!g) return;
    function get() { var v = S.layout && S.layout[o.key]; return typeof v === 'number' ? v : o.def; }
    function apply(v, keep) {
      v = Math.max(o.min, Math.min(o.max, Math.round(v * 10) / 10));
      o.host.style.setProperty(o.prop, v + '%');
      g.setAttribute('aria-valuenow', String(Math.round(v)));
      if (keep) { S.layout = S.layout || {}; S.layout[o.key] = v; save(); }
      if (o.onChange) o.onChange();
      return v;
    }
    g.setAttribute('aria-valuemin', String(o.min)); g.setAttribute('aria-valuemax', String(o.max));
    apply(get(), false);
    g.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      try { g.setPointerCapture(e.pointerId); } catch (x) { }
      g.classList.add('drag'); document.body.classList.add('resizing', o.axis === 'x' ? 'resizing--v' : 'resizing--h');
      var r = o.ref.getBoundingClientRect(), last = get(), raf = 0;
      function mv(ev) {
        last = o.axis === 'x' ? (ev.clientX - r.left) / r.width * 100 : o.fromTop ? (ev.clientY - r.top) / r.height * 100 : (r.bottom - ev.clientY) / r.height * 100;
        if (!raf) raf = requestAnimationFrame(function () { raf = 0; apply(last, false); });
      }
      function up() {
        g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
        if (raf) cancelAnimationFrame(raf);
        g.classList.remove('drag'); document.body.classList.remove('resizing', 'resizing--v', 'resizing--h');
        apply(last, true);
      }
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
    });
    g.addEventListener('keydown', function (e) {
      var k = e.key, d = 0, step = e.shiftKey ? 10 : 2;
      if (o.axis === 'x') d = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
      else d = k === 'ArrowDown' ? (o.fromTop ? 1 : -1) : k === 'ArrowUp' ? (o.fromTop ? -1 : 1) : 0;
      if (d) { e.preventDefault(); apply(get() + d * step, true); }
      else if (k === 'Home') { e.preventDefault(); apply(o.min, true); }
      else if (k === 'End') { e.preventDefault(); apply(o.max, true); }
    });
    g.addEventListener('dblclick', function () { apply(o.def, true); });
  }
  function gutter(id, axis, label) {
    return '<div class="gutter gutter--' + (axis === 'x' ? 'v' : 'h') + '" id="' + id + '" role="separator" tabindex="0" aria-orientation="' + (axis === 'x' ? 'vertical' : 'horizontal') + '" aria-label="' + label + '" title="Drag to resize. Double-click to reset."></div>';
  }

  var ARROW = '<svg class="arr" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SEARCH_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function probsOf(track) { return PROBLEMS.filter(function (p) { return !track || p.track === track; }); }
  function chaptersOf(track) { var t = TRACKS[track]; return [].concat.apply([], t.parts.map(function (pt) { return pt[1]; })).map(function (n) { return CH[n]; }).filter(Boolean); }
  function cardsOf(track) { return CARDS.filter(function (c) { return !track || c.track === track; }); }
  function partOf(num) { var t = TRACKS[CH[num].track]; for (var i = 0; i < t.parts.length; i++) if (t.parts[i][1].indexOf(num) >= 0) return { name: t.parts[i][0], i: i }; return { name: '', i: 0 }; }
  function solvedIn(list) { return list.filter(function (p) { return S.solved[p.id]; }).length; }
  function readIn(list) { return list.filter(function (c) { return S.read[c.num]; }).length; }
  function levelTag(l) { return '<span class="tag tag--' + l + '">' + l + '</span>'; }
  function statusDot(id) { return S.solved[id] ? '<span class="st ac" title="Solved"><span class="sr">Solved</span></span>' : S.tried[id] ? '<span class="st tried" title="Attempted"><span class="sr">Attempted</span></span>' : '<span class="st" title="Not attempted"><span class="sr">Not attempted</span></span>'; }

  var CH_INFO = {};
  CHAPTERS.forEach(function (c) {
    var d = document.createElement('div'); d.innerHTML = c.html;
    var text = d.textContent.replace(/\s+/g, ' ');
    CH_INFO[c.num] = {
      text: text,
      minutes: Math.max(2, Math.round(text.split(' ').length / 190)),
      rules: (c.html.match(/class="r"/g) || []).length,
      templates: (c.html.match(/<h3>TEMPLATE/g) || []).length,
      widgets: (c.html.match(/class="w"/g) || []).length,
      problems: PROBLEMS.filter(function (p) { return chapterRefs(p.template).indexOf(c.num) >= 0; })
    };
  });

  // ---------------------------------------------------------------- runner (web worker)
  var worker = null, jobSeq = 0, jobs = {}, watchdog = null, inlineMode = false;
  function getWorker() {
    if (worker || inlineMode) return worker;
    try { worker = new Worker('worker.js'); worker.onmessage = onWorker; worker.onerror = function () { inlineFallback(); }; }
    catch (e) { inlineFallback(); }
    return worker;
  }
  function inlineFallback() {
    inlineMode = true; worker = null;
    if (!window.CInterp) { var s = document.createElement('script'); s.src = 'cinterp.js'; document.head.appendChild(s); }
  }
  function armWatchdog(id) {
    clearTimeout(watchdog);
    watchdog = setTimeout(function () {
      var job = jobs[id]; if (!job) return;
      if (worker) { worker.terminate(); worker = null; }
      delete jobs[id];
      job.onTimeout();
    }, 9000);
  }
  function onWorker(ev) {
    var m = ev.data, job = jobs[m.id]; if (!job) return;
    if (m.type === 'run-result') { clearTimeout(watchdog); delete jobs[m.id]; job.done(m.result); }
    else if (m.type === 'judge-progress') { armWatchdog(m.id); job.progress(m.item, m.warnings); }
    else if (m.type === 'judge-done') { clearTimeout(watchdog); delete jobs[m.id]; job.done(m); }
  }
  function runCode(code, input, cb) {
    var w = getWorker(), id = ++jobSeq;
    if (!w) { setTimeout(function () { var t = Date.now(); var r = window.CInterp ? CInterp.run(code, input) : { status: 'RE', error: { msg: 'The runner is still loading. Try again in a moment.' }, stdout: '', leaks: [], warnings: [] }; r.ms = Date.now() - t; cb(r); }, 30); return; }
    jobs[id] = { done: cb, onTimeout: function () { cb({ status: 'TLE', stdout: '', error: { msg: 'Time limit exceeded: your program ran too long (an infinite loop?)', line: 0 }, leaks: [], warnings: [], ms: 9000 }); } };
    armWatchdog(id);
    w.postMessage({ type: 'run', id: id, code: code, input: input });
  }
  // Large hidden tests live in assets/tests-large.js, loaded the first time a submission needs them.
  var largeState = 0, largeWait = [];
  function ensureTests(p, cb) {
    function missing() { return p.tests.some(function (t) { return t.input == null; }); }
    if (!missing()) { cb(true); return; }
    if (largeState === 2) { cb(false); return; }
    largeWait.push(function (ok) { cb(ok && !missing()); });
    if (largeState === 1) return;
    largeState = 1;
    function flush(ok) { var w = largeWait; largeWait = []; w.forEach(function (f) { f(ok); }); }
    var s = document.createElement('script');
    s.src = 'assets/tests-large.js';
    s.onload = function () {
      var L = window.HURDLE_LARGE || {};
      PROBLEMS.forEach(function (q) {
        q.tests.forEach(function (t, i) { var v = L[q.id + '#' + i]; if (t.input == null && v) { t.input = v[0]; t.output = v[1]; } });
      });
      largeState = 2; flush(true);
    };
    s.onerror = function () { largeState = 0; s.parentNode.removeChild(s); flush(false); };
    document.head.appendChild(s);
  }
  function judgeCode(p, code, onProgress, onDone) {
    var w = getWorker(), id = ++jobSeq;
    if (!w) {
      setTimeout(function () {
        if (!window.CInterp) { onDone({ results: [], compileError: { msg: 'The runner is still loading. Try again in a moment.', line: 0 } }); return; }
        var results = [];
        for (var i = 0; i < p.tests.length; i++) {
          var r = CInterp.run(code, p.tests[i].input);
          if (r.status === 'CE') { onDone({ results: [], compileError: r.error, warnings: r.warnings }); return; }
          var v = r.status === 'TLE' ? 'TLE' : r.status === 'RE' ? 'RE' : norm(r.stdout) !== norm(p.tests[i].output) ? 'WA' : (p.leakCheck && r.leaks.length) ? 'LEAK' : 'AC';
          var item = { i: i, verdict: v, ms: 0, stdout: r.stdout, error: r.error, leaks: r.leaks };
          results.push(item); onProgress(item, i === 0 ? r.warnings : null);
        }
        onDone({ results: results });
      }, 30);
      return;
    }
    var got = [];
    jobs[id] = {
      progress: function (item, w2) { got.push(item); onProgress(item, w2); },
      done: onDone,
      onTimeout: function () {
        var item = { i: got.length, verdict: 'TLE', ms: 9000, stdout: '', error: { msg: 'Time limit exceeded: your program ran too long (an infinite loop, or an algorithm that is too slow for this test)', line: 0 }, leaks: [] };
        onProgress(item, null); got.push(item);
        onDone({ results: got, stopped: true });
      }
    };
    armWatchdog(id);
    w.postMessage({ type: 'judge', id: id, code: code, tests: p.tests.map(function (t) { return { input: t.input, output: t.output }; }), leakCheck: !!p.leakCheck });
  }
  function norm(s) { return s.replace(/\r/g, '').replace(/[ \t]+$/gm, '').replace(/\s+$/, ''); }

  // ---------------------------------------------------------------- hidden provided code
  var HID_MARK = /^\/\/ (Everything below this line is provided|The main function is provided|Hidden test code \(provided\))/m;
  var HID_NOTE = /\n*\/\/ -{20,}\n\/\/ [^\n]* is provided and hidden\.\n\/\/ It is added after your code[^\n]*\n\/\/ -{20,}\n*$/;
  function definesMain(code) { return /^\s*(int|void)\s+main\s*\(/m.test(code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')); }
  function migrateDraft(p, d) {
    if (!p.hidden || d == null || !definesMain(d)) return d;
    var note = p.starter.match(HID_NOTE); note = note ? note[0].replace(/^\n+/, '') : '';
    var tail = p.hidden.replace(/^\n+/, ''), i = d.indexOf(tail);
    if (i < 0) {
      var m = d.match(HID_MARK);
      if (m) { i = d.lastIndexOf('// ----', m.index); i = d.lastIndexOf('\n', i) + 1; }
      else {
        var mm = tail.match(/^int main\s*\(/m) && d.search(/^int main\s*\(/m);
        if (mm != null && mm >= 0 && d.slice(mm).replace(/\s+/g, '') === tail.slice(tail.search(/^int main\s*\(/m)).replace(/\s+/g, '')) i = mm;
      }
    }
    return i >= 0 ? d.slice(0, i).replace(/\s+$/, '') + '\n\n' + note : d;
  }
  function fullCode(p, code) { return p.hidden ? code.replace(/\s*$/, '\n') + p.hidden : code; }
  function fixLines(p, code, obj) {
    if (!p.hidden || !obj) return obj;
    var n = code.replace(/\s*$/, '\n').split('\n').length - 1;
    function fix(e) { if (e && e.line > n) { e.line = 0; e.text = ''; e.msg += ' (inside the provided hidden code, usually because of what your function returned or how it changed the data)'; } }
    fix(obj.error); fix(obj.compileError);
    (obj.leaks || []).forEach(function (l) { if (l.line > n) l.line = 'provided code'; });
    (obj.results || []).forEach(function (r) { if (r) { fix(r.error); (r.leaks || []).forEach(function (l) { if (l.line > n) l.line = 'provided code'; }); } });
    return obj;
  }
  function mainClash(p, code) {
    return p.hidden && definesMain(code) ? { msg: 'main() is provided for this problem: it is hidden and added after your code. Delete your own main function, or press Reset to get the starter back.', line: 0 } : null;
  }

  // ---------------------------------------------------------------- editor
  function makeEditor(host, value, keys) {
    return CodeMirror(host, {
      value: value, mode: 'text/x-csrc', theme: 'hurdle', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false,
      matchBrackets: true, autoCloseBrackets: true, styleActiveLine: true, lineWrapping: false, viewportMargin: 50,
      extraKeys: Object.assign({
        Tab: function (c) { if (c.somethingSelected()) c.indentSelection('add'); else c.execCommand('insertSoftTab'); },
        'Shift-Tab': function (c) { c.indentSelection('subtract'); }
      }, keys || {})
    });
  }
  var errMarks = [];
  function clearErr(cm) { errMarks.forEach(function (l) { cm.removeLineClass(l, 'background', 'cm-err-line'); }); errMarks = []; }
  function markErr(cm, line) {
    if (!line || line < 1 || line > cm.lineCount()) return;
    errMarks.push(cm.addLineClass(line - 1, 'background', 'cm-err-line'));
    cm.scrollIntoView({ line: line - 1, ch: 0 }, 80);
  }

  // ---------------------------------------------------------------- timed sets: state
  function setActive() { return S.set && SET_BY_ID[S.set.id] && Date.now() < S.set.end; }
  function setLeft() { return S.set ? S.set.end - Date.now() : 0; }
  function setSlot(pid) { if (!setActive()) return null; var i = SET_BY_ID[S.set.id].ids.indexOf(pid); return i < 0 ? null : { i: i, n: SET_BY_ID[S.set.id].ids.length }; }
  function suggestedMinutes(set) { var m = set.ids.reduce(function (a, id) { return a + BY_ID[id].minutes; }, 0); return Math.max(30, Math.ceil(m / 15) * 15); }
  var wasActive = setActive();
  setInterval(function () {
    var act = setActive();
    if (wasActive && !act) { wasActive = false; toast('Time is up for ' + SET_BY_ID[S.set.id].name + '.'); finishSet(); renderBar(); if (location.hash === '#sets') route(); return; }
    wasActive = act;
    if (!act) return;
    $all('[data-clock]').forEach(function (el) { el.textContent = fmtClock(setLeft()); });
  }, 1000);
  function finishSet() {
    if (!S.set) return;
    var set = SET_BY_ID[S.set.id], sc = setScore(set);
    S.setBest[set.id] = Math.max(S.setBest[set.id] || 0, sc.solved);
    S.set.end = Math.min(S.set.end, Date.now()); S.set.done = true; save();
  }
  function setScore(set) {
    var scores = (S.set && S.set.id === set.id && S.set.scores) || {}, solved = 0, frac = 0;
    set.ids.forEach(function (id) { var f = scores[id] || 0; frac += f; if (f === 1) solved++; });
    return { solved: solved, frac: frac / set.ids.length };
  }

  // ---------------------------------------------------------------- shell
  var view = $('#view');
  var cleanup = null;
  function renderBar() {
    var h = '';
    if (setActive()) h += '<a class="pill pill--clock" href="#sets">' + esc(SET_BY_ID[S.set.id].name) + ' · <span data-clock>' + fmtClock(setLeft()) + '</span></a>';
    var nStar = Object.keys(S.starred || {}).filter(function (k) { return BY_ID[k]; }).length;
    if (nStar) h += '<a class="pill" href="#problems" id="starPill" title="Your starred problems">&#9733; <b>' + nStar + '</b><span class="sr"> starred</span></a>';
    h += '<span class="pill pill--solved"><span><b>' + solvedIn(PROBLEMS) + '</b>/' + PROBLEMS.length + ' solved</span></span>';
    h += '<button class="btn btn--sm btn--ghost menu-btn" id="menuBtn" aria-expanded="false" aria-controls="nav">Menu</button>';
    $('#barRight').innerHTML = h;
    var rl = $('#nav a[data-v="review"]'); if (rl) { var dn = dueIds(null).length; rl.innerHTML = 'Review' + (dn ? ' <span class="nbadge">' + dn + '<span class="sr"> due</span></span>' : ''); }
    var sp = $('#starPill'); if (sp) sp.addEventListener('click', function () { F.status = 'starred'; F.track = 'all'; F.cat = 'All'; F.level = 'All'; F.q = ''; });
    $('#menuBtn').addEventListener('click', function () { var n = $('#nav'); var open = n.classList.toggle('open'); this.setAttribute('aria-expanded', open); this.textContent = open ? 'Close' : 'Menu'; });
  }
  function setNav(v) {
    $all('#nav a').forEach(function (a) { if (a.getAttribute('data-v') === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    var n = $('#nav'); n.classList.remove('open'); var mb = $('#menuBtn'); if (mb) { mb.setAttribute('aria-expanded', 'false'); mb.textContent = 'Menu'; }
  }
  var firstRender = true;
  function route() {
    var h = (location.hash || '#home').slice(1);
    if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
    hideHlPop(); starAfter = null;
    document.documentElement.classList.toggle('enter', firstRender && !reduceMotion());
    firstRender = false;
    window.scrollTo(0, 0);
    renderBar();
    if (h === 'practice') h = 'problems';
    // solving a problem: no footer, so the workspace fits the window and the page does not scroll
    document.body.classList.toggle('solving', h.indexOf('p-') === 0 && !!idFromHash(h));
    if (h === 'exam') h = 'sets';
    if (h === 'learn') h = S.lastCh != null && CH[S.lastCh] ? CH[S.lastCh].track : 'c';
    if (h === 'c' || h === 'dsa') { setNav(h); return renderTrack(h); }
    if (/^learn-\d+$/.test(h) && CH[+h.split('-')[1]]) { var n = +h.split('-')[1]; setNav(CH[n].track); return renderLearn(n); }
    if (h === 'problems') { setNav('problems'); return renderProblems(); }
    if (h.indexOf('p-') === 0 && idFromHash(h)) { setNav('problems'); return renderProblem(idFromHash(h)); }
    if (h === 'sets') { setNav('sets'); return renderSets(); }
    if (h === 'cards' || h === 'review') { setNav('review'); return renderReview(); }
    if (h === 'playground') { setNav('playground'); return renderPlayground(); }
    setNav(''); renderHome();
  }
  window.addEventListener('hashchange', route);

  // ---------------------------------------------------------------- stars
  function starBtn(id) {
    var on = !!(S.starred && S.starred[id]);
    return '<button class="star' + (on ? ' on' : '') + '" data-star="' + esc(id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Unstar ' : 'Star ') + esc(BY_ID[id].title) + '" title="' + (on ? 'Starred: click to unstar' : 'Star this problem') + '">' + (on ? '&#9733;' : '&#9734;') + '</button>';
  }
  var starAfter = null;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-star]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var id = b.getAttribute('data-star'); if (!BY_ID[id]) return;
    S.starred = S.starred || {};
    if (S.starred[id]) delete S.starred[id]; else S.starred[id] = Date.now();
    save(); renderBar();
    var on = !!S.starred[id];
    $all('[data-star="' + id + '"]').forEach(function (x) { x.outerHTML = starBtn(id); });
    toast(on ? 'Starred' : 'Removed from starred');
    if (starAfter) starAfter(id, on);
  });

  // ---------------------------------------------------------------- home
  function renderHome() {
    document.title = 'Hurdle · Learn C and data structures';
    var demo = BY_ID.dsa_bst_insert;
    var code = demo.solution.slice(demo.solution.indexOf('// Insert key'), demo.solution.indexOf('\n}\n') + 2);
    var last = S.last && BY_ID[S.last] ? BY_ID[S.last] : null;
    var lastCh = S.lastCh != null && CH[S.lastCh] ? CH[S.lastCh] : null;
    var nStar = Object.keys(S.starred || {}).filter(function (k) { return BY_ID[k]; }).length;
    var cont = '';
    var dueAll = dueIds(null).length;
    if (last || lastCh || setActive() || dueAll) {
      cont = '<section class="section"><div class="wrap"><h2>Pick up where you stopped</h2><div class="hook"><i></i><p>What were you in the middle of?</p></div><div class="cont">' +
        (dueAll ? '<a class="card" href="#review"><small>Spaced review</small><b>' + plural(dueAll, 'item') + ' due now</b></a>' : '') +
        (setActive() ? '<a class="card" href="#sets"><small>Timed set running</small><b>' + esc(SET_BY_ID[S.set.id].name) + ' · <span data-clock>' + fmtClock(setLeft()) + '</span> left</b></a>' : '') +
        (last ? '<a class="card" href="#' + hashOf(last.id) + '"><small>Last problem · ' + esc(TRACKS[last.track].short) + '</small><b>' + esc(last.title) + '</b></a>' : '') +
        (lastCh ? '<a class="card" href="#learn-' + lastCh.num + '"><small>Last chapter · ' + esc(TRACKS[lastCh.track].short) + '</small><b>' + esc(lastCh.title) + '</b></a>' : '') +
        (nStar ? '<a class="card" href="#problems" id="contStar"><small>Starred</small><b>' + plural(nStar, 'problem') + ' to come back to</b></a>' : '') +
        '</div></div></section>';
    }
    view.innerHTML =
      '<section class="hero"><div class="wrap hero__grid"><div class="hero__copy">' +
      '<h1>Learn C and data structures with a judge in your browser</h1>' +
      '<div class="hook"><i></i><p>Can you explain why your code is fast, and make every hidden test pass?</p></div>' +
      '<p class="lead">' + PROBLEMS.length + ' problems with hidden tests, ' + CHAPTERS.length + ' chapters and ' + CARDS.length + ' flashcards across two tracks. Your C compiles and runs on this page, with checks for NULL pointers, array bounds and memory leaks.</p>' +
      '<div class="btn-row"><a class="btn btn--primary" href="#c">Start the C track' + ARROW + '</a><a class="btn" href="#dsa">Start the DSA track</a></div>' +
      '<div class="facts"><span><b>' + solvedIn(PROBLEMS) + '</b> solved on this device</span><span><b>' + SETS.length + '</b> timed sets</span><span>No account, nothing uploaded</span></div>' +
      '</div><div class="hero__media"><div class="frame" aria-label="An accepted solution in the editor">' +
      '<div class="frame__bar"><span class="dots"><i></i><i></i><i></i></span>dsa_bst_insert.c<span class="go">Submit</span></div>' +
      '<pre id="demoCode"></pre>' +
      '<div class="frame__verdict"><div class="v"><b>Accepted</b><span class="muted small">All ' + demo.tests.length + ' tests passed, no memory leaks</span></div><div class="frame__tiles">' +
      demo.tests.map(function (t, i) { return '<span>#' + (i + 1) + ' AC</span>'; }).join('') + '</div></div></div></div></div></section>' +
      '<section class="section"><div class="wrap"><h2>Two tracks, each with theory and problems</h2><div class="hook"><i></i><p>Which one do you need first: the language, or the structures you build with it?</p></div><div class="tracks">' +
      TRACK_IDS.map(trackCard).join('') + '</div></div></section>' + cont +
      '<section class="section"><div class="wrap"><h2>How a problem is judged</h2><div class="hook"><i></i><p>What happens between pressing Submit and seeing Accepted?</p></div><div class="steps3">' +
      '<div><span class="n">1</span><h3>Read the chapter</h3><p>Rules, templates and traced examples, with links to the problems that use them.</p></div>' +
      '<div><span class="n">2</span><h3>Write the function</h3><p>Most problems hide <span class="mono">main</span>: you write one function, as in a real code review.</p></div>' +
      '<div><span class="n">3</span><h3>Submit to every test</h3><p>Hidden tests include empty input, NULL pointers and large cases that catch slow algorithms.</p></div>' +
      '</div></div></section>';
    var dc = $('#demoCode'); dc.textContent = code; highlight(dc);
    $all('[data-topic]', view).forEach(function (a) { a.addEventListener('click', function () { var x = a.getAttribute('data-topic').split('|'); F.track = x[0]; F.cat = x[1]; F.level = 'All'; F.status = 'any'; F.q = ''; }); });
    var cs = $('#contStar'); if (cs) cs.addEventListener('click', function () { F.status = 'starred'; F.track = 'all'; F.cat = 'All'; F.level = 'All'; F.q = ''; });
  }
  function trackCard(t) {
    var T = TRACKS[t], ps = probsOf(t), chs = chaptersOf(t), cs = cardsOf(t);
    return '<article class="card track"><div class="track__band"><p class="eyebrow">' + (t === 'c' ? 'Track 1' : 'Track 2') + '</p><h3>' + esc(T.name) + '</h3><p>' + esc(T.blurb) + '</p></div>' +
      '<div class="track__body"><div class="track__stats">' +
      '<div class="stat"><b>' + chs.length + '</b><span>chapters, ' + readIn(chs) + ' read</span></div>' +
      '<div class="stat"><b>' + ps.length + '</b><span>problems, ' + solvedIn(ps) + ' solved</span></div>' +
      '<div class="stat"><b>' + cs.length + '</b><span>cards, ' + knownIn(cs) + ' in long-term memory</span></div></div>' +
      '<div class="topics">' + T.cats.map(function (c) {
        var cp = ps.filter(function (p) { return p.category === c; }), s = solvedIn(cp);
        return '<a class="topic-row" href="#problems" data-topic="' + t + '|' + esc(c) + '"><span>' + esc(c) + '</span><span class="num">' + s + '/' + cp.length + '</span><span class="meter"><i style="width:' + pct(s, cp.length) + '%"></i></span></a>';
      }).join('') + '</div>' +
      '<div class="btn-row"><a class="btn" href="#' + t + '">Open ' + esc(T.short === 'C' ? 'the C track' : 'the DSA track') + ARROW + '</a></div></div></article>';
  }

  // ---------------------------------------------------------------- track page
  function nextUnsolved(t) { return probsOf(t).filter(function (p) { return !S.solved[p.id]; })[0]; }
  function renderTrack(t) {
    var T = TRACKS[t], ps = probsOf(t), chs = chaptersOf(t), cs = cardsOf(t);
    document.title = T.name + ' · Hurdle';
    var lastCh = S.lastCh != null && CH[S.lastCh] && CH[S.lastCh].track === t ? CH[S.lastCh] : null;
    var firstUnread = chs.filter(function (c) { return !S.read[c.num]; })[0];
    var readTarget = lastCh || firstUnread || chs[0];
    var nx = nextUnsolved(t);
    var setsHtml = SETS.filter(function (s) { return s.track === t; }).map(function (s) {
      var lv = { Easy: 0, Medium: 0, Hard: 0 }; s.ids.forEach(function (id) { lv[BY_ID[id].difficulty]++; });
      var best = S.setBest[s.id];
      return '<div class="set-row"><div><b>' + esc(s.name) + '</b><div class="m">' + plural(s.ids.length, 'problem') + ' · about ' + suggestedMinutes(s) + ' min</div></div><div class="m">' + lv.Easy + ' easy · ' + lv.Medium + ' medium · ' + lv.Hard + ' hard' + (best != null ? ' · best ' + best + '/' + s.ids.length : '') + '</div><a class="btn btn--sm" href="#sets" data-pick="' + s.id + '">See the set</a></div>';
    }).join('');
    var hl = myHighlightsHtml(t);
    view.innerHTML =
      '<section class="opener"><div class="wrap"><div class="opener__grid"><div>' +
      '<p class="eyebrow">' + (t === 'c' ? 'Track 1' : 'Track 2') + '</p><h1>' + esc(T.name) + '</h1><div class="opener__rule"></div>' +
      '<div class="opener__pill">' + esc(T.hook) + '</div><p class="lead">' + esc(T.blurb) + '</p>' +
      '<div class="btn-row"><a class="btn btn--primary" href="#learn-' + readTarget.num + '">' + (lastCh ? 'Continue reading' : 'Start reading') + ARROW + '</a>' + (nx ? '<a class="btn" href="#' + hashOf(nx.id) + '">Solve ' + esc(nx.title) + '</a>' : '') + '</div></div>' +
      '<div class="opener__stats">' +
      '<div class="card stat"><b>' + readIn(chs) + '/' + chs.length + '</b><span>chapters read</span></div>' +
      '<div class="card stat"><b>' + solvedIn(ps) + '/' + ps.length + '</b><span>problems solved</span></div>' +
      '<div class="card stat"><b>' + knownIn(cs) + '/' + cs.length + '</b><span>cards in long-term memory</span></div></div></div></div></section>' + pathHtml(t) +
      '<section class="section" style="border-top:0"><div class="wrap"><h2>Chapters</h2><div class="hook"><i></i><p>In what order should the ideas go in?</p></div><div class="parts">' +
      T.parts.map(function (pt, i) {
        return '<div class="card part"><span class="n">' + String(i + 1).padStart(2, '0') + '</span><h3>' + esc(pt[0]) + '</h3><ul>' + pt[1].map(function (n) {
          var c = CH[n]; if (!c) return '';
          var nh = (S.highlights[n] || []).length, inf = CH_INFO[n];
          return '<li><a href="#learn-' + n + '"><span class="t">' + esc(c.title) + '</span><span class="m">' + (S.read[n] ? '<span class="ok">&#10003; read</span> · ' : '') + (nh ? nh + ' hl · ' : '') + inf.minutes + ' min</span></a></li>';
        }).join('') + '</ul></div>';
      }).join('') + '</div></div></section>' +
      '<section class="section"><div class="wrap"><h2>Problems by topic</h2><div class="hook"><i></i><p>Where are your gaps?</p></div><div class="topic-grid">' +
      T.cats.map(function (c) {
        var cp = ps.filter(function (p) { return p.category === c; }), s = solvedIn(cp);
        var lv = { Easy: 0, Medium: 0, Hard: 0 }; cp.forEach(function (p) { lv[p.difficulty]++; });
        return '<a class="card topic-card" href="#problems" data-topic="' + t + '|' + esc(c) + '"><h3>' + esc(c) + '</h3><div class="row"><span>' + s + ' of ' + cp.length + ' solved</span><span>' + pct(s, cp.length) + '%</span></div><div class="meter"><i style="width:' + pct(s, cp.length) + '%"></i></div><div class="lv">' +
          ['Easy', 'Medium', 'Hard'].filter(function (l) { return lv[l]; }).map(function (l) { return '<span class="lvl lvl--' + l + '">' + lv[l] + ' ' + l.toLowerCase() + '</span>'; }).join('') + '</div></a>';
      }).join('') + '</div></div></section>' +
      '<section class="section"><div class="wrap"><h2>Timed sets</h2><div class="hook"><i></i><p>Can you solve a mixed set against the clock?</p></div><div class="set-rows">' + setsHtml + '</div>' +
      '<div class="btn-row" style="margin-top:20px"><a class="btn" href="#review">Open spaced review</a></div></div></section>' +
      '<section class="section"><div class="wrap">' + hl + '</div></section>';
    $all('[data-topic]', view).forEach(function (a) { a.addEventListener('click', function () { var x = a.getAttribute('data-topic').split('|'); F.track = x[0]; F.cat = x[1]; F.level = 'All'; F.status = 'any'; F.q = ''; }); });
    wireHlList(view);
  }

  // ---------------------------------------------------------------- learn
  var learnQuery = '', pendingFind = null, spy = null, spyEnd = null;
  function groupsHtml(t, cur) {
    return TRACKS[t].parts.map(function (pt) {
      return '<div class="lgroup"><h4>' + esc(pt[0]) + '</h4>' + pt[1].map(function (n) {
        var c = CH[n]; if (!c) return '';
        return '<a href="#learn-' + n + '"' + (n === cur ? ' aria-current="page"' : '') + '><span class="n">' + chLabel(c) + '</span><span>' + esc(c.title) + '</span><span class="ck">' + (S.read[n] ? '&#10003;<span class="sr"> read</span>' : '') + '</span></a>';
      }).join('') + '</div>';
    }).join('');
  }
  function chLabel(c) { return c.track === 'dsa' ? c.num - 100 : c.num === 0 ? 1 : c.num; }
  function sideHtml(t, cur) {
    var chs = chaptersOf(t), rc = readIn(chs);
    return '<aside class="lside" aria-label="Chapters"><a class="lside__back" href="#' + t + '">&larr; ' + esc(TRACKS[t].name) + '</a>' +
      '<div class="lsearch">' + SEARCH_ICON + '<input type="search" id="lq" placeholder="Search this track" aria-label="Search the chapters" value="' + esc(learnQuery) + '"></div><div id="lres"></div>' +
      '<div class="lprog"><b>' + rc + '</b> of ' + chs.length + ' chapters read<div class="meter meter--yel"><i style="width:' + pct(rc, chs.length) + '%"></i></div></div>' +
      '<button class="btn btn--sm ltoggle" id="ltog" aria-expanded="false">Show all chapters</button>' +
      '<div class="lgroups" id="lgroups">' + groupsHtml(t, cur) + '</div></aside>';
  }
  function wireSide(t) {
    var q = $('#lq'), timer = null;
    function run() {
      learnQuery = q.value.trim();
      var box = $('#lres');
      if (learnQuery.length < 2) { box.innerHTML = ''; return; }
      var ql = learnQuery.toLowerCase();
      var hits = chaptersOf(t).map(function (c) {
        var tx = CH_INFO[c.num].text, low = tx.toLowerCase(), n = 0, i = low.indexOf(ql), first = i;
        while (i >= 0) { n++; i = low.indexOf(ql, i + ql.length); }
        if (!n) return null;
        var a = Math.max(0, first - 40), snip = (a ? '…' : '') + tx.slice(a, first) + '\u0001' + tx.substr(first, ql.length) + '\u0002' + tx.slice(first + ql.length, first + ql.length + 60) + '…';
        return { c: c, n: n, snip: esc(snip).replace('\u0001', '<mark>').replace('\u0002', '</mark>') };
      }).filter(Boolean).sort(function (x, y) { return y.n - x.n; });
      box.innerHTML = '<div class="lresults">' + (hits.length ? hits.map(function (h) { return '<button data-n="' + h.c.num + '"><b>' + esc(h.c.title) + ' · ' + plural(h.n, 'match').replace('matchs', 'matches') + '</b><span>' + h.snip + '</span></button>'; }).join('') : '<div class="small muted">No matches for "' + esc(learnQuery) + '"</div>') + '</div>';
      $all('#lres button').forEach(function (b) {
        b.addEventListener('click', function () { var n = +b.getAttribute('data-n'); pendingFind = learnQuery; if (location.hash === '#learn-' + n) findInChapter(); else location.hash = 'learn-' + n; });
      });
    }
    q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 120); });
    if (learnQuery.length >= 2) run();
    var tg = $('#ltog');
    tg.addEventListener('click', function () { var g = $('#lgroups'); var open = g.classList.toggle('open'); tg.setAttribute('aria-expanded', open); tg.textContent = open ? 'Hide chapters' : 'Show all chapters'; });
  }
  function findInChapter() {
    var q = pendingFind; pendingFind = null;
    if (!q) return;
    var body = $('.chapter .doc'); if (!body) return;
    $all('mark.found', body).forEach(function (m) { m.outerHTML = m.innerHTML; });
    var walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT), ql = q.toLowerCase();
    while (walker.nextNode()) {
      var nd = walker.currentNode, i = nd.textContent.toLowerCase().indexOf(ql);
      if (i >= 0) { var r = document.createRange(); r.setStart(nd, i); r.setEnd(nd, i + q.length); var m = document.createElement('mark'); m.className = 'found'; r.surroundContents(m); m.scrollIntoView({ block: 'center' }); return; }
    }
  }
  function renderLearn(num) {
    var ch = CH[num], t = ch.track, T = TRACKS[t];
    S.lastCh = num; save();
    document.title = ch.title + ' · Hurdle';
    var chs = chaptersOf(t), idx = chs.indexOf(ch), prev = chs[idx - 1], next = chs[idx + 1], pt = partOf(num), inf = CH_INFO[num];
    var nh = (S.highlights[num] || []).length;
    var meta = '<span>' + esc(pt.name) + '</span><span>' + inf.minutes + ' min read</span>' + (inf.rules ? '<span>' + inf.rules + ' rules</span>' : '') + (inf.templates ? '<span>' + inf.templates + ' templates</span>' : '') + (inf.widgets ? '<span>' + plural(inf.widgets, 'live diagram') + '</span>' : '') + '<span id="hlMeta"' + (nh ? '' : ' hidden') + '>' + plural(nh, 'highlight') + '</span>';
    var PX = PR[num] || null;
    var practice = PX ? '' : inf.problems.length ? '<div class="card practice-box"><h3>Practise this chapter</h3><ul>' + inf.problems.map(function (p) { return '<li>' + statusDot(p.id) + '<a class="link" href="#' + hashOf(p.id) + '">' + esc(p.title) + '</a> ' + levelTag(p.difficulty) + '</li>'; }).join('') + '</ul></div>' : '';
    var cardSec = null; Object.keys(T.cardChapters).forEach(function (s) { if (T.cardChapters[s] === num) cardSec = s; });
    var quiz = cardSec && !PX ? '<p style="margin:0">Keep it: <a class="link" href="#review">spaced review of ' + esc(cardSec.toLowerCase()) + ' and more</a>.</p>' : '';
    var navs = '<div class="navcards">' + (prev ? '<a class="card" href="#learn-' + prev.num + '"><small>&larr; Previous</small><b>' + esc(prev.title) + '</b></a>' : '<span></span>') +
      (next ? '<a class="card next" href="#learn-' + next.num + '"><small>Next &rarr;</small><b>' + esc(next.title) + '</b></a>' : '<a class="card next" href="#problems" id="toProbs"><small>Next &rarr;</small><b>Solve the ' + esc(T.short) + ' problems</b></a>') + '</div>';
    view.innerHTML = '<div class="wrap"><div class="learn">' + sideHtml(t, num) +
      '<article class="chapter"><div class="rprog" aria-hidden="true"><i id="rbar"></i></div>' +
      '<header class="chead"><p class="eyebrow">' + esc(T.short) + ' · chapter ' + chLabel(ch) + ' of ' + chs.length + '</p><h1>' + esc(ch.lead) + '</h1>' +
      '<div class="hook"><i></i><p>' + esc(ch.hook) + '</p></div>' +
      '<div class="cmeta">' + meta + '<button class="btn btn--sm' + (S.read[num] ? ' done' : '') + '" id="readBtn">' + (S.read[num] ? '&#10003; Read' : 'Mark as read') + '</button></div>' + (PX ? cycleHtml(num) : '') + '</header>' +
      '<details class="mob-toc"><summary>On this page</summary><nav class="otp" id="otp2"></nav></details>' + (PX ? predictHtml(num) : '') +
      '<div class="doc">' + ch.html + '</div><div id="docEnd"></div>' + (PX ? practiceHtml(num) : '') +
      '<div class="cfoot" id="cfoot"><div id="chHl"></div>' + practice + quiz + navs + '</div></article>' +
      '<aside class="otp-side"><nav class="otp" id="otp" aria-label="On this page"><h4>On this page</h4></nav></aside></div></div>';
    wireSide(t);
    var body = $('.chapter .doc');
    var heads = $all('h2, h3', body).filter(function (h) { return !h.closest('.w, .plan, details'); });
    heads.forEach(function (h, i) {
      h.id = 'sec-' + i;
      if (/^TEMPLATE\s/.test(h.textContent)) { h.classList.add('tpl'); h.textContent = h.textContent.replace(/^TEMPLATE\s+/, ''); }
    });
    var otpHtml = heads.map(function (h, i) { return '<button class="' + h.tagName.toLowerCase() + '" data-i="' + i + '">' + esc(h.textContent) + '</button>'; }).join('');
    $('#otp').insertAdjacentHTML('beforeend', otpHtml);
    $('#otp2').innerHTML = otpHtml;
    $all('.otp button').forEach(function (b) { b.addEventListener('click', function () { heads[+b.getAttribute('data-i')].scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); }); });
    if (spy) spy.disconnect(); if (spyEnd) spyEnd.disconnect();
    if ('IntersectionObserver' in window) {
      spy = new IntersectionObserver(function (ents) {
        ents.forEach(function (en) { if (en.isIntersecting) { var i = heads.indexOf(en.target); $all('.otp button').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-i') === i); }); } });
      }, { rootMargin: '-80px 0px -70% 0px' });
      heads.forEach(function (h) { spy.observe(h); });
      spyEnd = new IntersectionObserver(function (ents) { if (ents[0].isIntersecting && !S.read[num]) setRead(num, true); }, { threshold: 0.4 });
      spyEnd.observe($('#docEnd'));
    }
    $('#readBtn').addEventListener('click', function () { setRead(num, !S.read[num]); });
    var tp = $('#toProbs'); if (tp) tp.addEventListener('click', function () { F.track = t; F.cat = 'All'; F.level = 'All'; F.status = 'any'; F.q = ''; });
    $all('pre', body).forEach(function (pre) {
      if (pre.closest('.w')) return;
      var code = pre.textContent;
      highlight(pre);
      var acts = document.createElement('div'); acts.className = 'pre-actions';
      var cb = document.createElement('button'); cb.className = 'btn btn--sm'; cb.textContent = 'Copy';
      cb.addEventListener('click', function (e) { e.stopPropagation(); copyText(code, cb); });
      acts.appendChild(cb);
      if (/int main\s*\(/.test(code) || /^#include/m.test(code)) {
        var tb = document.createElement('button'); tb.className = 'btn btn--sm btn--primary'; tb.textContent = 'Run it';
        tb.addEventListener('click', function () { S.playground = code; save(); location.hash = 'playground'; });
        acts.appendChild(tb);
      }
      pre.appendChild(acts);
    });
    if (window.HurdleWidgets && /class="w"/.test(ch.html)) cleanup = window.HurdleWidgets.mount();
    if (PX) wirePractice(num);
    paintHighlights(num);
    updateReadBar();
    findInChapter();
    if (pendingHl) { var pm = $('mark.hl-user[data-hl="' + pendingHl + '"]'); pendingHl = null; if (pm) { pm.scrollIntoView({ block: 'center' }); pm.classList.add('flash'); setTimeout(function () { pm.classList.remove('flash'); }, 1600); } }
    function setRead(n, v) {
      if (v) S.read[n] = 1; else delete S.read[n];
      save();
      var b = $('#readBtn'); if (b) { b.classList.toggle('done', !!v); b.innerHTML = v ? '&#10003; Read' : 'Mark as read'; }
      var g = $('#lgroups'); if (g) g.innerHTML = groupsHtml(t, n);
      if (PR[n]) refreshCycle(n);
      var lp = $('.lprog'); if (lp) { var rc = readIn(chaptersOf(t)); lp.innerHTML = '<b>' + rc + '</b> of ' + chs.length + ' chapters read<div class="meter meter--yel"><i style="width:' + pct(rc, chs.length) + '%"></i></div>'; }
    }
  }
  function updateReadBar() {
    var bar = $('#rbar'), art = $('.chapter');
    if (!bar || !art) return;
    var r = art.getBoundingClientRect(), total = r.height - window.innerHeight;
    bar.style.width = (total <= 0 ? 100 : Math.min(100, Math.max(0, (-r.top / total) * 100))) + '%';
  }
  window.addEventListener('scroll', updateReadBar, { passive: true });
  document.addEventListener('keydown', function (e) {
    var m = /^#learn-(\d+)$/.exec(location.hash || '');
    if (!m || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest('input, textarea, select, .CodeMirror, .hl-pop, .w')) return;
    var ch = CH[+m[1]]; if (!ch) return;
    var chs = chaptersOf(ch.track), idx = chs.indexOf(ch);
    if (e.key === 'ArrowRight' && chs[idx + 1]) location.hash = 'learn-' + chs[idx + 1].num;
    if (e.key === 'ArrowLeft' && chs[idx - 1]) location.hash = 'learn-' + chs[idx - 1].num;
  });

  // ---------------------------------------------------------------- highlights
  var HL_COLORS = [['yellow', 'Yellow'], ['green', 'Green'], ['pink', 'Pink'], ['blue', 'Blue']];
  var pendingHl = null, hlPop = null, hlState = null;
  function hlBody() { return $('.chapter .doc'); }
  function hlCurrentCh() { var m = /^#learn-(\d+)$/.exec(location.hash || ''); return m ? +m[1] : null; }
  function hlNodes(root) {
    var out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { return n.parentNode.closest('.pre-actions, .w') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  }
  function hlText(root) { return hlNodes(root).map(function (n) { return n.nodeValue; }).join(''); }
  function textOffset(root, container, offset) {
    var b = document.createRange(); b.setStart(container, offset); b.collapse(true);
    var pos = 0, nodes = hlNodes(root);
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n === container) return pos + offset;
      if (b.comparePoint(n, n.nodeValue.length) <= 0) pos += n.nodeValue.length; else return pos;
    }
    return pos;
  }
  function unpaint(root) { $all('mark.hl-user', root).forEach(function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); }); root.normalize(); }
  function resolveHl(full, h) {
    if (full.slice(h.s, h.e) === h.t) return h;
    var best = -1, i = full.indexOf(h.t);
    while (i >= 0) { if (best < 0 || Math.abs(i - h.s) < Math.abs(best - h.s)) best = i; i = full.indexOf(h.t, i + 1); }
    if (best < 0) return null;
    h.s = best; h.e = best + h.t.length;
    return h;
  }
  function wrapRange(root, s, e, h) {
    var pos = 0, nodes = hlNodes(root), first = true;
    nodes.forEach(function (n) {
      var len = n.nodeValue.length, ns = pos, ne = pos + len;
      pos = ne;
      if (ne <= s || ns >= e) return;
      var a = Math.max(s, ns) - ns, z = Math.min(e, ne) - ns, node = n;
      if (/^(OL|UL|TABLE|TBODY|THEAD|TR)$/.test(node.parentNode.nodeName)) return;
      if (a > 0) node = node.splitText(a);
      if (z - a < node.nodeValue.length) node.splitText(z - a);
      var m = document.createElement('mark');
      m.className = 'hl-user hl-' + (h.c || 'yellow') + (first ? ' hl-first' : '');
      m.setAttribute('data-hl', h.id);
      m.title = 'Your highlight: click to change or remove';
      first = false;
      node.parentNode.insertBefore(m, node); m.appendChild(node);
    });
  }
  function paintHighlights(num) {
    var root = hlBody(); if (!root) return;
    unpaint(root);
    var list = S.highlights[num] || [], full = hlText(root), kept = [];
    list.forEach(function (h) { if (resolveHl(full, h)) kept.push(h); });
    if (kept.length !== list.length) { S.highlights[num] = kept; save(); }
    kept.slice().sort(function (a, b) { return a.s - b.s; }).forEach(function (h) { wrapRange(root, h.s, h.e, h); });
    var cnt = $('#hlMeta'); if (cnt) { cnt.hidden = !kept.length; cnt.textContent = plural(kept.length, 'highlight'); }
    var box = $('#chHl'); if (box) { box.innerHTML = kept.length ? '<div class="card practice-box"><h3>Your highlights in this chapter</h3>' + hlListHtml(num, kept, false) + '</div>' : ''; wireHlList(box); }
  }
  function hlListHtml(num, list, showCh) {
    return '<ul class="hl-list">' + list.slice().sort(function (a, b) { return a.s - b.s; }).map(function (h) {
      var t = h.t.replace(/\s+/g, ' ').trim();
      return '<li class="hl-' + (h.c || 'yellow') + '"><button class="hl-go" data-ch="' + num + '" data-go="' + h.id + '"><q>' + esc(t.length > 220 ? t.slice(0, 217) + '…' : t) + '</q>' + (showCh ? '<small>' + esc(CH[num].title) + '</small>' : '') + '</button><button class="btn btn--sm btn--ghost" data-ch="' + num + '" data-rm="' + h.id + '" aria-label="Remove this highlight">Remove</button></li>';
    }).join('') + '</ul>';
  }
  function myHighlightsHtml(t) {
    var total = 0, parts = chaptersOf(t).filter(function (c) { return (S.highlights[c.num] || []).length; }).map(function (c) { total += S.highlights[c.num].length; return '<div class="card practice-box" style="margin-top:14px"><h3><a class="link" href="#learn-' + c.num + '">' + esc(c.title) + '</a></h3>' + hlListHtml(c.num, S.highlights[c.num], false) + '</div>'; });
    if (!total) return '<h2>Your highlights</h2><div class="hook"><i></i><p>Which lines do you want to see again before you start coding?</p></div><p class="muted" style="margin-top:16px">Select any text in a chapter and pick a colour. Everything you highlight in this track collects here.</p>';
    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h2>Your highlights <span class="muted num" style="font-size:.6em">' + total + '</span></h2><button class="btn btn--sm" id="hlCopy" data-track="' + t + '">Copy all as text</button></div>' + parts.join('');
  }
  function wireHlList(root) {
    $all('[data-go]', root).forEach(function (b) { b.addEventListener('click', function () { var n = +b.getAttribute('data-ch'); pendingHl = b.getAttribute('data-go'); if (location.hash === '#learn-' + n) { var m = $('mark.hl-user[data-hl="' + pendingHl + '"]'); pendingHl = null; if (m) { m.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' }); m.classList.add('flash'); setTimeout(function () { m.classList.remove('flash'); }, 1600); } } else location.hash = 'learn-' + n; }); });
    $all('[data-rm]', root).forEach(function (b) { b.addEventListener('click', function () { removeHighlight(+b.getAttribute('data-ch'), b.getAttribute('data-rm')); }); });
    var cp = $('#hlCopy', root);
    if (cp) cp.addEventListener('click', function () {
      var t = cp.getAttribute('data-track');
      var txt = chaptersOf(t).filter(function (c) { return (S.highlights[c.num] || []).length; }).map(function (c) {
        return c.title + '\n' + S.highlights[c.num].slice().sort(function (a, b) { return a.s - b.s; }).map(function (h) { return '- ' + h.t.replace(/\s+/g, ' ').trim(); }).join('\n');
      }).join('\n\n');
      copyText(txt, cp);
    });
  }
  function addHighlight(num, s, e, color) {
    var root = hlBody(); if (!root || e <= s) return;
    var list = S.highlights[num] || [];
    list = list.filter(function (h) { if (h.s < e && h.e > s) { s = Math.min(s, h.s); e = Math.max(e, h.e); return false; } return true; });
    var t = hlText(root).slice(s, e);
    if (!t.trim()) return;
    list.push({ id: 'h' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), s: s, e: e, t: t, c: color, at: Date.now() });
    S.highlights[num] = list; save();
    paintHighlights(num);
  }
  function removeHighlight(num, id) {
    S.highlights[num] = (S.highlights[num] || []).filter(function (h) { return h.id !== id; });
    if (!S.highlights[num].length) delete S.highlights[num];
    save(); hideHlPop(); toast('Highlight removed');
    if (location.hash === '#learn-' + num) paintHighlights(num); else route();
  }
  function recolorHighlight(num, id, color) { (S.highlights[num] || []).forEach(function (h) { if (h.id === id) h.c = color; }); save(); paintHighlights(num); }
  function hideHlPop() { if (hlPop) { hlPop.remove(); hlPop = null; } hlState = null; }
  function showHlPop(rect, state) {
    hideHlPop();
    hlState = state;
    var d = document.createElement('div');
    d.className = 'hl-pop'; d.setAttribute('role', 'toolbar'); d.setAttribute('aria-label', state.id ? 'Change highlight' : 'Highlight selection');
    d.innerHTML = '<span>' + (state.id ? 'Colour' : 'Highlight') + '</span>' + HL_COLORS.map(function (c) { return '<button class="sw hl-' + c[0] + (state.c === c[0] ? ' on' : '') + '" data-c="' + c[0] + '" aria-label="' + c[1] + '" title="' + c[1] + '"></button>'; }).join('') + (state.id ? '<button class="btn btn--sm" data-x="1">Remove</button>' : '');
    document.body.appendChild(d);
    hlPop = d;
    var w = d.offsetWidth, hgt = d.offsetHeight, coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var top = coarse ? window.innerHeight - hgt - 20 : rect.top < hgt + 80 ? rect.bottom + 10 : rect.top - hgt - 10;
    var left = coarse ? (window.innerWidth - w) / 2 : Math.max(8, Math.min(window.innerWidth - w - 8, rect.left + rect.width / 2 - w / 2));
    d.style.top = Math.max(8, Math.min(window.innerHeight - hgt - 8, top)) + 'px'; d.style.left = left + 'px';
    d.addEventListener('mousedown', function (e) { e.preventDefault(); });
    d.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !hlState) return;
      var st = hlState;
      if (b.getAttribute('data-x')) { removeHighlight(st.num, st.id); return; }
      var c = b.getAttribute('data-c');
      if (st.id) { recolorHighlight(st.num, st.id, c); hideHlPop(); return; }
      addHighlight(st.num, st.s, st.e, c);
      try { window.getSelection().removeAllRanges(); } catch (er) { }
      hideHlPop();
      toast('Highlighted. It is listed on the track page.');
    });
  }
  function checkSelection() {
    var root = hlBody(), num = hlCurrentCh();
    if (!root || num == null) return;
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) { if (hlState && !hlState.id) hideHlPop(); return; }
    var r = sel.getRangeAt(0);
    if (!root.contains(r.commonAncestorContainer) || (r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode).closest('.w')) { if (hlState && !hlState.id) hideHlPop(); return; }
    var s = textOffset(root, r.startContainer, r.startOffset), e = textOffset(root, r.endContainer, r.endOffset);
    if (e - s < 1 || !hlText(root).slice(s, e).trim()) return;
    var rects = r.getClientRects(), rect = rects.length ? rects[0] : r.getBoundingClientRect();
    if (hlState && !hlState.id && hlState.s === s && hlState.e === e) return;
    showHlPop(rect, { num: num, s: s, e: e, c: null });
  }
  var selTimer = null;
  document.addEventListener('selectionchange', function () { clearTimeout(selTimer); selTimer = setTimeout(checkSelection, 250); });
  document.addEventListener('mouseup', function (e) { if (hlPop && hlPop.contains(e.target)) return; setTimeout(checkSelection, 10); });
  document.addEventListener('click', function (e) {
    if (hlPop && hlPop.contains(e.target)) return;
    var m = e.target.closest && e.target.closest('mark.hl-user');
    var sel = window.getSelection();
    if (m && (!sel || sel.isCollapsed)) {
      var num = hlCurrentCh(), id = m.getAttribute('data-hl'), h = (S.highlights[num] || []).filter(function (x) { return x.id === id; })[0];
      if (h) showHlPop(m.getBoundingClientRect(), { num: num, id: id, c: h.c });
      return;
    }
    if (hlState && hlState.id) hideHlPop();
  });
  window.addEventListener('scroll', function () { if (!hlState) return; if (hlState.id) hideHlPop(); else { hideHlPop(); checkSelection(); } }, { passive: true });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (hlPop) hideHlPop(); var n = $('#nav'); if (n.classList.contains('open')) { n.classList.remove('open'); var mb = $('#menuBtn'); if (mb) { mb.setAttribute('aria-expanded', 'false'); mb.textContent = 'Menu'; mb.focus(); } } } });

  // ---------------------------------------------------------------- problems list
  var F = { track: 'all', cat: 'All', level: 'All', status: 'any', q: '' };
  function renderProblems() {
    document.title = 'Problems · Hurdle';
    var cats = F.track === 'all' ? TRACKS.c.cats.concat(TRACKS.dsa.cats) : TRACKS[F.track].cats;
    if (F.cat !== 'All' && cats.indexOf(F.cat) < 0) F.cat = 'All';
    function match(p, o) {
      o = o || {};
      var tr = o.track !== undefined ? o.track : F.track, cat = o.cat !== undefined ? o.cat : F.cat, lv = o.level !== undefined ? o.level : F.level, st = o.status !== undefined ? o.status : F.status;
      if (tr !== 'all' && p.track !== tr) return false;
      if (cat !== 'All' && p.category !== cat) return false;
      if (lv !== 'All' && p.difficulty !== lv) return false;
      if (st === 'unsolved' && S.solved[p.id]) return false;
      if (st === 'solved' && !S.solved[p.id]) return false;
      if (st === 'starred' && !S.starred[p.id]) return false;
      if (F.q) { var q = F.q.toLowerCase(); if ((p.title + ' ' + p.id + ' ' + p.category).toLowerCase().indexOf(q) < 0) return false; }
      return true;
    }
    function cnt(o) { return PROBLEMS.filter(function (p) { return match(p, o); }).length; }
    var seg = [['all', 'Both tracks'], ['c', 'C programming'], ['dsa', 'DSA']].map(function (x) { return '<button data-tr="' + x[0] + '" aria-pressed="' + (F.track === x[0]) + '">' + x[1] + ' <span class="num muted">' + cnt({ track: x[0], cat: 'All' }) + '</span></button>'; }).join('');
    var chips = ['All'].concat(cats).map(function (c) { return '<button class="chip" data-c="' + esc(c) + '" aria-pressed="' + (c === F.cat) + '">' + (c === 'All' ? 'All topics' : esc(c)) + ' <span class="num">' + cnt({ cat: c }) + '</span></button>'; }).join('');
    var lv = ['All', 'Easy', 'Medium', 'Hard'].map(function (l) { return '<button class="chip" data-l="' + l + '" aria-pressed="' + (l === F.level) + '">' + (l === 'All' ? 'Any level' : l) + ' <span class="num">' + cnt({ level: l }) + '</span></button>'; }).join('');
    var stc = [['any', 'Any status'], ['unsolved', 'Unsolved'], ['solved', 'Solved'], ['starred', '★ Starred']].map(function (x) { return '<button class="chip" data-s="' + x[0] + '" aria-pressed="' + (F.status === x[0]) + '">' + x[1] + ' <span class="num">' + cnt({ status: x[0] }) + '</span></button>'; }).join('');
    var list = PROBLEMS.filter(function (p) { return match(p); });
    var rows = list.map(function (p) {
      var best = S.best[p.id] !== undefined && !S.solved[p.id] ? ' <span class="small muted">best ' + Math.round(S.best[p.id] * 100) + '%</span>' : '';
      return '<tr><td class="stc">' + starBtn(p.id) + statusDot(p.id) + '</td><td><a class="t" href="#' + hashOf(p.id) + '">' + esc(p.title) + '</a>' + best + '<div class="id">' + esc(p.id) + '</div></td><td><span class="tag">' + esc(p.category) + '</span>' + (F.track === 'all' ? ' <span class="tag" style="background:var(--card)">' + esc(TRACKS[p.track].short) + '</span>' : '') + '</td><td><span class="lvl lvl--' + p.difficulty + '">' + p.difficulty + '</span></td><td class="r">' + p.minutes + ' min</td><td class="r c-tests">' + p.tests.length + ' tests</td></tr>';
    }).join('');
    var empty = F.status === 'starred' ? 'No starred problems match. Tap the star next to any problem to keep it here.' : 'No problems match these filters.';
    view.innerHTML = '<div class="wrap"><header class="page-head"><h1>Problems</h1><div class="hook"><i></i><p>Which problem should you solve next?</p></div></header>' +
      '<div class="filters"><div class="filters__top"><div class="seg" role="group" aria-label="Track">' + seg + '</div><div class="search">' + SEARCH_ICON + '<input type="search" id="pq" placeholder="Search by title or topic" aria-label="Search problems" value="' + esc(F.q) + '"></div></div>' +
      '<div class="chips" role="group" aria-label="Topic">' + chips + '</div><div class="chips" role="group" aria-label="Level">' + lv + '</div><div class="chips" role="group" aria-label="Status">' + stc + '</div></div>' +
      '<div class="table-wrap"><table class="probs"><thead><tr><th><span class="sr">Star and status</span></th><th>Problem</th><th>Topic</th><th>Level</th><th class="r">Target</th><th class="r c-tests">Tests</th></tr></thead><tbody id="ptb">' + (rows || '<tr><td colspan="6" class="empty">' + empty + '</td></tr>') + '</tbody></table></div>' +
      '<p class="small muted" style="margin:12px 0 48px">Showing ' + list.length + ' of ' + PROBLEMS.length + '.</p></div>';
    $all('[data-tr]', view).forEach(function (b) { b.addEventListener('click', function () { F.track = b.getAttribute('data-tr'); renderProblems(); }); });
    $all('[data-c]', view).forEach(function (b) { b.addEventListener('click', function () { F.cat = b.getAttribute('data-c'); renderProblems(); }); });
    $all('[data-l]', view).forEach(function (b) { b.addEventListener('click', function () { F.level = b.getAttribute('data-l'); renderProblems(); }); });
    $all('[data-s]', view).forEach(function (b) { b.addEventListener('click', function () { F.status = b.getAttribute('data-s'); renderProblems(); }); });
    var pq = $('#pq'), qt = null;
    pq.addEventListener('input', function () { clearTimeout(qt); qt = setTimeout(function () { F.q = pq.value.trim(); var pos = pq.selectionStart; renderProblems(); var n = $('#pq'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } }, 200); });
    starAfter = function (id, on) { if (F.status === 'starred' && !on) { var y = window.scrollY; renderProblems(); window.scrollTo(0, y); } };
  }

  // ---------------------------------------------------------------- problem page
  function renderProblem(pid) {
    var p = BY_ID[pid], T = TRACKS[p.track];
    S.last = pid; save();
    document.title = p.title + ' · Hurdle';
    var samples = p.tests.filter(function (t) { return t.sample; });
    var sampleHtml = samples.map(function (t, k) {
      return '<div class="sample"><div><div class="io-h">Sample input ' + (k + 1) + ' <button class="btn btn--sm btn--ghost" data-copy="' + k + '">Copy</button></div><pre class="box">' + (t.input ? esc(t.input) : '<span class="muted">(empty input)</span>') + '</pre></div><div><div class="io-h">Sample output ' + (k + 1) + '</div><pre class="box">' + esc(t.output) + '</pre></div></div>';
    }).join('');
    var hints = p.hints.map(function (h, k) { return '<details class="hint"><summary>Hint ' + (k + 1) + '</summary><p>' + h + '</p></details>'; }).join('');
    var refs = chapterRefs(p.template).map(function (n) { return '<a class="link" href="#learn-' + n + '">' + esc(CH[n].title) + '</a>'; }).join(' · ');
    var slot = setSlot(pid);
    var banner = slot ? '<div class="set-banner">' + esc(SET_BY_ID[S.set.id].name) + ' · problem ' + (slot.i + 1) + ' of ' + slot.n + ' · <span class="clock" data-clock>' + fmtClock(setLeft()) + '</span> left<a class="link" href="#sets">Set overview</a></div>' : '';
    var trackProbs = probsOf(p.track), i = trackProbs.indexOf(p);
    view.innerHTML = '<div class="wrap wrap--ws"><div class="ws">' + banner +
      '<div class="split" id="split"><section class="statement" aria-label="Problem statement">' +
      '<nav class="crumbs" aria-label="Breadcrumb"><a href="#' + p.track + '">' + esc(T.name) + '</a><span aria-hidden="true">/</span><a href="#problems" id="crumbCat">' + esc(p.category) + '</a><span aria-hidden="true">/</span><span>' + esc(p.title) + '</span></nav><div class="ptitle"><h1>' + esc(p.title) + '</h1>' + starBtn(p.id) + '</div>' +
      '<div class="pmeta">' + levelTag(p.difficulty) + '<span class="tag">' + esc(p.category) + '</span><span class="tag">' + p.minutes + ' min target</span><span class="tag">' + plural(p.tests.length, 'test') + '</span>' + (p.kind === 'function' ? '<span class="tag">write a function</span>' : '<span class="tag">whole program</span>') + (p.leakCheck ? '<span class="tag">leak check</span>' : '') + '</div>' +
      p.statement +
      (p.restrictions.length ? '<h3>Restrictions</h3><ul class="restrict">' + p.restrictions.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') +
      '<h3>Input</h3><p>' + p.input + '</p><h3>Output</h3><p>' + p.output + '</p>' +
      '<h3>Examples</h3>' + sampleHtml +
      '<h3>Hints</h3>' + hints +
      '<details class="hint"><summary>Model solution (open after a real attempt)</summary><p class="small muted">Read it, close it, then write it again from memory.</p><pre class="box" id="solPre"></pre></details>' +
      (refs ? '<h3>Theory</h3><p class="ref">' + refs + '</p>' : '') +
      '</section>' + gutter('gutV', 'x', 'Resize the statement and the editor') + '<section class="ide" id="ide" aria-label="Editor"><div class="ed-card"><div class="toolbar"><span class="file">' + esc(p.id) + '.c</span><button class="btn btn--sm btn--ghost" id="resetBtn">Reset</button><button class="btn btn--sm" id="runBtn" title="Run with the input box (Ctrl+Enter)">Run</button><button class="btn btn--sm btn--primary" id="submitBtn" title="Judge on every test (Ctrl+Shift+Enter)">Submit</button></div><div id="edHost" class="ed-host"></div></div>' +
      gutter('gutH', 'y', 'Resize the editor and the console') + '<div class="console"><div class="tabs" role="tablist"><button role="tab" data-t="input" aria-selected="true">Input</button><button role="tab" data-t="output" aria-selected="false">Output</button><button role="tab" data-t="verdict" aria-selected="false">Verdict</button></div>' +
      '<div class="tabpane tabpane--in" id="pane-input"><textarea class="stdin" id="stdin" spellcheck="false" aria-label="Program input"></textarea><div class="small muted" style="margin-top:8px"><kbd>Ctrl</kbd> + <kbd>Enter</kbd> runs with this input. <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd> submits. Leave it empty to send end of input straight away.</div></div>' +
      '<div class="tabpane" id="pane-output" hidden><div class="empty">Run your code to see its output here.</div></div>' +
      '<div class="tabpane" id="pane-verdict" hidden><div class="empty">Submit to judge your code on all ' + p.tests.length + ' tests.</div></div></div></section></div></div></div>';
    var sol = $('#solPre'); sol.textContent = p.solution; highlight(sol);
    $('#crumbCat').addEventListener('click', function () { F.track = p.track; F.cat = p.category; F.level = 'All'; F.status = 'any'; F.q = ''; });
    $all('[data-copy]', view).forEach(function (b) { b.addEventListener('click', function () { copyText(samples[+b.getAttribute('data-copy')].input, b); }); });
    $('#stdin').value = samples[0] ? samples[0].input : '';
    var draft = migrateDraft(p, S.drafts[pid]);
    if (draft !== S.drafts[pid]) { S.drafts[pid] = draft; save(); }
    var cm = makeEditor($('#edHost'), draft != null ? draft : p.starter, {
      'Ctrl-Enter': function () { doRun(); }, 'Cmd-Enter': function () { doRun(); },
      'Shift-Ctrl-Enter': function () { doSubmit(); }, 'Shift-Cmd-Enter': function () { doSubmit(); }
    });
    cm.on('change', function () { S.drafts[pid] = cm.getValue(); save(); clearErr(cm); });
    splitter($('#gutV'), { axis: 'x', host: $('#split'), ref: $('#split'), key: 'lw', prop: '--lw', def: 40, min: 24, max: 68, onChange: function () { cm.refresh(); } });
    splitter($('#gutH'), { axis: 'y', host: $('#ide'), ref: $('#ide'), key: 'ch', prop: '--ch', def: 30, min: 14, max: 72, onChange: function () { cm.refresh(); } });
    function tab(t) { $all('.tabs button', view).forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-t') === t); }); ['input', 'output', 'verdict'].forEach(function (x) { $('#pane-' + x).hidden = x !== t; }); }
    $all('.tabs button', view).forEach(function (b) { b.addEventListener('click', function () { tab(b.getAttribute('data-t')); }); });
    var confirmReset = false;
    $('#resetBtn').addEventListener('click', function () {
      if (!confirmReset) { confirmReset = true; $('#resetBtn').textContent = 'Click again to reset'; setTimeout(function () { confirmReset = false; var b = $('#resetBtn'); if (b) b.textContent = 'Reset'; }, 2500); return; }
      cm.setValue(p.starter); delete S.drafts[pid]; save(); confirmReset = false; $('#resetBtn').textContent = 'Reset';
    });
    var busy = false;
    function setBusy(b) { busy = b; $('#runBtn').disabled = b; $('#submitBtn').disabled = b; }
    function doRun() {
      if (busy) return; setBusy(true); clearErr(cm); tab('output');
      $('#pane-output').innerHTML = '<div class="verdict v-RUN"><span class="spinner"></span> Running…</div>';
      var code = cm.getValue(), clash = mainClash(p, code);
      if (clash) { setBusy(false); showRun($('#pane-output'), { status: 'CE', error: clash, stdout: '', leaks: [], warnings: [] }, cm); return; }
      runCode(fullCode(p, code), $('#stdin').value, function (r) { setBusy(false); showRun($('#pane-output'), fixLines(p, code, r), cm); });
    }
    function doSubmit() {
      if (busy) return; setBusy(true); clearErr(cm); tab('verdict');
      var code = cm.getValue(), pane = $('#pane-verdict');
      pane.innerHTML = '<div class="verdict v-RUN" id="vbox"><span class="spinner"></span><span class="big">Judging…</span></div><div class="tests" id="tgrid">' + p.tests.map(function (t, i) { return '<button class="tc" data-i="' + i + '"><b>#' + (i + 1) + '</b>…</button>'; }).join('') + '</div><div id="tdetail"></div>';
      var results = [], clash = mainClash(p, code);
      var judgeFn = clash ? function (p2, c2, prog, done) { setTimeout(function () { done({ results: [], compileError: clash }); }, 0); } : judgeCode;
      ensureTests(p, function (ok) {
      if (!ok) {
        setBusy(false);
        $('#vbox').className = 'verdict v-RE'; $('#vbox').innerHTML = '<span class="big">Could not load the tests</span><span class="sub">Check your connection and submit again.</span>';
        $('#tgrid').innerHTML = '';
        return;
      }
      judgeFn(p, fullCode(p, code), function (item) {
        fixLines(p, code, { results: [item] });
        results[item.i] = item;
        var b = $('#tgrid [data-i="' + item.i + '"]');
        if (b) { b.className = 'tc ' + item.verdict; b.innerHTML = '<b>#' + (item.i + 1) + '</b>' + item.verdict + (item.ms ? ' · ' + item.ms + 'ms' : ''); }
      }, function (res) {
        setBusy(false);
        fixLines(p, code, res);
        S.tried[pid] = true;
        if (res.compileError) {
          $('#vbox').className = 'verdict v-CE'; $('#vbox').innerHTML = '<span class="big">Compilation error</span>';
          $('#tgrid').innerHTML = '';
          $('#tdetail').innerHTML = errHtml(res.compileError, 'compile');
          markErr(cm, res.compileError.line); save(); renderBar(); return;
        }
        var rs = res.results, total = p.tests.length;
        var passed = rs.filter(function (x) { return x.verdict === 'AC'; }).length;
        var first = rs.filter(function (x) { return x.verdict !== 'AC'; })[0];
        var frac = passed / total;
        S.best[pid] = Math.max(S.best[pid] || 0, frac);
        var sl = setSlot(pid);
        if (sl) { S.set.scores = S.set.scores || {}; S.set.scores[pid] = Math.max(S.set.scores[pid] || 0, frac); }
        var vb = $('#vbox');
        if (!first && passed === total) {
          S.solved[pid] = true;
          vb.className = 'verdict v-AC'; vb.innerHTML = '<span class="big">Accepted</span><span class="sub">All ' + total + ' tests passed.</span>';
          $('#tdetail').innerHTML = nextLinks(p);
        } else {
          var v = first ? first.verdict : 'TLE';
          vb.className = 'verdict v-' + v;
          vb.innerHTML = '<span class="big">' + VERDICT_NAME[v] + '</span><span class="sub">' + passed + ' of ' + total + ' tests passed' + (first ? '; the first failure is test #' + (first.i + 1) : '') + '.</span>';
          if (first) showTest(first);
        }
        save(); renderBar();
        $all('#tgrid .tc', view).forEach(function (b) { b.addEventListener('click', function () { var it = results[+b.getAttribute('data-i')]; if (it) showTest(it); }); });
      });
      });
      function showTest(item) {
        $all('#tgrid .tc', view).forEach(function (b) { b.classList.toggle('sel', +b.getAttribute('data-i') === item.i); });
        var t = p.tests[item.i];
        var h = '<div class="small muted" style="margin-bottom:8px">Test #' + (item.i + 1) + (t.sample ? ' (sample)' : ' (hidden test, shown so you can learn from it)') + ': <b>' + VERDICT_NAME[item.verdict] + '</b></div>';
        if (item.verdict === 'RE' || item.verdict === 'TLE') { h += errHtml(item.error, item.verdict === 'RE' ? 'runtime' : 'tle'); clearErr(cm); markErr(cm, item.error && item.error.line); }
        if (item.verdict === 'LEAK') h += leakHtml(item.leaks, true);
        var shown = t.input.length > 4000 ? t.input.slice(0, 4000) + '\n… (' + t.input.length + ' characters in total)' : t.input;
        h += '<div class="io-h">Input <button class="btn btn--sm btn--ghost" id="useInput">Use as input</button></div><pre class="box">' + (t.input ? esc(shown) : '<span class="muted">(empty input)</span>') + '</pre>';
        h += diffHtml(t.output, item.stdout || '');
        $('#tdetail').innerHTML = h;
        var ub = $('#useInput'); if (ub) ub.addEventListener('click', function () { $('#stdin').value = t.input; tab('input'); });
      }
    }
    $('#runBtn').addEventListener('click', doRun);
    $('#submitBtn').addEventListener('click', doSubmit);
  }
  function nextLinks(p) {
    var list = probsOf(p.track), i = list.indexOf(p);
    var nx = list.slice(i + 1).filter(function (q) { return !S.solved[q.id]; })[0] || list[i + 1];
    var h = '<p>Well done. Open the model solution in the statement and compare it with yours.</p><div class="next-row">';
    if (nx) h += '<a class="btn btn--primary" href="#' + hashOf(nx.id) + '">Next: ' + esc(nx.title) + ARROW + '</a>';
    if (setActive()) h += '<a class="btn" href="#sets">Back to the set</a>';
    return h + '<a class="btn" href="#problems">All problems</a></div>';
  }
  function errHtml(err, kind) {
    if (!err) return '';
    var cls = kind === 'compile' ? '' : kind === 'tle' ? ' warn' : '';
    var label = kind === 'compile' ? 'error' : kind === 'tle' ? 'time limit' : 'runtime error';
    var loc = err.line ? 'line ' + err.line + (err.col ? ':' + err.col : '') + ': ' : '';
    var src = err.text ? '<pre>' + esc(err.text) + (kind === 'compile' && err.col ? '\n' + ' '.repeat(Math.max(0, err.col - 1)) + '^' : '') + '</pre>' : '';
    return '<div class="errbox' + cls + '"><span class="loc">' + esc(loc) + label + ':</span> ' + esc(err.msg) + src + '</div>';
  }
  function leakHtml(leaks, fail) {
    if (!leaks || !leaks.length) return '';
    var n = leaks.reduce(function (s, l) { return s + l.count; }, 0), b = leaks.reduce(function (s, l) { return s + l.bytes; }, 0);
    return '<div class="errbox warn"><span class="loc">memory leak:</span> ' + plural(n, 'block') + ' (' + b + ' bytes) allocated and never freed. Allocated at ' + leaks.map(function (l) { return (typeof l.line === 'number' ? 'line ' + l.line : l.line) + (l.count > 1 ? ' (x' + l.count + ')' : ''); }).join(', ') + '.' + (fail ? ' This problem requires freeing everything.' : '') + '</div>';
  }
  function diffHtml(exp, got) {
    var a = norm(exp).split('\n'), b = norm(got).split('\n');
    if (norm(got) === '') b = [];
    var n = Math.max(a.length, b.length), firstBad = -1;
    for (var i = 0; i < n; i++) if (a[i] !== b[i]) { firstBad = i; break; }
    function col(lines, other) { return lines.slice(0, 400).map(function (l, i) { return '<div' + (l !== other[i] ? ' class="x"' : '') + '><span class="ln">' + (i + 1) + '</span>' + esc(l) + '</div>'; }).join('') || '<div class="muted">&nbsp;(no output)</div>'; }
    var note = firstBad >= 0 ? '<p class="small muted" style="margin-top:8px">First difference on line ' + (firstBad + 1) + '. Spaces at the end of lines and blank lines at the end are ignored.</p>' : '';
    return '<div class="diffgrid"><div><div class="io-h">Expected output</div><div class="dl">' + col(a, b) + '</div></div><div><div class="io-h">Your output</div><div class="dl">' + col(b, a) + '</div></div></div>' + note;
  }
  function showRun(pane, r, cm) {
    var label = r.status === 'OK' ? 'Finished' : VERDICT_NAME[r.status] || r.status;
    var h = '<div class="verdict ' + (r.status === 'OK' ? 'v-RUN' : 'v-' + r.status) + '"><span class="big">' + label + '</span><span class="sub">' + (r.status === 'OK' ? 'exit code ' + r.exitCode + ' · ' : '') + (r.ms != null ? r.ms + ' ms' : '') + '</span></div>';
    if (r.status === 'CE') { h += errHtml(r.error, 'compile'); markErr(cm, r.error.line); }
    if (r.status === 'RE' || r.status === 'TLE') { h += errHtml(r.error, r.status === 'RE' ? 'runtime' : 'tle'); markErr(cm, r.error && r.error.line); }
    (r.warnings || []).forEach(function (w) { h += '<div class="errbox warn"><span class="loc">line ' + w.line + ': warning:</span> ' + esc(w.msg) + '</div>'; });
    h += leakHtml(r.leaks, false);
    if (r.status !== 'CE') h += '<div class="io-h">Output</div><pre class="box">' + (r.stdout ? esc(r.stdout) : '<span class="muted">(no output)</span>') + '</pre>';
    if (r.stderr) h += '<div class="io-h" style="margin-top:8px">stderr</div><pre class="box">' + esc(r.stderr) + '</pre>';
    pane.innerHTML = h;
  }

  // ---------------------------------------------------------------- timed sets
  var setPick = null;
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-pick]'); if (a) setPick = a.getAttribute('data-pick'); });
  function renderSets() {
    document.title = 'Timed sets · Hurdle';
    if (S.set && SET_BY_ID[S.set.id] && !S.set.done) {
      if (!setActive()) finishSet();
      return renderActiveSet();
    }
    if (S.set && S.set.done && SET_BY_ID[S.set.id]) return renderActiveSet();
    var opts = [30, 45, 60, 90, 120, 180];
    function group(t) {
      return '<section class="section"' + (t === 'c' ? ' style="border-top:0;padding-top:8px"' : '') + '><div class="wrap"><h2>' + esc(TRACKS[t].name) + '</h2><div class="hook"><i></i><p>' + (t === 'c' ? 'Can you keep your C clean when the clock is running?' : 'Can you pick the right structure under time pressure?') + '</p></div><div class="set-grid">' +
        SETS.filter(function (s) { return s.track === t; }).map(function (s) {
          var sug = suggestedMinutes(s), best = S.setBest[s.id];
          var choices = opts.indexOf(sug) < 0 ? opts.concat([sug]).sort(function (a, b) { return a - b; }) : opts;
          return '<article class="card set-card" id="set-' + s.id + '"><div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><h3>' + esc(s.name) + '</h3><span class="small muted">' + (best != null ? 'best ' + best + '/' + s.ids.length : 'not taken') + '</span></div>' +
            '<ol>' + s.ids.map(function (id) { var p = BY_ID[id]; return '<li>' + esc(p.title) + ' <span class="lvl lvl--' + p.difficulty + '" style="font-size:12.5px"></span></li>'; }).join('') + '</ol>' +
            '<div class="set-card__foot"><label class="sr" for="dur-' + s.id + '">Time for ' + esc(s.name) + '</label><select id="dur-' + s.id + '">' + choices.map(function (m) { return '<option value="' + m + '"' + (m === sug ? ' selected' : '') + '>' + m + ' min' + (m === sug ? ' (suggested)' : '') + '</option>'; }).join('') + '</select><button class="btn btn--primary" data-start="' + s.id + '">Start the set</button></div></article>';
        }).join('') + '</div></div></section>';
    }
    view.innerHTML = '<div class="wrap"><header class="page-head"><h1>Timed sets</h1><div class="hook"><i></i><p>Can you solve a mixed set before the clock runs out?</p></div>' +
      '<p class="lead" style="margin-top:16px">Each set mixes topics and levels. Pick a time, then submit as often as you like: your best submission for each problem counts. Problems stay open in the normal list too.</p></header></div>' +
      group('c') + group('dsa');
    $all('[data-start]', view).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-start'), m = +$('#dur-' + id).value;
        S.set = { id: id, start: Date.now(), end: Date.now() + m * 60000, scores: {}, minutes: m };
        wasActive = true; save(); renderBar(); renderSets(); window.scrollTo(0, 0);
      });
    });
    if (setPick) { var el = $('#set-' + setPick); setPick = null; if (el) { el.scrollIntoView({ block: 'center' }); el.style.outline = '2px solid var(--ink)'; } }
  }
  function renderActiveSet() {
    var set = SET_BY_ID[S.set.id], act = setActive(), sc = setScore(set), scores = S.set.scores || {};
    var rows = set.ids.map(function (id, i) {
      var p = BY_ID[id], f = scores[id] || 0;
      return '<tr><td class="num">' + (i + 1) + '</td><td><a class="link" href="#' + hashOf(id) + '">' + esc(p.title) + '</a> <span class="small muted">' + esc(p.category) + '</span></td><td><span class="lvl lvl--' + p.difficulty + '">' + p.difficulty + '</span></td><td><span class="meter"><i style="width:' + Math.round(f * 100) + '%"></i></span><span class="num small">' + (f === 1 ? 'solved' : Math.round(f * 100) + '% of tests') + '</span></td></tr>';
    }).join('');
    view.innerHTML = '<div class="wrap"><header class="page-head"><div class="set-head"><div><p class="eyebrow">Timed set</p><h1>' + esc(set.name) + '</h1><div class="hook"><i></i><p>' + (act ? 'Open a problem and submit as often as you like; the best submission counts.' : 'Time is up. Here is how the set went.') + '</p></div></div>' +
      (act ? '<div class="clock-big" data-clock>' + fmtClock(setLeft()) + '</div>' : '<div class="clock-big">' + sc.solved + '/' + set.ids.length + '</div>') + '</div></header>' +
      '<div class="table-wrap"><table class="set-table"><thead><tr><th>#</th><th>Problem</th><th>Level</th><th>Progress</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="small muted" style="margin:12px 0 20px">' + sc.solved + ' of ' + set.ids.length + ' solved · ' + Math.round(sc.frac * 100) + '% of all tests passed' + (S.set.minutes ? ' · ' + S.set.minutes + ' minute set' : '') + '.</p>' +
      '<div class="btn-row" style="margin-bottom:56px">' + (act ? '<button class="btn" id="endSet">End the set now</button>' : '<button class="btn btn--primary" id="closeSet">Close and pick another set</button>') + '</div></div>';
    var confirmEnd = false;
    var eb = $('#endSet'); if (eb) eb.addEventListener('click', function () { if (!confirmEnd) { confirmEnd = true; eb.textContent = 'Click again to end'; return; } finishSet(); wasActive = false; renderBar(); renderSets(); });
    var cb = $('#closeSet'); if (cb) cb.addEventListener('click', function () { S.set = null; save(); renderBar(); renderSets(); });
  }

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // ---------------------------------------------------------------- learning engine
  // Spaced review (Leitner boxes), retrieval practice with confidence, Parsons and faded examples,
  // mastery per chapter and a next-step recommendation. Everything is stored in S on this device.
  var DAY = 864e5, IV = [0, 1, 3, 7, 16, 35, 80];
  var ITEMS = {};
  CARDS.forEach(function (c) { ITEMS[c.id] = { kind: 'card', id: c.id, track: c.track, ch: c.ch != null ? c.ch : (TRACKS[c.track].cardChapters || {})[c.section], card: c }; });
  Object.keys(PR).forEach(function (n) { PR[n].recall.forEach(function (q, i) { var id = 'q' + n + '.' + i; ITEMS[id] = { kind: 'q', id: id, track: 'dsa', ch: +n, q: q }; }); });
  if (S.srsV !== 1) {
    var now0 = Date.now();
    Object.keys(S.known || {}).forEach(function (id) { if (ITEMS[id] && !S.srs[id]) S.srs[id] = { b: 3, due: now0 + Math.floor(Math.random() * 7 * DAY), n: 1, l: 0 }; });
    S.srsV = 1; save();
  }
  function srsGrade(id, g) {
    var now = Date.now(), it = S.srs[id], fresh = !it;
    if (!it) it = S.srs[id] = { b: 0, due: 0, n: 0, l: 0 };
    var early = !fresh && it.due > now;
    it.n++; it.last = now;
    if (g === 0) { it.b = 0; it.l++; it.due = now + 10 * 60e3; }
    else if (early) { /* right again before it was due: massed practice, so no promotion */ }
    else if (g === 1) { it.b = Math.max(1, it.b); it.due = now + Math.max(0.5, IV[it.b] / 2) * DAY; }
    else { it.b = Math.min(IV.length - 1, it.b + 1); it.due = now + IV[it.b] * DAY; }
    save();
  }
  function itemsOf(track, ch) { return Object.keys(ITEMS).filter(function (id) { var x = ITEMS[id]; return (!track || x.track === track) && (ch == null || x.ch === ch); }); }
  function dueIds(track, ch) { var now = Date.now(); return itemsOf(track, ch).filter(function (id) { return S.srs[id] && S.srs[id].due <= now; }); }
  function newCardIds(track, ch, any) { return itemsOf(track, ch).filter(function (id) { var x = ITEMS[id]; return x.kind === 'card' && !S.srs[id] && (any || x.ch == null || S.read[x.ch]); }); }
  function knownIn(list) { return list.filter(function (c) { return S.srs[c.id] && S.srs[c.id].b >= 3; }).length; }
  function retainRatio(n) { var ids = itemsOf('dsa', n); if (!ids.length) return 0; return ids.filter(function (id) { return S.srs[id] && S.srs[id].b >= 2; }).length / ids.length; }
  function calLine() {
    var c = S.cal, s = c.sr + c.sw, u = c.ur + c.uw;
    if (s + u < 5) return '';
    return 'When you said sure, you were right ' + pct(c.sr, s) + '% of the time (' + s + ' answers); when unsure, ' + pct(c.ur, u) + '% (' + u + ').' +
      (s >= 5 && pct(c.sr, s) < 85 ? ' Sure-and-wrong answers are the ones to watch: they feel known but are not.' : '');
  }
  function interleave(ids) {
    var groups = {}, keys = [];
    shuffle(ids.slice()).forEach(function (id) { var k = String(ITEMS[id].ch); if (!groups[k]) { groups[k] = []; keys.push(k); } groups[k].push(id); });
    var out = [];
    while (out.length < ids.length) keys.forEach(function (k) { if (groups[k].length) out.push(groups[k].shift()); });
    return out;
  }

  // ---------------------------------------------------------------- mastery and next step
  var STAGES = [['read', 'Read'], ['recall', 'Recall'], ['build', 'Build'], ['solve', 'Solve'], ['retain', 'Retain']];
  function mastery(n) {
    var P = PR[n]; if (!P) return null;
    var m = { read: !!S.read[n], recall: (S.rbest[n] || 0) >= 80, build: !!(S.built[n + 'p'] && S.built[n + 'f']),
      solve: P.ladder.filter(function (id) { return S.solved[id]; }).length >= 2, retain: retainRatio(n) >= 0.8 };
    m.n = STAGES.filter(function (s) { return m[s[0]]; }).length;
    m.done = m.n === STAGES.length;
    m.next = (STAGES.filter(function (s) { return !m[s[0]]; })[0] || [null])[0];
    return m;
  }
  var STAGE_ACT = {
    read: function (c) { return ['Read ' + c.title, 'Start with the three predictions at the top, then read and drive the diagrams.', '#learn-' + c.num, 'predict']; },
    recall: function (c) { return ['Recall check: ' + c.title, 'Answer from memory and rate how sure you are. 80% completes this step.', '#learn-' + c.num, 'recall']; },
    build: function (c) { return ['Build: ' + c.title, 'Explain the worked example, rebuild the shuffled code, then fill in the gaps.', '#learn-' + c.num, 'build']; },
    solve: function (c) { return ['Solve two ladder problems: ' + c.title, 'Start with the easiest on the ladder. Try before you open a hint.', '#learn-' + c.num, 'solve']; },
    retain: function (c) { return ['Review ' + c.title, 'Recall its cards and questions on another day to lock them in.', '#review', null]; }
  };
  function nextStep(t) {
    var due = dueIds(t).length;
    if (due >= 10) return ['Review ' + plural(due, 'due item'), 'About ' + Math.max(2, Math.round(due * 0.4)) + ' minutes. Recalling an item just before you would forget it does the most good, so review first.', '#review', null];
    var waiting = null;
    var chs = chaptersOf(t).filter(function (c) { return PR[c.num]; });
    for (var i = 0; i < chs.length; i++) {
      var m = mastery(chs[i].num);
      if (m.done) continue;
      if (m.next === 'retain' && !dueIds(t, chs[i].num).length) { if (!waiting) waiting = chs[i]; continue; }
      return STAGE_ACT[m.next](chs[i]);
    }
    if (due) return ['Review ' + plural(due, 'due item'), 'Keep what you have learned fresh.', '#review', null];
    if (waiting) return ['Nothing is due: come back tomorrow', waiting.title + ' is waiting for spaced review. Meanwhile, try a mixed timed set.', '#sets', null];
    return ['Run a mixed timed set', 'Every chapter is mastered. Mixed sets keep the topics separate in your head.', '#sets', null];
  }
  var pendingSec = null;
  function stepLink(st, cls) {
    return '<a class="' + cls + '" href="' + st[2] + '"' + (st[3] ? ' data-sec="' + st[3] + '"' : '') + '><small>Your next step</small><b>' + esc(st[0]) + '</b><span>' + esc(st[1]) + '</span></a>';
  }
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[data-sec]'); if (a) pendingSec = a.getAttribute('data-sec'); });
  function pathHtml(t) {
    var chs = chaptersOf(t).filter(function (c) { return PR[c.num]; });
    if (!chs.length) return '';
    var done = chs.filter(function (c) { return mastery(c.num).done; }).length;
    return '<section class="section" style="border-top:0"><div class="wrap"><h2>Your learning path</h2><div class="hook"><i></i><p>What is the single most useful thing to do next?</p></div>' +
      '<div class="path-top">' + stepLink(nextStep(t), 'card nextstep') +
      '<div class="card path-sum"><b>' + done + '/' + chs.length + '</b><span>chapters mastered</span><b>' + dueIds(t).length + '</b><span>review items due</span>' +
      '<a class="link" href="#learn-112">How this method works</a></div></div>' +
      '<ol class="path">' + chs.map(function (c) {
        var m = mastery(c.num), pre = PR[c.num].prereq.map(function (n) { return CH[n].title; });
        return '<li><a class="card ptile' + (m.done ? ' done' : m.n ? ' going' : '') + '" href="#learn-' + c.num + '"' + (m.next && m.next !== 'retain' ? ' data-sec="' + (m.next === 'read' ? 'predict' : m.next) + '"' : '') + '>' +
          '<span class="ptile__n">' + chLabel(c) + '</span><b>' + esc(c.title) + '</b>' +
          '<span class="pips" aria-label="' + m.n + ' of 5 steps done">' + STAGES.map(function (s) { return '<i class="' + (m[s[0]] ? 'on' : '') + '" title="' + s[1] + (m[s[0]] ? ': done' : '') + '"></i>'; }).join('') + '</span>' +
          '<small>' + (m.done ? 'Mastered' : 'Next: ' + STAGES.filter(function (s) { return s[0] === m.next; })[0][1].toLowerCase()) + (pre.length ? ' · builds on ' + esc(pre.join(', ')) : '') + '</small></a></li>';
      }).join('') + '</ol></div></section>';
  }

  // ---------------------------------------------------------------- questions
  function normAns(s) {
    return String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/²/g, '^2').replace(/³/g, '^3').replace(/₂/g, '2').replace(/×/g, '*').replace(/[\s,]+/g, '').replace(/\.$/, '');
  }
  function qHtml(q, conf, label) {
    return '<div class="qz">' + (label ? '<div class="qz__lab">' + label + '</div>' : '') + '<div class="qz__q">' + q.q + '</div>' +
      (q.code ? '<pre class="qz__code">' + esc(q.code) + '</pre>' : '') +
      (q.t === 'mc' ? '<div class="qz__opts">' + q.o.map(function (o, i) { return '<button type="button" class="qz__opt" data-i="' + i + '" aria-pressed="false"><span class="k">' + 'ABCDEF'[i] + '</span><span>' + o + '</span></button>'; }).join('') + '</div>'
        : '<div class="qz__in"><input type="text" class="qz__text" placeholder="' + esc(q.ph || 'Your answer') + '" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Your answer"></div>') +
      '<div class="qz__go">' + (conf ? '<button class="btn btn--sm btn--primary" data-sure="1" disabled>Check: I am sure</button><button class="btn btn--sm" data-sure="0" disabled>Check: not sure</button>' : '<button class="btn btn--sm btn--primary" data-sure="-1" disabled>Check</button>') + '</div>' +
      '<div class="qz__fb" aria-live="polite"></div></div>';
  }
  function wireQ(el, q, onDone) {
    var pick = null, gos = $all('[data-sure]', el), txt = $('.qz__text', el), done = false;
    $all('pre.qz__code', el).forEach(highlight);
    function ready(on) { gos.forEach(function (b) { b.disabled = !on; }); }
    $all('.qz__opt', el).forEach(function (b) {
      b.addEventListener('click', function () {
        if (done) return;
        pick = +b.getAttribute('data-i');
        $all('.qz__opt', el).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        ready(true);
      });
    });
    if (txt) {
      txt.addEventListener('input', function () { ready(txt.value.trim() !== ''); });
      txt.addEventListener('keydown', function (e) { if (e.key === 'Enter' && txt.value.trim() !== '') { e.preventDefault(); gos[0].click(); } });
    }
    gos.forEach(function (b) {
      b.addEventListener('click', function () {
        if (done) return; done = true;
        var sure = +b.getAttribute('data-sure'), ok, shown;
        if (q.t === 'mc') { ok = pick === q.a; shown = q.o[q.a]; }
        else { var v = normAns(txt.value); ok = q.a.some(function (a) { return normAns(a) === v; }); shown = q.a[0]; txt.disabled = true; }
        $all('.qz__opt', el).forEach(function (x) { var i = +x.getAttribute('data-i'); x.disabled = true; if (i === q.a) x.classList.add('ok'); else if (i === pick) x.classList.add('bad'); });
        if (txt) txt.classList.add(ok ? 'ok' : 'bad');
        $('.qz__go', el).remove();
        el.classList.add(ok ? 'is-ok' : 'is-bad');
        $('.qz__fb', el).innerHTML = (ok ? '<b>Right.</b> ' : '<b>Not quite.</b> The answer is <span class="ans">' + shown + '</span>. ') + q.why +
          (sure === 1 && !ok ? '<span class="qz__warn">You were sure, so this is worth a second look. It will come back tomorrow.</span>' : '') +
          (sure === 0 && ok ? '<span class="qz__note">Right but unsure: it comes back sooner than one you were sure of.</span>' : '');
        if (sure >= 0) { var c = S.cal; if (sure === 1) { if (ok) c.sr++; else c.sw++; } else { if (ok) c.ur++; else c.uw++; } save(); }
        onDone(ok, sure);
      });
    });
  }

  // ---------------------------------------------------------------- chapter cycle
  var CYCLE = [['predict', 'Predict'], ['read', 'Read'], ['recall', 'Recall'], ['build', 'Build'], ['solve', 'Solve'], ['review', 'Review']];
  function cycleState(n) {
    var P = PR[n], m = mastery(n);
    return { predict: P.pre.every(function (q, i) { return S.pre['p' + n + '.' + i]; }), read: m.read, recall: m.recall, build: m.build, solve: m.solve, review: m.retain };
  }
  function cycleHtml(n) {
    var st = cycleState(n);
    return '<ol class="cycle" aria-label="Learning cycle for this chapter">' + CYCLE.map(function (c, i) {
      return '<li class="' + (st[c[0]] ? 'done' : '') + '"><button type="button" data-go="' + c[0] + '"><span class="n">' + (st[c[0]] ? '&#10003;' : i + 1) + '</span>' + c[1] + '<span class="sr">' + (st[c[0]] ? ' (done)' : '') + '</span></button></li>';
    }).join('') + '</ol>';
  }
  function predictHtml(n) {
    var P = PR[n], got = P.pre.filter(function (q, i) { var r = S.pre['p' + n + '.' + i]; return r && r.ok; }).length;
    var all = P.pre.every(function (q, i) { return S.pre['p' + n + '.' + i]; });
    return '<section class="lc lc--predict" id="lc-predict"><div class="lc__head"><p class="eyebrow">Step 1 · Predict</p><h2>Before you read: three predictions</h2>' +
      '<p class="lc__why">Guess first. Getting these wrong is fine: trying before you are taught makes the explanation stick better.</p></div>' +
      (all ? '<p class="lc__done">You answered these before reading and got ' + got + ' of 3. You will see them again after the recall check. <button class="btn btn--sm btn--ghost" id="preAgain">Show them again</button></p><div id="preList" hidden></div>' : '<div id="preList"></div>') + '</section>';
  }
  function practiceHtml(n) {
    var P = PR[n], ch = CH[n];
    var ladder = P.ladder.map(function (id) { var p = BY_ID[id]; return '<li>' + statusDot(id) + '<a class="link" href="#' + hashOf(id) + '">' + esc(p.title) + '</a> ' + levelTag(p.difficulty) + '<span class="m">' + p.minutes + ' min</span></li>'; }).join('');
    var more = CH_INFO[n].problems.length;
    var ids = itemsOf('dsa', n), due = dueIds('dsa', n).length, fresh = newCardIds('dsa', n, true).length;
    var learning = ids.filter(function (id) { return S.srs[id] && S.srs[id].b >= 1 && S.srs[id].b < 3; }).length, longT = ids.filter(function (id) { return S.srs[id] && S.srs[id].b >= 3; }).length;
    return '<section class="lc" id="lc-recall"><div class="lc__head"><p class="eyebrow">Step 3 · Recall</p><h2>Recall check</h2><p class="lc__why">Answer without scrolling up, then say how sure you are. Pulling an answer out of memory strengthens it far more than reading it again. 80% completes this step' +
      (S.rbest[n] != null ? '; your best so far is ' + S.rbest[n] + '%' : '') + '.</p></div><div id="recallList"></div><div class="lc__foot" id="recallFoot"></div></section>' +
      '<section class="lc" id="lc-build"><div class="lc__head"><p class="eyebrow">Step 4 · Build</p><h2>From worked example to your own code</h2><p class="lc__why">Study a complete solution and explain it to yourself, then rebuild code from shuffled lines, then fill in a version with gaps. Each step removes some support.</p></div>' +
      '<div class="lc__part"><h3>Worked example: ' + esc(P.worked.title) + '</h3><p class="note">' + esc(P.worked.intro) + '</p><pre class="lc__code" id="wkCode"></pre><ol class="explain" id="wkPrompts"></ol></div>' +
      '<div class="lc__part" id="pzBox"></div><div class="lc__part" id="fdBox"></div></section>' +
      '<section class="lc" id="lc-solve"><div class="lc__head"><p class="eyebrow">Step 5 · Solve</p><h2>Problem ladder</h2><p class="lc__why">Climb from the first rung. Two Accepted solutions complete this step; open hints only after a real attempt, because the struggle is part of the learning.</p></div>' +
      '<ul class="ladder">' + ladder + '</ul>' + (more > P.ladder.length ? '<p class="note"><a class="link" href="#problems" id="moreProbs">All ' + more + ' problems that use this chapter</a></p>' : '') + '</section>' +
      '<section class="lc" id="lc-review"><div class="lc__head"><p class="eyebrow">Step 6 · Review</p><h2>Spaced review</h2><p class="lc__why">This chapter\'s cards and questions come back after 1, 3, 7, 16 and 35 days, mixed with other chapters. Retaining 80% of them across two days completes the chapter.</p></div>' +
      '<div class="rv-stats"><div><b>' + ids.length + '</b><span>items</span></div><div><b>' + due + '</b><span>due now</span></div><div><b>' + learning + '</b><span>learning</span></div><div><b>' + longT + '</b><span>long-term</span></div><div><b>' + Math.round(retainRatio(n) * 100) + '%</b><span>retained</span></div></div>' +
      '<div class="btn-row"><button class="btn btn--primary" id="chReview"' + (due + fresh ? '' : ' disabled') + '>' + (due ? 'Review ' + plural(due, 'due item') : fresh ? 'Learn ' + plural(Math.min(fresh, 10), 'new card') : 'Nothing due in this chapter') + '</button><a class="btn" href="#review">All due reviews</a></div>' +
      '<div class="mastery" id="mastBox"></div></section>';
  }
  function masteryHtml(n) {
    var m = mastery(n);
    return '<h3>' + (m.done ? 'Chapter mastered' : 'Mastery: ' + m.n + ' of 5') + '</h3><ul class="mlist">' + STAGES.map(function (s) {
      return '<li class="' + (m[s[0]] ? 'on' : '') + '"><span class="tick" aria-hidden="true">' + (m[s[0]] ? '&#10003;' : '') + '</span>' + s[1] + '<span class="sr">' + (m[s[0]] ? ': done' : ': not yet') + '</span></li>';
    }).join('') + '</ul>';
  }
  function refreshCycle(n) {
    var c = $('.cycle'); if (c) { c.outerHTML = cycleHtml(n); wireCycleNav(); }
    var mb = $('#mastBox'); if (mb) mb.innerHTML = masteryHtml(n);
  }
  function wireCycleNav() {
    $all('.cycle [data-go]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-go'), el = k === 'read' ? $('.chapter .doc') : $('#lc-' + k);
        if (el) el.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
      });
    });
  }
  function wirePractice(n) {
    var P = PR[n];
    wireCycleNav();
    // predict
    function renderPre(host, retry) {
      host.innerHTML = P.pre.map(function (q, i) { return qHtml(q, false, (retry ? 'Prediction ' : 'Question ') + (i + 1) + ' of 3'); }).join('');
      var got = 0, answered = 0;
      $all('.qz', host).forEach(function (el, i) {
        wireQ(el, P.pre[i], function (ok) {
          answered++; if (ok) got++;
          if (!retry) { S.pre['p' + n + '.' + i] = { ok: ok }; save(); refreshCycle(n); }
          if (answered === P.pre.length) {
            var note = document.createElement('p'); note.className = 'lc__done';
            if (retry) { var before = P.pre.filter(function (q, j) { var r = S.pre['p' + n + '.' + j]; return r && r.ok; }).length; note.textContent = 'Before reading: ' + before + ' of 3. Now: ' + got + ' of 3.'; }
            else note.textContent = 'You got ' + got + ' of 3. Keep the answers in mind as you read; you will meet these again after the recall check.';
            host.appendChild(note);
          }
        });
      });
    }
    var pl = $('#preList');
    if (pl && !pl.hidden) renderPre(pl, false);
    var pa = $('#preAgain'); if (pa) pa.addEventListener('click', function () { pa.remove(); pl.hidden = false; renderPre(pl, true); });
    // recall
    function renderRecall() {
      var host = $('#recallList'), foot = $('#recallFoot');
      host.innerHTML = P.recall.map(function (q, i) { return qHtml(q, true, 'Question ' + (i + 1) + ' of ' + P.recall.length); }).join('');
      foot.innerHTML = '';
      var got = 0, answered = 0;
      $all('.qz', host).forEach(function (el, i) {
        wireQ(el, P.recall[i], function (ok, sure) {
          var id = 'q' + n + '.' + i;
          S.qa[id] = { ok: ok, sure: sure, t: Date.now() };
          srsGrade(id, ok ? (sure === 1 ? 2 : 1) : 0);
          answered++; if (ok) got++;
          if (answered === P.recall.length) {
            var score = pct(got, answered);
            S.rbest[n] = Math.max(S.rbest[n] || 0, score); save(); refreshCycle(n);
            foot.innerHTML = '<p><b>' + got + ' of ' + answered + ' (' + score + '%).</b> ' + (score >= 80 ? 'Recall step complete. ' : 'Reread the sections behind the ones you missed, then try again later today. ') +
              'Every question is now in your spaced review.</p><div class="btn-row"><button class="btn btn--sm" id="recallAgain">Try the check again</button>' +
              (P.pre.length ? '<button class="btn btn--sm btn--ghost" id="preRetry">Retry your three predictions</button>' : '') + '</div><div id="preRetryList"></div>';
            $('#recallAgain').addEventListener('click', renderRecall);
            var pr = $('#preRetry'); if (pr) pr.addEventListener('click', function () { pr.remove(); renderPre($('#preRetryList'), true); });
          }
        });
      });
    }
    renderRecall();
    // worked example
    var wc = $('#wkCode'); wc.textContent = P.worked.code; highlight(wc);
    $('#wkPrompts').innerHTML = P.worked.prompts.map(function (pq, i) {
      return '<li><p class="explain__q">' + esc(pq[0]) + '</p><textarea rows="2" placeholder="Explain it in your own words" aria-label="Your explanation"></textarea>' +
        '<div class="explain__go"><button class="btn btn--sm" data-cmp disabled>Compare with an explanation</button><button class="btn btn--sm btn--ghost" data-stuck>I am stuck</button></div><div class="explain__a" hidden><b>One explanation:</b> ' + esc(pq[1]) + '</div></li>';
    }).join('');
    $all('#wkPrompts li').forEach(function (li) {
      var ta = $('textarea', li), cmp = $('[data-cmp]', li), stuck = $('[data-stuck]', li), ans = $('.explain__a', li);
      ta.addEventListener('input', function () { cmp.disabled = ta.value.trim().length < 12; });
      function open() { ans.hidden = false; cmp.remove(); stuck.remove(); }
      cmp.addEventListener('click', open);
      stuck.addEventListener('click', open);
    });
    renderParsons(n, $('#pzBox'));
    renderFaded(n, $('#fdBox'));
    // solve and review
    var mp = $('#moreProbs'); if (mp) mp.addEventListener('click', function () { F.track = 'dsa'; F.cat = 'All'; F.level = 'All'; F.status = 'any'; F.q = ''; });
    $('#chReview').addEventListener('click', function () {
      var due = dueIds('dsa', n), fresh = newCardIds('dsa', n, true).slice(0, Math.max(0, 10 - due.length));
      startReview(interleave(due).concat(fresh), CH[n].title, 'spaced');
    });
    $('#mastBox').innerHTML = masteryHtml(n);
    if (pendingSec) { var tgt = pendingSec === 'predict' ? $('#lc-predict') : $('#lc-' + pendingSec); pendingSec = null; if (tgt) setTimeout(function () { tgt.scrollIntoView({ block: 'start' }); }, 30); }
  }

  // ---------------------------------------------------------------- Parsons problem
  function renderParsons(n, box) {
    var P = PR[n].parsons, all = P.lines.map(function (l, i) { return { t: l, k: i, bad: false }; }).concat((P.distract || []).map(function (l, i) { return { t: l, k: 'd' + i, bad: true }; }));
    var pool = shuffle(all.slice()), sol = [], tries = 0, solved = !!S.built[n + 'p'];
    function lineHtml(x) { return '<code>' + esc(x.t) + '</code>'; }
    function draw(marks) {
      box.innerHTML = '<h3>Parsons problem: ' + esc(P.title) + (solved ? ' <span class="okpill">&#10003; solved</span>' : '') + '</h3><p class="note">' + P.prompt + ' Tap a line to move it into your function; use the arrows to reorder.</p>' +
        '<div class="pz"><div><div class="wlabel">Lines to use</div><ol class="pz__pool">' + (pool.length ? pool.map(function (x, i) { return '<li><button type="button" class="pz__line" data-p="' + i + '" aria-label="Add line: ' + esc(x.t.trim()) + '">' + lineHtml(x) + '</button></li>'; }).join('') : '<li class="note">All lines placed.</li>') + '</ol></div>' +
        '<div><div class="wlabel">Your function</div><ol class="pz__sol">' + (sol.length ? sol.map(function (x, i) {
          var mk = marks ? (marks[i] ? ' ok' : ' bad') : '';
          return '<li class="pz__row' + mk + '">' + lineHtml(x) + '<span class="pz__acts"><button type="button" data-up="' + i + '" aria-label="Move up"' + (i ? '' : ' disabled') + '>&#8593;</button><button type="button" data-dn="' + i + '" aria-label="Move down"' + (i < sol.length - 1 ? '' : ' disabled') + '>&#8595;</button><button type="button" data-rm="' + i + '" aria-label="Remove line">&#215;</button></span></li>';
        }).join('') : '<li class="note">Tap lines in the list above to build the function here.</li>') + '</ol></div></div>' +
        '<div class="btn-row"><button class="btn btn--primary btn--sm" id="pzCheck"' + (sol.length ? '' : ' disabled') + '>Check</button><button class="btn btn--sm" id="pzReset">Start again</button>' + (tries >= 2 ? '<button class="btn btn--sm btn--ghost" id="pzShow">Show a solution</button>' : '') + '</div><div class="out" id="pzOut" aria-live="polite"></div>';
      $all('[data-p]', box).forEach(function (b) { b.addEventListener('click', function () { sol.push(pool.splice(+b.getAttribute('data-p'), 1)[0]); draw(); }); });
      $all('[data-rm]', box).forEach(function (b) { b.addEventListener('click', function () { pool.push(sol.splice(+b.getAttribute('data-rm'), 1)[0]); draw(); }); });
      $all('[data-up]', box).forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-up'); var t = sol[i - 1]; sol[i - 1] = sol[i]; sol[i] = t; draw(); }); });
      $all('[data-dn]', box).forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-dn'); var t = sol[i + 1]; sol[i + 1] = sol[i]; sol[i] = t; draw(); }); });
      $('#pzCheck', box).addEventListener('click', check);
      $('#pzReset', box).addEventListener('click', function () { pool = shuffle(all.slice()); sol = []; draw(); });
      var sh = $('#pzShow', box); if (sh) sh.addEventListener('click', function () { sol = P.lines.map(function (l, i) { return all[i]; }); pool = all.filter(function (x) { return x.bad; }); draw(); $('#pzOut', box).innerHTML = 'Here is one correct order. Press Start again and rebuild it yourself to complete this step.'; });
    }
    function expectedAt(i) {
      var grp = (P.free || []).filter(function (g) { return i >= Math.min.apply(null, g) && i <= Math.max.apply(null, g); })[0];
      return grp ? grp.map(function (k) { return P.lines[k]; }) : [P.lines[i]];
    }
    function check() {
      tries++;
      var marks = sol.map(function (x, i) { return i < P.lines.length && !x.bad && expectedAt(i).indexOf(x.t) >= 0; });
      var right = marks.filter(Boolean).length, extra = sol.filter(function (x) { return x.bad; }).length;
      var ok = right === P.lines.length && sol.length === P.lines.length;
      if (ok && (P.free || []).length) { // a free run must still use each of its lines once
        ok = (P.free || []).every(function (g) { var got = g.map(function (k) { return sol[k].t; }).sort(), want = g.map(function (k) { return P.lines[k]; }).sort(); return got.join('\n') === want.join('\n'); });
      }
      draw(marks);
      var out = $('#pzOut', box);
      if (ok) { S.built[n + 'p'] = 1; save(); solved = true; refreshCycle(n); out.innerHTML = '<b>Correct.</b> Every line is in place. Build step: ' + (S.built[n + 'f'] ? 'complete.' : 'now finish the faded example below.'); var h = $('h3', box); if (h && !$('.okpill', h)) h.insertAdjacentHTML('beforeend', ' <span class="okpill">&#10003; solved</span>'); }
      else out.innerHTML = '<b>' + right + ' of ' + P.lines.length + ' lines are in the right place.</b> ' + (extra ? 'Your function uses a line that does not belong: ask what it would do wrong. ' : '') + (sol.length < P.lines.length ? 'Some lines are still missing. ' : '') + 'Lines marked red are out of place.';
    }
    draw();
  }

  // ---------------------------------------------------------------- faded example
  function renderFaded(n, box) {
    var F0 = PR[n].faded, parts = F0.code.split(/«([^»]*)»/), blanks = [], solved = !!S.built[n + 'f'], tries = 0;
    var html = '';
    parts.forEach(function (p, i) {
      if (i % 2 === 0) { html += esc(p); return; }
      var alts = p.split('¦'), k = blanks.length; blanks.push(alts);
      html += '<input class="fd__in" data-b="' + k + '" size="' + Math.max(4, alts[0].length + 1) + '" aria-label="Blank ' + (k + 1) + '" autocomplete="off" autocapitalize="off" spellcheck="false">';
    });
    box.innerHTML = '<h3>Faded example: ' + esc(F0.title) + (solved ? ' <span class="okpill">&#10003; solved</span>' : '') + '</h3><p class="note">' + F0.prompt + '</p><pre class="lc__code fd">' + html + '</pre>' +
      '<div class="btn-row"><button class="btn btn--primary btn--sm" id="fdCheck">Check</button><button class="btn btn--sm btn--ghost" id="fdShow" hidden>Show the answers</button></div><div class="out" id="fdOut" aria-live="polite"></div>';
    var ins = $all('.fd__in', box);
    function code(s) { return String(s).replace(/\s+/g, '').replace(/;$/, ''); }
    ins.forEach(function (inp) { inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#fdCheck', box).click(); }); inp.addEventListener('input', function () { inp.classList.remove('ok', 'bad'); }); });
    $('#fdCheck', box).addEventListener('click', function () {
      tries++;
      var right = 0;
      ins.forEach(function (inp) { var alts = blanks[+inp.getAttribute('data-b')], ok = alts.some(function (a) { return code(a) === code(inp.value); }); inp.classList.toggle('ok', ok); inp.classList.toggle('bad', !ok); if (ok) right++; });
      var out = $('#fdOut', box);
      if (right === ins.length) {
        if (!shown) { S.built[n + 'f'] = 1; save(); refreshCycle(n); var h = $('h3', box); if (h && !$('.okpill', h)) h.insertAdjacentHTML('beforeend', ' <span class="okpill">&#10003; solved</span>'); }
        out.innerHTML = shown ? 'All blanks match. You saw the answers first, so clear them and type them again later to complete this step.' : '<b>All ' + ins.length + ' blanks are right.</b> Build step: ' + (S.built[n + 'p'] ? 'complete. On to the ladder.' : 'now solve the Parsons problem above.');
      } else {
        out.innerHTML = '<b>' + right + ' of ' + ins.length + ' blanks are right.</b> Red ones need another look. Spacing does not matter.';
        if (tries >= 2) $('#fdShow', box).hidden = false;
      }
    });
    var shown = false;
    $('#fdShow', box).addEventListener('click', function () { shown = true; ins.forEach(function (inp) { inp.value = blanks[+inp.getAttribute('data-b')][0]; inp.classList.remove('bad'); }); $('#fdOut', box).textContent = 'These are the answers. Read why each one is needed, then come back later and fill the blanks yourself.'; });
  }

  // ---------------------------------------------------------------- review page
  var RV = null, rvTrack = 'all';
  function startReview(ids, title, mode) {
    ids = ids.filter(function (id) { return ITEMS[id]; });
    if (!ids.length) { toast('Nothing to review here right now'); return; }
    RV = { q: ids.slice(), i: 0, title: title, mode: mode, right: 0, wrong: 0, flipped: false, answered: false, seen: {} };
    if (location.hash === '#review') renderReview(); else location.hash = 'review';
  }
  function trackFilter() { return rvTrack === 'all' ? null : rvTrack; }
  function renderReview() {
    document.title = 'Review · Hurdle';
    if (RV && RV.i < RV.q.length) return renderReviewItem();
    if (RV) return renderReviewEnd();
    var t = trackFilter(), due = dueIds(t), fresh = newCardIds(t), freshAny = newCardIds(t, null, true);
    var ids = itemsOf(t), learning = ids.filter(function (id) { return S.srs[id] && S.srs[id].b >= 1 && S.srs[id].b < 3; }).length, longT = ids.filter(function (id) { return S.srs[id] && S.srs[id].b >= 3; }).length;
    var now = Date.now(), tom = ids.filter(function (id) { return S.srs[id] && S.srs[id].due > now && S.srs[id].due <= now + DAY; }).length, week = ids.filter(function (id) { return S.srs[id] && S.srs[id].due > now && S.srs[id].due <= now + 7 * DAY; }).length;
    var readQ = Object.keys(PR).filter(function (n) { return S.read[n] && (!t || t === 'dsa'); });
    var sections = []; cardsOf(t).forEach(function (c) { var k = c.track + '|' + c.section; if (sections.indexOf(k) < 0) sections.push(k); });
    var seg = [['all', 'Both tracks'], ['c', 'C programming'], ['dsa', 'DSA']].map(function (x) { return '<button data-tr="' + x[0] + '" aria-pressed="' + (rvTrack === x[0]) + '">' + x[1] + '</button>'; }).join('');
    var nNew = Math.min(10, fresh.length);
    var cl = calLine();
    view.innerHTML = '<div class="wrap"><div class="rv-wrap"><header class="page-head"><h1>Review</h1><div class="hook"><i></i><p>What will you have forgotten by next week, unless you recall it now?</p></div>' +
      '<p class="lead" style="margin-top:16px">Cards and questions come back just before you would forget them: after 1, 3, 7, 16 and 35 days. Items you miss come back the same day.</p></header>' +
      '<div class="filters"><div class="seg" role="group" aria-label="Track">' + seg + '</div></div>' +
      '<div class="rv-stats"><div><b>' + due.length + '</b><span>due now</span></div><div><b>' + fresh.length + '</b><span>new to learn</span></div><div><b>' + learning + '</b><span>learning</span></div><div><b>' + longT + '</b><span>long-term</span></div><div><b>' + tom + '</b><span>due tomorrow</span></div><div><b>' + week + '</b><span>due this week</span></div></div>' +
      '<div class="rv-actions">' +
      '<div class="card rv-act"><h3>Today\'s review</h3><p>' + (due.length || nNew ? plural(due.length, 'due item') + (nNew ? ' and ' + plural(nNew, 'new card') : '') + ', mixed across topics.' : 'Nothing is due. Read a chapter to unlock its cards, or come back tomorrow.') + '</p><button class="btn btn--primary" id="rvGo"' + (due.length || nNew ? '' : ' disabled') + '>Start the review</button></div>' +
      '<div class="card rv-act"><h3>Mixed recall</h3><p>' + (readQ.length ? '10 questions from ' + plural(readQ.length, 'chapter') + ' you have read, interleaved. Choosing the method is half the skill.' : 'Read a DSA chapter to unlock mixed questions.') + '</p><button class="btn" id="rvMix"' + (readQ.length ? '' : ' disabled') + '>Start mixed recall</button></div>' +
      '</div>' + (cl ? '<p class="note rv-cal"><b>Calibration.</b> ' + esc(cl) + '</p>' : '') +
      '<h2 class="rv-h">Cram one section</h2><p class="note">Useful the night before you need it, but spaced review keeps more for longer. Answers here only promote cards that are due.</p>' +
      '<div class="chips" role="group" aria-label="Sections">' + sections.map(function (k) {
        var x = k.split('|'), cs = cardsOf(x[0]).filter(function (c) { return c.section === x[1]; });
        return '<button class="chip" data-cram="' + esc(k) + '">' + (t ? '' : esc(TRACKS[x[0]].short) + ' · ') + esc(x[1]) + ' <span class="num">' + knownIn(cs) + '/' + cs.length + '</span></button>';
      }).join('') + '</div>' + (freshAny.length > fresh.length ? '<p class="note" style="margin-top:18px">' + plural(freshAny.length - fresh.length, 'card') + ' belong to chapters you have not read yet. Cram a section to see them early.</p>' : '') +
      '<div style="height:56px"></div></div></div>';
    $all('[data-tr]', view).forEach(function (b) { b.addEventListener('click', function () { rvTrack = b.getAttribute('data-tr'); renderReview(); }); });
    var go = $('#rvGo'); go.addEventListener('click', function () { startReview(interleave(due).concat(shuffle(fresh.slice()).slice(0, nNew)), "Today's review", 'spaced'); });
    var mx = $('#rvMix'); mx.addEventListener('click', function () {
      var pool = []; readQ.forEach(function (n) { PR[n].recall.forEach(function (q, i) { pool.push('q' + n + '.' + i); }); });
      pool.sort(function (a, b) { var x = S.srs[a] ? S.srs[a].b : -1, y = S.srs[b] ? S.srs[b].b : -1; return x - y || Math.random() - 0.5; });
      startReview(interleave(pool.slice(0, 10)), 'Mixed recall', 'mixed');
    });
    $all('[data-cram]', view).forEach(function (b) { b.addEventListener('click', function () { var x = b.getAttribute('data-cram').split('|'); startReview(shuffle(cardsOf(x[0]).filter(function (c) { return c.section === x[1]; }).map(function (c) { return c.id; })), x[1], 'cram'); }); });
  }
  function renderReviewItem() {
    var id = RV.q[RV.i], it = ITEMS[id], ch = it.ch != null && CH[it.ch] ? CH[it.ch] : null;
    var where = esc(TRACKS[it.track].short) + (ch ? ' · ' + esc(ch.title) : it.card ? ' · ' + esc(it.card.section) : '');
    var head = '<div class="rv-bar"><span><b>' + esc(RV.title) + '</b> · ' + (RV.i + 1) + ' of ' + RV.q.length + '</span><button class="btn btn--sm btn--ghost" id="rvStop">End session</button></div><div class="meter meter--yel"><i style="width:' + pct(RV.i, RV.q.length) + '%"></i></div>';
    var body;
    if (it.kind === 'card') {
      body = '<div class="flash" id="flash" tabindex="0" role="button" aria-label="Show the answer"><div class="sec">' + where + (S.srs[id] ? '' : ' · new') + '</div><div class="q">' + it.card.q + '</div>' +
        (RV.flipped ? '<div class="a">' + it.card.a + '</div>' : '<div class="small muted" style="margin-top:18px">Answer out loud or on paper first, then show it (Space).</div>') + '</div>' +
        '<div class="card-actions">' + (RV.flipped ? '<button class="btn" data-g="0">Missed it (1)</button><button class="btn" data-g="1">Got it, with effort (2)</button><button class="btn btn--primary" data-g="2">Knew it (3)</button>' : '<button class="btn btn--primary" id="flip">Show the answer</button>') + '</div>';
    } else {
      body = '<div class="rv-q"><div class="sec">' + where + '</div>' + qHtml(it.q, true, '') + '</div><div class="card-actions" id="rvNextBox" hidden><button class="btn btn--primary" id="rvNext">Next (Enter)</button></div>';
    }
    view.innerHTML = '<div class="wrap"><div class="rv-wrap rv-wrap--session">' + head + body + '<div style="height:56px"></div></div></div>';
    $('#rvStop').addEventListener('click', function () { RV.q = RV.q.slice(0, RV.i); renderReview(); });
    if (it.kind === 'card') {
      var f = $('#flash'); f.addEventListener('click', function () { if (!RV.flipped) { RV.flipped = true; renderReviewItem(); } });
      f.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !RV.flipped) { RV.flipped = true; renderReviewItem(); } });
      var fb = $('#flip'); if (fb) { fb.addEventListener('click', function () { RV.flipped = true; renderReviewItem(); }); fb.focus(); }
      $all('[data-g]', view).forEach(function (b) { b.addEventListener('click', function () { gradeItem(+b.getAttribute('data-g')); }); });
      var kb = $('[data-g="2"]'); if (kb) kb.focus();
    } else {
      wireQ($('.qz', view), it.q, function (ok, sure) {
        S.qa[id] = { ok: ok, sure: sure, t: Date.now() }; save();
        RV.pendingGrade = ok ? (sure === 1 ? 2 : 1) : 0;
        $('#rvNextBox').hidden = false; $('#rvNext').focus();
        $('#rvNext').addEventListener('click', function () { gradeItem(RV.pendingGrade); });
      });
    }
  }
  function gradeItem(g) {
    var id = RV.q[RV.i];
    if (RV.mode !== 'cram' || !S.srs[id] || S.srs[id].due <= Date.now() || g === 0) srsGrade(id, g);
    if (g === 0) { RV.wrong++; if (!RV.seen[id]) RV.q.push(id); } else if (!RV.seen[id]) RV.right++;
    RV.seen[id] = 1; RV.i++; RV.flipped = false;
    renderReview();
  }
  function renderReviewEnd() {
    var n = Object.keys(RV.seen).length, cl = calLine();
    var t = trackFilter(), due = dueIds(t).length;
    view.innerHTML = '<div class="wrap"><div class="rv-wrap"><header class="page-head"><h1>Session done</h1><div class="hook"><i></i><p>What did that session tell you about what you know?</p></div></header>' +
      '<div class="rv-stats"><div><b>' + n + '</b><span>items</span></div><div><b>' + RV.right + '</b><span>right first time</span></div><div><b>' + RV.wrong + '</b><span>missed, then repeated</span></div><div><b>' + due + '</b><span>still due</span></div></div>' +
      '<p>' + (RV.wrong ? 'Missed items were shown again at the end and come back later today, then on a growing schedule. ' : 'Clean run. ') + 'Each item you got right now waits longer before it returns.</p>' +
      (cl ? '<p class="note rv-cal"><b>Calibration.</b> ' + esc(cl) + '</p>' : '') +
      '<div class="btn-row"><button class="btn btn--primary" id="rvBack">Back to review</button><a class="btn" href="#dsa">Your learning path</a></div></div></div>';
    $('#rvBack').addEventListener('click', function () { RV = null; renderReview(); });
  }
  document.addEventListener('keydown', function (e) {
    if ((location.hash || '') !== '#review' || !RV || RV.i >= RV.q.length || e.target.closest('textarea, input, select, .CodeMirror')) return;
    var it = ITEMS[RV.q[RV.i]];
    if (it.kind === 'card') {
      if ((e.key === ' ' || e.key === 'Enter') && !RV.flipped) { e.preventDefault(); RV.flipped = true; renderReviewItem(); }
      else if (RV.flipped && (e.key === '1' || e.key === '2' || e.key === '3')) { e.preventDefault(); gradeItem(+e.key - 1); }
    }
  });

  // ---------------------------------------------------------------- playground
  var PG_DEFAULT = '#include <stdio.h>\n\nint main(void) {\n    int n;\n    printf("Enter a number: ");\n    if (scanf("%d", &n) != 1) {\n        printf("Invalid number\\n");\n        return 0;\n    }\n    for (int i = 1; i <= n; i++) {\n        printf("%d squared is %d\\n", i, i * i);\n    }\n    return 0;\n}\n';
  function renderPlayground() {
    document.title = 'Playground · Hurdle';
    view.innerHTML = '<div class="wrap wrap--ws"><div class="ws"><header class="ws-head"><h1>Playground</h1><div class="hook"><i></i><p>What does this code actually do when it runs?</p></div></header>' +
      '<div class="pg" id="pgSplit"><div class="ed-card"><div class="toolbar"><span class="file">main.c</span><button class="btn btn--sm btn--ghost" id="pgReset">New program</button><button class="btn btn--sm btn--primary" id="pgRun" title="Run (Ctrl+Enter)">Run</button></div><div id="pgHost" class="ed-host"></div></div>' +
      gutter('pgGutV', 'x', 'Resize the editor and the input and output panes') +
      '<div class="pg__side" id="pgSide"><div class="console"><div class="tabs"><button aria-selected="true">Input</button></div><div class="tabpane tabpane--in"><textarea class="stdin" id="pgIn" spellcheck="false" aria-label="Program input">5\n</textarea><p class="small muted">Write any C program and run it with the same checks as the judge: NULL pointers, array bounds, uninitialised values, use after free, double free and leaks.</p></div></div>' +
      gutter('pgGutH', 'y', 'Resize the input and output panes') +
      '<div class="console console--out"><div class="tabs"><button aria-selected="true">Output</button></div><div class="tabpane" id="pgOut"><div class="empty">Press Run, or Ctrl + Enter.</div></div></div></div></div></div></div>';
    var cm = makeEditor($('#pgHost'), S.playground || PG_DEFAULT, { 'Ctrl-Enter': function () { go(); }, 'Cmd-Enter': function () { go(); } });
    cm.on('change', function () { S.playground = cm.getValue(); save(); clearErr(cm); });
    splitter($('#pgGutV'), { axis: 'x', host: $('#pgSplit'), ref: $('#pgSplit'), key: 'pw', prop: '--lw', def: 62, min: 34, max: 78, onChange: function () { cm.refresh(); } });
    splitter($('#pgGutH'), { axis: 'y', host: $('#pgSide'), ref: $('#pgSide'), key: 'pi', prop: '--ch', def: 34, min: 14, max: 80, fromTop: true });
    var running = false;
    function go() { if (running) return; running = true; clearErr(cm); $('#pgOut').innerHTML = '<div class="verdict v-RUN"><span class="spinner"></span> Running…</div>'; runCode(cm.getValue(), $('#pgIn').value, function (r) { running = false; showRun($('#pgOut'), r, cm); }); }
    $('#pgRun').addEventListener('click', go);
    $('#pgReset').addEventListener('click', function () { cm.setValue(PG_DEFAULT); });
  }

  route();
  getWorker();
})();
