// Đông Tây Đối Quyết: Cờ Vua vs Cờ Tướng (9x10)
const APP_VERSION = '1.0.0';
// Dán link raw tới file version.json của bạn (ví dụ trên GitHub/Gist) để bản tải offline tự kiểm tra khi có mạng:
const UPDATE_MANIFEST_URL = 'https://raw.githubusercontent.com/qagnginngom/C-vua/refs/heads/main/version.json';

const ROWS = 10;
const COLS = 9;
const SIDE_CHESS = 'chess';
const SIDE_XIANGQI = 'xiangqi';

const PIECE_META = {
  // Chess pieces
  K: { name: 'Vua', symbol: '♔', value: 1000, side: SIDE_CHESS },
  Q: { name: 'Hậu (≤4 ô)', symbol: '♕', value: 7.5, side: SIDE_CHESS },
  R: { name: 'Xe Vua', symbol: '♖', value: 5, side: SIDE_CHESS },
  B: { name: 'Tượng Vua (≤4 ô)', symbol: '♗', value: 3.2, side: SIDE_CHESS },
  N: { name: 'Mã Vua', symbol: '♘', value: 3, side: SIDE_CHESS },
  G: { name: 'Cận Vệ', symbol: '⛨', value: 2.5, side: SIDE_CHESS },
  P: { name: 'Tốt Vua', symbol: '♙', value: 1, side: SIDE_CHESS },

  // Xiangqi pieces
  k: { name: 'Tướng', symbol: '帥', value: 1000, side: SIDE_XIANGQI },
  a: { name: 'Sĩ', symbol: '仕', value: 2, side: SIDE_XIANGQI },
  e: { name: 'Tượng Đỏ', symbol: '相', value: 2.5, side: SIDE_XIANGQI },
  h: { name: 'Mã Đỏ', symbol: '馬', value: 3.5, side: SIDE_XIANGQI },
  r: { name: 'Xe Đỏ', symbol: '車', value: 5, side: SIDE_XIANGQI },
  c: { name: 'Pháo', symbol: '炮', value: 4.5, side: SIDE_XIANGQI },
  p: { name: 'Tốt Đỏ', symbol: '兵', value: 1.2, side: SIDE_XIANGQI },
};

let board = [];
let turn = SIDE_CHESS;
let selected = null;
let validMoves = [];
let history = [];
let captured = { chess: [], xiangqi: [] };
let lastMove = null;
let gameOver = false;
let gameMode = 'pvp'; // 'pvp' | 'ai' | 'online'
let pendingPromo = null;

// Online (PeerJS) state
const PEER_PREFIX = 'dtdq-hybrid-';
let peer = null;
let conn = null;
let mySide = null;
let isHost = false;
let onlineConnected = false;
let myPref = null;
let oppPref = null;
let sidesAgreed = false;

// DOM elements
const boardEl = document.getElementById('board');
const boardLabelTopEl = document.querySelector('.board-label-top');
const boardLabelBottomEl = document.querySelector('.board-label-bottom');
const turnTextEl = document.getElementById('turn-text');
const turnIndicatorEl = document.getElementById('turn-indicator');
const statusBannerEl = document.getElementById('status-banner');
const moveHistoryEl = document.getElementById('move-history');
const capturedXiangqiEl = document.getElementById('captured-xiangqi');
const capturedChessEl = document.getElementById('captured-chess');
const scoreXiangqiEl = document.getElementById('score-xiangqi');
const scoreChessEl = document.getElementById('score-chess');
const barXiangqiEl = document.getElementById('bar-xiangqi');
const barChessEl = document.getElementById('bar-chess');
const btnUndo = document.getElementById('btn-undo');
const btnReset = document.getElementById('btn-reset');
const btnPvP = document.getElementById('btn-mode-pvp');
const btnAI = document.getElementById('btn-mode-ai');
const btnOnline = document.getElementById('btn-mode-online');
const onlineBarEl = document.getElementById('online-bar');
const btnCreateRoom = document.getElementById('btn-create-room');
const roomInfoEl = document.getElementById('room-info');
const roomCodeDisplayEl = document.getElementById('room-code-display');
const btnCopyRoom = document.getElementById('btn-copy-room');
const inputRoomCode = document.getElementById('input-room-code');
const btnJoinRoom = document.getElementById('btn-join-room');
const onlineStatusEl = document.getElementById('online-status');
const negotiationBarEl = document.getElementById('negotiation-bar');
const negSummaryEl = document.getElementById('neg-summary');
const btnPickChess = document.getElementById('btn-pick-chess');
const btnPickXiangqi = document.getElementById('btn-pick-xiangqi');
const btnPickRandom = document.getElementById('btn-pick-random');
const btnRenegotiate = document.getElementById('btn-renegotiate');
const btnRules = document.getElementById('btn-rules');
const btnCloseRules = document.getElementById('btn-close-rules');
const rulesModal = document.getElementById('rules-modal');
const promoModal = document.getElementById('promo-modal');
const promoOptionsEl = document.getElementById('promo-options');

function createInitialBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

  // Phe Cờ Tướng (Top: rows 0..3) - 16 quân
  const xBack = ['r', 'h', 'e', 'a', 'k', 'a', 'e', 'h', 'r'];
  xBack.forEach((type, col) => {
    b[0][col] = { type, side: SIDE_XIANGQI };
  });
  b[2][1] = { type: 'c', side: SIDE_XIANGQI };
  b[2][7] = { type: 'c', side: SIDE_XIANGQI };
  [0, 2, 4, 6, 8].forEach((col) => {
    b[3][col] = { type: 'p', side: SIDE_XIANGQI };
  });

  // Phe Cờ Vua (Bottom: rows 8..9) - 16 quân (9 hàng sau + 7 Tốt)
  const cBack = ['R', 'N', 'B', 'Q', 'K', 'G', 'B', 'N', 'R'];
  cBack.forEach((type, col) => {
    b[9][col] = { type, side: SIDE_CHESS };
  });
  [1, 2, 3, 4, 5, 6, 7].forEach((col) => {
    b[8][col] = { type: 'P', side: SIDE_CHESS };
  });

  return b;
}

function initGame() {
  board = createInitialBoard();
  turn = SIDE_XIANGQI;
  selected = null;
  validMoves = [];
  history = [];
  captured = { chess: [], xiangqi: [] };
  lastMove = null;
  gameOver = false;
  pendingPromo = null;
  promoModal.classList.add('hidden');
  aiRequestId++;
  aiThinking = false;
  render();
  scheduleAI(500);
}

function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function inPalace(r, c) {
  return r >= 0 && r <= 2 && c >= 3 && c <= 5;
}

