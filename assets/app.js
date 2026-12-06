/* Hurdle app: two tracks (C programming, data structures and algorithms), each with chapters, judged
   problems, flashcards and timed sets. Code runs in a web worker (worker.js + cinterp.js). Progress lives
   in this browser's localStorage only. */
(function () {
  'use strict';
  var D = window.HURDLE_DATA;
  var TRACKS = D.tracks, PROBLEMS = D.problems, CHAPTERS = D.chapters, CARDS = D.cards, SETS = D.sets;
  var BY_ID = {}, CH = {}, CARD_BY_ID = {}, SET_BY_ID = {};
  PROBLEMS.forEach(function (p) { BY_ID[p.id] = p; });
  CHAPTERS.forEach(function (c) { CH[c.num] = c; });
  CARDS.forEach(function (c) { CARD_BY_ID[c.id] = c; });
  SETS.forEach(function (s) { SET_BY_ID[s.id] = s; });
  var TRACK_IDS = ['c', 'dsa'];
  var VERDICT_NAME = { AC: 'Accepted', WA: 'Wrong answer', RE: 'Runtime error', TLE: 'Time limit exceeded', CE: 'Compilation error', LEAK: 'Memory leak' };

  // ---------------------------------------------------------------- storage (this browser only)
  var KEY = 'hurdle.v1';
  var S = { solved: {}, tried: {}, best: {}, drafts: {}, last: null, known: {}, playground: null, read: {}, lastCh: null, starred: {}, highlights: {}, set: null, setBest: {}, cardsV: 0 };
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
  var ARROW = '<svg class="arr" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SEARCH_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function probsOf(track) { return PROBLEMS.filter(function (p) { return !track || p.track === track; }); }
  function chaptersOf(track) { var t = TRACKS[track]; return [].concat.apply([], t.parts.map(function (pt) { return pt[1]; })).map(function (n) { return CH[n]; }).filter(Boolean); }
  function cardsOf(track) { return CARDS.filter(function (c) { return !track || c.track === track; }); }
  function partOf(num) { var t = TRACKS[CH[num].track]; for (var i = 0; i < t.parts.length; i++) if (t.parts[i][1].indexOf(num) >= 0) return { name: t.parts[i][0], i: i }; return { name: '', i: 0 }; }
  function solvedIn(list) { return list.filter(function (p) { return S.solved[p.id]; }).length; }
  function knownIn(list) { return list.filter(function (c) { return S.known[c.id]; }).length; }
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
    if (h === 'exam') h = 'sets';
    if (h === 'learn') h = S.lastCh != null && CH[S.lastCh] ? CH[S.lastCh].track : 'c';
    if (h === 'c' || h === 'dsa') { setNav(h); return renderTrack(h); }
    if (/^learn-\d+$/.test(h) && CH[+h.split('-')[1]]) { var n = +h.split('-')[1]; setNav(CH[n].track); return renderLearn(n); }
    if (h === 'problems') { setNav('problems'); return renderProblems(); }
    if (h.indexOf('p-') === 0 && idFromHash(h)) { setNav('problems'); return renderProblem(idFromHash(h)); }
    if (h === 'sets') { setNav('sets'); return renderSets(); }
    if (h === 'cards') { setNav('cards'); return renderCards(); }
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
    if (last || lastCh || setActive()) {
      cont = '<section class="section"><div class="wrap"><h2>Pick up where you stopped</h2><div class="hook"><i></i><p>What were you in the middle of?</p></div><div class="cont">' +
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
      '<div class="stat"><b>' + cs.length + '</b><span>flashcards, ' + knownIn(cs) + ' known</span></div></div>' +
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
      '<div class="card stat"><b>' + knownIn(cs) + '/' + cs.length + '</b><span>flashcards known</span></div></div></div></div></section>' +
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
      '<div class="btn-row" style="margin-top:20px"><a class="btn" href="#cards" id="trackCards">Review ' + cs.length + ' flashcards</a></div></div></section>' +
      '<section class="section"><div class="wrap">' + hl + '</div></section>';
    $all('[data-topic]', view).forEach(function (a) { a.addEventListener('click', function () { var x = a.getAttribute('data-topic').split('|'); F.track = x[0]; F.cat = x[1]; F.level = 'All'; F.status = 'any'; F.q = ''; }); });
    $('#trackCards').addEventListener('click', function () { cardState.track = t; cardState.section = 'All'; cardState.order = null; });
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
    var practice = inf.problems.length ? '<div class="card practice-box"><h3>Practise this chapter</h3><ul>' + inf.problems.map(function (p) { return '<li>' + statusDot(p.id) + '<a class="link" href="#' + hashOf(p.id) + '">' + esc(p.title) + '</a> ' + levelTag(p.difficulty) + '</li>'; }).join('') + '</ul></div>' : '';
    var cardSec = null; Object.keys(T.cardChapters).forEach(function (s) { if (T.cardChapters[s] === num) cardSec = s; });
    var quiz = cardSec ? '<p style="margin:0">Test your memory: <a class="link" href="#cards" id="quizLink">flashcards on ' + esc(cardSec.toLowerCase()) + '</a>.</p>' : '';
    var navs = '<div class="navcards">' + (prev ? '<a class="card" href="#learn-' + prev.num + '"><small>&larr; Previous</small><b>' + esc(prev.title) + '</b></a>' : '<span></span>') +
      (next ? '<a class="card next" href="#learn-' + next.num + '"><small>Next &rarr;</small><b>' + esc(next.title) + '</b></a>' : '<a class="card next" href="#problems" id="toProbs"><small>Next &rarr;</small><b>Solve the ' + esc(T.short) + ' problems</b></a>') + '</div>';
    view.innerHTML = '<div class="wrap"><div class="learn">' + sideHtml(t, num) +
      '<article class="chapter"><div class="rprog" aria-hidden="true"><i id="rbar"></i></div>' +
      '<header class="chead"><p class="eyebrow">' + esc(T.short) + ' · chapter ' + chLabel(ch) + ' of ' + chs.length + '</p><h1>' + esc(ch.lead) + '</h1>' +
      '<div class="hook"><i></i><p>' + esc(ch.hook) + '</p></div>' +
      '<div class="cmeta">' + meta + '<button class="btn btn--sm' + (S.read[num] ? ' done' : '') + '" id="readBtn">' + (S.read[num] ? '&#10003; Read' : 'Mark as read') + '</button></div></header>' +
      '<details class="mob-toc"><summary>On this page</summary><nav class="otp" id="otp2"></nav></details>' +
      '<div class="doc">' + ch.html + '</div>' +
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
      spyEnd.observe($('#cfoot'));
    }
    $('#readBtn').addEventListener('click', function () { setRead(num, !S.read[num]); });
    var ql = $('#quizLink'); if (ql) ql.addEventListener('click', function () { cardState.track = t; cardState.section = cardSec; cardState.order = null; });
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
    paintHighlights(num);
    updateReadBar();
    findInChapter();
    if (pendingHl) { var pm = $('mark.hl-user[data-hl="' + pendingHl + '"]'); pendingHl = null; if (pm) { pm.scrollIntoView({ block: 'center' }); pm.classList.add('flash'); setTimeout(function () { pm.classList.remove('flash'); }, 1600); } }
    function setRead(n, v) {
      if (v) S.read[n] = 1; else delete S.read[n];
      save();
      var b = $('#readBtn'); if (b) { b.classList.toggle('done', !!v); b.innerHTML = v ? '&#10003; Read' : 'Mark as read'; }
      var g = $('#lgroups'); if (g) g.innerHTML = groupsHtml(t, n);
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
      return '<tr><td class="stc">' + starBtn(p.id) + statusDot(p.id) + '</td><td><a class="t" href="#' + hashOf(p.id) + '">' + esc(p.title) + '</a>' + best + '<div class="id">' + esc(p.id) + '</div></td><td><span class="tag">' + esc(p.category) + '</span>' + (F.track === 'all' ? ' <span class="tag" style="background:#fff">' + esc(TRACKS[p.track].short) + '</span>' : '') + '</td><td><span class="lvl lvl--' + p.difficulty + '">' + p.difficulty + '</span></td><td class="r">' + p.minutes + ' min</td><td class="r c-tests">' + p.tests.length + ' tests</td></tr>';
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
    view.innerHTML = '<div class="wrap">' + banner + '<nav class="crumbs" aria-label="Breadcrumb"><a href="#' + p.track + '">' + esc(T.name) + '</a><span aria-hidden="true">/</span><a href="#problems" id="crumbCat">' + esc(p.category) + '</a><span aria-hidden="true">/</span><span>' + esc(p.title) + '</span></nav>' +
      '<div class="split"><section class="statement" aria-label="Problem statement">' +
      '<div class="file">' + esc(p.id) + '.c</div><div class="ptitle"><h1>' + esc(p.title) + '</h1>' + starBtn(p.id) + '</div>' +
      '<div class="pmeta">' + levelTag(p.difficulty) + '<span class="tag">' + esc(p.category) + '</span><span class="tag">' + p.minutes + ' min target</span><span class="tag">' + plural(p.tests.length, 'test') + '</span>' + (p.kind === 'function' ? '<span class="tag">write a function</span>' : '<span class="tag">whole program</span>') + (p.leakCheck ? '<span class="tag">leak check</span>' : '') + '</div>' +
      p.statement +
      (p.restrictions.length ? '<h3>Restrictions</h3><ul class="restrict">' + p.restrictions.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') +
      '<h3>Input</h3><p>' + p.input + '</p><h3>Output</h3><p>' + p.output + '</p>' +
      '<h3>Examples</h3>' + sampleHtml +
      '<h3>Hints</h3>' + hints +
      '<details class="hint"><summary>Model solution (open after a real attempt)</summary><p class="small muted">Read it, close it, then write it again from memory.</p><pre class="box" id="solPre"></pre></details>' +
      (refs ? '<h3>Theory</h3><p class="ref">' + refs + '</p>' : '') +
      '</section><section class="ide" aria-label="Editor"><div class="ed-card"><div class="toolbar"><span class="file">' + esc(p.id) + '.c</span><button class="btn btn--sm btn--ghost" id="resetBtn">Reset</button><button class="btn btn--sm" id="runBtn" title="Run with the input box (Ctrl+Enter)">Run</button><button class="btn btn--sm btn--primary" id="submitBtn" title="Judge on every test (Ctrl+Shift+Enter)">Submit</button></div><div id="edHost"></div></div>' +
      '<div class="console"><div class="tabs" role="tablist"><button role="tab" data-t="input" aria-selected="true">Input</button><button role="tab" data-t="output" aria-selected="false">Output</button><button role="tab" data-t="verdict" aria-selected="false">Verdict</button></div>' +
      '<div class="tabpane" id="pane-input"><textarea class="stdin" id="stdin" spellcheck="false" aria-label="Program input"></textarea><div class="small muted" style="margin-top:8px"><kbd>Ctrl</kbd> + <kbd>Enter</kbd> runs with this input. <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd> submits. Leave it empty to send end of input straight away.</div></div>' +
      '<div class="tabpane" id="pane-output" hidden><div class="empty">Run your code to see its output here.</div></div>' +
      '<div class="tabpane" id="pane-verdict" hidden><div class="empty">Submit to judge your code on all ' + p.tests.length + ' tests.</div></div></div></section></div></div>';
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

  // ---------------------------------------------------------------- flashcards
  var cardState = { order: null, pos: 0, flipped: false, section: 'All', track: 'all' };
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function renderCards() {
    document.title = 'Flashcards · Hurdle';
    var trackCards = cardsOf(cardState.track === 'all' ? null : cardState.track);
    var sections = ['All'];
    trackCards.forEach(function (c) { if (sections.indexOf(c.section) < 0) sections.push(c.section); });
    if (sections.indexOf(cardState.section) < 0) cardState.section = 'All';
    var pool = trackCards.filter(function (c) { return (cardState.section === 'All' || c.section === cardState.section) && !S.known[c.id]; }).map(function (c) { return c.id; });
    if (!cardState.order || cardState.order.some(function (i) { return pool.indexOf(i) < 0; }) || cardState.order.length !== pool.length) { cardState.order = shuffle(pool.slice()); cardState.pos = 0; cardState.flipped = false; }
    var seg = [['all', 'Both tracks'], ['c', 'C programming'], ['dsa', 'DSA']].map(function (x) { return '<button data-tr="' + x[0] + '" aria-pressed="' + (cardState.track === x[0]) + '">' + x[1] + '</button>'; }).join('');
    var chips = sections.map(function (s) { var n = trackCards.filter(function (c) { return (s === 'All' || c.section === s) && !S.known[c.id]; }).length; return '<button class="chip" data-s="' + esc(s) + '" aria-pressed="' + (s === cardState.section) + '">' + (s === 'All' ? 'All sections' : esc(s)) + ' <span class="num">' + n + '</span></button>'; }).join('');
    var body;
    if (!cardState.order.length) body = '<div class="flash" style="cursor:default"><div class="q">You know every card in this set.</div></div><div class="card-actions"><button class="btn" id="resetCards">Start this set again</button></div>';
    else {
      var c = CARD_BY_ID[cardState.order[cardState.pos % cardState.order.length]];
      body = '<div class="flash" id="flash" tabindex="0" role="button" aria-label="Show the answer"><div class="sec">' + esc(TRACKS[c.track].short) + ' · ' + esc(c.section) + ' · ' + cardState.order.length + ' left</div><div class="q">' + c.q + '</div>' + (cardState.flipped ? '<div class="a">' + c.a + '</div>' : '<div class="small muted" style="margin-top:18px">Say the answer out loud, then show it (Space).</div>') + '</div>' +
        '<div class="card-actions">' + (cardState.flipped ? '<button class="btn" id="again">Show it again later (A)</button><button class="btn btn--primary" id="knew">I knew it (K)</button>' : '<button class="btn btn--primary" id="flip">Show the answer</button>') + '</div>';
    }
    var tc = cardsOf(cardState.track === 'all' ? null : cardState.track);
    view.innerHTML = '<div class="wrap"><div class="flash-wrap"><header class="page-head"><h1>Flashcards</h1><div class="hook"><i></i><p>Can you answer before you turn the card?</p></div>' +
      '<p class="lead" style="margin-top:16px">' + knownIn(tc) + ' of ' + tc.length + ' known. Cards you know drop out; the rest come back.</p></header>' +
      '<div class="filters"><div class="seg" role="group" aria-label="Track">' + seg + '</div><div class="chips" role="group" aria-label="Section">' + chips + '</div></div>' + body + '<div style="height:56px"></div></div></div>';
    $all('[data-tr]', view).forEach(function (b) { b.addEventListener('click', function () { cardState.track = b.getAttribute('data-tr'); cardState.section = 'All'; cardState.order = null; renderCards(); }); });
    $all('[data-s]', view).forEach(function (b) { b.addEventListener('click', function () { cardState.section = b.getAttribute('data-s'); cardState.order = null; renderCards(); }); });
    function flip() { cardState.flipped = true; renderCards(); var k = $('#knew'); if (k) k.focus(); }
    function answer(knew) { var i = cardState.pos % cardState.order.length; if (knew) { S.known[cardState.order[i]] = 1; save(); cardState.order.splice(i, 1); } else { cardState.pos++; } cardState.flipped = false; renderCards(); var f = $('#flip'); if (f) f.focus(); }
    var f = $('#flash'); if (f) { f.addEventListener('click', function () { if (!cardState.flipped) flip(); }); f.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !cardState.flipped) flip(); }); }
    var fb = $('#flip'); if (fb) fb.addEventListener('click', flip);
    var kb = $('#knew'); if (kb) kb.addEventListener('click', function () { answer(true); });
    var ab = $('#again'); if (ab) ab.addEventListener('click', function () { answer(false); });
    var rc = $('#resetCards'); if (rc) rc.addEventListener('click', function () { trackCards.forEach(function (c) { if (cardState.section === 'All' || c.section === cardState.section) delete S.known[c.id]; }); save(); cardState.order = null; renderCards(); });
  }
  document.addEventListener('keydown', function (e) {
    if ((location.hash || '') !== '#cards' || e.target.closest('textarea, input, select, .CodeMirror')) return;
    if (e.key === ' ' && !cardState.flipped) { e.preventDefault(); var fb = $('#flip'); if (fb) fb.click(); }
    else if ((e.key === 'k' || e.key === 'K') && cardState.flipped) { var kb = $('#knew'); if (kb) kb.click(); }
    else if ((e.key === 'a' || e.key === 'A') && cardState.flipped) { var ab = $('#again'); if (ab) ab.click(); }
  });

  // ---------------------------------------------------------------- playground
  var PG_DEFAULT = '#include <stdio.h>\n\nint main(void) {\n    int n;\n    printf("Enter a number: ");\n    if (scanf("%d", &n) != 1) {\n        printf("Invalid number\\n");\n        return 0;\n    }\n    for (int i = 1; i <= n; i++) {\n        printf("%d squared is %d\\n", i, i * i);\n    }\n    return 0;\n}\n';
  function renderPlayground() {
    document.title = 'Playground · Hurdle';
    view.innerHTML = '<div class="wrap"><header class="page-head"><h1>Playground</h1><div class="hook"><i></i><p>What does this code actually do when it runs?</p></div><p class="lead" style="margin-top:16px">Write any C program and run it with the same checks as the judge: NULL pointers, array bounds, uninitialised values, use after free, double free and leaks.</p></header>' +
      '<div class="pg"><div class="ed-card"><div class="toolbar"><span class="file">main.c</span><button class="btn btn--sm btn--ghost" id="pgReset">New program</button><button class="btn btn--sm btn--primary" id="pgRun">Run</button></div><div id="pgHost"></div></div>' +
      '<div style="display:flex;flex-direction:column;gap:14px;min-width:0"><div class="console"><div class="tabs"><button aria-selected="true">Input</button></div><div class="tabpane"><textarea class="stdin" id="pgIn" spellcheck="false" aria-label="Program input">5\n</textarea></div></div><div class="console"><div class="tabs"><button aria-selected="true">Output</button></div><div class="tabpane" id="pgOut"><div class="empty">Press Run, or Ctrl + Enter.</div></div></div></div></div></div>';
    var cm = makeEditor($('#pgHost'), S.playground || PG_DEFAULT, { 'Ctrl-Enter': function () { go(); }, 'Cmd-Enter': function () { go(); } });
    cm.on('change', function () { S.playground = cm.getValue(); save(); clearErr(cm); });
    var running = false;
    function go() { if (running) return; running = true; clearErr(cm); $('#pgOut').innerHTML = '<div class="verdict v-RUN"><span class="spinner"></span> Running…</div>'; runCode(cm.getValue(), $('#pgIn').value, function (r) { running = false; showRun($('#pgOut'), r, cm); }); }
    $('#pgRun').addEventListener('click', go);
    $('#pgReset').addEventListener('click', function () { cm.setValue(PG_DEFAULT); });
  }

  route();
  getWorker();
})();
