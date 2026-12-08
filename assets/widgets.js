/* Interactive diagrams for the DSA chapters: call stack, step counter, stack and queue, tree builder and walks,
   rotation lab, graph representations and stepper, topological order, sort stepper, heap, hash table and trie.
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
        return `<div style="display:grid;grid-template-columns:6em minmax(0,1fr) minmax(0,9em);gap:10px;align-items:center;margin:6px 0;font-size:14.5px">
          <span class="mono">${lab}</span>
          <span style="background:var(--rule);border-radius:6px;height:16px;position:relative;overflow:hidden"><i style="position:absolute;inset:0 auto 0 0;width:${w}%;background:${w >= 100 ? 'var(--red)' : 'var(--navy)'};border-radius:6px"></i></span>
          <span style="text-align:right;line-height:1.3" title="${esc(shown)} operations">${esc(fmtT(v))}</span></div>`;
      }).join('') + '<p class="note" style="margin-top:8px">Bar length is the number of operations on a log scale (up to 10¹⁸). Red: off the scale.</p>';
    }
    $('gn').addEventListener('change', drawGrowth); drawGrowth();

    }
    /* ---------- tree: BST / AVL ---------- */
    if ($('tSvg')) {
    let root = null, tlog = [], walk = null;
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
      const vis = new Map(); if (walk) walk.steps.slice(0, walk.i).forEach((st, idx) => { if (st.node) vis.set(st.node, idx + 1); });
      for (const p of pos) {
        const a = P.get(p.t);
        for (const ch of [p.t.l, p.t.r]) if (ch) { const b = P.get(ch); e += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--muted)" stroke-width="2"/>`; }
        const bf = ht(p.t.l) - ht(p.t.r), bad = Math.abs(bf) > 1;
        const vn = vis.get(p.t), isCur = walk && walk.i > 0 && walk.steps[walk.i - 1].node === p.t;
        c += `<circle cx="${a.x}" cy="${a.y}" r="${r}" fill="${vn ? 'var(--nblue)' : bad ? 'var(--nred)' : 'var(--yel)'}" stroke="${isCur || bad ? 'var(--red)' : 'var(--navy)'}" stroke-width="${isCur ? 4 : 2.5}"/>` + svgText(a.x, a.y, p.t.k, { s: r > 13 ? 13 : 11, b: 1, f: '#0A0D2E' });
        if (vn && walk.kind !== 'find') c += svgText(a.x - r - 3, a.y - r + 1, vn, { a: 'end', s: 11, b: 1, f: 'var(--gold)' });
        if (n <= 20 && W > 420) c += svgText(a.x + r + 3, a.y - r + 2, (bf > 0 ? '+' : '') + bf, { a: 'start', s: 11, f: bad ? 'var(--red)' : 'var(--muted)' });
      }
      tSvg.innerHTML = e + c;
      $('tOut').innerHTML = `<b>n</b> ${n} · <b>height</b> ${hgt} (best possible ${Math.floor(Math.log2(n))}) · small numbers are balance factors (left height − right height)<br>
       <b>Pre-order</b> ${trav.pre(root).join(' ')}<br><b>In-order</b> ${trav.in(root).join(' ')}<br><b>Post-order</b> ${trav.post(root).join(' ')}<br><b>Level-order</b> ${trav.lvl(root).join(' ')}` +
       (tlog.length ? `<br><b>Last operation</b> ${esc(tlog.join('; '))}` : '') +
       (walk ? `<br><b>${WNAME[walk.kind]}</b> ${walk.steps.slice(0, walk.i).filter(st => st.node).map(st => st.node.k).join(' ') || '(press Next visit)'}${walk.i ? ' · ' + esc(walk.steps[walk.i - 1].note) : ''}${walk.i && walk.i === walk.steps.length && walk.kind !== 'find' ? ' · walk complete' : ''}` : '');
    }
    const tDo = f => { tlog = []; walk = null; f(); drawTree(); };
    const WNAME = { pre: 'Pre-order walk so far', in: 'In-order walk so far', post: 'Post-order walk so far', lvl: 'Level-order walk so far', find: 'Search path' };
    function makeWalk(kind) {
      const steps = [];
      if (kind === 'find') {
        const k = parseInt($('tk').value, 10); let t = root;
        if (isNaN(k)) return { kind, steps: [{ node: null, note: 'type a key in the box first' }], i: 0 };
        while (t) {
          if (k === t.k) { steps.push({ node: t, note: `${k} = ${t.k}: found after ${steps.length + 1} comparison${steps.length ? 's' : ''}` }); break; }
          steps.push({ node: t, note: `${k} ${k < t.k ? '<' : '>'} ${t.k}: go ${k < t.k ? 'left' : 'right'}` });
          t = k < t.k ? t.l : t.r;
        }
        if (!t) steps.push({ node: null, note: `reached NULL after ${steps.length} comparison${steps.length === 1 ? '' : 's'}: ${k} is not in the tree` });
      } else {
        const order = kind === 'lvl' ? (() => { const q = root ? [root] : [], o = []; while (q.length) { const x = q.shift(); o.push(x); if (x.l) q.push(x.l); if (x.r) q.push(x.r); } return o; })()
          : (function go(t) { if (!t) return []; const L = go(t.l), R = go(t.r); return kind === 'pre' ? [t, ...L, ...R] : kind === 'in' ? [...L, t, ...R] : [...L, ...R, t]; })(root);
        order.forEach((t, i) => steps.push({ node: t, note: `visit ${t.k}` + (i === order.length - 1 && kind === 'in' ? ': an in-order walk of a BST gives the keys in sorted order' : '') }));
      }
      return { kind, steps, i: 0 };
    }
    const wantWalk = () => { if (!walk || walk.kind !== $('tWalk').value) walk = makeWalk($('tWalk').value); };
    $('tWStep').addEventListener('click', () => { wantWalk(); if (walk.i < walk.steps.length) walk.i++; drawTree(); });
    $('tWAll').addEventListener('click', () => { wantWalk(); walk.i = walk.steps.length; drawTree(); });
    $('tWalk').addEventListener('change', () => { walk = null; drawTree(); });
    $('tk').addEventListener('input', () => { if (walk && walk.kind === 'find') { walk = null; drawTree(); } });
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
        s += `<circle cx="${X(i)}" cy="${Y(i)}" r="17" fill="${cur ? 'var(--yel)' : v ? 'var(--nblue)' : 'var(--bg)'}" stroke="${cur ? 'var(--red)' : 'var(--navy)'}" stroke-width="${cur ? 4 : 2.5}"/>` + svgText(X(i), Y(i), i, { b: 1, f: v || cur ? '#0A0D2E' : 'var(--ink)' });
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
    $('hBuild').addEventListener('click', () => {
      const vals = Array.from({ length: 15 }, () => 1 + Math.floor(Math.random() * 99));
      let ins = 0; const h2 = [null];
      for (const v of vals) { h2.push(v); let i = h2.length - 1; while (i > 1 && h2[i >> 1] < h2[i]) { [h2[i], h2[i >> 1]] = [h2[i >> 1], h2[i]]; i >>= 1; ins++; } }
      heap = [null, ...vals]; let sw = 0; const m = 15;
      for (let s0 = m >> 1; s0 >= 1; s0--) { let i = s0; while (2 * i <= m) { let j = 2 * i; if (j < m && heap[j] < heap[j + 1]) j++; if (heap[i] >= heap[j]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; sw++; } }
      hlog = `Started from [${vals.join(', ')}]. Bottom-up heapify ran fixDown at indices 7 down to 1 and made ${sw} swap${sw === 1 ? '' : 's'}; inserting the same values one at a time makes ${ins}. Bottom-up is O(n) overall because most nodes sit near the bottom and can only sink a little.`;
      drawH();
    });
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
        return `<td style="text-align:center;min-width:${mode === 'chn' ? 90 : 46}px;border:1px solid var(--rule);background:${on ? 'var(--yel)' : v !== '' ? 'var(--nblue)' : 'transparent'};color:${on || v !== '' ? '#0A0D2E' : 'var(--muted)'};font-variant-numeric:tabular-nums">${esc(v === '' ? '·' : v)}</td>`;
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

    /* ---------- recursion: call stack and call tree ---------- */
    if ($('rSvg')) {
    const R_CODE = {
      fact: 'int fact(int n) {\n    if (n == 0) return 1;      // base case\n    return n * fact(n - 1);\n}',
      fib: 'int fib(int n) {\n    if (n < 2) return n;       // base cases\n    return fib(n - 1) + fib(n - 2);\n}',
      fibm: 'int memo[50];                  // all -1 at the start\n\nint fib(int n) {\n    if (memo[n] != -1) return memo[n];   // seen before\n    if (n < 2) return memo[n] = n;\n    return memo[n] = fib(n - 1) + fib(n - 2);\n}',
      pow: 'long power(long x, int n) {\n    if (n == 0) return 1;      // base case\n    long half = power(x, n / 2);   // half the size\n    if (n % 2 == 0) return half * half;\n    return half * half * x;\n}',
      hanoi: 'void hanoi(int n, char from, char to, char via) {\n    if (n == 1) {              // base case: one disk\n        printf("move disk 1 %c to %c\\n", from, to);\n        return;\n    }\n    hanoi(n - 1, from, via, to);\n    printf("move disk %d %c to %c\\n", n, from, to);\n    hanoi(n - 1, via, to, from);\n}'
    };
    const R_MAX = { fact: 8, fib: 6, fibm: 8, pow: 8, hanoi: 4 };
    let rNodes = [], rEv = [], rSlots = 1, ri = 0, rTimer = null;
    function buildR() {
      const fn = $('rFn').value; let n = +$('rN').value;
      [...$('rN').options].forEach(o => { o.disabled = +o.value > R_MAX[fn]; });
      if (n > R_MAX[fn]) { n = R_MAX[fn]; $('rN').value = String(n); }
      const nodes = [], ev = [], memo = new Map();
      function call(label, short, parent, body) {
        const id = nodes.length;
        nodes.push({ id, label, short, parent, kids: [], ret: null, memo: false, depth: parent < 0 ? 0 : nodes[parent].depth + 1 });
        if (parent >= 0) nodes[parent].kids.push(id);
        ev.push({ t: 'call', id });
        const [v, note] = body(id);
        nodes[id].ret = v;
        ev.push({ t: 'ret', id, v, note });
        return v;
      }
      const fact = (k, p) => call(`fact(${k})`, String(k), p, id => { if (k === 0) return [1, 'base case']; const r = fact(k - 1, id); return [k * r, `${k} × ${r}`]; });
      const fib = (k, p) => call(`fib(${k})`, String(k), p, id => { if (k < 2) return [k, 'base case']; const a = fib(k - 1, id), b = fib(k - 2, id); return [a + b, `${a} + ${b}`]; });
      const fibm = (k, p) => call(`fib(${k})`, String(k), p, id => {
        if (memo.has(k)) { nodes[id].memo = true; return [memo.get(k), 'found in the memo, no further calls']; }
        if (k < 2) { memo.set(k, k); return [k, 'base case, stored in the memo']; }
        const a = fibm(k - 1, id), b = fibm(k - 2, id); memo.set(k, a + b); return [a + b, `${a} + ${b}, stored in the memo`];
      });
      const pow = (k, p) => call(`power(2, ${k})`, String(k), p, id => { if (k === 0) return [1, 'base case']; const h = pow(Math.floor(k / 2), id); return k % 2 === 0 ? [h * h, `${h} × ${h}`] : [h * h * 2, `${h} × ${h} × 2`]; });
      const hanoi = (k, f, t, v, p) => call(`hanoi(${k}, ${f}, ${t}, ${v})`, `${k}: ${f}→${t}`, p, id => {
        if (k === 1) { ev.push({ t: 'say', id, text: `Move disk 1 from ${f} to ${t}` }); return [null, 'base case, one move']; }
        hanoi(k - 1, f, v, t, id);
        ev.push({ t: 'say', id, text: `Move disk ${k} from ${f} to ${t}` });
        hanoi(k - 1, v, t, f, id);
        return [null, `${2 ** k - 1} moves in total`];
      });
      if (fn === 'fact') fact(n, -1); else if (fn === 'fib') fib(n, -1); else if (fn === 'fibm') fibm(n, -1); else if (fn === 'pow') pow(n, -1); else hanoi(n, 'A', 'C', 'B', -1);
      let slot = 0;
      (function lay(id) { const nd = nodes[id]; if (!nd.kids.length) nd.x = slot++; else { nd.kids.forEach(lay); nd.x = (nodes[nd.kids[0]].x + nodes[nd.kids[nd.kids.length - 1]].x) / 2; } })(0);
      rNodes = nodes; rEv = ev; rSlots = slot; ri = 0;
      $('rCode').textContent = R_CODE[fn];
      drawR();
    }
    function stateR() {
      const st = new Map(), stack = [], moves = []; let calls = 0, deepest = 0;
      for (let i = 0; i <= ri && i < rEv.length; i++) {
        const e = rEv[i];
        if (e.t === 'call') { st.set(e.id, 'active'); stack.push(e.id); calls++; deepest = Math.max(deepest, stack.length); }
        else if (e.t === 'ret') { st.set(e.id, 'done'); stack.pop(); }
        else moves.push(e.text);
      }
      return { st, stack, moves, calls, deepest };
    }
    function summaryR() {
      const fn = $('rFn').value, n = +$('rN').value, total = rNodes.length;
      const fibN = k => { let a = 0, b = 1; for (let i = 0; i < k; i++) [a, b] = [b, a + b]; return a; };
      if (fn === 'fact') return `${total} calls and ${total} frames at the deepest point: time and stack space both grow linearly with n.`;
      if (fn === 'fib') return `${total} calls for fib(${n}), many of them repeats (fib(${Math.max(0, n - 3)}) alone is computed ${fibN(4)} times). The count grows like 1.6ⁿ. The memoised version needs ${2 * n - 1}.`;
      if (fn === 'fibm') return `${total} calls: each value is computed once and every later request is a memo hit. Plain recursion would make ${2 * fibN(n + 1) - 1}.`;
      if (fn === 'pow') return `${total} calls for an exponent of ${n}: each call halves n, so the depth is about log₂ n. Multiplying 2 by itself ${n} times would take ${n} steps.`;
      return `${2 ** n - 1} moves and ${total} calls: every extra disk doubles the work, so the cost is 2ⁿ − 1.`;
    }
    function drawR() {
      if (!rNodes.length) return;
      const { st, stack, moves, calls, deepest } = stateR(), e = rEv[ri];
      $('rStack').innerHTML = stack.length ? stack.map((id, k) => {
        const nd = rNodes[id], top = k === stack.length - 1, child = nd.kids.find(c => st.get(c) === 'active');
        return `<div class="sf${top ? ' top' : ''}">${esc(nd.label)}<small>${top ? 'running' : 'waiting for ' + esc(rNodes[child].label)}</small></div>`;
      }).join('') : '<div class="sf empty">Empty: the first call has returned.</div>';
      const svg = $('rSvg'), W = svg.clientWidth, H = svg.clientHeight;
      const maxD = Math.max(...rNodes.map(x => x.depth)), colW = W / rSlots, rowH = Math.min(64, (H - 58) / Math.max(1, maxD));
      const X = nd => (nd.x + 0.5) * colW, Y = nd => 20 + nd.depth * rowH;
      let s = '';
      for (const nd of rNodes) if (nd.parent >= 0 && st.has(nd.id)) { const p = rNodes[nd.parent]; s += `<line x1="${X(p)}" y1="${Y(p)}" x2="${X(nd)}" y2="${Y(nd)}" stroke="var(--rule2)" stroke-width="2"/>`; }
      for (const nd of rNodes) {
        const s0 = st.get(nd.id); if (!s0) continue;
        const cur = e && e.id === nd.id, w = Math.max(24, Math.min(colW - 3, nd.short.length * 7.4 + 12));
        const fill = s0 === 'active' ? 'var(--yel)' : nd.memo ? 'var(--card)' : 'var(--nblue)';
        s += `<rect x="${X(nd) - w / 2}" y="${Y(nd) - 12}" width="${w}" height="24" rx="7" fill="${fill}" stroke="${cur ? 'var(--red)' : 'var(--navy)'}" stroke-width="${cur ? 3 : 1.6}"${nd.memo ? ' stroke-dasharray="4 3"' : ''}/>` + svgText(X(nd), Y(nd), nd.short, { s: 12, b: 1, f: fill === 'var(--card)' ? 'var(--ink)' : '#0A0D2E' });
        if (s0 === 'done' && nd.ret !== null && colW >= 22) s += svgText(X(nd), Y(nd) + 21, '=' + nd.ret, { s: 11, f: 'var(--gold)', b: 1 });
      }
      svg.innerHTML = s;
      let msg = '';
      if (e.t === 'call') msg = `Call ${rNodes[e.id].label}${rNodes[e.id].parent >= 0 ? ' from ' + rNodes[rNodes[e.id].parent].label : ''}: push a new frame.`;
      else if (e.t === 'ret') msg = `${rNodes[e.id].label} returns${e.v === null ? '' : ' ' + e.v} (${e.note}): pop its frame.`;
      else msg = e.text + '.';
      $('rOut').innerHTML = `<b>Step ${ri + 1} of ${rEv.length}</b> · ${esc(msg)}<br><b>Calls so far</b> ${calls} of ${rNodes.length} · <b>deepest stack</b> ${deepest} frame${deepest === 1 ? '' : 's'}` +
        (moves.length ? `<br><b>Moves</b> ${esc(moves.join('; '))}` : '') + (ri === rEv.length - 1 ? `<br>${esc(summaryR())}` : '') +
        `<br><span class="note">Yellow: on the stack. Blue: returned, with its value. Dashed: answered from the memo. Red outline: the frame this step is about.</span>`;
    }
    function stopR() { clearInterval(rTimer); rTimer = null; $('rPlay').textContent = 'Play'; }
    $('rStep').addEventListener('click', () => { stopR(); if (ri < rEv.length - 1) ri++; drawR(); });
    $('rBack').addEventListener('click', () => { stopR(); if (ri > 0) ri--; drawR(); });
    $('rReset').addEventListener('click', () => { stopR(); ri = 0; drawR(); });
    $('rPlay').addEventListener('click', () => {
      if (rTimer) return stopR();
      if (ri >= rEv.length - 1) ri = 0;
      $('rPlay').textContent = 'Pause';
      rTimer = setInterval(() => { if (ri >= rEv.length - 1) return stopR(); ri++; drawR(); }, 450);
    });
    $('rFn').addEventListener('change', () => { stopR(); buildR(); });
    $('rN').addEventListener('change', () => { stopR(); buildR(); });
    cleanups.push(() => clearInterval(rTimer));
    RO(drawR).observe($('rSvg'));
    buildR();
    }

    /* ---------- analysis: guess the growth, then count ---------- */
    if ($('cntW')) {
    const ORD = [['log', 'O(log n)'], ['n', 'O(n)'], ['nlogn', 'O(n log n)'], ['n2', 'O(n²)'], ['n3', 'O(n³)']];
    const ordName = k => ORD.find(o => o[0] === k)[1];
    const FR = [
      { code: 'for (int i = 0; i < n; i++) {\n    count++;\n}', f: n => n, o: 'n', why: 'One pass over n values.' },
      { code: 'for (int i = 0; i < n; i++) {\n    for (int j = 0; j < n; j++) {\n        count++;\n    }\n}', f: n => n * n, o: 'n2', why: 'Two independent loops of n each: n × n.' },
      { code: 'for (int i = 0; i < n; i++) {\n    for (int j = 0; j < i; j++) {\n        count++;\n    }\n}', f: n => n * (n - 1) / 2, o: 'n2', why: '0 + 1 + … + (n − 1) = n(n − 1)/2. Doing half the work of the full square still grows as n².' },
      { code: 'for (int i = n; i > 0; i = i / 2) {\n    count++;\n}', f: n => Math.floor(Math.log2(n)) + 1, o: 'log', why: 'i halves every time, so the loop runs about log₂ n times. Doubling n adds one more pass.' },
      { code: 'for (int i = 1; i < n; i = i * 2) {\n    for (int j = 0; j < n; j++) {\n        count++;\n    }\n}', f: n => Math.ceil(Math.log2(n)) * n, o: 'nlogn', why: 'The outer loop runs about log₂ n times, each with a full inner loop of n.' },
      { code: 'for (int i = 1; i < n; i = i * 2) {\n    for (int j = 0; j < i; j++) {\n        count++;\n    }\n}', f: n => 2 ** Math.ceil(Math.log2(n)) - 1, o: 'n', why: 'The inner loop runs 1 + 2 + 4 + … up to n times: a geometric series that adds up to less than 2n. It looks like n log n, but it is linear.' },
      { code: 'for (int i = 1; i <= n; i++) {\n    for (int j = i; j <= n; j = j + i) {\n        count++;\n    }\n}', f: n => { let s = 0; for (let i = 1; i <= n; i++) s += Math.floor(n / i); return s; }, o: 'nlogn', why: 'The inner loop runs n / i times, so the total is n(1 + ½ + ⅓ + … + 1/n). That harmonic sum grows like ln n.' },
      { code: 'for (int i = 0; i < n; i++) {\n    for (int j = 0; j < i; j++) {\n        for (int k = 0; k < j; k++) {\n            count++;\n        }\n    }\n}', f: n => n * (n - 1) * (n - 2) / 6, o: 'n3', why: 'One count for every choice of i > j > k: n(n − 1)(n − 2)/6, about n³/6.' }
    ];
    let cI = 0; const cGot = {};
    function drawC() {
      const fr = FR[cI], g = cGot[cI];
      $('cCode').textContent = 'int count = 0;\n' + fr.code;
      $('cGuess').innerHTML = '<span class="note">Your answer:</span>' + ORD.map(([k, lab]) => `<button class="${!g || g === 'skip' ? 'g' : k === fr.o ? 'ok' : k === g ? 'bad' : 'g'}" data-o="${k}" aria-pressed="${g === k}"${g ? ' disabled' : ''}>${lab}</button>`).join('') + (g ? '' : '<button class="g" data-o="skip">Just show the counts</button>');
      if (g) {
        let prev = null;
        $('cTable').innerHTML = '<div class="tw tw--narrow"><table><thead><tr><th>n</th><th>Times count++ runs</th><th>Ratio to the row above</th></tr></thead><tbody>' + [1000, 2000, 4000, 8000, 16000, 32000].map(n => {
          const c = fr.f(n), r = prev ? '×' + (c / prev).toFixed(2) : '–'; prev = c;
          return `<tr><td>${n.toLocaleString('en')}</td><td>${Math.round(c).toLocaleString('en')}</td><td>${r}</td></tr>`;
        }).join('') + '</tbody></table></div>';
        $('cOut').innerHTML = (g === 'skip' ? `<b>${ordName(fr.o)}.</b> ` : g === fr.o ? `<b>Right, ${ordName(fr.o)}.</b> ` : `<b>Not quite: it is ${ordName(fr.o)}.</b> `) + esc(fr.why);
      } else { $('cTable').innerHTML = ''; $('cOut').innerHTML = 'Pick an answer to see the counts.'; }
      const done = Object.keys(cGot).filter(k => cGot[k] !== 'skip'), right = done.filter(k => cGot[k] === FR[k].o).length;
      $('cScore').textContent = done.length ? `${right} of ${done.length} right so far` : '';
    }
    $('cGuess').addEventListener('click', ev => { const b = ev.target.closest('button[data-o]'); if (!b || cGot[cI]) return; cGot[cI] = b.getAttribute('data-o'); drawC(); });
    $('cFrag').addEventListener('change', () => { cI = +$('cFrag').value; drawC(); });
    $('cNext').addEventListener('click', () => { cI = (cI + 1) % FR.length; $('cFrag').value = String(cI); drawC(); });
    drawC();
    }

    /* ---------- ADTs: stack, queue, bracket checker ---------- */
    if ($('adtW')) {
    const CAP = 8;
    let stk = [], qu = { items: Array(CAP).fill(null), front: 0, size: 0 }, aNext = 1, alog = '';
    const BR_EX = ['{[()()]}', '([)]', '((())', 'a[b(c)d]e', ')(', 'if (a[i] > 0) { f(x); }'];
    let bi = 0, br = null;
    const cellsHtml = (vals, mark) => '<div class="cells">' + vals.map((v, i) => `<div class="cell${mark[i] ? ' ' + mark[i] : ''}">${v === null || v === undefined ? '' : esc(v)}<small>${i}</small></div>`).join('') + '</div>';
    const chainHtml = (vals, tail) => '<div class="chain"><span class="cl">head</span>' + vals.map(v => `<span class="arr">→</span><span class="nd">${esc(v)}</span>`).join('') + '<span class="arr">→</span><span class="cl">NULL</span>' + (tail && vals.length ? `<span class="cl tail">tail points at ${esc(vals[vals.length - 1])}</span>` : '') + '</div>';
    function brReset(s) { br = { s, i: 0, stack: [], verdict: '', log: 'Press Step to read one character.' }; }
    function brStep() {
      if (br.verdict) return;
      const pairs = { ')': '(', ']': '[', '}': '{' };
      if (br.i >= br.s.length) {
        br.verdict = br.stack.length ? 'bad' : 'ok';
        br.log = br.stack.length ? `End of input with ${br.stack.join(' ')} still on the stack: ${br.stack.length === 1 ? 'it was' : 'they were'} never closed.` : 'End of input and the stack is empty: every bracket was closed by the right kind.';
        return;
      }
      const c = br.s[br.i];
      if ('([{'.includes(c)) { br.stack.push(c); br.log = `Read ${c}: push it.`; }
      else if (pairs[c]) {
        if (!br.stack.length) { br.verdict = 'bad'; br.log = `Read ${c} at position ${br.i}, but the stack is empty: there is nothing for it to close.`; return; }
        if (br.stack[br.stack.length - 1] !== pairs[c]) { br.verdict = 'bad'; br.log = `Read ${c} at position ${br.i}, but the top of the stack is ${br.stack[br.stack.length - 1]}: the wrong kind of bracket.`; return; }
        br.stack.pop(); br.log = `Read ${c}: it matches the top ${pairs[c]}, so pop.`;
      } else br.log = `Read ${c === ' ' ? 'a space' : c}: not a bracket, skip it.`;
      br.i++;
    }
    function ctlA() {
      const m = $('aMode').value;
      if (m === 'brackets') {
        $('aCtl').innerHTML = `<input id="aStr" type="text" value="${esc(br ? br.s : BR_EX[0])}" maxlength="24" aria-label="Text to check" spellcheck="false" autocomplete="off"><button id="aBStep">Step</button><button id="aBAll" class="g">Run to the end</button><button id="aBEx" class="g">Another example</button>`;
        if (!br) brReset(BR_EX[0]);
        $('aStr').addEventListener('input', () => { brReset($('aStr').value); drawA(); });
        $('aBStep').addEventListener('click', () => { brStep(); drawA(); });
        $('aBAll').addEventListener('click', () => { let g = 0; while (!br.verdict && g++ < 100) brStep(); drawA(); });
        $('aBEx').addEventListener('click', () => { bi = (bi + 1) % BR_EX.length; $('aStr').value = BR_EX[bi]; brReset(BR_EX[bi]); drawA(); });
      } else {
        const q = m === 'queue';
        $('aCtl').innerHTML = `<input id="aVal" type="number" inputmode="numeric" value="${aNext}" aria-label="Value"><button id="aAdd">${q ? 'Enqueue' : 'Push'}</button><button id="aRem" class="g">${q ? 'Dequeue' : 'Pop'}</button><button id="aClr" class="g">Clear</button>`;
        $('aAdd').addEventListener('click', () => { const v = parseInt($('aVal').value, 10); if (isNaN(v)) return; (q ? enq : push)(v); aNext = v + 1; $('aVal').value = aNext; drawA(); });
        $('aRem').addEventListener('click', () => { (q ? deq : pop)(); drawA(); });
        $('aClr').addEventListener('click', () => { if (q) qu = { items: Array(CAP).fill(null), front: 0, size: 0 }; else stk = []; alog = 'Cleared.'; drawA(); });
        $('aVal').addEventListener('keydown', ev => { if (ev.key === 'Enter') $('aAdd').click(); });
      }
      alog = '';
    }
    function push(v) {
      if (stk.length === CAP) { alog = `The array is full at ${CAP}. A real stack would double the array (amortised O(1) per push); the linked list never fills.`; return; }
      stk.push(v); alog = `push(${v}): array: items[${stk.length - 1}] = ${v}, top becomes ${stk.length}. List: new node at the head. Both O(1).`;
    }
    function pop() {
      if (!stk.length) { alog = 'pop() on an empty stack is an error: check isEmpty first.'; return; }
      const v = stk.pop(); alog = `pop() returns ${v} from both versions. Array: top becomes ${stk.length}. List: the head node is freed.`;
    }
    function enq(v) {
      if (qu.size === CAP) { alog = `The array is full: all ${CAP} slots are in use.`; return; }
      const b = (qu.front + qu.size) % CAP; qu.items[b] = v; qu.size++;
      alog = `enqueue(${v}): array: items[(front + size) % ${CAP}] = items[(${qu.front} + ${qu.size - 1}) % ${CAP}] = items[${b}]${b < qu.front ? ', wrapped round to the start' : ''}. List: new node after the tail.`;
    }
    function deq() {
      if (!qu.size) { alog = 'dequeue() on an empty queue is an error.'; return; }
      const v = qu.items[qu.front]; qu.items[qu.front] = null; const f = qu.front; qu.front = (qu.front + 1) % CAP; qu.size--;
      alog = `dequeue() returns ${v} from both. Array: front moves from ${f} to (${f} + 1) % ${CAP} = ${qu.front}; nothing shifts. List: the head node is freed.`;
    }
    function drawA() {
      const m = $('aMode').value;
      if (m === 'stack') {
        $('aView').innerHTML = `<div class="wgrid wgrid--even"><div><div class="wlabel">Array version: items[0..top−1], top = ${stk.length}</div>${cellsHtml([...Array(CAP).keys()].map(i => stk[i]), stk.map((_, i) => i === stk.length - 1 ? 'hot' : 'on'))}</div><div><div class="wlabel">Linked-list version: push and pop at the head</div>${chainHtml(stk.slice().reverse(), false)}</div></div>`;
        $('aOut').innerHTML = `<b>size</b> ${stk.length} · <b>top</b> ${stk.length ? stk[stk.length - 1] : 'none'}${alog ? '<br>' + esc(alog) : ''}`;
      } else if (m === 'queue') {
        const mark = {}; for (let k = 0; k < qu.size; k++) mark[(qu.front + k) % CAP] = 'on';
        if (qu.size) mark[qu.front] = 'hot';
        const vals = []; for (let k = 0; k < qu.size; k++) vals.push(qu.items[(qu.front + k) % CAP]);
        const back = (qu.front + qu.size) % CAP;
        $('aView').innerHTML = `<div class="wgrid wgrid--even"><div><div class="wlabel">Circular array: front = ${qu.front}, size = ${qu.size}, next free slot = ${qu.size === CAP ? 'none' : back}</div>${cellsHtml(qu.items, mark)}</div><div><div class="wlabel">Linked-list version: dequeue at the head, enqueue at the tail</div>${chainHtml(vals, true)}</div></div>`;
        $('aOut').innerHTML = `<b>size</b> ${qu.size} · <b>front</b> ${qu.size ? qu.items[qu.front] : 'none'}${alog ? '<br>' + esc(alog) : ''}`;
      } else {
        const mark = {}; for (let k = 0; k < br.i; k++) mark[k] = 'done'; if (br.i < br.s.length) mark[br.i] = br.verdict === 'bad' ? 'err' : 'hot';
        $('aView').innerHTML = `<div class="wlabel">Input</div><div class="cells cells--text">${[...br.s].map((c, i) => `<div class="cell${mark[i] ? ' ' + mark[i] : ''}">${c === ' ' ? '&nbsp;' : esc(c)}</div>`).join('') || '<span class="note">Type some text with brackets.</span>'}</div><div class="wlabel">Stack, bottom to top</div><div class="cells">${br.stack.map((c, i) => `<div class="cell${i === br.stack.length - 1 ? ' hot' : ' on'}">${esc(c)}</div>`).join('') || '<span class="note">empty</span>'}</div>`;
        $('aOut').innerHTML = (br.verdict ? `<b>${br.verdict === 'ok' ? 'Balanced' : 'Unbalanced'}.</b> ` : '') + esc(br.log);
      }
    }
    $('aMode').addEventListener('change', () => { ctlA(); drawA(); });
    for (const v of [4, 7, 2]) push(v);
    aNext = 9; alog = 'Pushed 4, 7 and 2. The last one in, 2, is the first one out.';
    const keepLog = alog; ctlA(); alog = keepLog; drawA();
    }

    /* ---------- balanced trees: rotation lab ---------- */
    if ($('oSvg')) {
    const Ts = name => ({ sub: name }), Kn = (k, l, r) => ({ k, l, r });
    const CASES = {
      LL: () => Kn(30, Kn(20, Kn(10, Ts('T1'), Ts('T2')), Ts('T3')), Ts('T4')),
      LR: () => Kn(30, Kn(10, Ts('T1'), Kn(20, Ts('T2'), Ts('T3'))), Ts('T4')),
      RR: () => Kn(10, Ts('T1'), Kn(20, Ts('T2'), Kn(30, Ts('T3'), Ts('T4')))),
      RL: () => Kn(10, Ts('T1'), Kn(30, Kn(20, Ts('T2'), Ts('T3')), Ts('T4')))
    };
    const NEED = { LL: 'one right rotation at 30', RR: 'one left rotation at 10', LR: 'a left rotation at 10 (making it left-left), then a right rotation at 30', RL: 'a right rotation at 30 (making it right-right), then a left rotation at 10' };
    const BEST = { LL: 1, RR: 1, LR: 2, RL: 2 };
    let oRoot, oHist = [], oMsg = '', oMoves = [];
    const oclone = t => t.sub ? { sub: t.sub } : Kn(t.k, oclone(t.l), oclone(t.r));
    const oh = t => t.sub ? 1 : 1 + Math.max(oh(t.l), oh(t.r));
    const obf = t => oh(t.l) - oh(t.r);
    const oin = t => t.sub ? [t.sub] : [...oin(t.l), String(t.k), ...oin(t.r)];
    const okeys = t => t.sub ? [] : [t, ...okeys(t.l), ...okeys(t.r)];
    function orot(t, k, dir) {
      if (t.sub) return [t, `${k} is not in this subtree`];
      if (t.k === k) {
        if (dir === 'R') { if (t.l.sub) return [t, `${k} cannot rotate right: its left child is the subtree ${t.l.sub}, not a node`]; const n = t.l; t.l = n.r; n.r = t; return [n, '']; }
        if (t.r.sub) return [t, `${k} cannot rotate left: its right child is the subtree ${t.r.sub}, not a node`]; const n = t.r; t.r = n.l; n.l = t; return [n, ''];
      }
      const side = k < t.k ? 'l' : 'r', [nt, err] = orot(t[side], k, dir); t[side] = nt; return [t, err];
    }
    function oStart() { oRoot = CASES[$('oCase').value](); oHist = []; oMoves = []; oMsg = ''; $('oNode').value = '20'; drawO(); }
    function oDo(dir) {
      const k = +$('oNode').value, before = oclone(oRoot), [nt, err] = orot(oRoot, k, dir);
      if (err) { oMsg = err + '.'; drawO(); return; }
      oHist.push(before); oRoot = nt; oMoves.push(`${dir === 'R' ? 'right' : 'left'} at ${k}`);
      oMsg = `Rotated ${dir === 'R' ? 'right' : 'left'} at ${k}: its ${dir === 'R' ? 'left' : 'right'} child moved up and took ${k}'s place; the subtree between them changed parent.`;
      drawO();
    }
    function drawO() {
      const svg = $('oSvg'), W = svg.clientWidth, H = svg.clientHeight;
      const items = []; (function walk(t, d) { if (t.sub) { items.push({ t, d }); return; } walk(t.l, d + 1); items.push({ t, d }); walk(t.r, d + 1); })(oRoot, 0);
      const maxD = Math.max(...items.map(x => x.d)), colW = W / items.length, rowH = Math.min(70, (H - 60) / Math.max(1, maxD));
      const P = new Map(items.map((x, i) => [x.t, { x: (i + 0.5) * colW, y: 26 + x.d * rowH }]));
      const sel = +$('oNode').value;
      let s = '';
      for (const { t } of items) if (!t.sub) for (const c of [t.l, t.r]) { const a = P.get(t), b = P.get(c); s += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y - (c.sub ? 12 : 0)}" stroke="var(--muted)" stroke-width="2"/>`; }
      for (const { t } of items) {
        const p = P.get(t);
        if (t.sub) { s += `<polygon points="${p.x},${p.y - 14} ${p.x - 20},${p.y + 18} ${p.x + 20},${p.y + 18}" fill="var(--surface)" stroke="var(--rule2)" stroke-width="2"/>` + svgText(p.x, p.y + 7, t.sub, { s: 12, f: 'var(--body)' }); continue; }
        const b = obf(t), bad = Math.abs(b) > 1;
        s += `<g data-k="${t.k}" style="cursor:pointer"><circle cx="${p.x}" cy="${p.y}" r="19" fill="${bad ? 'var(--nred)' : 'var(--yel)'}" stroke="${bad ? 'var(--red)' : 'var(--navy)'}" stroke-width="2.5"/>` + svgText(p.x, p.y, t.k, { s: 13, b: 1, f: '#0A0D2E' }) + '</g>';
        if (t.k === sel) s += `<circle cx="${p.x}" cy="${p.y}" r="25" fill="none" stroke="var(--gold)" stroke-width="2" stroke-dasharray="5 4"/>`;
        s += svgText(p.x + 25, p.y - 18, (b > 0 ? '+' : '') + b, { a: 'start', s: 12, b: 1, f: bad ? 'var(--red)' : 'var(--muted)' });
      }
      svg.innerHTML = s;
      const bad = okeys(oRoot).filter(t => Math.abs(obf(t)) > 1), c = $('oCase').value;
      let status;
      if (!bad.length) status = `<b>Balanced</b> after ${oMoves.length} rotation${oMoves.length === 1 ? '' : 's'} (${oMoves.join(', ')}). ${oMoves.length === BEST[c] ? 'That is the fewest possible.' : `The fewest is ${BEST[c]}: ${NEED[c]}.`} Height now ${oh(oRoot)}, down from 4.`;
      else status = `<b>Unbalanced at ${bad.map(t => t.k + ' (' + (obf(t) > 0 ? '+' : '') + obf(t) + ')').join(', ')}.</b> Height ${oh(oRoot)}.` + (oMoves.length >= 2 ? ` Hint: ${NEED[c]}.` : '');
      $('oOut').innerHTML = `${status}${oMsg ? '<br>' + esc(oMsg) : ''}<br><b>In-order</b> ${oin(oRoot).join(' ')} <span class="note">(the same after every rotation)</span><br><span class="note">Numbers beside nodes are balance factors, left height minus right height. Click a node or pick it in the list.</span>`;
    }
    $('oNode').innerHTML = [10, 20, 30].map(k => `<option value="${k}">Node ${k}</option>`).join('');
    $('oSvg').addEventListener('click', ev => { const g = ev.target.closest('[data-k]'); if (!g) return; $('oNode').value = g.getAttribute('data-k'); oMsg = ''; drawO(); });
    $('oNode').addEventListener('change', () => { oMsg = ''; drawO(); });
    $('oL').addEventListener('click', () => oDo('L'));
    $('oR').addEventListener('click', () => oDo('R'));
    $('oUndo').addEventListener('click', () => { if (oHist.length) { oRoot = oHist.pop(); oMoves.pop(); oMsg = 'Undid the last rotation.'; } drawO(); });
    $('oNew').addEventListener('click', oStart);
    $('oCase').addEventListener('change', oStart);
    oRoot = CASES.LL(); $('oNode').value = '20';
    RO(drawO).observe($('oSvg'));
    }

    /* ---------- graphs: matrix, lists and edge list ---------- */
    if ($('pSvg')) {
    const PV = 5, PP = [[.5, .1], [.92, .42], [.76, .9], [.24, .9], [.08, .42]];
    const PDEF = [[0, 1], [0, 4], [1, 2], [1, 4], [2, 3], [3, 4]];
    let pm, plog = '';
    const pDir = () => $('pDir').checked;
    function pFill(edges) { pm = Array.from({ length: PV }, () => Array(PV).fill(0)); for (const [a, b] of edges) { pm[a][b] = 1; if (!pDir()) pm[b][a] = 1; } }
    function drawP() {
      const dir = pDir(), svg = $('pSvg'), W = svg.clientWidth, H = svg.clientHeight, m = 24;
      const X = i => m + PP[i][0] * (W - 2 * m), Y = i => m + PP[i][1] * (H - 2 * m);
      let s = '<defs><marker id="pArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--navy)"/></marker></defs>';
      for (let a = 0; a < PV; a++) for (let b = 0; b < PV; b++) {
        if (!pm[a][b] || (!dir && b < a) || (dir && pm[b][a] && b < a)) continue;
        const both = dir && pm[b][a], dx = X(b) - X(a), dy = Y(b) - Y(a), L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, r = 19;
        s += `<line x1="${X(a) + ux * r}" y1="${Y(a) + uy * r}" x2="${X(b) - ux * r}" y2="${Y(b) - uy * r}" stroke="var(--navy)" stroke-width="2.5"${dir ? ' marker-end="url(#pArr)"' : ''}${both ? ' marker-start="url(#pArr)"' : ''}/>`;
      }
      for (let i = 0; i < PV; i++) s += `<circle cx="${X(i)}" cy="${Y(i)}" r="17" fill="var(--yel)" stroke="var(--navy)" stroke-width="2.5"/>` + svgText(X(i), Y(i), i, { b: 1, f: '#0A0D2E' });
      svg.innerHTML = s;
      $('pMat').innerHTML = '<table class="mat"><thead><tr><th></th>' + [...Array(PV).keys()].map(j => `<th>${j}</th>`).join('') + '</tr></thead><tbody>' +
        [...Array(PV).keys()].map(i => `<tr><th>${i}</th>` + [...Array(PV).keys()].map(j => i === j ? '<td><span class="self">–</span></td>' : `<td><button class="${pm[i][j] ? 'on' : ''}" data-i="${i}" data-j="${j}" aria-label="Edge ${i} to ${j}: ${pm[i][j] ? 'present' : 'absent'}" aria-pressed="${!!pm[i][j]}">${pm[i][j]}</button></td>`).join('') + '</tr>').join('') + '</tbody></table>';
      $('pList').innerHTML = [...Array(PV).keys()].map(i => `${i}: ${pm[i].map((x, j) => x ? j : -1).filter(j => j >= 0).join(' → ') || '(none)'}`).join('<br>');
      const edges = []; for (let a = 0; a < PV; a++) for (let b = 0; b < PV; b++) if (pm[a][b] && (dir || a < b)) edges.push(dir ? `(${a}→${b})` : `(${a},${b})`);
      const E = edges.length, entries = pm.flat().filter(Boolean).length;
      const deg = dir ? [...Array(PV).keys()].map(i => `${i}: out ${pm[i].filter(Boolean).length}, in ${pm.filter(r => r[i]).length}`).join(' · ') : [...Array(PV).keys()].map(i => `${i}: ${pm[i].filter(Boolean).length}`).join(' · ');
      $('pOut').innerHTML = `<b>V</b> ${PV} · <b>E</b> ${E} · matrix: <b>${PV * PV}</b> cells whatever E is · lists: <b>${entries}</b> entries${dir ? ' (E)' : ' (2E, each edge stored at both ends)'} · edge list: <b>${E}</b> pairs<br><b>Edge list</b> ${edges.join(' ') || '(empty)'}<br><b>${dir ? 'Degrees' : 'Degree'}</b> ${deg}${plog ? '<br>' + esc(plog) : ''}`;
    }
    $('pMat').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-i]'); if (!b) return;
      const i = +b.getAttribute('data-i'), j = +b.getAttribute('data-j'), v = pm[i][j] ? 0 : 1, dir = pDir();
      pm[i][j] = v; if (!dir) pm[j][i] = v;
      plog = dir ? `${v ? 'Added' : 'Removed'} edge ${i} → ${j}: only matrix[${i}][${j}] changes, and only list ${i}.` : `${v ? 'Added' : 'Removed'} edge ${i}–${j}: matrix[${i}][${j}] and matrix[${j}][${i}] both change, and so do lists ${i} and ${j}.`;
      drawP();
    });
    $('pDir').addEventListener('change', () => {
      if (!pDir()) { for (let i = 0; i < PV; i++) for (let j = 0; j < PV; j++) if (pm[i][j]) pm[j][i] = 1; plog = 'Undirected: every arc now goes both ways, so the matrix is symmetric again.'; }
      else plog = 'Directed: each undirected edge became two arcs. Click a cell to remove one direction.';
      drawP();
    });
    $('pNone').addEventListener('click', () => { pFill([]); plog = 'No edges: the matrix still takes V² cells, the lists are empty.'; drawP(); });
    $('pAll').addEventListener('click', () => { const e = []; for (let a = 0; a < PV; a++) for (let b = 0; b < PV; b++) if (a !== b) e.push([a, b]); pFill(e); plog = `Complete graph: E = ${pDir() ? PV * (PV - 1) : PV * (PV - 1) / 2}, as dense as it gets. Here the matrix wastes nothing.`; drawP(); });
    $('pReset').addEventListener('click', () => { pFill(PDEF); plog = ''; drawP(); });
    pFill(PDEF);
    RO(drawP).observe($('pSvg'));
    }

    /* ---------- graphs: topological order (Kahn) ---------- */
    if ($('kSvg')) {
    const KP = [[.06, .22], [.06, .78], [.36, .22], [.36, .78], [.66, .22], [.66, .78], [.94, .5]];
    const KE = [[0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 6], [5, 6]];
    let kSteps = [], ki = 0, kEdges = KE;
    function buildK() {
      kEdges = KE.concat($('kCyc').checked ? [[6, 1]] : []);
      const indeg = Array(7).fill(0); kEdges.forEach(([, b]) => indeg[b]++);
      const S = [], out = [], removed = new Set();
      let ready = [...Array(7).keys()].filter(v => indeg[v] === 0);
      const snap = o => S.push(Object.assign({ indeg: indeg.slice(), ready: ready.slice().sort((a, b) => a - b), out: out.slice(), removed: new Set(removed), cur: -1 }, o));
      snap({ text: `Count incoming edges. In-degree 0, so ready: ${ready.join(', ') || 'nothing'}.` });
      while (ready.length) {
        ready.sort((a, b) => a - b); const v = ready.shift(); out.push(v); const freed = [];
        kEdges.forEach(([a, b], i) => { if (a === v && !removed.has(i)) { removed.add(i); indeg[b]--; if (indeg[b] === 0) { ready.push(b); freed.push(b); } } });
        snap({ cur: v, text: `Output ${v}, the smallest ready vertex, and delete its outgoing edges.${freed.length ? ` That leaves ${freed.join(' and ')} with no incoming edges: ready.` : ''}` });
      }
      const last = S[S.length - 1];
      last.text += out.length === 7 ? ` Done. Order: ${out.join(' → ')}. Every edge points forwards in it.` : ` Stuck: nothing is ready, yet ${7 - out.length} vertices are left, each still waiting on an incoming edge. That only happens when the rest of the graph contains a cycle, here 1 → 3 → 4 → 6 → 1, and a graph with a cycle has no topological order.`;
      last.end = true; kSteps = S; ki = 0; drawK();
    }
    function drawK() {
      const st = kSteps[ki]; if (!st) return;
      const svg = $('kSvg'), W = svg.clientWidth, H = svg.clientHeight, m = 28;
      const X = i => m + KP[i][0] * (W - 2 * m), Y = i => m + KP[i][1] * (H - 2 * m), r = 19;
      let s = '<defs><marker id="kArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--navy)"/></marker><marker id="kArrF" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--rule2)"/></marker></defs>';
      kEdges.forEach(([a, b], i) => {
        const gone = st.removed.has(i), col = gone ? 'var(--rule2)' : 'var(--navy)', mk = gone ? 'kArrF' : 'kArr', dash = gone ? ' stroke-dasharray="5 5"' : '';
        if (a === 6 && b === 1) {
          const x1 = X(6), y1 = Y(6) + r, x2 = X(1) + r * .7, y2 = Y(1) + r * .7, cy = H - 4;
          s += `<path d="M${x1},${y1} C${x1},${cy} ${X(1) + 60},${cy} ${x2},${y2}" fill="none" stroke="${gone ? col : 'var(--red)'}" stroke-width="2.5"${dash} marker-end="url(#${mk})"/>`;
        } else {
          const dx = X(b) - X(a), dy = Y(b) - Y(a), L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
          s += `<line x1="${X(a) + ux * r}" y1="${Y(a) + uy * r}" x2="${X(b) - ux * (r + 1)}" y2="${Y(b) - uy * (r + 1)}" stroke="${col}" stroke-width="2.5"${dash} marker-end="url(#${mk})"/>`;
        }
      });
      for (let v = 0; v < 7; v++) {
        const done = st.out.includes(v), ready = st.ready.includes(v), cur = st.cur === v;
        s += `<circle cx="${X(v)}" cy="${Y(v)}" r="${r}" fill="${done ? 'var(--nblue)' : ready ? 'var(--yel)' : 'var(--card)'}" stroke="${cur ? 'var(--red)' : 'var(--navy)'}" stroke-width="${cur ? 4 : 2.5}"/>` + svgText(X(v), Y(v), v, { b: 1, f: done || ready ? '#0A0D2E' : 'var(--ink)' });
        if (!done) s += svgText(X(v), Y(v) - r - 9, 'in ' + st.indeg[v], { s: 11, f: 'var(--gold)', b: 1 });
      }
      svg.innerHTML = s;
      $('kOut').innerHTML = `<b>Step ${ki + 1} of ${kSteps.length}</b> · ${esc(st.text)}<br><b>Output</b> ${st.out.join(' ') || '(nothing yet)'} · <b>ready</b> ${st.ready.join(', ') || 'none'}<br><span class="note">Yellow: ready (in-degree 0). Blue: output. Gold numbers: incoming edges left. Faded arrows: deleted.</span>`;
    }
    $('kStep').addEventListener('click', () => { if (ki < kSteps.length - 1) ki++; drawK(); });
    $('kAll').addEventListener('click', () => { ki = kSteps.length - 1; drawK(); });
    $('kReset').addEventListener('click', () => { ki = 0; drawK(); });
    $('kCyc').addEventListener('change', buildK);
    RO(drawK).observe($('kSvg'));
    buildK();
    }

    /* ---------- tries ---------- */
    if ($('ySvg')) {
    const ymk = ch => ({ ch, kids: new Map(), fin: false });
    let troot = ymk(''), yPath = new Set(), ySub = new Set(), yMsg = '';
    const yCount = t => [...t.kids.values()].reduce((s, k) => s + 1 + yCount(k), 0);
    const yWords = (t, pre, out) => { if (t.fin) out.push(pre); [...t.kids.keys()].sort().forEach(c => yWords(t.kids.get(c), pre + c, out)); return out; };
    const yNodes = t => [t, ...[...t.kids.values()].flatMap(yNodes)];
    function yWord() {
      const w = $('yw').value.trim().toLowerCase();
      if (!/^[a-z]{1,10}$/.test(w)) { yMsg = 'Use 1 to 10 letters from a to z.'; return null; }
      return w;
    }
    function yInsert(w) {
      let probe = troot, extra = 0;
      for (const c of w) { if (probe && probe.kids.has(c)) probe = probe.kids.get(c); else { probe = null; extra++; } }
      if (yCount(troot) + extra > 40) { yMsg = 'This demo holds 40 nodes. Delete a word or clear the trie first.'; return; }
      let t = troot; const reused = [], made = [];
      for (const c of w) { if (t.kids.has(c)) reused.push(c); else { t.kids.set(c, ymk(c)); made.push(c); } t = t.kids.get(c); }
      const was = t.fin; t.fin = true;
      yPath = new Set(yWalk(w).path); ySub = new Set();
      yMsg = was ? `"${w}" was already stored; nothing changes.` : `Inserted "${w}": ${reused.length ? 'reused ' + reused.join(', ') : 'no shared prefix'}${made.length ? (reused.length ? '; ' : ', ') + 'created ' + made.join(', ') : ''}. Set the finish flag on the last ${w[w.length - 1]}.`;
    }
    function yWalk(w) { const path = [troot]; let t = troot; for (const c of w) { t = t.kids.get(c); if (!t) return { path, ok: false }; path.push(t); } return { path, ok: true, end: t }; }
    function yDelete(w) {
      const freed = [];
      function rec(t, i) {
        if (i === w.length) { if (!t.fin) return false; t.fin = false; return true; }
        const ch = t.kids.get(w[i]); if (!ch || !rec(ch, i + 1)) return false;
        if (!ch.fin && ch.kids.size === 0) { t.kids.delete(w[i]); freed.push(w[i]); }
        return true;
      }
      return { found: rec(troot, 0), freed };
    }
    function drawY() {
      const svg = $('ySvg'), W = svg.clientWidth, H = svg.clientHeight;
      let slot = 0; const pos = new Map();
      (function lay(t, d) { const ks = [...t.kids.keys()].sort().map(c => t.kids.get(c)); if (!ks.length) pos.set(t, { x: slot++, d }); else { ks.forEach(k => lay(k, d + 1)); pos.set(t, { x: (pos.get(ks[0]).x + pos.get(ks[ks.length - 1]).x) / 2, d }); } })(troot, 0);
      const nodes = yNodes(troot), maxD = Math.max(...nodes.map(t => pos.get(t).d)), colW = W / Math.max(1, slot), rowH = Math.min(58, (H - 46) / Math.max(1, maxD));
      const X = t => (pos.get(t).x + 0.5) * colW, Y = t => 22 + pos.get(t).d * rowH, r = Math.max(10, Math.min(15, colW / 2.3));
      let s = '';
      for (const t of nodes) for (const k of t.kids.values()) s += `<line x1="${X(t)}" y1="${Y(t)}" x2="${X(k)}" y2="${Y(k)}" stroke="${yPath.has(k) ? 'var(--red)' : 'var(--rule2)'}" stroke-width="${yPath.has(k) ? 3 : 2}"/>`;
      for (const t of nodes) {
        const on = yPath.has(t), sub = ySub.has(t);
        if (t === troot) { s += `<rect x="${X(t) - 22}" y="${Y(t) - 12}" width="44" height="24" rx="7" fill="var(--card)" stroke="${on ? 'var(--red)' : 'var(--navy)'}" stroke-width="${on ? 3 : 1.6}"/>` + svgText(X(t), Y(t), 'root', { s: 11, f: 'var(--muted)' }); continue; }
        s += `<circle cx="${X(t)}" cy="${Y(t)}" r="${r}" fill="${t.fin ? 'var(--yel)' : sub ? 'var(--nblue)' : 'var(--card)'}" stroke="${on ? 'var(--red)' : 'var(--navy)'}" stroke-width="${on ? 3 : t.fin ? 2.5 : 1.6}"/>` + svgText(X(t), Y(t), t.ch, { s: 13, b: 1, f: t.fin || sub ? '#0A0D2E' : 'var(--ink)' });
      }
      if (!troot.kids.size) s += svgText(W / 2, H / 2, 'Empty trie. Insert a word.', { f: 'var(--muted)' });
      svg.innerHTML = s;
      const words = yWords(troot, '', []);
      $('yOut').innerHTML = `<b>Nodes below the root</b> ${yCount(troot)} · <b>words, a to z</b> ${words.join(', ') || 'none'}${yMsg ? '<br>' + esc(yMsg) : ''}<br><span class="note">Yellow: a word finishes here. Red: the path the last operation followed. Blue: below the prefix.</span>`;
    }
    const yDo = f => { yMsg = ''; const w = yWord(); if (w) f(w); else { yPath = new Set(); ySub = new Set(); } drawY(); };
    $('yIns').addEventListener('click', () => yDo(yInsert));
    $('ySea').addEventListener('click', () => yDo(w => {
      const { path, ok, end } = yWalk(w); yPath = new Set(path); ySub = new Set();
      if (!ok) yMsg = `"${w}" is not stored: after "${w.slice(0, path.length - 1) || 'the root'}" there is no ${w[path.length - 1]} child. ${path.length} node${path.length === 1 ? '' : 's'} visited.`;
      else yMsg = end.fin ? `"${w}" is a word: the path exists and its last node has the finish flag. ${w.length} steps, whatever the number of words.` : `"${w}" is not a word: the path exists, but ${w[w.length - 1]} has no finish flag. It is only a prefix of longer words.`;
    }));
    $('yPre').addEventListener('click', () => yDo(w => {
      const { path, ok, end } = yWalk(w); yPath = new Set(path);
      if (!ok) { ySub = new Set(); yMsg = `No word starts with "${w}".`; return; }
      ySub = new Set(yNodes(end)); const found = yWords(end, w, []);
      yMsg = `${found.length} word${found.length === 1 ? '' : 's'} start${found.length === 1 ? 's' : ''} with "${w}": ${found.join(', ') || 'none'}. Walk ${w.length} steps, then visit only the subtree below.`;
    }));
    $('yDel').addEventListener('click', () => yDo(w => {
      const { found, freed } = yDelete(w); yPath = new Set(); ySub = new Set();
      yMsg = !found ? `"${w}" is not stored, so nothing changes.` : freed.length ? `Deleted "${w}": cleared its finish flag and freed ${freed.length} node${freed.length === 1 ? '' : 's'} (${freed.join(', ')}) that no longer led to any word.` : `Deleted "${w}": cleared its finish flag. Every node on the path still leads to another word, so nothing is freed.`;
    }));
    $('yDemo').addEventListener('click', () => { troot = ymk(''); for (const w of ['cat', 'car', 'cart', 'care', 'dog', 'do', 'dot']) { let t = troot; for (const c of w) { if (!t.kids.has(c)) t.kids.set(c, ymk(c)); t = t.kids.get(c); } t.fin = true; } yPath = new Set(); ySub = new Set(); yMsg = 'Loaded cat, car, cart, care, dog, do, dot.'; drawY(); });
    $('yClr').addEventListener('click', () => { troot = ymk(''); yPath = new Set(); ySub = new Set(); yMsg = ''; drawY(); });
    $('yw').addEventListener('keydown', ev => { if (ev.key === 'Enter') $('yIns').click(); });
    $('yDemo').click();
    RO(drawY).observe($('ySvg'));
    }

    return () => cleanups.forEach(f => f());
  }
};