// Generate pseudo-legal moves (without self-check filtering)
function getPseudoMoves(b, r, c) {
  const piece = b[r][c];
  if (!piece) return [];
  const moves = [];
  const { type, side } = piece;

  const addIfValid = (nr, nc, canCapture = true, mustCapture = false) => {
    if (!inBounds(nr, nc)) return false;
    const target = b[nr][nc];
    if (!target) {
      if (!mustCapture) moves.push({ r: nr, c: nc });
      return true;
    }
    if (canCapture && target.side !== side) {
      moves.push({ r: nr, c: nc });
    }
    return false;
  };

  const slide = (dirs, maxSteps = 10) => {
    for (const [dr, dc] of dirs) {
      for (let step = 1; step <= maxSteps; step++) {
        const nr = r + dr * step;
        const nc = c + dc * step;
        if (!inBounds(nr, nc)) break;
        const target = b[nr][nc];
        if (!target) {
          moves.push({ r: nr, c: nc });
        } else {
          if (target.side !== side) moves.push({ r: nr, c: nc });
          break;
        }
      }
    }
  };

  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const all8 = [...ortho, ...diag];

  switch (type) {
    // --- CHESS ---
    case 'K':
    case 'G':
      for (const [dr, dc] of all8) addIfValid(r + dr, c + dc);
      break;
    case 'Q':
      slide(all8, 4); // Balanced: max 4 squares
      break;
    case 'R':
    case 'r':
      slide(ortho, 10);
      break;
    case 'B':
      slide(diag, 4); // Balanced: max 4 squares
      break;
    case 'N': {
      const jumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
      for (const [dr, dc] of jumps) addIfValid(r + dr, c + dc);
      break;
    }
    case 'P': {
      // Moves up (r - 1)
      if (inBounds(r - 1, c) && !b[r - 1][c]) {
        moves.push({ r: r - 1, c });
        if (r === 8 && !b[r - 2][c]) {
          moves.push({ r: r - 2, c });
        }
      }
      for (const dc of [-1, 1]) {
        addIfValid(r - 1, c + dc, true, true);
      }
      break;
    }

    // --- XIANGQI ---
    case 'k':
      for (const [dr, dc] of ortho) {
        if (inPalace(r + dr, c + dc)) addIfValid(r + dr, c + dc);
      }
      break;
    case 'a':
      for (const [dr, dc] of diag) {
        if (inPalace(r + dr, c + dc)) addIfValid(r + dr, c + dc);
      }
      break;
    case 'e':
      // Elephant: 2 steps diag, blocked if middle square occupied, ALLOWED across river!
      for (const [dr, dc] of diag) {
        const mr = r + dr;
        const mc = c + dc;
        const nr = r + dr * 2;
        const nc = c + dc * 2;
        if (inBounds(nr, nc) && !b[mr][mc]) {
          addIfValid(nr, nc);
        }
      }
      break;
    case 'h': {
      const horseSteps = [
        [-2, -1, -1, 0], [-2, 1, -1, 0],
        [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [1, -2, 0, -1],
        [-1, 2, 0, 1], [1, 2, 0, 1],
      ];
      for (const [dr, dc, lr, lc] of horseSteps) {
        if (inBounds(r + lr, c + lc) && !b[r + lr][c + lc]) {
          addIfValid(r + dr, c + dc);
        }
      }
      break;
    }
    case 'c': {
      // Cannon: slides like rook without capturing, jumps over 1 screen piece (either side) to capture
      for (const [dr, dc] of ortho) {
        let jumped = false;
        for (let step = 1; step < 10; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (!inBounds(nr, nc)) break;
          const target = b[nr][nc];
          if (!jumped) {
            if (!target) {
              moves.push({ r: nr, c: nc });
            } else {
              jumped = true;
            }
          } else {
            if (target) {
              if (target.side !== side) moves.push({ r: nr, c: nc });
              break;
            }
          }
        }
      }
      break;
    }
    case 'p': {
      // Moves down (r + 1). Crossed river when r >= 5
      addIfValid(r + 1, c);
      if (r >= 5) {
        addIfValid(r, c - 1);
        addIfValid(r, c + 1);
      }
      break;
    }
  }

  return moves;
}

function findRoyal(b, side) {
  const targetType = side === SIDE_CHESS ? 'K' : 'k';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (b[r][c] && b[r][c].type === targetType) return { r, c };
    }
  }
  return null;
}

function royalsFacing(b) {
  const king = findRoyal(b, SIDE_CHESS);
  const gen = findRoyal(b, SIDE_XIANGQI);
  if (!king || !gen || king.c !== gen.c) return false;
  const minR = Math.min(king.r, gen.r);
  const maxR = Math.max(king.r, gen.r);
  for (let r = minR + 1; r < maxR; r++) {
    if (b[r][king.c]) return false;
  }
  return true;
}

function isInCheck(b, side) {
  const royal = findRoyal(b, side);
  if (!royal) return true;
  if (royalsFacing(b)) return true;

  const enemySide = side === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = b[r][c];
      if (p && p.side === enemySide) {
        const attacks = getPseudoMoves(b, r, c);
        if (attacks.some((m) => m.r === royal.r && m.c === royal.c)) {
          return true;
        }
      }
    }
  }
  return false;
}

function cloneBoard(b) {
  return b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function getLegalMoves(b, r, c) {
  const piece = b[r][c];
  if (!piece) return [];
  const pseudo = getPseudoMoves(b, r, c);
  return pseudo.filter((m) => {
    const next = cloneBoard(b);
    next[m.r][m.c] = next[r][c];
    next[r][c] = null;
    return !isInCheck(next, piece.side);
  });
}

function getAllLegalMovesForSide(b, side) {
  const all = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (b[r][c] && b[r][c].side === side) {
        const moves = getLegalMoves(b, r, c);
        for (const m of moves) {
          all.push({ fromR: r, fromC: c, toR: m.r, toC: m.c });
        }
      }
    }
  }
  return all;
}

function colToLetter(c) {
  return String.fromCharCode(65 + c); // A..I
}

function formatCoord(r, c) {
  return `${colToLetter(c)}${ROWS - r}`;
}

