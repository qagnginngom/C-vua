/*
 * Đông Tây Đối Quyết — Engine đa thể loại (Cờ Lai 9x10, Cờ Vua Thuần 8x8, Cờ Tướng Thuần 9x10)
 * Negamax + Alpha-Beta + Iterative Deepening + Null-Move Pruning
 * + Quiescence Search + Transposition Table + Killer/History + LMR + Chống lặp nước
 */
function DTDQ_ENGINE_SOURCE() {
  'use strict';

  const MAX_SQ = 90;
  let ROWS = 10, COLS = 9, SQ = 90;
  let VARIANT = 'hybrid'; // 'hybrid' | 'chess' | 'xiangqi'

  // Side 0 = codes 1..7, Side 1 = codes 9..15
  // Hybrid:  1:K 2:Q 3:R 4:B 5:N 6:G 7:P  |  9:k 10:a 11:e 12:h 13:r 14:c 15:p
  // Chess:   1:K 2:Q 3:R 4:B 5:N     7:P  |  9:K 10:Q 11:R 12:B 13:N      15:P
  // Xiangqi: 1:k 2:a 3:e 4:h 5:r 6:c 7:p  |  9:k 10:a 11:e 12:h 13:r 14:c 15:p

  const VAL = new Int32Array(16);
  const MATE = 100000, INF = 1000000, MATE_BOUND = MATE - 1000;

  const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ALL8 = ORTHO.concat(DIAG);
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const HORSE = [
    [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
    [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1],
  ];

  const board = new Int8Array(MAX_SQ);
  const kingSq = [0, 0];
  let hash = 0;

  let seed = 0x2545f491;
  function rnd() {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return seed | 0;
  }
  const Z = new Int32Array(MAX_SQ * 16);
  for (let i = 0; i < Z.length; i++) Z[i] = rnd();
  const ZSIDE = rnd();

  const TT_SIZE = 1 << 20, TT_MASK = TT_SIZE - 1;
  const ttKey = new Int32Array(TT_SIZE);
  const ttMove = new Int32Array(TT_SIZE);
  const ttScore = new Int32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE);
  const ttFlag = new Int8Array(TT_SIZE);

  const killers = new Int32Array(256);
  const histTab = new Int32Array(MAX_SQ * MAX_SQ);
  const repStack = new Int32Array(256);
  let repTop = 0;
  let rootHistorySet = null;

  let nodes = 0, stopTime = 0, stopped = false;

  const sideOf = (p) => (p === 0 ? -1 : p < 8 ? 0 : 1);
  const inB = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
  const inPalTop = (r, c) => r >= 0 && r <= 2 && c >= 3 && c <= 5;
  const inPalBot = (r, c) => r >= 7 && r <= 9 && c >= 3 && c <= 5;
  const inAdvTop = (r, c) =>
    VARIANT === 'hybrid'
      ? (r >= 0 && r <= 2 && c >= 2 && c <= 6)
      : (r >= 0 && r <= 2 && c >= 3 && c <= 5);
  const inGuardZone = (r, c) => r >= 8 && r <= 9 && c >= 3 && c <= 5;

  function configureVariant(v) {
    const nv = v === 'chess' || v === 'xiangqi' ? v : 'hybrid';
    if (nv !== VARIANT) {
      VARIANT = nv;
      ttKey.fill(0);
      histTab.fill(0);
    }
    ROWS = VARIANT === 'chess' ? 8 : 10;
    COLS = VARIANT === 'chess' ? 8 : 9;
    SQ = ROWS * COLS;

    VAL.fill(0);
    if (VARIANT === 'hybrid') {
      VAL[2] = 450; VAL[3] = 550; VAL[4] = 250; VAL[5] = 400; VAL[6] = 300; VAL[7] = 140;
      VAL[10] = 100; VAL[11] = 200; VAL[12] = 300; VAL[13] = 500; VAL[14] = 450; VAL[15] = 100;
    } else if (VARIANT === 'chess') {
      VAL[2] = 900; VAL[3] = 500; VAL[4] = 330; VAL[5] = 320; VAL[7] = 100;
      VAL[10] = 900; VAL[11] = 500; VAL[12] = 330; VAL[13] = 320; VAL[15] = 100;
    } else {
      // Pure Xiangqi
      VAL[2] = 200; VAL[3] = 220; VAL[4] = 400; VAL[5] = 900; VAL[6] = 450; VAL[7] = 100;
      VAL[10] = 200; VAL[11] = 220; VAL[12] = 400; VAL[13] = 900; VAL[14] = 450; VAL[15] = 100;
    }
  }

  function computeHash(codes, side) {
    let h = 0;
    for (let i = 0; i < SQ; i++) {
      const p = codes[i] | 0;
      if (p) h ^= Z[i * 16 + p];
    }
    if (side === 1) h ^= ZSIDE;
    return h;
  }

  function load(codes, side, prevHashes) {
    hash = 0;
    for (let i = 0; i < SQ; i++) {
      const p = codes[i] | 0;
      board[i] = p;
      if (p) hash ^= Z[i * 16 + p];
      if (p === 1) kingSq[0] = i;
      else if (p === 9) kingSq[1] = i;
    }
    if (side === 1) hash ^= ZSIDE;
    repTop = 0;
    repStack[repTop++] = hash;
    rootHistorySet = new Set();
    if (Array.isArray(prevHashes)) {
      for (let i = 0; i < prevHashes.length; i++) {
        rootHistorySet.add(computeHash(prevHashes[i].codes, prevHashes[i].side));
      }
    }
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

  function slide(from, r, c, dirs, maxSteps, side, out, capsOnly) {
    for (let i = 0; i < dirs.length; i++) {
      const dr = dirs[i][0], dc = dirs[i][1];
      for (let s = 1; s <= maxSteps; s++) {
        const nr = r + dr * s, nc = c + dc * s;
        if (!inB(nr, nc)) break;
        const to = nr * COLS + nc, t = board[to];
        if (t === 0) {
          if (!capsOnly) out.push(from | (to << 7));
        } else {
          if (sideOf(t) !== side) out.push(from | (to << 7));
          break;
        }
      }
    }
  }

  function genChessPiece(sq, r, c, kind, side, out, capsOnly, unlimitedQB) {
    const maxQDiag = unlimitedQB ? 10 : 2;
    const maxQOrtho = unlimitedQB ? 10 : 1;
    const maxB = unlimitedQB ? 10 : 2;
    if (kind === 1 || kind === 6) {
      for (let i = 0; i < 8; i++) {
        const nr = r + ALL8[i][0], nc = c + ALL8[i][1];
        if (inB(nr, nc)) addStep(sq, nr * COLS + nc, side, out, capsOnly);
      }
    } else if (kind === 2) {
      slide(sq, r, c, DIAG, maxQDiag, side, out, capsOnly);
      slide(sq, r, c, ORTHO, maxQOrtho, side, out, capsOnly);
    } else if (kind === 3) {
      slide(sq, r, c, ORTHO, 10, side, out, capsOnly);
    } else if (kind === 4) {
      slide(sq, r, c, DIAG, maxB, side, out, capsOnly);
    } else if (kind === 5) {
      for (let i = 0; i < 8; i++) {
        const nr = r + KNIGHT[i][0], nc = c + KNIGHT[i][1];
        if (inB(nr, nc)) addStep(sq, nr * COLS + nc, side, out, capsOnly);
      }
    } else if (kind === 7) {
      const dir = side === 0 ? -1 : 1;
      const canDouble = VARIANT === 'chess' && r === (side === 0 ? 6 : 1);
      const promoRow = side === 0 ? 0 : ROWS - 1;
      const nr = r + dir;
      if (!inB(nr, c)) return;
      const pushPawn = (to) => {
        const base = sq | (to << 7);
        if (nr !== promoRow) { out.push(base); return; }
        const off = side === 0 ? 0 : 8;
        if (VARIANT === 'chess') {
          out.push(base | ((2 + off) << 14));
          out.push(base | ((3 + off) << 14));
          out.push(base | ((5 + off) << 14));
          out.push(base | ((4 + off) << 14));
        } else {
          out.push(base | (3 << 14));
          out.push(base | (5 << 14));
          out.push(base | (4 << 14));
        }
      };
      if (!capsOnly && board[nr * COLS + c] === 0) {
        pushPawn(nr * COLS + c);
        if (canDouble && board[(r + dir * 2) * COLS + c] === 0) {
          out.push(sq | (((r + dir * 2) * COLS + c) << 7));
        }
      }
      for (let dc = -1; dc <= 1; dc += 2) {
        const nc = c + dc;
        if (nc < 0 || nc >= COLS) continue;
        const t = board[nr * COLS + nc];
        if (t && sideOf(t) !== side) pushPawn(nr * COLS + nc);
      }
    }
  }

  function genXiangqiPiece(sq, r, c, kind, side, out, capsOnly, elephantCanCross, canPromote) {
    // kind: 1=k, 2=a, 3=e, 4=h, 5=r, 6=c, 7=p
    const inPal = side === 1 ? inPalTop : inPalBot;
    if (kind === 1) {
      const kDirs = VARIANT === 'hybrid' ? ALL8 : ORTHO;
      for (let i = 0; i < kDirs.length; i++) {
        const nr = r + kDirs[i][0], nc = c + kDirs[i][1];
        if (inPal(nr, nc)) addStep(sq, nr * COLS + nc, side, out, capsOnly);
      }
    } else if (kind === 2) {
      const inAdv = side === 1 ? inAdvTop : inPalBot;
      for (let i = 0; i < 4; i++) {
        const nr = r + DIAG[i][0], nc = c + DIAG[i][1];
        if (inAdv(nr, nc)) addStep(sq, nr * COLS + nc, side, out, capsOnly);
      }
    } else if (kind === 3) {
      if (VARIANT === 'hybrid') {
        slide(sq, r, c, DIAG, 2, side, out, capsOnly);
      } else {
        for (let i = 0; i < 4; i++) {
          const dr = DIAG[i][0], dc = DIAG[i][1];
          const nr = r + 2 * dr, nc = c + 2 * dc;
          if (!inB(nr, nc)) continue;
          if (!elephantCanCross && (side === 1 ? nr > 4 : nr < 5)) continue;
          if (board[(r + dr) * COLS + (c + dc)] === 0) addStep(sq, nr * COLS + nc, side, out, capsOnly);
        }
      }
    } else if (kind === 4) {
      for (let i = 0; i < 8; i++) {
        const h = HORSE[i];
        const lr = r + h[2], lc = c + h[3];
        if (!inB(lr, lc) || board[lr * COLS + lc] !== 0) continue;
        const nr = r + h[0], nc = c + h[1];
        if (inB(nr, nc)) addStep(sq, nr * COLS + nc, side, out, capsOnly);
      }
    } else if (kind === 5) {
      slide(sq, r, c, ORTHO, 10, side, out, capsOnly);
    } else if (kind === 6) {
      for (let i = 0; i < 4; i++) {
        const dr = ORTHO[i][0], dc = ORTHO[i][1];
        let jumped = false;
        for (let s = 1; s < 10; s++) {
          const nr = r + dr * s, nc = c + dc * s;
          if (!inB(nr, nc)) break;
          const to = nr * COLS + nc, t = board[to];
          if (!jumped) {
            if (t === 0) { if (!capsOnly) out.push(sq | (to << 7)); }
            else jumped = true;
          } else if (t) {
            if (sideOf(t) !== side) out.push(sq | (to << 7));
            break;
          }
        }
      }
    } else if (kind === 7) {
      const dir = side === 1 ? 1 : -1;
      const crossed = side === 1 ? r >= 5 : r <= 4;
      const nr = r + dir;
      if (inB(nr, c)) {
        const to = nr * COLS + c, t = board[to];
        if (t === 0 ? !capsOnly : sideOf(t) !== side) {
          if (canPromote && nr === ROWS - 1) {
            out.push(sq | (to << 7) | (14 << 14));
            out.push(sq | (to << 7) | (12 << 14));
          } else {
            out.push(sq | (to << 7));
          }
        }
      }
      if (crossed) {
        if (c > 0) addStep(sq, r * COLS + c - 1, side, out, capsOnly);
        if (c < COLS - 1) addStep(sq, r * COLS + c + 1, side, out, capsOnly);
      }
    }
  }

  function gen(side, out, capsOnly) {
    for (let sq = 0; sq < SQ; sq++) {
      const p = board[sq];
      if (p === 0 || sideOf(p) !== side) continue;
      const r = (sq / COLS) | 0, c = sq - r * COLS;
      const kind = p > 8 ? p - 8 : p;
      if (VARIANT === 'chess') {
        genChessPiece(sq, r, c, kind, side, out, capsOnly, true);
      } else if (VARIANT === 'xiangqi') {
        genXiangqiPiece(sq, r, c, kind, side, out, capsOnly, false, false);
      } else {
        if (side === 0) genChessPiece(sq, r, c, kind, 0, out, capsOnly, false);
        else genXiangqiPiece(sq, r, c, kind, 1, out, capsOnly, true, true);
      }
    }
  }

  // ---------- Attack detection ----------
  function attackedByChess(sq, by, unlimitedQB) {
    const r = (sq / COLS) | 0, c = sq - r * COLS;
    const off = by === 0 ? 0 : 8;
    const K = 1 + off, Q = 2 + off, R = 3 + off, B = 4 + off, N = 5 + off, G = 6 + off, P = 7 + off;
    const maxQDiag = unlimitedQB ? 10 : 2;
    const maxQOrtho = unlimitedQB ? 10 : 1;
    const maxB = unlimitedQB ? 10 : 2;

    const pr = by === 0 ? r + 1 : r - 1;
    if (inB(pr, c)) {
      if (c > 0 && board[pr * COLS + c - 1] === P) return true;
      if (c < COLS - 1 && board[pr * COLS + c + 1] === P) return true;
    }
    for (let i = 0; i < 8; i++) {
      const nr = r + KNIGHT[i][0], nc = c + KNIGHT[i][1];
      if (inB(nr, nc) && board[nr * COLS + nc] === N) return true;
    }
    for (let i = 0; i < 8; i++) {
      const nr = r + ALL8[i][0], nc = c + ALL8[i][1];
      if (inB(nr, nc)) {
        const t = board[nr * COLS + nc];
        if (t === K || (VARIANT === 'hybrid' && t === G)) return true;
      }
    }
    for (let i = 0; i < 4; i++) {
      for (let d = 1; ; d++) {
        const nr = r + ORTHO[i][0] * d, nc = c + ORTHO[i][1] * d;
        if (!inB(nr, nc)) break;
        const t = board[nr * COLS + nc];
        if (t) { if (t === R || (t === Q && d <= maxQOrtho)) return true; break; }
      }
      for (let d = 1; ; d++) {
        const nr = r + DIAG[i][0] * d, nc = c + DIAG[i][1] * d;
        if (!inB(nr, nc)) break;
        const t = board[nr * COLS + nc];
        if (t) { if ((t === B && d <= maxB) || (t === Q && d <= maxQDiag)) return true; break; }
      }
    }
    return false;
  }

  function attackedByXiangqi(sq, by, elephantCanCross) {
    const r = (sq / COLS) | 0, c = sq - r * COLS;
    const off = by === 0 ? 0 : 8;
    const XK = 1 + off, XA = 2 + off, XE = 3 + off, XH = 4 + off, XR = 5 + off, XC = 6 + off, XP = 7 + off;
    const inPal = by === 1 ? inPalTop : inPalBot;

    for (let i = 0; i < 4; i++) {
      const dr = ORTHO[i][0], dc = ORTHO[i][1];
      let d = 1, t = 0;
      for (; ; d++) {
        const nr = r + dr * d, nc = c + dc * d;
        if (!inB(nr, nc)) { t = -1; break; }
        t = board[nr * COLS + nc];
        if (t) break;
      }
      if (t <= 0) continue;
      if (t === XR) return true;
      if (t === XK && d === 1 && inPal(r, c)) return true;
      for (d = d + 1; ; d++) {
        const nr = r + dr * d, nc = c + dc * d;
        if (!inB(nr, nc)) break;
        const t2 = board[nr * COLS + nc];
        if (t2) { if (t2 === XC) return true; break; }
      }
    }
    for (let i = 0; i < 8; i++) {
      const h = HORSE[i];
      const hr = r - h[0], hc = c - h[1];
      if (!inB(hr, hc) || board[hr * COLS + hc] !== XH) continue;
      if (board[(hr + h[2]) * COLS + (hc + h[3])] === 0) return true;
    }
    for (let i = 0; i < 4; i++) {
      const dr = DIAG[i][0], dc = DIAG[i][1];
      if (VARIANT === 'hybrid') {
        for (let d = 1; d <= 2; d++) {
          const nr = r + dr * d, nc = c + dc * d;
          if (!inB(nr, nc)) break;
          const t = board[nr * COLS + nc];
          if (t) { if (t === XE) return true; break; }
        }
      } else {
        const er = r - 2 * dr, ec = c - 2 * dc;
        if (!inB(er, ec) || board[er * COLS + ec] !== XE) continue;
        if (!elephantCanCross && (by === 1 ? r > 4 : r < 5)) continue;
        if (board[(r - dr) * COLS + (c - dc)] === 0) return true;
      }
    }
    const inAdv = by === 1 ? inAdvTop : inPalBot;
    if (inAdv(r, c)) {
      for (let i = 0; i < 4; i++) {
        const ar = r - DIAG[i][0], ac = c - DIAG[i][1];
        if (inB(ar, ac)) {
          const at = board[ar * COLS + ac];
          if (at === XA || (VARIANT === 'hybrid' && at === XK && inPal(r, c))) return true;
        }
      }
    }
    const pr = by === 1 ? r - 1 : r + 1;
    if (inB(pr, c) && board[pr * COLS + c] === XP) return true;
    const crossed = by === 1 ? r >= 5 : r <= 4;
    if (crossed) {
      if (c > 0 && board[r * COLS + c - 1] === XP) return true;
      if (c < COLS - 1 && board[r * COLS + c + 1] === XP) return true;
    }
    return false;
  }

  function attacked(sq, by) {
    if (VARIANT === 'chess') return attackedByChess(sq, by, true);
    if (VARIANT === 'xiangqi') return attackedByXiangqi(sq, by, false);
    return by === 0 ? attackedByChess(sq, 0, false) : attackedByXiangqi(sq, 1, true);
  }

  function facing() {
    if (VARIANT === 'chess') return false;
    const a = kingSq[0], b = kingSq[1];
    if (a % COLS !== b % COLS) return false;
    const hi = Math.max(a, b);
    for (let s = Math.min(a, b) + COLS; s < hi; s += COLS) if (board[s]) return false;
    return true;
  }

  function illegalFor(side) {
    return attacked(kingSq[side], 1 - side) || facing();
  }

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
    if (p === 1) kingSq[0] = to;
    else if (p === 9) kingSq[1] = to;
    return cap;
  }

  function unmake(m, cap) {
    const from = m & 127, to = (m >> 7) & 127, promo = m >> 14;
    const np = board[to];
    const p = promo ? (np < 8 ? 7 : 15) : np;
    hash ^= ZSIDE;
    hash ^= Z[to * 16 + np];
    if (cap) hash ^= Z[to * 16 + cap];
    hash ^= Z[from * 16 + p];
    board[from] = p;
    board[to] = cap;
    if (p === 1) kingSq[0] = from;
    else if (p === 9) kingSq[1] = from;
  }

  // ---------- Evaluation ----------
  function evaluate(side) {
    let s = 0;
    const kr0 = (kingSq[0] / COLS) | 0, kc0 = kingSq[0] - kr0 * COLS;
    const kr1 = (kingSq[1] / COLS) | 0, kc1 = kingSq[1] - kr1 * COLS;

    for (let sq = 0; sq < SQ; sq++) {
      const p = board[sq];
      if (p === 0) continue;
      const r = (sq / COLS) | 0, c = sq - r * COLS;
      const pSide = p < 8 ? 0 : 1;
      const kind = p < 8 ? p : p - 8;
      const midC = (COLS - 1) / 2;
      const centerC = midC - Math.abs(c - midC);
      const centerR = (ROWS - 1) / 2 - Math.abs(r - (ROWS - 1) / 2);

      let v = VAL[p];
      if (VARIANT === 'chess') {
        if (kind === 7) v += (pSide === 0 ? 6 - r : r - 1) * 14 + centerC * 5;
        else if (kind === 5) v += centerC * 12 + centerR * 10;
        else if (kind === 4) v += centerC * 7 + centerR * 6;
        else if (kind === 3) v += centerC * 4 + (pSide === 0 ? (r <= 1 ? 20 : 0) : (r >= 6 ? 20 : 0));
        else if (kind === 2) v += centerC * 4 + centerR * 4;
        else if (kind === 1) v += (pSide === 0 ? (r === 7 ? 20 : -12 * (7 - r)) : (r === 0 ? 20 : -12 * r));
      } else if (VARIANT === 'xiangqi') {
        const crossed = pSide === 0 ? r <= 4 : r >= 5;
        if (kind === 7) v += crossed ? 95 + centerC * 10 + (pSide === 0 ? (4 - r) * 12 : (r - 5) * 12) : 0;
        else if (kind === 4) v += centerC * 10 + centerR * 8;
        else if (kind === 6) v += (c === 4 ? 28 : centerC * 6) + (c === (pSide === 0 ? kc1 : kc0) ? 20 : 0);
        else if (kind === 5) v += centerC * 6 + (c === (pSide === 0 ? kc1 : kc0) ? 20 : 0);
        else if (kind === 2) v += (c === 4 ? 12 : 0);
      } else {
        // Hybrid
        if (pSide === 0) {
          if (kind === 7) v += (8 - r) * 14 + centerC * 4 + (r <= 2 ? (3 - r) * 35 : 0);
          else if (kind === 5) v += centerC * 10 + centerR * 8;
          else if (kind === 4) v += centerC * 8 + centerR * 7;
          else if (kind === 3) v += centerC * 4 + (c === kc1 ? 18 : 0);
          else if (kind === 2) v += centerC * 7 + centerR * 9;
          else if (kind === 1) v += r >= 8 ? 24 : -18 * (8 - r);
        } else {
          if (kind === 7) v += r >= 5 ? 85 + (r - 5) * 18 + centerC * 9 : r * 6;
          else if (kind === 4) v += centerC * 10 + centerR * 8;
          else if (kind === 6) v += (c === 4 ? 26 : centerC * 5) + (c === kc0 ? 24 : 0);
          else if (kind === 5) v += centerC * 4 + (c === kc0 ? 18 : 0);
          else if (kind === 3) v += r >= 5 ? 18 : 6;
        }
      }
      s += pSide === 0 ? v : -v;
    }

    s = side === 0 ? s : -s;
    return s + 12;
  }

  function hasNonPawnMaterial(side) {
    for (let sq = 0; sq < SQ; sq++) {
      const p = board[sq];
      if (p === 0 || sideOf(p) !== side) continue;
      const kind = p < 8 ? p : p - 8;
      if (kind !== 1 && kind !== 7) return true;
    }
    return false;
  }

  function isRepetition() {
    if (rootHistorySet && rootHistorySet.has(hash)) return true;
    for (let i = repTop - 2; i >= 0; i -= 2) {
      if (repStack[i] === hash) return true;
    }
    return false;
  }

  function moveScore(m, ttm, ply) {
    if (m === ttm) return 1 << 30;
    const from = m & 127, to = (m >> 7) & 127, cap = board[to];
    if (cap) return 1000000 + VAL[cap] * 16 - (VAL[board[from]] >> 3);
    if (m >> 14) return 900000;
    const kp = (ply < 127 ? ply : 127) * 2;
    if (killers[kp] === m) return 800000;
    if (killers[kp + 1] === m) return 790000;
    const h = histTab[from * MAX_SQ + to];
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

  function quiesce(alpha, beta, ply, side, qd) {
    checkTime();
    if (stopped) return 0;
    const stand = evaluate(side);
    if (qd >= 10) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;

    const moves = [];
    gen(side, moves, true);
    const scores = moves.map((m) => moveScore(m, 0, ply));
    for (let i = 0; i < moves.length; i++) {
      pickNext(moves, scores, i);
      const m = moves[i];
      const capVal = VAL[board[(m >> 7) & 127]];
      if (stand + capVal + 200 < alpha && !(m >> 14)) continue;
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

  function negamax(depth, alpha, beta, ply, side, allowNull) {
    checkTime();
    if (stopped) return 0;
    if (ply > 0 && isRepetition()) return 0;

    const inChk = attacked(kingSq[side], 1 - side);
    if (inChk && ply < 48) depth++;
    if (depth <= 0) return quiesce(alpha, beta, ply, side, 0);

    const idx = hash & TT_MASK;
    let ttm = 0;
    const isPv = beta - alpha > 1;
    if (ttKey[idx] === hash) {
      ttm = ttMove[idx];
      if (!isPv && ttDepth[idx] >= depth) {
        let sc = ttScore[idx];
        if (sc > MATE_BOUND) sc -= ply; else if (sc < -MATE_BOUND) sc += ply;
        const f = ttFlag[idx];
        if (f === 0) return sc;
        if (f === 1 && sc >= beta) return sc;
        if (f === 2 && sc <= alpha) return sc;
      }
    }

    if (allowNull && !isPv && !inChk && depth >= 3 && hasNonPawnMaterial(side)) {
      hash ^= ZSIDE;
      const R_RED = depth >= 6 ? 3 : 2;
      const nullScore = -negamax(depth - 1 - R_RED, -beta, -beta + 1, ply + 1, 1 - side, false);
      hash ^= ZSIDE;
      if (stopped) return 0;
      if (nullScore >= beta && nullScore < MATE_BOUND) return beta;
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
      repStack[repTop++] = hash;
      legal++;
      const quiet = !cap && !(m >> 14);
      let score;
      if (legal === 1) {
        score = -negamax(depth - 1, -beta, -alpha, ply + 1, 1 - side, true);
      } else {
        let red = 0;
        if (depth >= 3 && legal > 3 && quiet && !inChk) {
          red = legal > 14 ? 2 : 1;
          if (depth >= 6 && legal > 24) red = 3;
        }
        score = -negamax(depth - 1 - red, -alpha - 1, -alpha, ply + 1, 1 - side, true);
        if (score > alpha && (red > 0 || score < beta)) {
          score = -negamax(depth - 1, -beta, -alpha, ply + 1, 1 - side, true);
        }
      }
      repTop--;
      unmake(m, cap);
      if (stopped) return 0;

      if (score > best) { best = score; bestMove = m; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (quiet) {
          const kp = (ply < 127 ? ply : 127) * 2;
          if (killers[kp] !== m) { killers[kp + 1] = killers[kp]; killers[kp] = m; }
          histTab[(m & 127) * MAX_SQ + ((m >> 7) & 127)] += depth * depth;
        }
        break;
      }
    }

    if (legal === 0) return -MATE + ply;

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
    const fr = (from / COLS) | 0, tr = (to / COLS) | 0;
    return { fromR: fr, fromC: from - fr * COLS, toR: tr, toC: to - tr * COLS, promo, s };
  }

  function search(params) {
    configureVariant(params.variant);
    load(params.board, params.side, params.history);
    const side = params.side;
    const margin = params.margin | 0;
    stopTime = Date.now() + (params.timeMs || 1000);
    stopped = false;
    nodes = 0;
    killers.fill(0);
    for (let i = 0; i < histTab.length; i++) histTab[i] >>= 2;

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

    for (let depth = 1; depth <= (params.maxDepth || 6); depth++) {
      let best = -INF;
      const results = [];
      for (let i = 0; i < order.length; i++) {
        const m = order[i].m;
        const cap = make(m);
        repStack[repTop++] = hash;
        let score;
        if (i === 0) {
          score = -negamax(depth - 1, -INF, INF, 1, 1 - side, true);
        } else {
          const lower = best - margin;
          score = -negamax(depth - 1, -lower - 1, -lower, 1, 1 - side, true);
          if (score > lower && !stopped) score = -negamax(depth - 1, -INF, -lower, 1, 1 - side, true);
        }
        repTop--;
        unmake(m, cap);
        if (stopped) break;
        results.push({ m, s: score });
        if (score > best) best = score;
      }

      if (stopped && depth > 1) break;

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

  if (typeof window === 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    self.onmessage = (e) => {
      const { id, params } = e.data || {};
      self.postMessage({ id, result: search(params) });
    };
  }

  return api;
}
