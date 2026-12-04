/*
 * Đông Tây Đối Quyết — Engine tìm nước đi (chạy hoàn toàn trên máy, 0 token)
 * Negamax + Alpha-Beta + Iterative Deepening + Quiescence + Transposition Table
 * + Killer/History heuristic + LMR. Luật giống hệt game.js.
 *
 * Toàn bộ engine nằm trong 1 hàm để có thể chạy trong Web Worker (qua Blob),
 * kể cả khi mở file index.html trực tiếp (file://).
 */
function DTDQ_ENGINE_SOURCE() {
  'use strict';

  const ROWS = 10, COLS = 9, SQ = 90;
  // Cờ Vua (side 0)
  const K = 1, Q = 2, R = 3, B = 4, N = 5, G = 6, P = 7;
  // Cờ Tướng (side 1)
  const XK = 9, XA = 10, XE = 11, XH = 12, XR = 13, XC = 14, XP = 15;

  const VAL = new Int32Array(16);
  VAL[Q] = 750; VAL[R] = 500; VAL[B] = 350; VAL[N] = 300; VAL[G] = 250; VAL[P] = 100;
  VAL[XA] = 200; VAL[XE] = 250; VAL[XH] = 350; VAL[XR] = 500; VAL[XC] = 450; VAL[XP] = 100;

  const MATE = 100000, INF = 1000000, MATE_BOUND = MATE - 1000;

  const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ALL8 = ORTHO.concat(DIAG);
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  // [dr, dc, legR, legC] — Mã Cờ Tướng bị cản chân
  const HORSE = [
    [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
    [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1],
  ];

  const board = new Int8Array(SQ);
  const kingSq = [0, 0];
  let hash = 0;

  // Zobrist hashing
  let seed = 0x2545f491;
  function rnd() {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return seed | 0;
  }
  const Z = new Int32Array(SQ * 16);
  for (let i = 0; i < Z.length; i++) Z[i] = rnd();
  const ZSIDE = rnd();

  // Transposition table
  const TT_SIZE = 1 << 19, TT_MASK = TT_SIZE - 1;
  const ttKey = new Int32Array(TT_SIZE);
  const ttMove = new Int32Array(TT_SIZE);
  const ttScore = new Int32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE);
  const ttFlag = new Int8Array(TT_SIZE); // 0 exact, 1 lower, 2 upper

  const killers = new Int32Array(256);
  const histTab = new Int32Array(SQ * SQ);

  let nodes = 0, stopTime = 0, stopped = false;

  const sideOf = (p) => (p === 0 ? -1 : p < 8 ? 0 : 1);
  const inB = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
  const inPal = (r, c) => r >= 0 && r <= 2 && c >= 3 && c <= 5;

  function load(codes, side) {
    hash = 0;
    for (let i = 0; i < SQ; i++) {
      const p = codes[i] | 0;
      board[i] = p;
      if (p) hash ^= Z[i * 16 + p];
      if (p === K) kingSq[0] = i;
      else if (p === XK) kingSq[1] = i;
    }
    if (side === 1) hash ^= ZSIDE;
  }

  // ---------- Move generation ----------
  function addStep(from, to, side, out, capsOnly) {
    const t = board[to];
    if (t === 0) {
      if (!capsOnly) out.push(from | (to << 7));
    } else if (sideOf(t) !== side) {
      out.push(from | (to << 7));
    }
  }

  function addPawn(from, to, side, out, promoRow) {
    const base = from | (to << 7);
    if (!promoRow) { out.push(base); return; }
    if (side === 0) {
      out.push(base | (R << 14)); out.push(base | (N << 14)); out.push(base | (B << 14));
    } else {
      out.push(base | (XC << 14)); out.push(base | (XH << 14));
    }
  }

  function slide(from, r, c, dirs, maxSteps, side, out, capsOnly) {
    for (let i = 0; i < dirs.length; i++) {
      const dr = dirs[i][0], dc = dirs[i][1];
      for (let s = 1; s <= maxSteps; s++) {
        const nr = r + dr * s, nc = c + dc * s;
        if (!inB(nr, nc)) break;
        const to = nr * 9 + nc, t = board[to];
        if (t === 0) {
          if (!capsOnly) out.push(from | (to << 7));
        } else {
          if (sideOf(t) !== side) out.push(from | (to << 7));
          break;
        }
      }
    }
  }

  function gen(side, out, capsOnly) {
    for (let sq = 0; sq < SQ; sq++) {
      const p = board[sq];
      if (p === 0 || sideOf(p) !== side) continue;
      const r = (sq / 9) | 0, c = sq - r * 9;
      switch (p) {
        case K:
        case G:
          for (let i = 0; i < 8; i++) {
            const nr = r + ALL8[i][0], nc = c + ALL8[i][1];
            if (inB(nr, nc)) addStep(sq, nr * 9 + nc, side, out, capsOnly);
          }
          break;
        case Q: slide(sq, r, c, ALL8, 4, side, out, capsOnly); break;
        case R:
        case XR: slide(sq, r, c, ORTHO, 10, side, out, capsOnly); break;
        case B: slide(sq, r, c, DIAG, 10, side, out, capsOnly); break;
        case N:
          for (let i = 0; i < 8; i++) {
            const nr = r + KNIGHT[i][0], nc = c + KNIGHT[i][1];
            if (inB(nr, nc)) addStep(sq, nr * 9 + nc, side, out, capsOnly);
          }
          break;
        case P: {
          const nr = r - 1;
          if (nr < 0) break;
          if (!capsOnly && board[nr * 9 + c] === 0) {
            addPawn(sq, nr * 9 + c, 0, out, nr === 0);
            if (r === 8 && board[(r - 2) * 9 + c] === 0) out.push(sq | (((r - 2) * 9 + c) << 7));
          }
          for (let dc = -1; dc <= 1; dc += 2) {
            const nc = c + dc;
            if (nc < 0 || nc >= COLS) continue;
            const t = board[nr * 9 + nc];
            if (t && sideOf(t) === 1) addPawn(sq, nr * 9 + nc, 0, out, nr === 0);
          }
          break;
        }
        case XK:
          for (let i = 0; i < 4; i++) {
            const nr = r + ORTHO[i][0], nc = c + ORTHO[i][1];
            if (inPal(nr, nc)) addStep(sq, nr * 9 + nc, side, out, capsOnly);
          }
          break;
        case XA:
          for (let i = 0; i < 4; i++) {
            const nr = r + DIAG[i][0], nc = c + DIAG[i][1];
            if (inPal(nr, nc)) addStep(sq, nr * 9 + nc, side, out, capsOnly);
          }
          break;
        case XE:
          for (let i = 0; i < 4; i++) {
            const dr = DIAG[i][0], dc = DIAG[i][1];
            const nr = r + 2 * dr, nc = c + 2 * dc;
            if (inB(nr, nc) && board[(r + dr) * 9 + (c + dc)] === 0) addStep(sq, nr * 9 + nc, side, out, capsOnly);
          }
          break;
        case XH:
          for (let i = 0; i < 8; i++) {
            const h = HORSE[i];
            const lr = r + h[2], lc = c + h[3];
            if (!inB(lr, lc) || board[lr * 9 + lc] !== 0) continue;
            const nr = r + h[0], nc = c + h[1];
            if (inB(nr, nc)) addStep(sq, nr * 9 + nc, side, out, capsOnly);
          }
          break;
        case XC:
          for (let i = 0; i < 4; i++) {
            const dr = ORTHO[i][0], dc = ORTHO[i][1];
            let jumped = false;
            for (let s = 1; s < 10; s++) {
              const nr = r + dr * s, nc = c + dc * s;
              if (!inB(nr, nc)) break;
              const to = nr * 9 + nc, t = board[to];
              if (!jumped) {
                if (t === 0) { if (!capsOnly) out.push(sq | (to << 7)); }
                else jumped = true;
              } else if (t) {
                if (sideOf(t) === 0) out.push(sq | (to << 7));
                break;
              }
            }
          }
          break;
        case XP: {
          if (r + 1 < ROWS) {
            const to = (r + 1) * 9 + c, t = board[to];
            if (t === 0 ? !capsOnly : sideOf(t) === 0) addPawn(sq, to, 1, out, r + 1 === ROWS - 1);
          }
          if (r >= 5) {
            if (c > 0) addStep(sq, r * 9 + c - 1, side, out, capsOnly);
            if (c < COLS - 1) addStep(sq, r * 9 + c + 1, side, out, capsOnly);
          }
          break;
        }
      }
    }
  }

  // ---------- Attack detection ----------
  function attacked(sq, by) {
    const r = (sq / 9) | 0, c = sq - r * 9;
    if (by === 0) {
      if (r + 1 < ROWS) {
        if (c > 0 && board[(r + 1) * 9 + c - 1] === P) return true;
        if (c < COLS - 1 && board[(r + 1) * 9 + c + 1] === P) return true;
      }
      for (let i = 0; i < 8; i++) {
        const nr = r + KNIGHT[i][0], nc = c + KNIGHT[i][1];
        if (inB(nr, nc) && board[nr * 9 + nc] === N) return true;
      }
      for (let i = 0; i < 8; i++) {
        const nr = r + ALL8[i][0], nc = c + ALL8[i][1];
        if (inB(nr, nc)) {
          const t = board[nr * 9 + nc];
          if (t === K || t === G) return true;
        }
      }
      for (let i = 0; i < 4; i++) {
        for (let d = 1; ; d++) {
          const nr = r + ORTHO[i][0] * d, nc = c + ORTHO[i][1] * d;
          if (!inB(nr, nc)) break;
          const t = board[nr * 9 + nc];
          if (t) { if (t === R || (t === Q && d <= 4)) return true; break; }
        }
        for (let d = 1; ; d++) {
          const nr = r + DIAG[i][0] * d, nc = c + DIAG[i][1] * d;
          if (!inB(nr, nc)) break;
          const t = board[nr * 9 + nc];
          if (t) { if (t === B || (t === Q && d <= 4)) return true; break; }
        }
      }
      return false;
    }

    // by Cờ Tướng
    for (let i = 0; i < 4; i++) {
      const dr = ORTHO[i][0], dc = ORTHO[i][1];
      let d = 1, t = 0;
      for (; ; d++) {
        const nr = r + dr * d, nc = c + dc * d;
        if (!inB(nr, nc)) { t = -1; break; }
        t = board[nr * 9 + nc];
        if (t) break;
      }
      if (t <= 0) continue;
      if (t === XR) return true;
      if (t === XK && d === 1 && inPal(r, c)) return true;
      for (d = d + 1; ; d++) {
        const nr = r + dr * d, nc = c + dc * d;
        if (!inB(nr, nc)) break;
        const t2 = board[nr * 9 + nc];
        if (t2) { if (t2 === XC) return true; break; }
      }
    }
    for (let i = 0; i < 8; i++) {
      const h = HORSE[i];
      const hr = r - h[0], hc = c - h[1];
      if (!inB(hr, hc) || board[hr * 9 + hc] !== XH) continue;
      if (board[(hr + h[2]) * 9 + (hc + h[3])] === 0) return true;
    }
    for (let i = 0; i < 4; i++) {
      const dr = DIAG[i][0], dc = DIAG[i][1];
      const er = r - 2 * dr, ec = c - 2 * dc;
      if (inB(er, ec) && board[er * 9 + ec] === XE && board[(r - dr) * 9 + (c - dc)] === 0) return true;
    }
    if (inPal(r, c)) {
      for (let i = 0; i < 4; i++) {
        const ar = r - DIAG[i][0], ac = c - DIAG[i][1];
        if (inB(ar, ac) && board[ar * 9 + ac] === XA) return true;
      }
    }
    if (r - 1 >= 0 && board[(r - 1) * 9 + c] === XP) return true;
    if (r >= 5) {
      if (c > 0 && board[r * 9 + c - 1] === XP) return true;
      if (c < COLS - 1 && board[r * 9 + c + 1] === XP) return true;
    }
    return false;
  }

  function facing() {
    const a = kingSq[0], b = kingSq[1];
    if (a % 9 !== b % 9) return false;
    const hi = Math.max(a, b);
    for (let s = Math.min(a, b) + 9; s < hi; s += 9) if (board[s]) return false;
    return true;
  }

  function illegalFor(side) {
    return attacked(kingSq[side], 1 - side) || facing();
  }

  // ---------- Make / Unmake ----------
  function make(m) {
    const from = m & 127, to = (m >> 7) & 127, promo = m >> 14;
    const p = board[from], cap = board[to];
    const np = promo || p;
    hash ^= Z[from * 16 + p];
    if (cap) hash ^= Z[to * 16 + cap];
    hash ^= Z[to * 16 + np];
    hash ^= ZSIDE;
    board[to] = np;
    board[from] = 0;
    if (p === K) kingSq[0] = to;
    else if (p === XK) kingSq[1] = to;
    return cap;
  }

  function unmake(m, cap) {
    const from = m & 127, to = (m >> 7) & 127, promo = m >> 14;
    const np = board[to];
    const p = promo ? (np < 8 ? P : XP) : np;
    hash ^= ZSIDE;
    hash ^= Z[to * 16 + np];
    if (cap) hash ^= Z[to * 16 + cap];
    hash ^= Z[from * 16 + p];
    board[from] = p;
    board[to] = cap;
    if (p === K) kingSq[0] = from;
    else if (p === XK) kingSq[1] = from;
  }

  // ---------- Evaluation (centipawns, từ góc nhìn `side`) ----------
  function evaluate(side) {
    let s = 0;
    for (let sq = 0; sq < SQ; sq++) {
      const p = board[sq];
      if (p === 0) continue;
      const r = (sq / 9) | 0, c = sq - r * 9;
      const centr = (4 - Math.abs(c - 4)) + (4.5 - Math.abs(r - 4.5));
      switch (p) {
        case P: s += 100 + (8 - r) * 10 + (c >= 2 && c <= 6 ? 6 : 0) + (r <= 2 ? 40 : 0); break;
        case N: s += 300 + centr * 6; break;
        case B: s += 350 + centr * 2; break;
        case R: s += 500; break;
        case Q: s += 750 + centr * 2; break;
        case G: s += 250 + (r >= 8 ? 10 : 0); break;
        case K: s += r >= 8 ? 20 : -12 * (8 - r); break;
        case XP: s -= 100 + (r >= 5 ? 90 + (r - 5) * 10 + (4 - Math.abs(c - 4)) * 6 : r * 5); break;
        case XH: s -= 350 + centr * 6; break;
        case XE: s -= 250; break;
        case XA: s -= 200; break;
        case XR: s -= 500; break;
        case XC: s -= 450 + (r <= 2 ? 5 : 0); break;
        case XK: s -= r === 0 ? 10 : 0; break;
      }
    }
    s = side === 0 ? s : -s;
    return s + 10; // tempo
  }

  // ---------- Move ordering ----------
  function moveScore(m, ttm, ply) {
    if (m === ttm) return 1 << 30;
    const from = m & 127, to = (m >> 7) & 127, cap = board[to];
    if (cap) return 1000000 + VAL[cap] * 16 - (VAL[board[from]] >> 3);
    if (m >> 14) return 900000;
    const kp = (ply < 127 ? ply : 127) * 2;
    if (killers[kp] === m) return 800000;
    if (killers[kp + 1] === m) return 790000;
    const h = histTab[from * SQ + to];
    return h < 700000 ? h : 700000;
  }

  function pickNext(moves, scores, i) {
    let bi = i, bs = scores[i];
    for (let j = i + 1; j < moves.length; j++) {
      if (scores[j] > bs) { bs = scores[j]; bi = j; }
    }
    if (bi !== i) {
      let t = moves[i]; moves[i] = moves[bi]; moves[bi] = t;
      t = scores[i]; scores[i] = scores[bi]; scores[bi] = t;
    }
  }

  function checkTime() {
    if ((++nodes & 2047) === 0 && Date.now() > stopTime) stopped = true;
  }

  // ---------- Search ----------
  function quiesce(alpha, beta, ply, side, qd) {
    checkTime();
    if (stopped) return 0;
    const stand = evaluate(side);
    if (qd >= 8) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;

    const moves = [];
    gen(side, moves, true);
    const scores = moves.map((m) => moveScore(m, 0, ply));
    for (let i = 0; i < moves.length; i++) {
      pickNext(moves, scores, i);
      const m = moves[i];
      const cap = make(m);
      if (illegalFor(side)) { unmake(m, cap); continue; }
      const score = -quiesce(-beta, -alpha, ply + 1, 1 - side, qd + 1);
      unmake(m, cap);
      if (stopped) return 0;
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(depth, alpha, beta, ply, side) {
    checkTime();
    if (stopped) return 0;

    const inChk = attacked(kingSq[side], 1 - side);
    if (inChk && ply < 40) depth++;
    if (depth <= 0) return quiesce(alpha, beta, ply, side, 0);

    const idx = hash & TT_MASK;
    let ttm = 0;
    if (ttKey[idx] === hash) {
      ttm = ttMove[idx];
      if (ttDepth[idx] >= depth) {
        let sc = ttScore[idx];
        if (sc > MATE_BOUND) sc -= ply; else if (sc < -MATE_BOUND) sc += ply;
        const f = ttFlag[idx];
        if (f === 0) return sc;
        if (f === 1 && sc >= beta) return sc;
        if (f === 2 && sc <= alpha) return sc;
      }
    }

    const moves = [];
    gen(side, moves, false);
    const scores = moves.map((m) => moveScore(m, ttm, ply));
    const alpha0 = alpha;
    let best = -INF, bestMove = 0, legal = 0;

    for (let i = 0; i < moves.length; i++) {
      pickNext(moves, scores, i);
      const m = moves[i];
      const cap = make(m);
      if (illegalFor(side)) { unmake(m, cap); continue; }
      legal++;
      const quiet = !cap && !(m >> 14);
      let score;
      if (legal === 1) {
        score = -negamax(depth - 1, -beta, -alpha, ply + 1, 1 - side);
      } else {
        let red = 0;
        if (depth >= 3 && legal > 4 && quiet && !inChk) red = legal > 12 ? 2 : 1;
        score = -negamax(depth - 1 - red, -alpha - 1, -alpha, ply + 1, 1 - side);
        if (score > alpha && (red > 0 || score < beta)) {
          score = -negamax(depth - 1, -beta, -alpha, ply + 1, 1 - side);
        }
      }
      unmake(m, cap);
      if (stopped) return 0;

      if (score > best) { best = score; bestMove = m; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (quiet) {
          const kp = (ply < 127 ? ply : 127) * 2;
          if (killers[kp] !== m) { killers[kp + 1] = killers[kp]; killers[kp] = m; }
          histTab[(m & 127) * SQ + ((m >> 7) & 127)] += depth * depth;
        }
        break;
      }
    }

    if (legal === 0) return -MATE + ply; // bị chiếu bí hoặc hết nước = thua (giống luật game)

    let store = best;
    if (store > MATE_BOUND) store += ply; else if (store < -MATE_BOUND) store -= ply;
    ttKey[idx] = hash;
    ttMove[idx] = bestMove;
    ttScore[idx] = store;
    ttDepth[idx] = depth;
    ttFlag[idx] = best <= alpha0 ? 2 : best >= beta ? 1 : 0;
    return best;
  }

  function decode(m, s) {
    const from = m & 127, to = (m >> 7) & 127, promo = m >> 14;
    const fr = (from / 9) | 0, tr = (to / 9) | 0;
    return { fromR: fr, fromC: from - fr * 9, toR: tr, toC: to - tr * 9, promo, s };
  }

  /**
   * params: { board: number[90], side: 0|1, maxDepth, timeMs, margin }
   * margin > 0: các nước trong khoảng [best - margin, best] được chấm điểm chính xác
   * (dùng cho độ "ngẫu nhiên có kiểm soát" của cấp thấp và cho Gemini chọn).
   */
  function search(params) {
    load(params.board, params.side);
    const side = params.side;
    const margin = params.margin | 0;
    stopTime = Date.now() + (params.timeMs || 1000);
    stopped = false;
    nodes = 0;
    killers.fill(0);
    histTab.fill(0);

    const pseudo = [];
    gen(side, pseudo, false);
    const legalMoves = [];
    for (const m of pseudo) {
      const cap = make(m);
      if (!illegalFor(side)) legalMoves.push(m);
      unmake(m, cap);
    }
    if (legalMoves.length === 0) return { moves: [], depth: 0, nodes: 0 };

    const initScores = legalMoves.map((m) => moveScore(m, 0, 0));
    for (let i = 0; i < legalMoves.length; i++) pickNext(legalMoves, initScores, i);

    let order = legalMoves.map((m) => ({ m, s: null }));
    let depthDone = 0;

    for (let depth = 1; depth <= (params.maxDepth || 4); depth++) {
      let best = -INF;
      const results = [];
      for (let i = 0; i < order.length; i++) {
        const m = order[i].m;
        const cap = make(m);
        let score;
        if (i === 0) {
          score = -negamax(depth - 1, -INF, INF, 1, 1 - side);
        } else {
          const lower = best - margin;
          score = -negamax(depth - 1, -lower - 1, -lower, 1, 1 - side);
          if (score > lower && !stopped) score = -negamax(depth - 1, -INF, -lower, 1, 1 - side);
        }
        unmake(m, cap);
        if (stopped) break;
        results.push({ m, s: score });
        if (score > best) best = score;
      }

      if (stopped && depth > 1) break; // bỏ vòng chưa xong, giữ kết quả độ sâu trước

      results.sort((a, b) => b.s - a.s);
      const seen = new Set(results.map((x) => x.m));
      order = results.concat(order.filter((o) => !seen.has(o.m)).map((o) => ({ m: o.m, s: null })));
      depthDone = depth;
      if (stopped || Math.abs(best) > MATE_BOUND) break;
    }

    return {
      moves: order.map((o) => decode(o.m, o.s)),
      depth: depthDone,
      nodes,
    };
  }

  const api = { search };

  // Khởi động trong Web Worker
  if (typeof window === 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    self.onmessage = (e) => {
      const { id, params } = e.data || {};
      self.postMessage({ id, result: search(params) });
    };
  }

  return api;
}