function executeMove(fromR, fromC, toR, toC, promoChoice = null, fromRemote = false) {
  const moving = board[fromR][fromC];
  const target = board[toR][toC];

  // Save snapshot for Undo
  history.push({
    board: cloneBoard(board),
    turn,
    captured: {
      chess: [...captured.chess],
      xiangqi: [...captured.xiangqi],
    },
    lastMove,
    notation: `${PIECE_META[moving.type].symbol} ${formatCoord(fromR, fromC)} → ${formatCoord(toR, toC)}${target ? ' ×' + PIECE_META[target.type].symbol : ''}`,
    side: moving.side,
  });

  if (target) {
    captured[target.side].push(target.type);
  }

  board[toR][toC] = { ...moving };
  board[fromR][fromC] = null;
  lastMove = { fromR, fromC, toR, toC };

  // Check Pawn promotion
  const needsChessPromo = moving.type === 'P' && toR === 0;
  const needsXiangqiPromo = moving.type === 'p' && toR === ROWS - 1;

  if ((needsChessPromo || needsXiangqiPromo) && !promoChoice) {
    if (gameMode === 'ai' && moving.side === aiSide) {
      board[toR][toC].type = moving.side === SIDE_CHESS ? 'R' : 'c';
    } else {
      pendingPromo = { fromR, fromC, r: toR, c: toC, side: moving.side };
      showPromoModal(moving.side);
      render();
      return;
    }
  } else if (promoChoice) {
    board[toR][toC].type = promoChoice;
  }

  if (gameMode === 'online' && !fromRemote && conn && conn.open) {
    conn.send({ type: 'move', fromR, fromC, toR, toC, promoChoice });
  }

  finishTurn();
}

function finishTurn() {
  selected = null;
  validMoves = [];
  turn = turn === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS;

  const oppMoves = getAllLegalMovesForSide(board, turn);
  if (oppMoves.length === 0) {
    gameOver = true;
  }

  render();

  if (!gameOver && gameMode === 'ai' && turn === aiSide) {
    scheduleAI(250);
  }
}

function showPromoModal(side) {
  promoOptionsEl.innerHTML = '';
  const options = side === SIDE_CHESS ? ['R', 'N', 'B'] : ['c', 'h'];
  for (const type of options) {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.innerHTML = `<span class="promo-icon">${PIECE_META[type].symbol}</span><span>${PIECE_META[type].name}</span>`;
    btn.addEventListener('click', () => {
      const { fromR, fromC, r, c } = pendingPromo;
      board[r][c].type = type;
      pendingPromo = null;
      promoModal.classList.add('hidden');
      if (gameMode === 'online' && conn && conn.open) {
        conn.send({ type: 'move', fromR, fromC, toR: r, toC: c, promoChoice: type });
      }
      finishTurn();
    });
    promoOptionsEl.appendChild(btn);
  }
  promoModal.classList.remove('hidden');
}

// ===================== AI: Engine nội bộ + Gemini cố vấn =====================
// Elo chỉ là mức ước lượng để so sánh giữa các cấp, không phải Elo chính thức.
const AI_LEVELS = [
  { name: '1. Tập sự', ref: 'Mới biết luật, hay đi bừa', depth: 1, time: 150, noise: 220, blunder: 0.3, margin: 600 },
  { name: '2. Người mới', ref: '~800 Elo, thường bỏ sót quân', depth: 2, time: 250, noise: 140, blunder: 0.12, margin: 400 },
  { name: '3. Nghiệp dư', ref: '~1200 Elo, thấy đòn 1–2 nước', depth: 3, time: 400, noise: 70, blunder: 0.04, margin: 250 },
  { name: '4. Câu lạc bộ', ref: '~1600 Elo, ít khi mất quân không', depth: 4, time: 800, noise: 30, blunder: 0, margin: 120 },
  { name: '5. Chuyên gia', ref: '~1900 Elo, tính sâu ~6 nước', depth: 6, time: 1500, noise: 10, blunder: 0, margin: 40 },
  { name: '6. Kiện tướng', ref: '~2200 Elo, tính 3 giây/nước', depth: 9, time: 3000, noise: 0, blunder: 0, margin: 30 },
  { name: '7. Đại kiện tướng', ref: '~2400+ Elo, tính 5 giây/nước', depth: 14, time: 5000, noise: 0, blunder: 0, margin: 25 },
  { name: '8. Kỳ Vương', ref: 'Mạnh nhất máy bạn chạy được, 9 giây/nước', depth: 30, time: 9000, noise: 0, blunder: 0, margin: 20 },
];
const GEMINI_MIN_LEVEL = 4; // index 4 = cấp 5

const TYPE_CODE = { K: 1, Q: 2, R: 3, B: 4, N: 5, G: 6, P: 7, k: 9, a: 10, e: 11, h: 12, r: 13, c: 14, p: 15 };
const CODE_TYPE = {};
for (const [t, code] of Object.entries(TYPE_CODE)) CODE_TYPE[code] = t;

let aiSide = SIDE_XIANGQI;
let aiLevelIdx = 2;
let aiThinking = false;
let aiRequestId = 0;
let geminiEnabled = false;
let geminiKey = '';
let geminiModel = 'gemini-2.5-flash';
let geminiTokens = 0;
const geminiCache = new Map();

const aiBarEl = document.getElementById('ai-bar');
const selAiLevel = document.getElementById('sel-ai-level');
const selAiSide = document.getElementById('sel-ai-side');
const aiLevelDescEl = document.getElementById('ai-level-desc');
const chkGemini = document.getElementById('chk-gemini');
const inputGeminiKey = document.getElementById('input-gemini-key');
const inputGeminiModel = document.getElementById('input-gemini-model');
const btnSaveGemini = document.getElementById('btn-save-gemini');
const btnClearGemini = document.getElementById('btn-clear-gemini');
const geminiStatusEl = document.getElementById('gemini-status');
const aiCommentCardEl = document.getElementById('ai-comment-card');
const aiCommentEl = document.getElementById('ai-comment');

function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (e) { return fallback; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
}
function lsRemove(key) {
  try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
}

function loadAISettings() {
  aiLevelIdx = Math.min(AI_LEVELS.length - 1, Math.max(0, parseInt(lsGet('dtdq_ai_level', '2'), 10) || 0));
  aiSide = lsGet('dtdq_ai_side', SIDE_XIANGQI) === SIDE_CHESS ? SIDE_CHESS : SIDE_XIANGQI;
  geminiKey = lsGet('dtdq_gemini_key', '');
  geminiModel = lsGet('dtdq_gemini_model', 'gemini-2.5-flash');
  geminiEnabled = lsGet('dtdq_gemini_on', '0') === '1';
  geminiTokens = parseInt(lsGet('dtdq_gemini_tokens', '0'), 10) || 0;

  selAiLevel.innerHTML = '';
  AI_LEVELS.forEach((lv, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = lv.name;
    selAiLevel.appendChild(opt);
  });
  selAiLevel.value = String(aiLevelIdx);
  selAiSide.value = aiSide === SIDE_CHESS ? 'xiangqi' : 'chess';
  inputGeminiKey.value = geminiKey;
  inputGeminiModel.value = geminiModel;
  chkGemini.checked = geminiEnabled;
  updateAILevelDesc();
  updateGeminiStatus();
}

