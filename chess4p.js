// ===================== Cờ Vua 4 Người (14x14 Online + Bot) =====================
(() => {
  'use strict';

  const SIZE = 14;
  const PEER4P_PREFIX = 'dtdq-4p-';
  const PLAYERS = [
    { id: 0, name: 'Đỏ (Dưới)', icon: '🔴', color: '#ef4444' },
    { id: 1, name: 'Xanh dương (Trái)', icon: '🔵', color: '#3b82f6' },
    { id: 2, name: 'Vàng (Trên)', icon: '🟡', color: '#eab308' },
    { id: 3, name: 'Xanh lục (Phải)', icon: '🟢', color: '#22c55e' },
  ];
  const SYM = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' };
  const VAL = { P: 1, N: 3, B: 5, R: 5, Q: 9, K: 20 };

  // Chỉ gồm Bước 2 và Bước 3 cho Bot 4P
  const BOT4P_LEVELS = [
    // Bước 2
    { step: 'Bước 2', name: 'Khuy Niết', tier: 2, noise: 3.5, hangWeight: 0.45, topCheck: 0 },
    { step: 'Bước 2', name: 'Tịnh Niết', tier: 2, noise: 2.0, hangWeight: 0.7, topCheck: 0 },
    { step: 'Bước 2', name: 'Toái Niết', tier: 2, noise: 0.9, hangWeight: 0.9, topCheck: 8 },
    { step: 'Bước 2', name: 'Thiên Nhân Suy Kiếp', tier: 2, noise: 0.35, hangWeight: 1.0, topCheck: 12 },
    // Bước 3
    { step: 'Bước 3', name: 'Không Niết', tier: 3, noise: 0.15, hangWeight: 1.1, topCheck: 16 },
    { step: 'Bước 3', name: 'Không Linh', tier: 3, noise: 0.08, hangWeight: 1.15, topCheck: 20 },
    { step: 'Bước 3', name: 'Không Huyền', tier: 3, noise: 0.04, hangWeight: 1.2, topCheck: 24 },
    { step: 'Bước 3', name: 'Huyền Kiếp', tier: 3, noise: 0.02, hangWeight: 1.25, topCheck: 30 },
    { step: 'Bước 3', name: 'Không Kiếp', tier: 3, noise: 0, hangWeight: 1.3, topCheck: 36 },
    { step: 'Bước 3', name: 'Ngưng tụ Đại Thiên Tôn chi dương', tier: 3, noise: 0, hangWeight: 1.35, topCheck: 44 },
    { step: 'Bước 3', name: 'Đạp Thiên Cửu Kiều', tier: 3, noise: 0, hangWeight: 1.4, topCheck: 60 },
  ];
  const DEFAULT_BOT_LEVEL = 3; // Thiên Nhân Suy Kiếp (đỉnh Bước 2)

  // DOM
  const btnVar4p = document.getElementById('btn-var-chess4p');
  const fourpView = document.getElementById('fourp-view');
  const mainLayout = document.querySelector('.main-layout');
  const modeSwitchEl = document.querySelector('.mode-switch');
  const btnUndoEl = document.getElementById('btn-undo');
  const btnResetEl = document.getElementById('btn-reset');
  const onlineBarEl = document.getElementById('online-bar');
  const negBarEl = document.getElementById('negotiation-bar');
  const dmBarEl = document.getElementById('deathmatch-bar');
  const aiBarEl = document.getElementById('ai-bar');

  const btnCreate = document.getElementById('btn-4p-create');
  const roomInfoEl = document.getElementById('fourp-room-info');
  const roomCodeEl = document.getElementById('fourp-room-code');
  const btnCopy = document.getElementById('btn-4p-copy');
  const inputCode = document.getElementById('input-4p-code');
  const btnJoin = document.getElementById('btn-4p-join');
  const statusEl = document.getElementById('fourp-status');
  const seatsEl = document.getElementById('fourp-seats');
  const btnFillBots = document.getElementById('btn-4p-fill-bots');
  const btnStart = document.getElementById('btn-4p-start');
  const btnReset = document.getElementById('btn-4p-reset');
  const turnBannerEl = document.getElementById('fourp-turn-banner');
  const boardEl = document.getElementById('fourp-board');
  const scoresEl = document.getElementById('fourp-scores');
  const historyEl = document.getElementById('fourp-history');

  if (!btnVar4p || !fourpView) return;

  // State
  let active4p = false;
  let board = [];
  let turn = 0;
  let alive = [true, true, true, true];
  let scores = [0, 0, 0, 0];
  let movesLog = [];
  let selected = null;
  let validMoves = [];
  let lastMove = null;
  let started = false;
  let gameOver = false;
  let winnerId = null;

  // Seats: { type: 'host' | 'guest' | 'bot' | 'empty', peerId: string|null, label: string, botLevel: number }
  function makeBotSeat(levelIdx = DEFAULT_BOT_LEVEL) {
    const idx = Math.max(0, Math.min(BOT4P_LEVELS.length - 1, levelIdx));
    const lv = BOT4P_LEVELS[idx];
    return { type: 'bot', peerId: null, botLevel: idx, label: `🤖 ${lv.name} (${lv.step})` };
  }

  let seats = [
    { type: 'host', peerId: 'local', label: 'Bạn (Chủ phòng)', botLevel: DEFAULT_BOT_LEVEL },
    makeBotSeat(DEFAULT_BOT_LEVEL),
    makeBotSeat(DEFAULT_BOT_LEVEL),
    makeBotSeat(DEFAULT_BOT_LEVEL),
  ];

  // Networking (Host-Authoritative Star)
  let isHost = true;
  let mySeat = 0;
  let peer = null;
  let hostConn = null;        // Guest -> Host
  const guestConns = new Map(); // Host -> Map<peerId, DataConnection>
  let botTimer = null;

  function isValidSq(r, c) {
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return false;
    return !((r < 3 || r > 10) && (c < 3 || c > 10));
  }

  function createBoard() {
    const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    const backStd = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    const backRev = ['R', 'N', 'B', 'K', 'Q', 'B', 'N', 'R'];

    for (let i = 0; i < 8; i++) {
      // 0: Red (Bottom)
      b[13][3 + i] = { type: backStd[i], owner: 0, dead: false };
      b[12][3 + i] = { type: 'P', owner: 0, dead: false };
      // 1: Blue (Left)
      b[3 + i][0] = { type: backStd[i], owner: 1, dead: false };
      b[3 + i][1] = { type: 'P', owner: 1, dead: false };
      // 2: Yellow (Top)
      b[0][3 + i] = { type: backRev[i], owner: 2, dead: false };
      b[1][3 + i] = { type: 'P', owner: 2, dead: false };
      // 3: Green (Right)
      b[3 + i][13] = { type: backRev[i], owner: 3, dead: false };
      b[3 + i][12] = { type: 'P', owner: 3, dead: false };
    }
    return b;
  }

  function getPieceMoves(b, r, c) {
    const p = b[r][c];
    if (!p || p.dead) return [];
    const out = [];
    const owner = p.owner;

    const add = (nr, nc, canCap = true, mustCap = false) => {
      if (!isValidSq(nr, nc)) return false;
      const t = b[nr][nc];
      if (!t) {
        if (!mustCap) out.push({ r: nr, c: nc });
        return true;
      }
      if (canCap && t.owner !== owner) {
        out.push({ r: nr, c: nc });
      }
      return false;
    };

    const slide = (dirs) => {
      for (const [dr, dc] of dirs) {
        for (let s = 1; s < SIZE; s++) {
          const nr = r + dr * s, nc = c + dc * s;
          if (!isValidSq(nr, nc)) break;
          const t = b[nr][nc];
          if (!t) out.push({ r: nr, c: nc });
          else {
            if (t.owner !== owner) out.push({ r: nr, c: nc });
            break;
          }
        }
      }
    };

    const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    const all8 = [...ortho, ...diag];

    switch (p.type) {
      case 'K':
        for (const [dr, dc] of all8) add(r + dr, c + dc);
        break;
      case 'Q':
        slide(all8);
        break;
      case 'R':
        slide(ortho);
        break;
      case 'B':
        slide(diag);
        break;
      case 'N':
        for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) add(r + dr, c + dc);
        break;
      case 'P': {
        const cfg = [
          { dr: -1, dc: 0, start: r === 12, caps: [[-1, -1], [-1, 1]] },
          { dr: 0, dc: 1, start: c === 1, caps: [[-1, 1], [1, 1]] },
          { dr: 1, dc: 0, start: r === 1, caps: [[1, -1], [1, 1]] },
          { dr: 0, dc: -1, start: c === 12, caps: [[-1, -1], [1, -1]] },
        ][owner];
        const r1 = r + cfg.dr, c1 = c + cfg.dc;
        if (isValidSq(r1, c1) && !b[r1][c1]) {
          out.push({ r: r1, c: c1 });
          const r2 = r + cfg.dr * 2, c2 = c + cfg.dc * 2;
          if (cfg.start && isValidSq(r2, c2) && !b[r2][c2]) {
            out.push({ r: r2, c: c2 });
          }
        }
        for (const [cr, cc] of cfg.caps) add(r + cr, c + cc, true, true);
        break;
      }
    }
    return out;
  }

  function getAllMovesFor(owner) {
    const all = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const p = board[r][c];
        if (p && !p.dead && p.owner === owner) {
          for (const m of getPieceMoves(board, r, c)) {
            all.push({ fromR: r, fromC: c, toR: m.r, toC: m.c });
          }
        }
      }
    }
    return all;
  }

  function eliminatePlayer(pid) {
    alive[pid] = false;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (board[r][c] && board[r][c].owner === pid) {
          board[r][c].dead = true;
        }
      }
    }
  }

  function nextAliveTurn(cur) {
    for (let step = 1; step <= 4; step++) {
      const nxt = (cur + step) % 4;
      if (alive[nxt]) return nxt;
    }
    return cur;
  }

  function coordStr(r, c) {
    return `${String.fromCharCode(65 + c)}${SIZE - r}`;
  }

  function applyMove(fromR, fromC, toR, toC) {
    if (!started || gameOver) return false;
    const moving = board[fromR][fromC];
    if (!moving || moving.dead || moving.owner !== turn) return false;
    const legal = getPieceMoves(board, fromR, fromC).some((m) => m.r === toR && m.c === toC);
    if (!legal) return false;

    const target = board[toR][toC];
    if (target) {
      if (!target.dead) {
        if (target.type !== 'P' && typeof window.playMemeSound === 'function') {
          window.playMemeSound(target.type);
        }
        scores[moving.owner] += VAL[target.type] || 1;
        if (target.type === 'K') {
          eliminatePlayer(target.owner);
        }
      }
    }

    board[toR][toC] = { ...moving };
    board[fromR][fromC] = null;
    lastMove = { fromR, fromC, toR, toC };

    // Auto-promote Pawn to Queen at center rank (6 steps)
    if (moving.type === 'P') {
      const promo =
        (moving.owner === 0 && toR === 6) ||
        (moving.owner === 1 && toC === 7) ||
        (moving.owner === 2 && toR === 7) ||
        (moving.owner === 3 && toC === 6);
      if (promo) board[toR][toC].type = 'Q';
    }

    const capTxt = target ? ` ×${SYM[target.type]}` : '';
    movesLog.push({
      owner: moving.owner,
      text: `${PLAYERS[moving.owner].icon} ${SYM[moving.type]} ${coordStr(fromR, fromC)}→${coordStr(toR, toC)}${capTxt}`,
    });
    if (movesLog.length > 80) movesLog.shift();

    selected = null;
    validMoves = [];

    // Check remaining alive players
    const aliveIds = [0, 1, 2, 3].filter((id) => alive[id]);
    if (aliveIds.length <= 1) {
      gameOver = true;
      winnerId = aliveIds.length === 1 ? aliveIds[0] : moving.owner;
    } else {
      turn = nextAliveTurn(turn);
      // Skip if next player has no moves
      for (let guard = 0; guard < 4 && !gameOver; guard++) {
        if (getAllMovesFor(turn).length === 0) {
          eliminatePlayer(turn);
          const rem = [0, 1, 2, 3].filter((id) => alive[id]);
          if (rem.length <= 1) {
            gameOver = true;
            winnerId = rem[0] ?? moving.owner;
            break;
          }
          turn = nextAliveTurn(turn);
        } else {
          break;
        }
      }
    }

    if (isHost) broadcastState();
    render();
    scheduleBotIfNeeded();
    return true;
  }

  // --- Bot AI cho 4 Người (Bước 2 & Bước 3) ---
  function scheduleBotIfNeeded() {
    if (botTimer) { clearTimeout(botTimer); botTimer = null; }
    if (!active4p || !isHost || !started || gameOver) return;
    if (seats[turn].type !== 'bot') return;
    botTimer = setTimeout(runBotMove, 380);
  }

  function clone4pBoard(b) {
    return b.map((row) => row.map((c) => (c ? { ...c } : null)));
  }

  function isSquareAttackedByEnemy(b, r, c, myOwner) {
    for (let er = 0; er < SIZE; er++) {
      for (let ec = 0; ec < SIZE; ec++) {
        const ep = b[er][ec];
        if (!ep || ep.dead || ep.owner === myOwner) continue;
        const emoves = getPieceMoves(b, er, ec);
        if (emoves.some((m) => m.r === r && m.c === c)) return true;
      }
    }
    return false;
  }

  function maxEnemyCaptureLoss(b, myOwner) {
    let maxLoss = 0;
    for (let er = 0; er < SIZE; er++) {
      for (let ec = 0; ec < SIZE; ec++) {
        const ep = b[er][ec];
        if (!ep || ep.dead || ep.owner === myOwner) continue;
        const emoves = getPieceMoves(b, er, ec);
        for (const m of emoves) {
          const victim = b[m.r][m.c];
          if (victim && !victim.dead && victim.owner === myOwner) {
            const v = victim.type === 'K' ? 200 : (VAL[victim.type] || 1) * 10;
            if (v > maxLoss) maxLoss = v;
          }
        }
      }
    }
    return maxLoss;
  }

  function runBotMove() {
    botTimer = null;
    if (!active4p || !isHost || !started || gameOver || seats[turn].type !== 'bot') return;
    const moves = getAllMovesFor(turn);
    if (!moves.length) return;

    const lvIdx = seats[turn].botLevel ?? DEFAULT_BOT_LEVEL;
    const lv = BOT4P_LEVELS[lvIdx] || BOT4P_LEVELS[DEFAULT_BOT_LEVEL];
    const myOwner = turn;

    // Giai đoạn 1: chấm điểm nhanh tất cả nước đi
    const scored = moves.map((m) => {
      const moving = board[m.fromR][m.fromC];
      const target = board[m.toR][m.toC];
      let sc = (Math.random() - 0.5) * lv.noise;
      if (target) {
        if (target.dead) sc += 0.6;
        else if (target.type === 'K') sc += 500; // Ăn Vua lập tức!
        else sc += (VAL[target.type] || 1) * 14 - (VAL[moving.type] || 1) * 0.5;
      }
      const dOld = Math.abs(m.fromR - 6.5) + Math.abs(m.fromC - 6.5);
      const dNew = Math.abs(m.toR - 6.5) + Math.abs(m.toC - 6.5);
      sc += (dOld - dNew) * 0.7;
      if (moving.type === 'P') {
        const promo =
          (myOwner === 0 && m.toR === 6) || (myOwner === 1 && m.toC === 7) ||
          (myOwner === 2 && m.toR === 7) || (myOwner === 3 && m.toC === 6);
        sc += promo ? 85 : 1.0;
      }
      if (moving.type === 'K') sc -= 2.5;
      return { m, sc };
    });

    scored.sort((a, b) => b.sc - a.sc);

    // Giai đoạn 2: kiểm tra treo quân & đòn phản công của 3 đối thủ (Bước 2 cao & Bước 3)
    const inspectCount = lv.topCheck > 0 ? Math.min(lv.topCheck, scored.length) : Math.min(10, scored.length);
    let bestScore = -Infinity;
    let bestList = [];

    for (let i = 0; i < inspectCount; i++) {
      const item = scored[i];
      const m = item.m;
      const next = clone4pBoard(board);
      const moving = next[m.fromR][m.fromC];
      next[m.toR][m.toC] = { ...moving };
      next[m.fromR][m.fromC] = null;

      let sc = item.sc;
      if (lv.tier === 3) {
        // Bước 3: Quét toàn bộ mối đe dọa phản công của cả 3 đối thủ sau nước đi này
        const worstLoss = maxEnemyCaptureLoss(next, myOwner);
        sc -= worstLoss * lv.hangWeight;
        // Thưởng nếu nước này đe dọa Vua địch
        const followMoves = getPieceMoves(next, m.toR, m.toC);
        for (const fm of followMoves) {
          const ft = next[fm.r][fm.c];
          if (ft && !ft.dead && ft.owner !== myOwner) {
            if (ft.type === 'K') sc += 14;
            else sc += (VAL[ft.type] || 1) * 0.7;
          }
        }
      } else {
        // Bước 2: Kiểm tra ô đáp có bị địch bắn không
        if (isSquareAttackedByEnemy(next, m.toR, m.toC, myOwner)) {
          sc -= (VAL[moving.type] || 1) * 9 * lv.hangWeight;
        }
      }

      if (sc > bestScore) { bestScore = sc; bestList = [m]; }
      else if (Math.abs(sc - bestScore) < 0.08) bestList.push(m);
    }

    const pick = bestList[Math.floor(Math.random() * bestList.length)];
    applyMove(pick.fromR, pick.fromC, pick.toR, pick.toC);
  }

  // --- State Sync (Host -> All Guests) ---
  function getSnapshot() {
    return {
      board,
      turn,
      alive,
      scores,
      movesLog,
      lastMove,
      started,
      gameOver,
      winnerId,
      seats: seats.map((s) => ({ type: s.type, label: s.label, botLevel: s.botLevel ?? DEFAULT_BOT_LEVEL })),
    };
  }

  function broadcastState() {
    if (!isHost) return;
    const snap = getSnapshot();
    for (const conn of guestConns.values()) {
      if (conn.open) conn.send({ type: 'state', state: snap });
    }
  }

  function applyRemoteState(st) {
    board = st.board;
    turn = st.turn;
    alive = st.alive;
    scores = st.scores;
    movesLog = st.movesLog || [];
    lastMove = st.lastMove;
    started = st.started;
    gameOver = st.gameOver;
    winnerId = st.winnerId;
    seats = st.seats.map((s) => ({ ...s, peerId: null }));
    selected = null;
    validMoves = [];
    render();
  }

  function setStatus(msg, cls = '') {
    statusEl.textContent = msg;
    statusEl.className = `online-status ${cls}`.trim();
  }

  function resetMatch(autoStart = false) {
    if (botTimer) { clearTimeout(botTimer); botTimer = null; }
    board = createBoard();
    turn = 0;
    alive = [true, true, true, true];
    scores = [0, 0, 0, 0];
    movesLog = [];
    selected = null;
    validMoves = [];
    lastMove = null;
    gameOver = false;
    winnerId = null;
    started = autoStart;
    if (isHost) broadcastState();
    render();
    if (started) scheduleBotIfNeeded();
  }

  // --- Networking ---
  function destroyNet() {
    if (botTimer) { clearTimeout(botTimer); botTimer = null; }
    if (hostConn) { hostConn.close(); hostConn = null; }
    for (const c of guestConns.values()) c.close();
    guestConns.clear();
    if (peer) { peer.destroy(); peer = null; }
    roomInfoEl.classList.add('hidden');
  }

  function genCode() {
    const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += ch[Math.floor(Math.random() * ch.length)];
    return s;
  }

  btnCreate.addEventListener('click', () => {
    if (typeof Peer === 'undefined') {
      setStatus('Không tải được PeerJS (cần mạng Internet).', 'error');
      return;
    }
    destroyNet();
    isHost = true;
    mySeat = 0;
    seats = [
      { type: 'host', peerId: 'local', label: 'Chủ phòng (Bạn)', botLevel: DEFAULT_BOT_LEVEL },
      { type: 'empty', peerId: null, label: 'Đang chờ người chơi...', botLevel: DEFAULT_BOT_LEVEL },
      { type: 'empty', peerId: null, label: 'Đang chờ người chơi...', botLevel: DEFAULT_BOT_LEVEL },
      { type: 'empty', peerId: null, label: 'Đang chờ người chơi...', botLevel: DEFAULT_BOT_LEVEL },
    ];
    resetMatch(false);

    const code = genCode();
    setStatus('Đang tạo phòng 4P...');
    peer = new Peer(PEER4P_PREFIX + code);
    peer.on('open', () => {
      roomCodeEl.textContent = code;
      roomInfoEl.classList.remove('hidden');
      setStatus(`Phòng ${code} đã mở! Chờ bạn bè hoặc bấm "Điền Bot".`, 'connected');
      render();
    });

    peer.on('connection', (conn) => {
      conn.on('open', () => {
        // Assign first empty or bot seat (1..3)
        let seatIdx = seats.findIndex((s, i) => i > 0 && s.type === 'empty');
        if (seatIdx === -1) seatIdx = seats.findIndex((s, i) => i > 0 && s.type === 'bot');
        if (seatIdx === -1) {
          conn.send({ type: 'full' });
          setTimeout(() => conn.close(), 200);
          return;
        }
        guestConns.set(conn.peer, conn);
        seats[seatIdx] = { type: 'guest', peerId: conn.peer, label: `Người chơi #${seatIdx + 1}` };
        conn.send({ type: 'welcome', seat: seatIdx, state: getSnapshot() });
        broadcastState();
        setStatus(`Người chơi #${seatIdx + 1} (${PLAYERS[seatIdx].name}) đã vào phòng!`, 'connected');
        render();
      });

      conn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;
        if (data.type === 'req_move') {
          const seatIdx = seats.findIndex((s) => s.peerId === conn.peer);
          if (seatIdx === turn) {
            applyMove(data.fromR, data.fromC, data.toR, data.toC);
          }
        }
      });

      conn.on('close', () => {
        guestConns.delete(conn.peer);
        const seatIdx = seats.findIndex((s) => s.peerId === conn.peer);
        if (seatIdx > 0) {
          // Nếu đang dở ván, tự chuyển ghế thoát thành Bot để ván đấu không bị chết!
          seats[seatIdx] = started
            ? makeBotSeat(DEFAULT_BOT_LEVEL)
            : { type: 'empty', peerId: null, label: 'Đang chờ người chơi...', botLevel: DEFAULT_BOT_LEVEL };
          broadcastState();
          render();
          scheduleBotIfNeeded();
        }
      });
    });

    peer.on('error', (err) => setStatus(`Lỗi phòng 4P: ${err.type || 'lỗi'}`, 'error'));
  });

  btnCopy.addEventListener('click', () => {
    const code = roomCodeEl.textContent;
    const text = window.location.protocol.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}?room4p=${code}`
      : code;
    navigator.clipboard?.writeText(text).then(() => {
      const old = btnCopy.textContent;
      btnCopy.textContent = '✓ Đã copy';
      setTimeout(() => { btnCopy.textContent = old; }, 1400);
    });
  });

  function joinRoom4p(raw) {
    if (typeof Peer === 'undefined') {
      setStatus('Không tải được PeerJS (cần mạng Internet).', 'error');
      return;
    }
    const code = raw.trim().toUpperCase();
    if (!code) return;
    destroyNet();
    isHost = false;
    mySeat = -1;
    setStatus(`Đang vào phòng 4P ${code}...`);

    peer = new Peer();
    peer.on('open', () => {
      hostConn = peer.connect(PEER4P_PREFIX + code, { reliable: true });
      hostConn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;
        if (data.type === 'full') {
          setStatus('Phòng 4P đã đủ 4 người!', 'error');
        } else if (data.type === 'welcome') {
          mySeat = data.seat;
          setStatus(`Đã vào phòng! Bạn cầm ${PLAYERS[mySeat].icon} ${PLAYERS[mySeat].name}`, 'connected');
          applyRemoteState(data.state);
        } else if (data.type === 'state') {
          applyRemoteState(data.state);
        }
      });
      hostConn.on('close', () => setStatus('Chủ phòng đã đóng phòng 4P.', 'error'));
    });
    peer.on('error', (err) => setStatus(`Không vào được phòng ${code} (${err.type || 'lỗi'}).`, 'error'));
  }

  btnJoin.addEventListener('click', () => joinRoom4p(inputCode.value));
  inputCode.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom4p(inputCode.value); });

  btnFillBots.addEventListener('click', () => {
    if (!isHost) return;
    for (let i = 1; i < 4; i++) {
      if (seats[i].type === 'empty') {
        seats[i] = makeBotSeat(seats[i].botLevel ?? DEFAULT_BOT_LEVEL);
      }
    }
    broadcastState();
    render();
  });

  btnStart.addEventListener('click', () => {
    if (!isHost) return;
    for (let i = 1; i < 4; i++) {
      if (seats[i].type === 'empty') {
        seats[i] = makeBotSeat(seats[i].botLevel ?? DEFAULT_BOT_LEVEL);
      }
    }
    resetMatch(true);
  });

  btnReset.addEventListener('click', () => {
    if (!isHost) return;
    resetMatch(true);
  });

  // --- Interaction ---
  function onCellClick(r, c) {
    if (!started || gameOver) return;
    if (turn !== mySeat) return;

    const isTarget = validMoves.some((m) => m.r === r && m.c === c);
    if (selected && isTarget) {
      if (isHost) {
        applyMove(selected.r, selected.c, r, c);
      } else if (hostConn && hostConn.open) {
        hostConn.send({ type: 'req_move', fromR: selected.r, fromC: selected.c, toR: r, toC: c });
        selected = null;
        validMoves = [];
        render();
      }
      return;
    }

    const p = board[r][c];
    if (p && !p.dead && p.owner === mySeat) {
      if (selected && selected.r === r && selected.c === c) {
        selected = null;
        validMoves = [];
      } else {
        selected = { r, c };
        validMoves = getPieceMoves(board, r, c);
      }
      render();
    } else {
      selected = null;
      validMoves = [];
      render();
    }
  }

  // --- Render ---
  function render() {
    if (!active4p) return;

    // Seats
    seatsEl.innerHTML = '';
    seats.forEach((s, i) => {
      const p = PLAYERS[i];
      const card = document.createElement('div');
      card.className = `seat-card seat-${i}`;
      const isMe = i === mySeat;
      card.innerHTML = `
        <div class="seat-head">
          <span>${p.icon} ${p.name}</span>
          ${isMe ? '<span style="color:#ffe066;font-size:0.72rem">(Bạn)</span>' : ''}
        </div>
        <div class="seat-role">${s.label}</div>
      `;
      if (isHost && i > 0 && s.type !== 'guest') {
        if (s.type === 'bot') {
          const sel = document.createElement('select');
          sel.className = 'ai-select';
          sel.style.fontSize = '0.76rem';
          sel.style.padding = '4px 6px';
          const groups = new Map();
          BOT4P_LEVELS.forEach((lv, idx) => {
            let g = groups.get(lv.step);
            if (!g) {
              g = document.createElement('optgroup');
              g.label = lv.step;
              groups.set(lv.step, g);
              sel.appendChild(g);
            }
            const opt = document.createElement('option');
            opt.value = String(idx);
            opt.textContent = lv.name;
            g.appendChild(opt);
          });
          sel.value = String(s.botLevel ?? DEFAULT_BOT_LEVEL);
          sel.addEventListener('change', () => {
            seats[i] = makeBotSeat(parseInt(sel.value, 10) || 0);
            broadcastState();
            render();
          });
          card.appendChild(sel);
        }
        const btn = document.createElement('button');
        btn.className = 'btn btn-secondary btn-sm';
        btn.textContent = s.type === 'bot' ? '✕ Bỏ Bot' : '＋ Thêm Bot';
        btn.addEventListener('click', () => {
          seats[i] = s.type === 'bot'
            ? { type: 'empty', peerId: null, label: 'Đang chờ người chơi...', botLevel: s.botLevel ?? DEFAULT_BOT_LEVEL }
            : makeBotSeat(s.botLevel ?? DEFAULT_BOT_LEVEL);
          broadcastState();
          render();
        });
        card.appendChild(btn);
      }
      seatsEl.appendChild(card);
    });

    btnFillBots.disabled = !isHost;
    btnStart.disabled = !isHost;
    btnReset.disabled = !isHost;

    // Turn banner
    if (gameOver && winnerId !== null) {
      turnBannerEl.textContent = `🏆 CHIẾN THẮNG! ${PLAYERS[winnerId].icon} ${PLAYERS[winnerId].name} (${scores[winnerId]} điểm)!`;
    } else if (!started) {
      turnBannerEl.textContent = isHost
        ? '⏳ Bấm "▶ Bắt đầu ván 4 Người" để vào trận!'
        : '⏳ Đang chờ chủ phòng bấm Bắt đầu...';
    } else {
      const curP = PLAYERS[turn];
      const mine = turn === mySeat ? ' — LƯỢT BẠN!' : '';
      turnBannerEl.textContent = `${curP.icon} Lượt: ${curP.name} (${seats[turn].label})${mine}`;
    }

    // Board 14x14
    boardEl.innerHTML = '';
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = document.createElement('div');
        if (!isValidSq(r, c)) {
          cell.className = 'fp-cell void';
          boardEl.appendChild(cell);
          continue;
        }
        cell.className = `fp-cell ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
        if (lastMove && ((lastMove.fromR === r && lastMove.fromC === c) || (lastMove.toR === r && lastMove.toC === c))) {
          cell.classList.add('last-move');
        }
        if (selected && selected.r === r && selected.c === c) {
          cell.classList.add('selected');
        }
        if (validMoves.some((m) => m.r === r && m.c === c)) {
          cell.classList.add(board[r][c] ? 'valid-capture' : 'valid-move');
        }
        const p = board[r][c];
        if (p) {
          const el = document.createElement('div');
          el.className = `fp-piece p-${p.owner}${p.dead ? ' dead' : ''}`;
          el.textContent = SYM[p.type];
          cell.appendChild(el);
        }
        cell.addEventListener('click', () => onCellClick(r, c));
        boardEl.appendChild(cell);
      }
    }

    // Scores
    scoresEl.innerHTML = '';
    PLAYERS.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = `fp-score-row${started && !gameOver && turn === i ? ' active-turn' : ''}${!alive[i] ? ' eliminated' : ''}`;
      row.innerHTML = `<span>${p.icon} ${p.name}</span><strong>${scores[i]} đ</strong>`;
      scoresEl.appendChild(row);
    });

    // History
    historyEl.innerHTML = '';
    movesLog.forEach((item, idx) => {
      const li = document.createElement('li');
      li.innerHTML = `<span style="color:${PLAYERS[item.owner].color};font-weight:700">#${idx + 1}</span><span>${item.text}</span>`;
      historyEl.appendChild(li);
    });
    historyEl.scrollTop = historyEl.scrollHeight;
  }

  // --- View Switching ---
  function enter4P() {
    active4p = true;
    ['btn-var-hybrid', 'btn-var-chess', 'btn-var-xiangqi'].forEach((id) => {
      document.getElementById(id)?.classList.remove('active');
    });
    btnVar4p.classList.add('active');
    mainLayout?.classList.add('hidden');
    modeSwitchEl?.classList.add('hidden');
    btnUndoEl?.classList.add('hidden');
    btnResetEl?.classList.add('hidden');
    onlineBarEl?.classList.add('hidden');
    negBarEl?.classList.add('hidden');
    dmBarEl?.classList.add('hidden');
    aiBarEl?.classList.add('hidden');
    fourpView.classList.remove('hidden');
    if (board.length === 0) board = createBoard();
    render();
  }

  function leave4P() {
    if (!active4p) return;
    active4p = false;
    destroyNet();
    btnVar4p.classList.remove('active');
    fourpView.classList.add('hidden');
    mainLayout?.classList.remove('hidden');
    modeSwitchEl?.classList.remove('hidden');
    btnUndoEl?.classList.remove('hidden');
    btnResetEl?.classList.remove('hidden');
  }

  btnVar4p.addEventListener('click', enter4P);
  ['btn-var-hybrid', 'btn-var-chess', 'btn-var-xiangqi'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', leave4P);
  });

  // Auto-join if ?room4p=CODE in URL
  const url4p = new URLSearchParams(window.location.search).get('room4p');
  if (url4p) {
    enter4P();
    inputCode.value = url4p.toUpperCase();
    joinRoom4p(url4p);
  }
})();
