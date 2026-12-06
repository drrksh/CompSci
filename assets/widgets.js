/* Interactive diagrams for the DSA chapters: tree builder, graph stepper, sort stepper, heap and hash table.
   mount() wires every widget present in the page and returns a cleanup function. */
window.HurdleWidgets = {
  mount: function () {
    const cleanups = [];
    const RO = cb => { const o = new ResizeObserver(cb); cleanups.push(() => o.disconnect()); return o; };

    const $ = id => document.getElementById(id);
    const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const svgText = (x, y, t, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.a || 'middle'}" dominant-baseline="central" font-size="${o.s || 14}" fill="${o.f || 'var(--ink)'}" font-family="Manrope,Arial,sans-serif" font-weight="${o.b ? 600 : 400}">${esc(t)}</text>`;

    /* ---------- growth rows ---------- */
    if ($('gn')) {
    const growth = [
      ['O(1)', n => 1], ['O(log n)', n => Math.log2(n)], ['O(n)', n => n], ['O(n log n)', n => n * Math.log2(n)],
      ['O(n²)', n => n * n], ['O(n³)', n => n ** 3], ['O(2ⁿ)', n => 2 ** n]
    ];
    function fmtT(ops) {
      const s = ops / 1e9;
      if (!isFinite(s) || s > 3.15e16) return 'longer than the universe';
      if (s < 1e-6) return 'under a microsecond';
      if (s < 1e-3) return (s * 1e6).toFixed(0) + ' µs';
      if (s < 1) return (s * 1e3).toFixed(0) + ' ms';
      if (s < 120) return s.toFixed(1) + ' s';
      if (s < 7200) return (s / 60).toFixed(0) + ' min';
      if (s < 172800) return (s / 3600).toFixed(0) + ' h';
      if (s < 3.15e7 * 2) return (s / 86400).toFixed(0) + ' days';
      return (s / 3.15e7).toExponential(1) + ' years';
    }
    function drawGrowth() {
      const n = +$('gn').value, max = Math.log10(1e18);
      $('growRows').innerHTML = growth.map(([lab, f]) => {
        const v = f(n), lg = Math.max(0, Math.log10(Math.max(v, 1)));
        const w = Math.min(100, Math.max(2, lg / max * 100));
        const shown = !isFinite(v) || v > 1e18 ? '> 10¹⁸' : v < 1e6 ? Math.round(v).toLocaleString() : v.toExponential(1).replace('e+', '×10^');
        return `<div style="display:grid;grid-template-columns:6.5em minmax(0,1fr) 8.5em;gap:10px;align-items:center;margin:6px 0;font-size:14.5px">
          <span class="mono">${lab}</span>
          <span style="background:var(--rule);border-radius:6px;height:16px;position:relative;overflow:hidden"><i style="position:absolute;inset:0 auto 0 0;width:${w}%;background:${w >= 100 ? 'var(--red)' : 'var(--navy)'};border-radius:6px"></i></span>
          <span style="text-align:right;white-space:nowrap" title="${esc(shown)} operations">${esc(fmtT(v))}</span></div>`;
      }).join('') + '<p class="note" style="margin-top:8px">Bar length is the number of operations on a log scale (up to 10¹⁸). Red: off the scale.</p>';
    }
    $('gn').addEventListener('change', drawGrowth); drawGrowth();

    }
    /* ---------- tree: BST / AVL ---------- */
    if ($('tSvg')) {
    let root = null, tlog = [];
    const ht = t => t ? t.h : -1;
    const upd = t => { t.h = 1 + Math.max(ht(t.l), ht(t.r)); };
    function rotR(t) { const n = t.l; t.l = n.r; n.r = t; upd(t); upd(n); tlog.push('rotate right at ' + t.k); return n; }
    function rotL(t) { const n = t.r; t.r = n.l; n.l = t; upd(t); upd(n); tlog.push('rotate left at ' + t.k); return n; }
    function rebal(t) {
      upd(t);
      if (!$('tAvl').checked) return t;
      const b = ht(t.l) - ht(t.r);
      if (b > 1) { if (ht(t.l.l) < ht(t.l.r)) t.l = rotL(t.l); t = rotR(t); }
      else if (b < -1) { if (ht(t.r.r) < ht(t.r.l)) t.r = rotR(t.r); t = rotL(t); }
      return t;
    }
    function tIns(t, k) {
      if (!t) return { k, l: null, r: null, h: 0 };
      if (k < t.k) t.l = tIns(t.l, k); else if (k > t.k) t.r = tIns(t.r, k); else { tlog.push(k + ' is already in the tree'); return t; }
      return rebal(t);
    }
    function tDel(t, k) {
      if (!t) { tlog.push(k + ' not found'); return null; }
      if (k < t.k) t.l = tDel(t.l, k);
      else if (k > t.k) t.r = tDel(t.r, k);
      else if (!t.l || !t.r) return t.l || t.r;
      else { let s = t.r; while (s.l) s = s.l; tlog.push('replace ' + t.k + ' with successor ' + s.k); t.k = s.k; t.r = tDel(t.r, s.k); }
      return rebal(t);
    }
    const trav = {
      pre: t => t ? [t.k, ...trav.pre(t.l), ...trav.pre(t.r)] : [],
      in: t => t ? [...trav.in(t.l), t.k, ...trav.in(t.r)] : [],
      post: t => t ? [...trav.post(t.l), ...trav.post(t.r), t.k] : [],
      lvl: t => { const q = t ? [t] : [], o = []; while (q.length) { const x = q.shift(); o.push(x.k); if (x.l) q.push(x.l); if (x.r) q.push(x.r); } return o; }
    };
    const tSvg = $('tSvg');
    function drawTree() {
      const W = tSvg.clientWidth, H = tSvg.clientHeight;
      if (!root) { tSvg.innerHTML = svgText(W / 2, H / 2, 'Empty tree. Insert a key.', { f: 'var(--muted)' }); $('tOut').innerHTML = ''; return; }
      const pos = []; let i = 0;
      (function walk(t, d) { if (!t) return; walk(t.l, d + 1); pos.push({ t, i: i++, d }); walk(t.r, d + 1); })(root, 0);
      const n = pos.length, hgt = root.h, gap = Math.min(70, (H - 50) / Math.max(1, hgt));
      const P = new Map(pos.map(p => [p.t, { x: (p.i + 0.5) * W / n, y: 26 + p.d * gap }]));
      const r = Math.max(10, Math.min(17, W / n / 2.4));
      let e = '', c = '';
      for (const p of pos) {
        const a = P.get(p.t);
        for (const ch of [p.t.l, p.t.r]) if (ch) { const b = P.get(ch); e += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--muted)" stroke-width="2"/>`; }
        const bf = ht(p.t.l) - ht(p.t.r), bad = Math.abs(bf) > 1;
        c += `<circle cx="${a.x}" cy="${a.y}" r="${r}" fill="${bad ? '#FCE4E6' : 'var(--yel)'}" stroke="${bad ? 'var(--red)' : 'var(--navy)'}" stroke-width="2.5"/>` + svgText(a.x, a.y, p.t.k, { s: r > 13 ? 13 : 11, b: 1, f: '#0A0D2E' });
        if (n <= 20 && W > 420) c += svgText(a.x + r + 3, a.y - r + 2, (bf > 0 ? '+' : '') + bf, { a: 'start', s: 11, f: bad ? 'var(--red)' : 'var(--muted)' });
      }
      tSvg.innerHTML = e + c;
      $('tOut').innerHTML = `<b>n</b> ${n} · <b>height</b> ${hgt} (best possible ${Math.floor(Math.log2(n))}) · small numbers are balance factors (left height − right height)<br>
       <b>Pre-order</b> ${trav.pre(root).join(' ')}<br><b>In-order</b> ${trav.in(root).join(' ')}<br><b>Post-order</b> ${trav.post(root).join(' ')}<br><b>Level-order</b> ${trav.lvl(root).join(' ')}` +
       (tlog.length ? `<br><b>Last operation</b> ${esc(tlog.join('; '))}` : '');
    }
    const tDo = f => { tlog = []; f(); drawTree(); };
    $('tIns').addEventListener('click', () => tDo(() => { const k = parseInt($('tk').value, 10); if (!isNaN(k)) root = tIns(root, k); }));
    $('tDel').addEventListener('click', () => tDo(() => { const k = parseInt($('tk').value, 10); if (!isNaN(k)) root = tDel(root, k); }));
    $('tRand').addEventListener('click', () => tDo(() => { for (let j = 0; j < 5; j++) root = tIns(root, 1 + Math.floor(Math.random() * 99)); }));
    $('tSorted').addEventListener('click', () => tDo(() => { root = null; for (let j = 1; j <= 7; j++) root = tIns(root, j); }));
    $('tClr').addEventListener('click', () => tDo(() => { root = null; }));
    $('tAvl').addEventListener('change', () => tDo(() => { const ks = trav.lvl(root); root = null; for (const k of ks) root = tIns(root, k); tlog = ['rebuilt from level-order ' + ($('tAvl').checked ? 'with' : 'without') + ' AVL']; }));
    $('tk').addEventListener('keydown', ev => { if (ev.key === 'Enter') $('tIns').click(); });
    for (const k of [50, 30, 70, 20, 40, 60, 80, 35]) root = tIns(root, k);
    const roT = RO(drawTree); roT.observe(tSvg);

    }
    /* ---------- graph ---------- */
    if ($('gSvg')) {
    const GV = [[.08, .5], [.3, .14], [.55, .3], [.52, .78], [.28, .86], [.8, .14], [.88, .7]];
    const GE = [[0,1,2],[0,3,9],[0,4,4],[1,2,3],[1,4,5],[2,3,2],[2,5,6],[3,4,6],[3,6,3],[5,6,1],[3,5,5]];
    const NV = GV.length, adj = Array.from({ length: NV }, () => Array(NV).fill(0));
    for (const [a, b, w] of GE) adj[a][b] = adj[b][a] = w;
    let gSteps = [], gi = 0;
    function buildG() {
      const alg = $('gAlg').value, S = [];
      const snap = (o) => S.push(Object.assign({ vis: [], tree: [], cur: -1, cand: [] }, o));
      if (alg === 'bfs') {
        const vis = Array(NV).fill(false), pred = Array(NV).fill(-1), q = [0], order = []; vis[0] = true;
        snap({ vis: [0], text: 'Start: mark 0 visited and enqueue it. Queue: [0]' });
        while (q.length) {
          const v = q.shift(); order.push(v); const add = [];
          for (let w = 0; w < NV; w++) if (adj[v][w] && !vis[w]) { vis[w] = true; pred[w] = v; q.push(w); add.push(w); }
          snap({ vis: vis.map((x, i) => x ? i : -1).filter(x => x >= 0), cur: v, tree: pred.map((p, i) => [p, i]).filter(x => x[0] >= 0),
            text: `Dequeue ${v}. ${add.length ? 'Enqueue ' + add.join(', ') : 'No new neighbours'}. Queue: [${q.join(', ')}]. Order so far: ${order.join(' ')}` });
        }
        S[S.length - 1].text += '. BFS tree edges give the fewest-edge path to every vertex.';
      } else if (alg === 'dfs') {
        const vis = Array(NV).fill(false), tree = [], order = [];
        (function d(v, from, path) {
          vis[v] = true; order.push(v); if (from >= 0) tree.push([from, v]);
          snap({ vis: order.slice(), cur: v, tree: tree.slice(), text: `Visit ${v}${from >= 0 ? ' from ' + from : ''}. Recursion stack: ${path.concat(v).join(' → ')}. Order: ${order.join(' ')}` });
          for (let w = 0; w < NV; w++) if (adj[v][w] && !vis[w]) d(w, v, path.concat(v));
        })(0, -1, []);
        S[S.length - 1].text += '. Done: every vertex reached.';
      } else if (alg === 'dij') {
        const dist = Array(NV).fill(Infinity), pred = Array(NV).fill(-1), done = Array(NV).fill(false); dist[0] = 0;
        const row = () => dist.map((d, i) => `${i}:${d === Infinity ? '∞' : d}${done[i] ? '✓' : ''}`).join('  ');
        snap({ text: 'dist[0] = 0, every other dist = ∞. ' + row() });
        for (let k = 0; k < NV; k++) {
          let v = -1; for (let i = 0; i < NV; i++) if (!done[i] && (v < 0 || dist[i] < dist[v])) v = i;
          done[v] = true; const rel = [];
          for (let w = 0; w < NV; w++) if (adj[v][w] && !done[w] && dist[v] + adj[v][w] < dist[w]) { dist[w] = dist[v] + adj[v][w]; pred[w] = v; rel.push(`${w}→${dist[w]}`); }
          snap({ vis: done.map((x, i) => x ? i : -1).filter(x => x >= 0), cur: v, tree: pred.map((p, i) => [p, i]).filter(x => x[0] >= 0),
            text: `Finalise ${v} (dist ${dist[v]}). Relax: ${rel.join(', ') || 'nothing improves'}. ${row()}` });
        }
        S[S.length - 1].text += ' Highlighted edges form the shortest-path tree.';
      } else if (alg === 'prim') {
        const inT = [0], tree = []; let tot = 0;
        snap({ vis: [0], text: 'Start the tree at 0.' });
        while (inT.length < NV) {
          let best = null;
          for (const v of inT) for (let w = 0; w < NV; w++) if (adj[v][w] && !inT.includes(w) && (!best || adj[v][w] < best[2] || (adj[v][w] === best[2] && w < best[1]))) best = [v, w, adj[v][w]];
          inT.push(best[1]); tree.push([best[0], best[1]]); tot += best[2];
          snap({ vis: inT.slice(), cur: best[1], tree: tree.slice(), text: `Cheapest edge leaving the tree: ${best[0]}–${best[1]} (weight ${best[2]}). Total ${tot}.` });
        }
        S[S.length - 1].text += ` MST complete: ${NV - 1} edges, weight ${tot}.`;
      } else {
        const es = GE.slice().sort((a, b) => a[2] - b[2] || a[0] - b[0]), par = [...Array(NV).keys()], tree = []; let tot = 0;
        const find = x => par[x] === x ? x : (par[x] = find(par[x]));
        snap({ text: 'Edges by weight: ' + es.map(e => `${e[0]}–${e[1]}(${e[2]})`).join(' ') });
        for (const [a, b, w] of es) {
          if (tree.length === NV - 1) break;
          const ra = find(a), rb = find(b), ok = ra !== rb;
          if (ok) { par[ra] = rb; tree.push([a, b]); tot += w; }
          snap({ vis: [...new Set(tree.flat())], cand: [[a, b]], tree: tree.slice(), text: `${a}–${b} (${w}): ${ok ? 'accept' : 'reject, it would make a cycle'}. Total ${tot}.` });
        }
        S[S.length - 1].text += ` MST complete, weight ${tot}.`;
      }
      gSteps = S; gi = 0; drawG();
    }
    const gSvg = $('gSvg');
    function drawG() {
      const W = gSvg.clientWidth, H = gSvg.clientHeight, st = gSteps[gi] || {}, m = 30;
      const X = i => m + GV[i][0] * (W - 2 * m), Y = i => m + GV[i][1] * (H - 2 * m);
      const isT = (a, b, L) => (L || []).some(([p, q]) => (p === a && q === b) || (p === b && q === a));
      let s = '';
      for (const [a, b, w] of GE) {
        const t = isT(a, b, st.tree), c = isT(a, b, st.cand);
        s += `<line x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}" stroke="${t ? 'var(--navy)' : c ? 'var(--red)' : 'var(--rule)'}" stroke-width="${t ? 5 : c ? 4 : 2.5}"/>`;
        const mx = (X(a) + X(b)) / 2, my = (Y(a) + Y(b)) / 2;
        s += `<rect x="${mx - 11}" y="${my - 10}" width="22" height="20" rx="5" fill="var(--bg)" stroke="var(--rule)"/>` + svgText(mx, my, w, { s: 12, f: 'var(--muted)' });
      }
      for (let i = 0; i < NV; i++) {
        const v = (st.vis || []).includes(i), cur = st.cur === i;
        s += `<circle cx="${X(i)}" cy="${Y(i)}" r="17" fill="${cur ? 'var(--yel)' : v ? '#DCE3F2' : 'var(--bg)'}" stroke="${cur ? 'var(--red)' : 'var(--navy)'}" stroke-width="${cur ? 4 : 2.5}"/>` + svgText(X(i), Y(i), i, { b: 1, f: v || cur ? '#0A0D2E' : 'var(--ink)' });
      }
      gSvg.innerHTML = s;
      $('gOut').innerHTML = `<b>Step ${gi + 1} of ${gSteps.length}</b> · ${esc(st.text || '')}<br><span class="note">Yellow: current vertex. Blue: visited or finished. Thick edges: tree built so far${$('gAlg').value === 'kru' ? '; red: edge being considered' : ''}.</span>`;
    }
    $('gAlg').addEventListener('change', buildG);
    $('gStep').addEventListener('click', () => { if (gi < gSteps.length - 1) gi++; drawG(); });
    $('gAll').addEventListener('click', () => { gi = gSteps.length - 1; drawG(); });
    $('gReset').addEventListener('click', () => { gi = 0; drawG(); });
    const roG = RO(drawG); roG.observe(gSvg);
    buildG();

    }
    /* ---------- sorting ---------- */
    if ($('sSvg')) {
    const SN = 12; let sArr = [], sSteps = [], si = 0, sTimer = null;
    function newInput() {
      const k = $('sIn').value, a = Array.from({ length: SN }, (_, i) => 2 + Math.round(i * 18 / (SN - 1)));
      if (k === 'r') for (let i = SN - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      if (k === 'v') a.reverse();
      if (k === 'n') { [a[2], a[3]] = [a[3], a[2]]; [a[8], a[9]] = [a[9], a[8]]; }
      sArr = a; buildS();
    }
    function buildS() {
      const a = sArr.slice(), S = []; let C = 0, Wr = 0;
      const snap = (cmp = [], wr = [], note = '') => S.push({ a: a.slice(), cmp, wr, C, Wr, note });
      const less = (i, j) => { C++; snap([i, j]); return a[i] < a[j]; };
      const lessV = (v, j, i) => { C++; snap([i, j]); return v < a[j]; };
      const swap = (i, j) => { [a[i], a[j]] = [a[j], a[i]]; Wr += 2; snap([], [i, j]); };
      const set = (i, v) => { a[i] = v; Wr++; snap([], [i]); };
      snap([], [], 'Start');
      const alg = $('sAlg').value, n = a.length;
      if (alg === 'sel') for (let i = 0; i < n - 1; i++) { let m = i; for (let j = i + 1; j < n; j++) if (less(j, m)) m = j; if (m !== i) swap(i, m); }
      if (alg === 'bub') for (let i = n - 1; i > 0; i--) { let sw = false; for (let j = 0; j < i; j++) if (less(j + 1, j)) { swap(j, j + 1); sw = true; } if (!sw) break; }
      const insGap = (h) => { for (let i = h; i < n; i++) { const v = a[i]; let j = i; while (j >= h && lessV(v, j - h, j)) { set(j, a[j - h]); j -= h; } if (j !== i) set(j, v); } };
      if (alg === 'ins') insGap(1);
      if (alg === 'she') { insGap(4); insGap(1); }
      if (alg === 'mer') (function ms(lo, hi) {
        if (lo >= hi) return; const mid = (lo + hi) >> 1; ms(lo, mid); ms(mid + 1, hi);
        const t = []; let i = lo, j = mid + 1;
        while (i <= mid && j <= hi) { C++; snap([i, j]); t.push(a[i] <= a[j] ? a[i++] : a[j++]); }
        while (i <= mid) t.push(a[i++]); while (j <= hi) t.push(a[j++]);
        t.forEach((v, k) => set(lo + k, v));
      })(0, n - 1);
      if (alg === 'qui') (function qs(lo, hi) {
        if (lo >= hi) return; let i = lo;
        for (let j = lo; j < hi; j++) if (less(j, hi)) { if (i !== j) swap(i, j); i++; }
        if (i !== hi) swap(i, hi); qs(lo, i - 1); qs(i + 1, hi);
      })(0, n - 1);
      if (alg === 'hea') {
        const fd = (i, m) => { while (2 * i + 1 < m) { let j = 2 * i + 1; if (j + 1 < m && less(j, j + 1)) j++; if (!less(i, j)) break; swap(i, j); i = j; } };
        for (let i = (n >> 1) - 1; i >= 0; i--) fd(i, n);
        for (let m = n - 1; m > 0; m--) { swap(0, m); fd(0, m); }
      }
      snap([], [], 'Sorted');
      sSteps = S; si = 0; drawS();
    }
    const sSvg = $('sSvg');
    function drawS() {
      const W = sSvg.clientWidth, H = sSvg.clientHeight, st = sSteps[si]; if (!st) return;
      const bw = W / SN, mx = 20; let s = '';
      st.a.forEach((v, i) => {
        const h = (H - 30) * v / mx, x = i * bw + bw * .12, y = H - 22 - h;
        const c = st.cmp.includes(i) ? 'var(--yel)' : st.wr.includes(i) ? 'var(--red)' : 'var(--navy)';
        s += `<rect x="${x}" y="${y}" width="${bw * .76}" height="${h}" rx="4" fill="${c}" stroke="var(--navy)" stroke-width="${st.cmp.includes(i) ? 2 : 0}"/>` + svgText(x + bw * .38, H - 10, v, { s: 12, f: 'var(--muted)' });
      });
      sSvg.innerHTML = s;
      $('sOut').innerHTML = `<b>Step ${si + 1} of ${sSteps.length}</b> · comparisons <b>${st.C}</b> · writes <b>${st.Wr}</b>${st.note ? ' · ' + esc(st.note) : ''}`;
    }
    function stopPlay() { clearInterval(sTimer); sTimer = null; $('sPlay').textContent = 'Play'; }
    $('sStep').addEventListener('click', () => { stopPlay(); if (si < sSteps.length - 1) si++; drawS(); });
    $('sPlay').addEventListener('click', () => {
      if (sTimer) return stopPlay();
      if (si >= sSteps.length - 1) si = 0;
      $('sPlay').textContent = 'Pause';
      sTimer = setInterval(() => { if (si >= sSteps.length - 1) return stopPlay(); si++; drawS(); }, 160);
    });
    $('sNew').addEventListener('click', () => { stopPlay(); newInput(); });
    $('sAlg').addEventListener('change', () => { stopPlay(); buildS(); });
    $('sIn').addEventListener('change', () => { stopPlay(); newInput(); });
    const roS = RO(drawS); roS.observe(sSvg);
    newInput();


      cleanups.push(() => clearInterval(sTimer));
    }
    /* ---------- heap ---------- */
    if ($('hSvg')) {
    let heap = [null], hlog = '';
    function hIns(v) {
      if (heap.length > 15) { hlog = 'This demo holds 15 items. Delete the max first.'; return; }
      heap.push(v); let i = heap.length - 1; const sw = [];
      while (i > 1 && heap[i >> 1] < heap[i]) { sw.push(`${heap[i]}↔${heap[i >> 1]}`); [heap[i], heap[i >> 1]] = [heap[i >> 1], heap[i]]; i >>= 1; }
      hlog = `Insert ${v} at index ${heap.length - 1}, fixUp: ${sw.join(', ') || 'no swaps'}.`;
    }
    function hDel() {
      const n = heap.length - 1; if (!n) { hlog = 'Heap is empty.'; return; }
      const top = heap[1], last = heap.pop(); const sw = [];
      if (n > 1) { heap[1] = last; let i = 1; const m = heap.length - 1;
        while (2 * i <= m) { let j = 2 * i; if (j < m && heap[j] < heap[j + 1]) j++; if (heap[i] >= heap[j]) break; sw.push(`${heap[i]}↔${heap[j]}`); [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } }
      hlog = `Removed max ${top}. Moved last item ${last} to the root, fixDown: ${sw.join(', ') || 'no swaps'}.`;
    }
    const hSvg = $('hSvg');
    function drawH() {
      const W = hSvg.clientWidth, H = hSvg.clientHeight, n = heap.length - 1; let s = '';
      const boxW = Math.min(44, (W - 10) / 16), ay = H - 30, treeH = ay - 40;
      const pos = i => { const d = Math.floor(Math.log2(i)), p = i - 2 ** d; return [(p + .5) / 2 ** d * W, 20 + d * (treeH / 3.3)]; };
      for (let i = 2; i <= n; i++) { const [x1, y1] = pos(i >> 1), [x2, y2] = pos(i); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--muted)" stroke-width="2"/>`; }
      for (let i = 1; i <= n; i++) { const [x, y] = pos(i); s += `<circle cx="${x}" cy="${y}" r="15" fill="var(--yel)" stroke="var(--navy)" stroke-width="2.5"/>` + svgText(x, y, heap[i], { s: 12, b: 1, f: '#0A0D2E' }); }
      if (!n) s += svgText(W / 2, treeH / 2, 'Empty heap', { f: 'var(--muted)' });
      for (let i = 1; i <= 15; i++) {
        const x = 5 + (i - 1) * boxW;
        s += `<rect x="${x}" y="${ay - 12}" width="${boxW - 3}" height="26" rx="4" fill="${i <= n ? 'var(--card)' : 'none'}" stroke="var(--rule)"/>` + (i <= n ? svgText(x + boxW / 2 - 1.5, ay + 1, heap[i], { s: 12 }) : '') + svgText(x + boxW / 2 - 1.5, ay + 24, i, { s: 10, f: 'var(--muted)' });
      }
      hSvg.innerHTML = s;
      $('hOut').innerHTML = `<b>Array</b> [${heap.slice(1).join(', ')}] · <b>size</b> ${n}${hlog ? '<br>' + esc(hlog) : ''}`;
    }
    $('hIns').addEventListener('click', () => { const v = parseInt($('hk').value, 10); if (!isNaN(v)) hIns(v); drawH(); });
    $('hDel').addEventListener('click', () => { hDel(); drawH(); });
    $('hRand').addEventListener('click', () => { hIns(1 + Math.floor(Math.random() * 99)); drawH(); });
    $('hClr').addEventListener('click', () => { heap = [null]; hlog = ''; drawH(); });
    for (const v of [10, 20, 15, 30, 40]) hIns(v); hlog = 'Built from 10, 20, 15, 30, 40.';
    const roH = RO(drawH); roH.observe(hSvg);

    }
    /* ---------- hashing ---------- */
    if ($('xTab')) {
    const M = 11; let tab = Array(M).fill(null), chains = Array.from({ length: M }, () => []), xlog = '', lastSlot = -1;
    function xIns(k) {
      const mode = $('xMode').value, h = ((k % M) + M) % M;
      if (mode === 'chn') { chains[h].push(k); lastSlot = h; xlog = `${k} % 11 = ${h}. Append to chain ${h} (length ${chains[h].length}).`; return; }
      const step = mode === 'lin' ? 1 : 7 - (((k % 7) + 7) % 7), tried = [];
      for (let t = 0; t < M; t++) {
        const s = (h + t * step) % M; tried.push(s);
        if (tab[s] === null) { tab[s] = k; lastSlot = s; xlog = `${k} % 11 = ${h}${mode === 'dbl' ? `, step 7 − (${k} % 7) = ${step}` : ''}. Probed ${tried.join(' → ')}: placed in slot ${s}${tried.length > 1 ? ` after ${tried.length - 1} collision${tried.length > 2 ? 's' : ''}` : ''}.`; return; }
        if (tab[s] === k) { xlog = `${k} is already in slot ${s}.`; return; }
      }
      xlog = 'Table full. A real table would have resized long before this.';
    }
    function drawX() {
      const mode = $('xMode').value;
      const N = mode === 'chn' ? chains.reduce((s, c) => s + c.length, 0) : tab.filter(x => x !== null).length;
      const cells = [...Array(M).keys()].map(i => {
        const v = mode === 'chn' ? (chains[i].length ? chains[i].join(' → ') : '') : (tab[i] === null ? '' : tab[i]);
        const on = i === lastSlot;
        return `<td style="text-align:center;min-width:${mode === 'chn' ? 90 : 46}px;border:1px solid var(--rule);background:${on ? 'var(--yel)' : v !== '' ? 'var(--blue)' : 'transparent'};color:${on || v !== '' ? '#0A0D2E' : 'var(--muted)'};font-variant-numeric:tabular-nums">${esc(v === '' ? '·' : v)}</td>`;
      }).join('');
      $('xTab').innerHTML = `<table style="width:auto;min-width:100%"><thead><tr>${[...Array(M).keys()].map(i => `<th class="n" style="text-align:center">${i}</th>`).join('')}</tr></thead><tbody><tr>${cells}</tr></tbody></table>`;
      $('xOut').innerHTML = `<b>N</b> ${N} · <b>load factor α</b> = ${N}/11 = ${(N / M).toFixed(2)}${xlog ? '<br>' + esc(xlog) : ''}`;
    }
    $('xIns').addEventListener('click', () => { const k = parseInt($('xk').value, 10); if (!isNaN(k)) xIns(k); drawX(); });
    $('xDemo').addEventListener('click', () => { for (const k of [22, 33, 44, 13, 24, 9]) xIns(k); xlog = 'Inserted 22 33 44 13 24 9. ' + xlog; drawX(); });
    $('xClr').addEventListener('click', () => { tab = Array(M).fill(null); chains = Array.from({ length: M }, () => []); xlog = ''; lastSlot = -1; drawX(); });
    $('xMode').addEventListener('change', () => { tab = Array(M).fill(null); chains = Array.from({ length: M }, () => []); xlog = 'Table cleared for the new strategy.'; lastSlot = -1; drawX(); });
    drawX();

    }

    return () => cleanups.forEach(f => f());
  }
};