function updateAILevelDesc() {
  const lv = AI_LEVELS[aiLevelIdx];
  const geminiNote = aiLevelIdx >= GEMINI_MIN_LEVEL ? ' • Có thể bật Gemini cố vấn' : '';
  aiLevelDescEl.textContent = `${lv.ref}${geminiNote}`;
}

function updateGeminiStatus(extra = '', state = '') {
  let base;
  if (!geminiEnabled) base = 'Gemini: tắt';
  else if (!geminiKey) base = 'Gemini: chưa có key';
  else if (aiLevelIdx < GEMINI_MIN_LEVEL) base = 'Gemini: chỉ dùng từ cấp 5';
  else base = 'Gemini: bật';
  geminiStatusEl.textContent = `${base}${extra ? ' • ' + extra : ''} • Tokens đã dùng: ${geminiTokens}`;
  geminiStatusEl.className = `online-status ${state}`.trim();
}

function setAIComment(text) {
  aiCommentEl.textContent = text;
}

function boardToCodes(b) {
  const codes = new Array(ROWS * COLS).fill(0);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = b[r][c];
      if (p) codes[r * COLS + c] = TYPE_CODE[p.type];
    }
  }
  return codes;
}

// Bàn cờ dạng chữ gọn (10 dòng × 9 ký tự) — ít token nhất có thể
function boardToText(b) {
  const lines = [];
  for (let r = 0; r < ROWS; r++) {
    let s = '';
    for (let c = 0; c < COLS; c++) s += b[r][c] ? b[r][c].type : '.';
    lines.push(`${ROWS - r} ${s}`);
  }
  lines.push('  ABCDEFGHI');
  return lines.join('\n');
}

// --- Chạy engine trong Web Worker (không đơ giao diện); lỗi thì chạy trực tiếp ---
let engineWorker = null;
let engineWorkerBroken = false;
let engineLocal = null;
let engineMsgId = 0;

function runEngineLocal(params) {
  return new Promise((resolve) => {
    setTimeout(() => {
      engineLocal = engineLocal || DTDQ_ENGINE_SOURCE();
      resolve(engineLocal.search(params));
    }, 30);
  });
}

function runEngine(params) {
  if (engineWorkerBroken || typeof Worker === 'undefined') return runEngineLocal(params);
  try {
    if (!engineWorker) {
      const src = `(${DTDQ_ENGINE_SOURCE.toString()})();`;
      engineWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
    }
  } catch (e) {
    engineWorkerBroken = true;
    return runEngineLocal(params);
  }
  const w = engineWorker;
  return new Promise((resolve) => {
    const id = ++engineMsgId;
    const cleanup = () => {
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', onErr);
    };
    const onMsg = (e) => {
      if (!e.data || e.data.id !== id) return;
      cleanup();
      resolve(e.data.result);
    };
    const onErr = () => {
      cleanup();
      engineWorkerBroken = true;
      engineWorker = null;
      runEngineLocal(params).then(resolve);
    };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    w.postMessage({ id, params });
  });
}

function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function pickMoveForLevel(moves, level) {
  const scored = moves.filter((m) => m.s !== null);
  const pool = scored.length ? scored : moves;
  if (level.blunder && Math.random() < level.blunder) {
    return moves[Math.floor(Math.random() * moves.length)];
  }
  if (level.noise) {
    let best = pool[0], bestVal = -Infinity;
    for (const m of pool) {
      const v = m.s + gauss() * level.noise;
      if (v > bestVal) { bestVal = v; best = m; }
    }
    return best;
  }
  return pool[0];
}

