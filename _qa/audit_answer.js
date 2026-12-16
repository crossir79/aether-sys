const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* Audit: every generated board across all 10 INT levels & 4 tiers:
   - has exactly one intact answer, all words placed (count == INT_COUNTS[int-1])
   - fairness: optimal <=4 guesses always; safe-first fraction >= INT_MIN_SAFE[int-1]
   - >=3 valid bracket pairs, brackets can never clear a word/solution
   - randomized player chaos never loses/damages the solution */
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });
  const page = await browser.newPage();
  await page.goto(__GAME_URL + '?mute=1');
  await page.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.buildBoard && window.__aetherDebug.intCounts, null, { timeout: 5000 });

  const res = await page.evaluate(() => {
    const DBG = window.__aetherDebug;
    const ROWS = 17, COLS = 2, W = 12, CELLS = ROWS * COLS * W;
    const OPEN = '([{<', CLOSE = ')]}>';
    const LEN_RANGES = [[4, 5], [6, 8], [9, 10], [11, 12]];
    const COUNTS = DBG.intCounts, THR = DBG.intMinSafe;
    const N = 250, SIM_N = 20, TIERS = 4;
    const ci = (c, r, x) => (c * ROWS + r) * W + x;
    function pos(idx) { const slot = Math.floor(idx / W), x = idx % W; return { col: Math.floor(slot / ROWS), row: slot % ROWS, x }; }
    function hasLetters(cw, l, r) { for (let i = l + 1; i < r; i++) if (cw[i] >= 0) return true; return false; }
    function findPair(cells, idx) {
      const p = pos(idx), ch = cells[idx].ch;
      let oi = OPEN.indexOf(ch);
      if (oi >= 0) { const cl = CLOSE[oi]; for (let j = p.x + 1; j < W; j++) { const k = ci(p.col, p.row, j); if (cells[k].ch === cl) return { l: idx, r: k }; } return null; }
      oi = CLOSE.indexOf(ch);
      if (oi >= 0) { const op = OPEN[oi]; for (let j = p.x - 1; j >= 0; j--) { const k = ci(p.col, p.row, j); if (cells[k].ch === op) return { l: k, r: idx }; } }
      return null;
    }
    function validPairs(cells, cw) {
      const seen = new Set(), out = [];
      for (let i = 0; i < CELLS; i++) {
        const pr = findPair(cells, i);
        if (pr && !hasLetters(cw, pr.l, pr.r)) {
          const k = pr.l + ':' + pr.r;
          if (!seen.has(k)) { seen.add(k); out.push(pr); }
        }
      }
      return out;
    }
    function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

    function lik(a, c) { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] === c[i]) n++; return n; }
    function fairStats(ws) {
      const memo = new Map();
      function within(set, cap) {
        if (set.length <= 1) return true;
        if (cap <= 1) return false;
        const key = cap + '|' + set.join(',');
        if (memo.has(key)) return memo.get(key);
        let ok = false;
        for (const g of set) {
          const parts = new Map();
          for (const x of set) { if (x === g) continue; const v = lik(g, x); let a = parts.get(v); if (!a) { a = []; parts.set(v, a); } a.push(x); }
          let good = true;
          for (const part of parts.values()) if (!within(part, cap - 1)) { good = false; break; }
          if (good) { ok = true; break; }
        }
        memo.set(key, ok);
        return ok;
      }
      const within4 = within(ws, 4);
      if (!within4) return { within4: false, safeFrac: 0 };
      let safe = 0;
      for (const g of ws) {
        const parts = new Map();
        for (const x of ws) { if (x === g) continue; const v = lik(g, x); let a = parts.get(v); if (!a) { a = []; parts.set(v, a); } a.push(x); }
        let good = true;
        for (const part of parts.values()) if (!within(part, 3)) { good = false; break; }
        if (good) safe++;
      }
      return { within4: true, safeFrac: safe / ws.length };
    }

    const fails = [];
    function fail(tag, int_, tier, seed, extra) { if (fails.length < 40) fails.push(tag + ' int=' + int_ + ' tier=' + tier + ' seed=' + seed + ' ' + (extra || '')); }

    let boards = 0, fairBoards = 0, minPairs = 1e9, wordsSum = 0;
    let simBoards = 0, simActions = 0, simBrackets = 0, simDudRemoved = 0;
    const perInt = {}, countOk = {};
    const t0 = performance.now();

    for (let int_ = 1; int_ <= 10; int_++) {
      const expectCount = COUNTS[int_ - 1], thr = THR[int_ - 1];
      perInt[int_] = 0; countOk[int_] = 0;
      for (let tier = 0; tier < TIERS; tier++) {
        const [minL, maxL] = LEN_RANGES[tier];
        for (let seed = 0; seed < N; seed++) {
          const s = (seed * 2654435761 + int_ * 7919 + tier * 131) >>> 0;
          const b = DBG.buildBoard(s, tier, { int: int_ });
          boards++; perInt[int_]++;
          const words = b.words, cells = b.cells, cw = b.cellWord;

          // A. counts / lengths / structure
          if (b.count === expectCount && words.length === expectCount) countOk[int_]++; else fail('count', int_, tier, s, b.count + ' vs ' + expectCount);
          if (!(b.len >= minL && b.len <= maxL)) fail('len-range', int_, tier, s, b.len);
          if (new Set(words.map(w => w.w)).size !== words.length) fail('duplicate-word', int_, tier, s);

          const fs = fairStats(words.map(w => w.w));
          if (!fs.within4) fail('not-within4', int_, tier, s);
          else if (thr > 0 && fs.safeFrac < thr - 1e-9) fail('safe-below-thr', int_, tier, s, fs.safeFrac.toFixed(2) + ' < ' + thr);
          else fairBoards++;

          const sols = words.filter(w => w.isSolution);
          if (sols.length !== 1) { fail('solution-flag-count', int_, tier, s, sols.length); continue; }
          const sol = sols[0];
          if (sol.w !== b.solution) fail('solution-text-mismatch', int_, tier, s);
          if (sol.removed) fail('solution-removed', int_, tier, s);

          // B. all words intact, single row, no overlap
          const slots = new Set();
          for (const w of words) {
            if (w.w.length !== b.len || w.cells.length !== b.len) fail('word-length', int_, tier, s, w.w);
            slots.add(w.col * ROWS + w.row);
            for (let i = 0; i < b.len; i++) {
              const idx = w.cells[i];
              const p = pos(idx);
              if (p.col !== w.col || p.row !== w.row || p.x !== w.x + i) fail('word-crosses-row', int_, tier, s, w.w);
              if (cells[idx].ch !== w.w[i]) fail('char-mismatch', int_, tier, s, w.w);
              if (cw[idx] !== w.id) fail('cellword-mismatch', int_, tier, s, w.w);
            }
          }
          if (slots.size !== words.length) fail('row-collision', int_, tier, s);
          if (!(ROWS * COLS >= words.length)) fail('too-many-words-for-slots', int_, tier, s, words.length);

          let letterCells = 0, strayLetters = 0;
          for (let i = 0; i < CELLS; i++) {
            const isL = cells[i].ch >= 'A' && cells[i].ch <= 'Z';
            if (cw[i] >= 0) { letterCells++; if (!isL) fail('cellword-without-letter', int_, tier, s, i); }
            else if (isL) strayLetters++;
          }
          if (letterCells !== words.length * b.len) fail('letter-cell-count', int_, tier, s, letterCells);
          if (strayLetters) fail('stray-letter', int_, tier, s, strayLetters);
          for (let i = 0; i < b.len; i++) {
            const idx = sol.cells[i];
            if (cw[idx] !== sol.id || cells[idx].ch !== b.solution[i]) fail('solution-damaged', int_, tier, s);
          }

          // C. bracket safety
          const vp = validPairs(cells, cw);
          if (vp.length < 3) fail('too-few-valid-pairs', int_, tier, s, vp.length);
          minPairs = Math.min(minPairs, vp.length);
          for (const pr of vp) {
            for (let i = pr.l; i <= pr.r; i++) if (cw[i] >= 0) { fail('valid-pair-covers-word', int_, tier, s, pr.l + '-' + pr.r); break; }
            if (pr.l <= sol.cells[0] && sol.cells[0] <= pr.r) fail('valid-pair-holds-solution', int_, tier, s);
          }

          // D. randomized play chaos on a subset
          wordsSum += words.length;
          if (seed < SIM_N) {
            simBoards++;
            const rnd = mulberry32((s ^ 0x9E3779B9) >>> 0);
            const sc = cells.map(c => ({ ch: c.ch }));
            const scw = Int16Array.from(cw);
            const sw = words.map(w => ({ id: w.id, w: w.w, cells: w.cells.slice(), isSolution: w.isSolution, removed: false }));
            for (let step = 0; step < 30; step++) {
              simActions++;
              if (rnd() < 0.6) {
                const pairs = validPairs(sc, scw);
                if (pairs.length) {
                  simBrackets++;
                  const pr = pairs[Math.floor(rnd() * pairs.length)];
                  for (let i = pr.l; i <= pr.r; i++) {
                    if (scw[i] >= 0) fail('bracket-cleared-word', int_, tier, s, i);
                    sc[i].ch = '.'; scw[i] = -1;
                  }
                  if (rnd() < 0.8) {
                    const duds = sw.filter(w => !w.isSolution && !w.removed);
                    if (duds.length) {
                      const d = duds[Math.floor(rnd() * duds.length)];
                      d.removed = true; simDudRemoved++;
                      for (const idx of d.cells) { sc[idx].ch = '.'; scw[idx] = -1; }
                    }
                  }
                }
              } else {
                const alive = sw.filter(w => !w.removed);
                const g = alive[Math.floor(rnd() * alive.length)];
                if (g.isSolution) break;
              }
              const aliveSol = sw.filter(w => w.isSolution && !w.removed);
              if (aliveSol.length !== 1) { fail('sim-solution-lost', int_, tier, s, 'step ' + step); break; }
              const s2 = aliveSol[0];
              for (let i = 0; i < s2.w.length; i++) {
                const idx = s2.cells[i];
                if (sc[idx].ch !== s2.w[i] || scw[idx] !== s2.id) { fail('sim-solution-damaged', int_, tier, s, 'step ' + step); break; }
              }
            }
          }
        }
      }
    }
    return { boards, perIntCount: 10 * TIERS * N, fairBoards, countOk, minPairs, avgWords: +(wordsSum / boards).toFixed(2),
             simBoards, simActions, simBrackets, simDudRemoved, ms: Math.round(performance.now() - t0), fails };
  });

  console.log(JSON.stringify(res, null, 1));
  const allOk = res.fails.length === 0 && res.fairBoards === res.boards && res.boards === res.perIntCount;
  console.log(allOk ? '\nAUDIT PASS: ' + res.boards + ' boards (10 INT x 4 tiers) - one intact answer each, all within 4-step optimal and safe-first thresholds, brackets never touch words.'
                   : '\nAUDIT FAIL');
  await browser.close();
  process.exit(allOk ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