function fmtScore(s) {
  if (s === null || s === undefined) return '?';
  if (Math.abs(s) > 99000) {
    const plies = 100000 - Math.abs(s);
    const n = Math.ceil(plies / 2);
    return s > 0 ? `máy chiếu bí sau ${n} nước` : `máy sắp bị chiếu bí (${n} nước)`;
  }
  const v = s / 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}`;
}

function moveLabel(m) {
  const p = board[m.fromR][m.fromC];
  const sym = p ? PIECE_META[p.type].symbol : '?';
  const promo = m.promo ? `=${PIECE_META[CODE_TYPE[m.promo]].symbol}` : '';
  return `${sym} ${formatCoord(m.fromR, m.fromC)}→${formatCoord(m.toR, m.toC)}${promo}`;
}

const GEMINI_SYSTEM =
  'Cờ lai 9x10: Phe Cờ Tướng (Đỏ) đi trước. chữ HOA=Cờ Vua (Trắng, dưới): K Vua,Q Hậu(tối đa 4 ô),R Xe,B Tượng(tối đa 4 ô),N Mã,G Cận vệ(1 ô mọi hướng),P Tốt. ' +
  'chữ thường=Cờ Tướng (Đỏ, trên): k Tướng,a Sĩ,e Tượng(được qua sông),h Mã(bị cản chân),r Xe,c Pháo(ngòi quân bất kỳ),p Tốt. ' +
  '"."=trống. Vua/Tướng không được đối mặt cùng cột. Các nước ứng viên đã hợp lệ, số trong ngoặc là đánh giá của engine. ' +
  'Chọn 1 nước tốt nhất về chiến lược. Chỉ trả JSON: {"i":số_thứ_tự,"c":"nhận xét ≤12 từ tiếng Việt"}';

async function askGemini(cands, sideNum) {
  const boardStr = boardToText(board);
  const candText = cands
    .map((m, i) => {
      const p = board[m.fromR][m.fromC];
      const promo = m.promo ? `=${CODE_TYPE[m.promo]}` : '';
      return `${i}) ${p.type} ${formatCoord(m.fromR, m.fromC)}-${formatCoord(m.toR, m.toC)}${promo} (${(m.s / 100).toFixed(1)})`;
    })
    .join('\n');
  const prompt = `Bên đi: ${sideNum === 0 ? 'Trắng' : 'Đỏ'}\n${boardStr}\nỨng viên:\n${candText}`;

  // Cùng thế cờ + cùng ứng viên => dùng lại kết quả, không gọi API lần nữa
  const cacheKey = `${sideNum}|${boardStr}|${candText}`;
  if (geminiCache.has(cacheKey)) {
    updateGeminiStatus('dùng lại kết quả cũ (0 token)', 'connected');
    return geminiCache.get(cacheKey);
  }

  const body = {
    systemInstruction: { parts: [{ text: GEMINI_SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 80,
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  const call = () =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });

  try {
    updateGeminiStatus('đang hỏi...');
    let res = await call();
    if (res.status === 400 && body.generationConfig.thinkingConfig) {
      // Một số model không hỗ trợ tắt "thinking" → thử lại không có tuỳ chọn này
      delete body.generationConfig.thinkingConfig;
      res = await call();
    }
    if (!res.ok) {
      const hint = res.status === 401 || res.status === 403 ? 'key sai/hết hạn' : res.status === 429 ? 'hết hạn mức' : `lỗi ${res.status}`;
      updateGeminiStatus(`${hint} — dùng engine`, 'error');
      return null;
    }
    const data = await res.json();
    const used = (data.usageMetadata && data.usageMetadata.totalTokenCount) || 0;
    geminiTokens += used;
    lsSet('dtdq_gemini_tokens', String(geminiTokens));

    const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    const text = parts.map((p) => p.text || '').join('');
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const i = Number(json.i);
    if (!Number.isInteger(i) || i < 0 || i >= cands.length) {
      updateGeminiStatus('trả lời không hợp lệ — dùng engine', 'error');
      return null;
    }
    const out = { i, c: String(json.c || '').slice(0, 120) };
    geminiCache.set(cacheKey, out);
    if (geminiCache.size > 300) geminiCache.delete(geminiCache.keys().next().value);
    updateGeminiStatus(`lượt này ${used} tokens`, 'connected');
    return out;
  } catch (e) {
    updateGeminiStatus(e.name === 'AbortError' ? 'quá lâu — dùng engine' : 'không kết nối được — dùng engine', 'error');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function scheduleAI(delay = 250) {
  if (gameMode !== 'ai' || gameOver || pendingPromo || turn !== aiSide) return;
  const reqId = ++aiRequestId;
  aiThinking = true;
  render();
  setTimeout(() => runAIMove(reqId), delay);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runAIMove(reqId) {
  if (reqId !== aiRequestId || gameMode !== 'ai' || gameOver || turn !== aiSide) return;
  const level = AI_LEVELS[aiLevelIdx];
  const sideNum = aiSide === SIDE_CHESS ? 0 : 1;
  const useGemini = geminiEnabled && !!geminiKey && aiLevelIdx >= GEMINI_MIN_LEVEL;
  const needMargin = level.noise || level.blunder || useGemini;
  const t0 = performance.now();

  const result = await runEngine({
    board: boardToCodes(board),
    side: sideNum,
    maxDepth: level.depth,
    timeMs: level.time,
    margin: needMargin ? level.margin : 0,
  });
  if (reqId !== aiRequestId) return;
  if (!result || !result.moves.length) {
    aiThinking = false;
    render();
    return;
  }

  let chosen = pickMoveForLevel(result.moves, level);
  let comment = `Engine: độ sâu ${result.depth}, ${result.nodes.toLocaleString('vi-VN')} thế cờ, đánh giá ${fmtScore(result.moves[0].s)}`;

  if (useGemini) {
    const best = result.moves[0].s;
    const cands = result.moves.filter((m) => m.s !== null && Math.abs(best) < 99000 && m.s >= best - level.margin).slice(0, 3);
    // Chỉ gọi Gemini khi thật sự có nhiều nước ngang nhau → tiết kiệm token
    if (cands.length >= 2) {
      const g = await askGemini(cands, sideNum);
      if (reqId !== aiRequestId) return;
      if (g) {
        chosen = cands[g.i];
        if (g.c) comment = `Gemini: ${g.c}`;
      }
    } else {
      updateGeminiStatus('nước rõ ràng, không cần hỏi (0 token)');
    }
  }

  const elapsed = performance.now() - t0;
  if (elapsed < 300) await sleep(300 - elapsed);
  if (reqId !== aiRequestId || turn !== aiSide) return;

  aiThinking = false;
  setAIComment(`${moveLabel(chosen)} — ${comment}`);
  const promoType = chosen.promo ? CODE_TYPE[chosen.promo] : null;
  executeMove(chosen.fromR, chosen.fromC, chosen.toR, chosen.toC, promoType);
}

function onCellClick(r, c) {
  if (gameOver || pendingPromo) return;
  if (gameMode === 'ai' && (turn === aiSide || aiThinking)) return;
  if (gameMode === 'online') {
    if (!onlineConnected || !sidesAgreed || turn !== mySide) return;
  }

  const clicked = board[r][c];
  const isTargetValid = validMoves.some((m) => m.r === r && m.c === c);

  if (selected && isTargetValid) {
    executeMove(selected.r, selected.c, r, c);
    return;
  }

  if (clicked && clicked.side === turn) {
    if (selected && selected.r === r && selected.c === c) {
      selected = null;
      validMoves = [];
    } else {
      selected = { r, c };
      validMoves = getLegalMoves(board, r, c);
    }
    render();
  } else {
    selected = null;
    validMoves = [];
    render();
  }
}

function calcMaterial() {
  let cScore = 0;
  let xScore = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.type === 'K' || p.type === 'k') continue;
      if (p.side === SIDE_CHESS) cScore += PIECE_META[p.type].value;
      else xScore += PIECE_META[p.type].value;
    }
  }
  return { cScore, xScore };
}

function render() {
  boardEl.innerHTML = '';
  const inCheckSide = isInCheck(board, turn) ? turn : null;
  const royalPos = inCheckSide ? findRoyal(board, inCheckSide) : null;
  const isFlipped =
    (gameMode === 'online' && mySide === SIDE_XIANGQI) ||
    (gameMode === 'ai' && aiSide === SIDE_CHESS);

  boardLabelTopEl.textContent = isFlipped ? 'PHE CỜ VUA (TRẮNG)' : 'PHE CỜ TƯỚNG (ĐỎ)';
  boardLabelTopEl.style.color = isFlipped ? '#a8d5ff' : '#ff9c9c';
  boardLabelBottomEl.textContent = isFlipped ? 'PHE CỜ TƯỚNG (ĐỎ)' : 'PHE CỜ VUA (TRẮNG)';
  boardLabelBottomEl.style.color = isFlipped ? '#ff9c9c' : '#a8d5ff';

  for (let vr = 0; vr < ROWS; vr++) {
    for (let vc = 0; vc < COLS; vc++) {
      const r = isFlipped ? ROWS - 1 - vr : vr;
      const c = isFlipped ? COLS - 1 - vc : vc;

      const cell = document.createElement('div');
      const isLight = (r + c) % 2 === 0;
      cell.className = `cell ${isLight ? 'light' : 'dark'}`;

      if (inPalace(r, c)) cell.classList.add('palace');
      if (!isFlipped) {
        if (r === 4) cell.classList.add('river-top');
        if (r === 5) cell.classList.add('river-bottom');
      } else {
        if (r === 5) cell.classList.add('river-top');
        if (r === 4) cell.classList.add('river-bottom');
      }

      if (lastMove && ((lastMove.fromR === r && lastMove.fromC === c) || (lastMove.toR === r && lastMove.toC === c))) {
        cell.classList.add('last-move');
      }
      if (selected && selected.r === r && selected.c === c) {
        cell.classList.add('selected');
      }
      if (royalPos && royalPos.r === r && royalPos.c === c) {
        cell.classList.add('in-check');
      }

      const isMoveHint = validMoves.some((m) => m.r === r && m.c === c);
      if (isMoveHint) {
        cell.classList.add(board[r][c] ? 'valid-capture' : 'valid-move');
      }

      const p = board[r][c];
      if (p) {
        const pieceEl = document.createElement('div');
        const isCrossedPawn = p.type === 'p' && r >= 5;
        pieceEl.className = `piece ${p.side}${isCrossedPawn ? ' crossed' : ''}`;
        pieceEl.title = isCrossedPawn
          ? 'Tốt Đỏ (Đã qua sông: đi thẳng/ngang, xuống hàng cuối phong Pháo/Mã)'
          : PIECE_META[p.type].name;
        pieceEl.textContent = PIECE_META[p.type].symbol;
        if (p.type === 'Q' || p.type === 'B') {
          const badge = document.createElement('span');
          badge.className = 'piece-badge';
          badge.textContent = '≤4';
          pieceEl.appendChild(badge);
        }
        cell.appendChild(pieceEl);
      }

      cell.addEventListener('click', () => onCellClick(r, c));
      boardEl.appendChild(cell);
    }
  }

  // Turn indicator
  turnIndicatorEl.className = `turn-indicator ${turn === SIDE_XIANGQI ? 'xiangqi' : ''}`;
  if (gameMode === 'online') {
    if (!onlineConnected) {
      turnTextEl.textContent = 'Chờ kết nối phòng Online...';
    } else if (!sidesAgreed) {
      turnTextEl.textContent = 'Đang thỏa thuận chọn phe...';
    } else {
      const isMyTurn = turn === mySide;
      const sideName = turn === SIDE_CHESS ? 'Phe Cờ Vua (Trắng)' : 'Phe Cờ Tướng (Đỏ)';
      turnTextEl.textContent = `${sideName} ${isMyTurn ? '— Lượt bạn!' : '— Chờ đối thủ'}`;
    }
  } else {
    const sideName = turn === SIDE_CHESS ? 'Phe Cờ Vua (Trắng)' : 'Phe Cờ Tướng (Đỏ)';
    if (gameMode === 'ai') {
      turnTextEl.textContent = turn === aiSide
        ? `${sideName} — Máy (${AI_LEVELS[aiLevelIdx].name}) đang nghĩ...`
        : `${sideName} — Lượt bạn!`;
    } else {
      turnTextEl.textContent = sideName;
    }
  }

  // Status banner
  if (gameOver) {
    const winner = turn === SIDE_CHESS ? 'Phe Cờ Tướng (Đỏ)' : 'Phe Cờ Vua (Trắng)';
    statusBannerEl.textContent = `🏆 CHIẾU BÍ! ${winner} chiến thắng!`;
    statusBannerEl.className = 'card status-banner win';
  } else if (inCheckSide) {
    const checkedName = inCheckSide === SIDE_CHESS ? 'Vua Trắng' : 'Tướng Đỏ';
    statusBannerEl.textContent = `⚠️ ${checkedName} đang bị CHIẾU!`;
    statusBannerEl.className = 'card status-banner';
  } else {
    statusBannerEl.className = 'card status-banner hidden';
  }

  // Material bar
  const { cScore, xScore } = calcMaterial();
  const total = cScore + xScore || 1;
  scoreChessEl.textContent = cScore.toFixed(1);
  scoreXiangqiEl.textContent = xScore.toFixed(1);
  barXiangqiEl.style.width = `${(xScore / total) * 100}%`;
  barChessEl.style.width = `${(cScore / total) * 100}%`;

  // Captured lists
  capturedXiangqiEl.innerHTML = captured.xiangqi.map((t) => `<span>${PIECE_META[t].symbol}</span>`).join('') || '<span style="color:#657086;font-size:0.78rem">Chưa có</span>';
  capturedChessEl.innerHTML = captured.chess.map((t) => `<span>${PIECE_META[t].symbol}</span>`).join('') || '<span style="color:#657086;font-size:0.78rem">Chưa có</span>';

  // Move history
  moveHistoryEl.innerHTML = '';
  history.forEach((item, idx) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="move-side ${item.side === SIDE_XIANGQI ? 'xiangqi-text' : 'chess-text'}">#${idx + 1}</span><span>${item.notation}</span>`;
    moveHistoryEl.appendChild(li);
  });
  moveHistoryEl.scrollTop = moveHistoryEl.scrollHeight;

  btnUndo.disabled = gameMode === 'online' || history.length === 0 || pendingPromo !== null;
}

// Event listeners
btnUndo.addEventListener('click', () => {
  if (gameMode === 'online' || history.length === 0 || pendingPromo) return;
  // In AI mode, undo 2 ply if it's player's turn so player gets their move back
  const steps = gameMode === 'ai' && turn !== aiSide && history.length >= 2 ? 2 : 1;
  let snap;
  for (let i = 0; i < steps; i++) {
    snap = history.pop();
  }
  board = snap.board;
  turn = snap.turn;
  captured = snap.captured;
  lastMove = snap.lastMove;
  selected = null;
  validMoves = [];
  gameOver = false;
  aiRequestId++;
  aiThinking = false;
  render();
  scheduleAI(400);
});

btnReset.addEventListener('click', () => {
  initGame();
  if (gameMode === 'online' && conn && conn.open) {
    conn.send({ type: 'reset' });
  }
});

function setMode(mode) {
  gameMode = mode;
  btnPvP.classList.toggle('active', mode === 'pvp');
  btnAI.classList.toggle('active', mode === 'ai');
  btnOnline.classList.toggle('active', mode === 'online');
  onlineBarEl.classList.toggle('hidden', mode !== 'online');
  aiBarEl.classList.toggle('hidden', mode !== 'ai');
  aiCommentCardEl.classList.toggle('hidden', mode !== 'ai');
  if (mode !== 'online') {
    disconnectOnline();
  }
  initGame();
}

selAiLevel.addEventListener('change', () => {
  aiLevelIdx = parseInt(selAiLevel.value, 10) || 0;
  lsSet('dtdq_ai_level', String(aiLevelIdx));
  updateAILevelDesc();
  updateGeminiStatus();
  render();
});

selAiSide.addEventListener('change', () => {
  aiSide = selAiSide.value === 'chess' ? SIDE_XIANGQI : SIDE_CHESS;
  lsSet('dtdq_ai_side', aiSide);
  setAIComment('Chưa có nước đi.');
  initGame();
});

chkGemini.addEventListener('change', () => {
  geminiEnabled = chkGemini.checked;
  lsSet('dtdq_gemini_on', geminiEnabled ? '1' : '0');
  updateGeminiStatus();
});

btnSaveGemini.addEventListener('click', () => {
  geminiKey = inputGeminiKey.value.trim();
  geminiModel = inputGeminiModel.value.trim() || 'gemini-2.5-flash';
  inputGeminiModel.value = geminiModel;
  lsSet('dtdq_gemini_key', geminiKey);
  lsSet('dtdq_gemini_model', geminiModel);
  updateGeminiStatus(geminiKey ? 'đã lưu key' : 'chưa có key', geminiKey ? 'connected' : '');
});

btnClearGemini.addEventListener('click', () => {
  geminiKey = '';
  inputGeminiKey.value = '';
  lsRemove('dtdq_gemini_key');
  updateGeminiStatus('đã xoá key');
});

loadAISettings();

btnPvP.addEventListener('click', () => setMode('pvp'));
btnAI.addEventListener('click', () => setMode('ai'));
btnOnline.addEventListener('click', () => setMode('online'));

// --- Online (PeerJS WebRTC) ---
function setOnlineStatus(msg, state = '') {
  onlineStatusEl.textContent = msg;
  onlineStatusEl.className = `online-status ${state}`.trim();
}

function disconnectOnline() {
  onlineConnected = false;
  mySide = null;
  myPref = null;
  oppPref = null;
  sidesAgreed = false;
  if (conn) {
    conn.close();
    conn = null;
  }
  if (peer) {
    peer.destroy();
    peer = null;
  }
  roomInfoEl.classList.add('hidden');
  negotiationBarEl.classList.add('hidden');
  setOnlineStatus('Chưa kết nối phòng nào');
}

function sideLabel(side) {
  if (side === SIDE_CHESS) return 'Cờ Vua (Trắng)';
  if (side === SIDE_XIANGQI) return 'Cờ Tướng (Đỏ)';
  return 'Chưa chọn';
}

function updateNegotiationUI() {
  if (gameMode !== 'online' || !onlineConnected) {
    negotiationBarEl.classList.add('hidden');
    return;
  }
  negotiationBarEl.classList.remove('hidden');

  btnPickChess.classList.toggle('btn-pick-active-chess', myPref === SIDE_CHESS);
  btnPickXiangqi.classList.toggle('btn-pick-active-xiangqi', myPref === SIDE_XIANGQI);

  if (sidesAgreed) {
    btnPickChess.classList.add('hidden');
    btnPickXiangqi.classList.add('hidden');
    btnPickRandom.classList.add('hidden');
    btnRenegotiate.classList.remove('hidden');
    negSummaryEl.textContent = `Đã chốt! Bạn cầm ${sideLabel(mySide)} — Bắt đầu đánh!`;
    negSummaryEl.className = 'neg-summary agreed';
    setOnlineStatus(`Đã kết nối! Bạn cầm Phe ${sideLabel(mySide)}`, 'connected');
  } else {
    btnPickChess.classList.remove('hidden');
    btnPickXiangqi.classList.remove('hidden');
    btnPickRandom.classList.remove('hidden');
    btnRenegotiate.classList.add('hidden');

    if (myPref && oppPref && myPref === oppPref) {
      negSummaryEl.textContent = `⚠️ Cả 2 đều chọn ${sideLabel(myPref)}! Hãy đổi bên hoặc bấm Ngẫu nhiên.`;
      negSummaryEl.className = 'neg-summary conflict';
    } else {
      negSummaryEl.textContent = `Bạn: ${sideLabel(myPref)} • Đối thủ: ${sideLabel(oppPref)}`;
      negSummaryEl.className = 'neg-summary';
    }
    setOnlineStatus('Đã kết nối! Hãy thỏa thuận chọn phe.', 'connected');
  }
}

function checkNegotiationAgreement() {
  if (myPref && oppPref && myPref !== oppPref) {
    mySide = myPref;
    sidesAgreed = true;
    initGame();
  }
  updateNegotiationUI();
  render();
}

function applyRandomSides(hostSide) {
  mySide = isHost ? hostSide : (hostSide === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS);
  myPref = mySide;
  oppPref = mySide === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS;
  sidesAgreed = true;
  initGame();
  updateNegotiationUI();
}

function resetNegotiation() {
  myPref = null;
  oppPref = null;
  mySide = null;
  sidesAgreed = false;
  initGame();
  updateNegotiationUI();
}

function setupConnection(connection) {
  conn = connection;
  conn.on('open', () => {
    onlineConnected = true;
    resetNegotiation();
  });

  conn.on('data', (data) => {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'move') {
      executeMove(data.fromR, data.fromC, data.toR, data.toC, data.promoChoice || null, true);
    } else if (data.type === 'reset') {
      initGame();
    } else if (data.type === 'pick_side') {
      oppPref = data.side;
      checkNegotiationAgreement();
    } else if (data.type === 'random_sides') {
      applyRandomSides(data.hostSide);
    } else if (data.type === 'renegotiate') {
      resetNegotiation();
    }
  });

  conn.on('close', () => {
    onlineConnected = false;
    sidesAgreed = false;
    updateNegotiationUI();
    setOnlineStatus('Đối thủ đã thoát phòng.', 'error');
    render();
  });

  conn.on('error', () => {
    setOnlineStatus('Lỗi kết nối với đối thủ.', 'error');
  });
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

btnCreateRoom.addEventListener('click', () => {
  if (typeof Peer === 'undefined') {
    setOnlineStatus('Không tải được thư viện PeerJS (cần mạng Internet).', 'error');
    return;
  }
  disconnectOnline();
  const code = generateRoomCode();
  isHost = true;
  setOnlineStatus('Đang tạo phòng...');

  peer = new Peer(PEER_PREFIX + code);
  peer.on('open', () => {
    roomCodeDisplayEl.textContent = code;
    roomInfoEl.classList.remove('hidden');
    setOnlineStatus(`Đang chờ đối thủ vào mã ${code}...`);
  });

  peer.on('connection', (incoming) => {
    if (conn && conn.open) {
      incoming.close();
      return;
    }
    setupConnection(incoming);
  });

  peer.on('error', (err) => {
    setOnlineStatus(`Lỗi phòng chờ: ${err.type || 'không xác định'}`, 'error');
  });
});

btnCopyRoom.addEventListener('click', () => {
  const code = roomCodeDisplayEl.textContent;
  const shareText = window.location.protocol.startsWith('http')
    ? `${window.location.origin}${window.location.pathname}?room=${code}`
    : code;
  navigator.clipboard?.writeText(shareText).then(() => {
    const old = btnCopyRoom.textContent;
    btnCopyRoom.textContent = '✓ Đã copy';
    setTimeout(() => { btnCopyRoom.textContent = old; }, 1500);
  });
});

function joinRoomByCode(rawCode) {
  if (typeof Peer === 'undefined') {
    setOnlineStatus('Không tải được thư viện PeerJS (cần mạng Internet).', 'error');
    return;
  }
  const code = rawCode.trim().toUpperCase();
  if (!code) return;

  disconnectOnline();
  isHost = false;
  setOnlineStatus(`Đang vào phòng ${code}...`);

  peer = new Peer();
  peer.on('open', () => {
    const connection = peer.connect(PEER_PREFIX + code, { reliable: true });
    setupConnection(connection);
  });

  peer.on('error', (err) => {
    setOnlineStatus(`Không tìm thấy phòng ${code} (${err.type || 'lỗi'}).`, 'error');
  });
}

btnJoinRoom.addEventListener('click', () => joinRoomByCode(inputRoomCode.value));
inputRoomCode.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') joinRoomByCode(inputRoomCode.value);
});

function pickMySide(side) {
  if (!onlineConnected || sidesAgreed) return;
  myPref = side;
  if (conn && conn.open) {
    conn.send({ type: 'pick_side', side });
  }
  checkNegotiationAgreement();
}

btnPickChess.addEventListener('click', () => pickMySide(SIDE_CHESS));
btnPickXiangqi.addEventListener('click', () => pickMySide(SIDE_XIANGQI));

btnPickRandom.addEventListener('click', () => {
  if (!onlineConnected || sidesAgreed) return;
  const hostSide = Math.random() < 0.5 ? SIDE_CHESS : SIDE_XIANGQI;
  if (conn && conn.open) {
    conn.send({ type: 'random_sides', hostSide });
  }
  applyRandomSides(hostSide);
});

btnRenegotiate.addEventListener('click', () => {
  if (!onlineConnected) return;
  if (conn && conn.open) {
    conn.send({ type: 'renegotiate' });
  }
  resetNegotiation();
});

btnRules.addEventListener('click', () => rulesModal.classList.remove('hidden'));
btnCloseRules.addEventListener('click', () => rulesModal.classList.add('hidden'));
rulesModal.addEventListener('click', (e) => {
  if (e.target === rulesModal) rulesModal.classList.add('hidden');
});

initGame();

// Auto-join if ?room=CODE is present in URL
const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom) {
  setMode('online');
  inputRoomCode.value = urlRoom.toUpperCase();
  joinRoomByCode(urlRoom);
}

// --- Kiểm tra cập nhật phiên bản ---
function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function showUpdateBanner(message, downloadUrl = '') {
  const bannerEl = document.getElementById('update-banner');
  const textEl = document.getElementById('update-text');
  const linkEl = document.getElementById('update-link');
  const dismissBtn = document.getElementById('btn-dismiss-update');
  if (!bannerEl || !textEl) return;

  textEl.textContent = message;
  if (downloadUrl) {
    linkEl.href = downloadUrl;
    linkEl.classList.remove('hidden');
  } else {
    linkEl.classList.add('hidden');
  }
  dismissBtn.onclick = () => bannerEl.classList.add('hidden');
  bannerEl.classList.remove('hidden');
}

async function checkForUpdates(manual = false) {
  const versionLabelEl = document.getElementById('app-version-label');
  const btnCheckUpdate = document.getElementById('btn-check-update');
  if (btnCheckUpdate && !btnCheckUpdate.dataset.bound) {
    btnCheckUpdate.dataset.bound = '1';
    btnCheckUpdate.addEventListener('click', () => checkForUpdates(true));
  }
  if (versionLabelEl && !versionLabelEl.dataset.bound) {
    versionLabelEl.dataset.bound = '1';
    versionLabelEl.style.cursor = 'pointer';
    versionLabelEl.style.textDecoration = 'underline';
    versionLabelEl.title = 'Bấm để kiểm tra bản cập nhật mới';
    versionLabelEl.addEventListener('click', () => checkForUpdates(true));
  }
  if (versionLabelEl) {
    versionLabelEl.textContent = manual ? `v${APP_VERSION} (đang kiểm tra...)` : `v${APP_VERSION}`;
  }
  if (manual) {
    showUpdateBanner('⏳ Đang kiểm tra phiên bản mới từ GitHub...');
  }

  const manifestUrl = UPDATE_MANIFEST_URL || (window.location.protocol.startsWith('http') ? 'version.json' : '');
  if (!manifestUrl) return;

  try {
    const res = await fetch(`${manifestUrl}${manifestUrl.includes('?') ? '&' : '?'}t=${Date.now()}`);
    if (!res.ok) {
      if (manual) {
        if (versionLabelEl) versionLabelEl.textContent = `v${APP_VERSION}`;
        showUpdateBanner(`❌ Không đọc được version.json (lỗi HTTP ${res.status}). Kiểm tra xem repo GitHub đã để Public và đúng tên nhánh/file chưa.`);
      }
      return;
    }
    const data = await res.json();
    if (!data || !data.version) {
      if (manual) {
        if (versionLabelEl) versionLabelEl.textContent = `v${APP_VERSION}`;
        showUpdateBanner('❌ File version.json trên GitHub bị thiếu trường "version".');
      }
      return;
    }

    if (compareVersions(data.version, APP_VERSION) > 0) {
      showUpdateBanner(
        `🔔 Đã có phiên bản mới v${data.version}${data.notes ? ': ' + data.notes : ''}`,
        data.downloadUrl || ''
      );
      if (versionLabelEl) versionLabelEl.textContent = `v${APP_VERSION} → có v${data.version}!`;
    } else if (manual) {
      if (versionLabelEl) versionLabelEl.textContent = `v${APP_VERSION}`;
      showUpdateBanner(`✅ Bạn đang dùng bản mới nhất (máy: v${APP_VERSION} • GitHub hiện đang trả về: v${data.version}). Nếu bạn vừa sửa GitHub, chờ 1–3 phút để GitHub Raw hết cache nhé!`);
    }
  } catch (e) {
    if (manual) {
      if (versionLabelEl) versionLabelEl.textContent = `v${APP_VERSION}`;
      showUpdateBanner(`❌ Không kiểm tra được (${e.message || 'mất mạng hoặc sai cú pháp JSON'}).`);
    }
  }
}

checkForUpdates(false);
