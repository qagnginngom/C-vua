// Đông Tây Đối Quyết: Cờ Vua vs Cờ Tướng (9x10)
const APP_VERSION = '5.0.0';
// Dán link raw tới file version.json của bạn (ví dụ trên GitHub/Gist) để bản tải offline tự kiểm tra khi có mạng:
const UPDATE_MANIFEST_URL = 'https://raw.githubusercontent.com/qagnginngom/C-vua/refs/heads/main/version.json';
// Dán link Discord Webhook / Formspree / Google Apps Script của bạn vào đây để nhận báo cáo mặc định:
const DEFAULT_WEBHOOK_URL = '';

let ROWS = 10;
let COLS = 9;
let gameVariant = 'hybrid'; // 'hybrid' | 'chess' | 'xiangqi'
const SIDE_CHESS = 'chess';     // Phe Dưới: Trắng (Cờ Lai & Cờ Vua) / Đỏ (Cờ Tướng)
const SIDE_XIANGQI = 'xiangqi'; // Phe Trên: Đỏ (Cờ Lai) / Đen (Cờ Vua & Cờ Tướng)

const BLACK_CHESS_SYM = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
const BLACK_XQ_SYM = { k: '將', a: '士', e: '象', h: '馬', r: '車', c: '砲', p: '卒' };

function getPieceSymbol(p) {
  if (!p) return '';
  if (gameVariant === 'chess' && p.side === SIDE_XIANGQI) return BLACK_CHESS_SYM[p.type] || PIECE_META[p.type].symbol;
  if (gameVariant === 'xiangqi' && p.side === SIDE_XIANGQI) return BLACK_XQ_SYM[p.type] || PIECE_META[p.type].symbol;
  return PIECE_META[p.type].symbol;
}

function getPieceCssClass(p) {
  if (gameVariant === 'chess') return p.side === SIDE_CHESS ? 'chess' : 'chess-black';
  if (gameVariant === 'xiangqi') return p.side === SIDE_CHESS ? 'xiangqi' : 'xiangqi-black';
  return p.side;
}

function sideDisplayName(side) {
  if (gameVariant === 'chess') return side === SIDE_CHESS ? 'Quân Trắng (♔)' : 'Quân Đen (♚)';
  if (gameVariant === 'xiangqi') return side === SIDE_CHESS ? 'Quân Đỏ (帥)' : 'Quân Đen (將)';
  return side === SIDE_CHESS ? 'Phe Cờ Vua (Trắng)' : 'Phe Cờ Tướng (Đỏ)';
}

function sideShortName(side) {
  if (gameVariant === 'chess') return side === SIDE_CHESS ? 'Trắng (♔)' : 'Đen (♚)';
  if (gameVariant === 'xiangqi') return side === SIDE_CHESS ? 'Đỏ (帥)' : 'Đen (將)';
  return side === SIDE_CHESS ? 'Cờ Vua (Trắng)' : 'Cờ Tướng (Đỏ)';
}

const PIECE_META = {
  // Chess pieces (Hybrid balanced values -> tổng đầu trận = 36.0)
  K: { name: 'Vua', symbol: '♔', value: 1000, side: SIDE_CHESS },
  Q: { name: 'Hậu (chéo ≤2, thẳng 1)', symbol: '♕', value: 4.5, side: SIDE_CHESS },
  R: { name: 'Xe Vua', symbol: '♖', value: 5.5, side: SIDE_CHESS },
  B: { name: 'Tượng Vua (≤2 ô)', symbol: '♗', value: 2.5, side: SIDE_CHESS },
  N: { name: 'Mã Vua', symbol: '♘', value: 4.0, side: SIDE_CHESS },
  G: { name: 'Cận Vệ', symbol: '⛨', value: 3.0, side: SIDE_CHESS },
  P: { name: 'Tốt Vua', symbol: '♙', value: 1.4, side: SIDE_CHESS },

  // Xiangqi pieces (Hybrid balanced values -> tổng đầu trận = 36.0)
  k: { name: 'Tướng', symbol: '帥', value: 1000, side: SIDE_XIANGQI },
  a: { name: 'Sĩ', symbol: '仕', value: 1.0, side: SIDE_XIANGQI },
  e: { name: 'Tượng Đỏ (≤2 ô)', symbol: '相', value: 2.0, side: SIDE_XIANGQI },
  h: { name: 'Mã Đỏ', symbol: '馬', value: 3.0, side: SIDE_XIANGQI },
  r: { name: 'Xe Đỏ', symbol: '車', value: 5.0, side: SIDE_XIANGQI },
  c: { name: 'Pháo', symbol: '炮', value: 4.5, side: SIDE_XIANGQI },
  p: { name: 'Tốt Đỏ', symbol: '兵', value: 1.0, side: SIDE_XIANGQI },
};

let board = [];
let turn = SIDE_CHESS;
let selected = null;
let validMoves = [];
let history = [];
let captured = { chess: [], xiangqi: [] };
let lastMove = null;
let gameOver = false;
let gameResult = null; // null | 'chess' | 'xiangqi' | 'draw'
let halfMoveClock = 0;
let positionCounts = new Map();
let gameMode = 'pvp'; // 'pvp' | 'ai' | 'aivai' | 'online'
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
let onlineMap = 'classic'; // 'classic' | 'deathmatch' | 'bluff'
let royalRevealed = { chess: false, xiangqi: false };

// Deathmatch (Bản đồ Tử Chiến Online) & FX state
let soundEnabled = true;
let audioCtx = null;
let fxTimer = null;
let oppHoverCell = null;
let oppIsSelecting = false;
let mindReadCooldown = 0;
let mindRevealedCell = null;
let mindRevealTimer = null;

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
const btnVarHybrid = document.getElementById('btn-var-hybrid');
const btnVarChess = document.getElementById('btn-var-chess');
const btnVarXiangqi = document.getElementById('btn-var-xiangqi');
const btnPvP = document.getElementById('btn-mode-pvp');
const btnAI = document.getElementById('btn-mode-ai');
const btnAivai = document.getElementById('btn-mode-aivai');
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
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnExitFullscreen = document.getElementById('btn-exit-fullscreen');
const fsMiniBarEl = document.getElementById('fs-mini-bar');
const fsTurnTextEl = document.getElementById('fs-turn-text');
const btnFsSound = document.getElementById('btn-fs-sound');
const btnFsExit = document.getElementById('btn-fs-exit');
const btnSound = document.getElementById('btn-sound');
const btnMapClassic = document.getElementById('btn-map-classic');
const btnMapDeathmatch = document.getElementById('btn-map-deathmatch');
const btnMapBluff = document.getElementById('btn-map-bluff');
const deathmatchBarEl = document.getElementById('deathmatch-bar');
const stormStatusEl = document.getElementById('storm-status');
const oppMindHintEl = document.getElementById('opp-mind-hint');
const btnMindRead = document.getElementById('btn-mind-read');
const boardFrameEl = document.getElementById('board-frame');
const vfxCanvasEl = document.getElementById('vfx-canvas');
const fxOverlayEl = document.getElementById('fx-overlay');
const fxTitleEl = document.getElementById('fx-title');
const fxSubEl = document.getElementById('fx-sub');
const btnCloseRules = document.getElementById('btn-close-rules');
const rulesModal = document.getElementById('rules-modal');
const promoModal = document.getElementById('promo-modal');
const promoOptionsEl = document.getElementById('promo-options');

function createInitialBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

  if (gameVariant === 'chess') {
    const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    back.forEach((type, col) => {
      b[0][col] = { type, side: SIDE_XIANGQI }; // Đen (trên)
      b[7][col] = { type, side: SIDE_CHESS };   // Trắng (dưới)
    });
    for (let col = 0; col < 8; col++) {
      b[1][col] = { type: 'P', side: SIDE_XIANGQI };
      b[6][col] = { type: 'P', side: SIDE_CHESS };
    }
    return b;
  }

  if (gameVariant === 'xiangqi') {
    const xBack = ['r', 'h', 'e', 'a', 'k', 'a', 'e', 'h', 'r'];
    xBack.forEach((type, col) => {
      b[0][col] = { type, side: SIDE_XIANGQI }; // Đen (trên)
      b[9][col] = { type, side: SIDE_CHESS };   // Đỏ (dưới)
    });
    b[2][1] = { type: 'c', side: SIDE_XIANGQI };
    b[2][7] = { type: 'c', side: SIDE_XIANGQI };
    b[7][1] = { type: 'c', side: SIDE_CHESS };
    b[7][7] = { type: 'c', side: SIDE_CHESS };
    [0, 2, 4, 6, 8].forEach((col) => {
      b[3][col] = { type: 'p', side: SIDE_XIANGQI };
      b[6][col] = { type: 'p', side: SIDE_CHESS };
    });
    return b;
  }

  // Cờ Lai 9x10 (Hybrid)
  const xBack = ['r', 'h', 'e', 'a', 'k', 'a', 'e', 'h', 'r'];
  xBack.forEach((type, col) => {
    b[0][col] = { type, side: SIDE_XIANGQI };
  });
  b[2][1] = { type: 'c', side: SIDE_XIANGQI };
  b[2][7] = { type: 'c', side: SIDE_XIANGQI };
  [0, 2, 4, 6, 8].forEach((col) => {
    b[3][col] = { type: 'p', side: SIDE_XIANGQI };
  });

  const cBack = ['R', 'N', 'Q', 'B', 'K', 'G', null, 'N', 'R'];
  cBack.forEach((type, col) => {
    if (type) b[9][col] = { type, side: SIDE_CHESS };
  });
  [0, 2, 4, 5, 8].forEach((col) => {
    b[8][col] = { type: 'P', side: SIDE_CHESS };
  });

  return b;
}

function boardKey(b, side) {
  let s = side === SIDE_CHESS ? '0:' : '1:';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = b[r][c];
      s += p ? (p.side === SIDE_CHESS ? p.type : p.type + '_') : '.';
    }
  }
  return s;
}

function shuffleArr(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

function createBluffBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const allSlots = [
    [0,0,'r'],[0,1,'h'],[0,2,'e'],[0,3,'a'],[0,4,'k'],[0,5,'a'],[0,6,'e'],[0,7,'h'],[0,8,'r'],
    [2,1,'c'],[2,7,'c'],[3,0,'p'],[3,2,'p'],[3,4,'p'],[3,6,'p'],[3,8,'p'],
    [9,0,'R'],[9,1,'N'],[9,2,'Q'],[9,3,'B'],[9,4,'K'],[9,5,'G'],[9,7,'N'],[9,8,'R'],
    [8,0,'P'],[8,2,'P'],[8,4,'P'],[8,5,'P'],[8,8,'P'],
  ];
  const allPieces = shuffleArr([
    ...['r','h','e','a','k','a','e','h','r','c','c','p','p','p','p','p'].map((type) => ({ type, side: SIDE_XIANGQI })),
    ...['R','N','Q','B','K','G','N','R','P','P','P','P','P'].map((type) => ({ type, side: SIDE_CHESS })),
  ]);
  allSlots.forEach(([r, c, slotType], idx) => {
    const piece = allPieces[idx];
    b[r][c] = { type: piece.type, side: piece.side, slotType, revealed: false };
  });
  return b;
}

function initGame(customBoard = null) {
  board = customBoard || (isBluffActive() ? createBluffBoard() : createInitialBoard());
  turn = gameVariant === 'hybrid' ? SIDE_XIANGQI : SIDE_CHESS;
  royalRevealed = { chess: false, xiangqi: false };
  selected = null;
  validMoves = [];
  history = [];
  captured = { chess: [], xiangqi: [] };
  lastMove = null;
  gameOver = false;
  gameResult = null;
  halfMoveClock = 0;
  positionCounts = new Map([[boardKey(board, turn), 1]]);
  pendingPromo = null;
  oppHoverCell = null;
  oppIsSelecting = false;
  mindReadCooldown = 0;
  mindRevealedCell = null;
  if (mindRevealTimer) { clearTimeout(mindRevealTimer); mindRevealTimer = null; }
  promoModal.classList.add('hidden');
  aiRequestId++;
  aiThinking = false;
  render();
  if (gameMode === 'ai') scheduleAI(500);
  else if (gameMode === 'aivai' && aivaiRunning) scheduleAI(aivaiDelay());
}

// --- Âm thanh Web Audio & Hiệu ứng Tuyệt Kỹ Tu Tiên ---
function playSfx(kind) {
  if (!soundEnabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;

    const tone = (freq, dur, type = 'sine', vol = 0.14, delay = 0, endFreq = null) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + delay + dur);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur);
    };

    if (kind === 'move') tone(260, 0.06, 'triangle', 0.12, 0, 140);
    else if (kind === 'capture') tone(190, 0.11, 'sawtooth', 0.14, 0, 75);
    else if (kind === 'heavy') {
      tone(140, 0.22, 'sawtooth', 0.18, 0, 55);
      tone(440, 0.18, 'triangle', 0.12, 0.04, 220);
    } else if (kind === 'check') {
      tone(740, 0.14, 'sine', 0.14, 0);
      tone(980, 0.2, 'sine', 0.14, 0.09);
    } else if (kind === 'storm') {
      tone(110, 0.35, 'sawtooth', 0.2, 0, 42);
      tone(82, 0.42, 'square', 0.12, 0.06, 35);
    } else if (kind === 'mind') {
      tone(660, 0.16, 'sine', 0.12, 0, 1100);
      tone(880, 0.22, 'triangle', 0.1, 0.08, 1320);
    } else if (kind === 'win') {
      tone(523, 0.16, 'triangle', 0.15, 0);
      tone(659, 0.16, 'triangle', 0.15, 0.14);
      tone(784, 0.32, 'triangle', 0.18, 0.28);
    }
  } catch (e) { /* ignore audio errors */ }
}

// Âm thanh Meme khi ăn các quân tướng của 2 bên (chạy mọi chế độ & mọi bản đồ)
function playMemeSound(capturedType) {
  if (!soundEnabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;

    const oscPlay = (freq, dur, type, vol, delay = 0, endFreq = null) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + delay + dur);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur);
    };

    const bigPieces = ['Q', 'R', 'r', 'c', 'K', 'k'];
    if (bigPieces.includes(capturedType)) {
      const pick = Math.floor(Math.random() * 2);
      if (pick === 0) {
        // Vine Boom trầm rền
        oscPlay(115, 0.48, 'sine', 0.35, 0, 28);
        oscPlay(72, 0.52, 'triangle', 0.25, 0, 24);
      } else {
        // Sad Trombone (Womp womp wooooomp)
        oscPlay(311, 0.16, 'sawtooth', 0.13, 0, 293);
        oscPlay(293, 0.16, 'sawtooth', 0.13, 0.18, 277);
        oscPlay(277, 0.16, 'sawtooth', 0.13, 0.36, 261);
        oscPlay(261, 0.42, 'sawtooth', 0.15, 0.54, 233);
      }
    } else {
      const pick = Math.floor(Math.random() * 2);
      if (pick === 0) {
        // BONK!
        oscPlay(540, 0.11, 'triangle', 0.24, 0, 150);
        oscPlay(220, 0.09, 'sine', 0.2, 0.02, 95);
      } else {
        // OOF!
        oscPlay(390, 0.14, 'square', 0.12, 0, 165);
        oscPlay(260, 0.12, 'triangle', 0.16, 0.03, 120);
      }
    }
  } catch (e) { /* ignore audio errors */ }
}
window.playMemeSound = playMemeSound;

function triggerFX(title, sub = '', shake = false) {
  if ((!isDeathmatchActive() && !isBluffActive()) || !fxOverlayEl) return;
  fxTitleEl.textContent = title;
  fxSubEl.textContent = sub;
  fxOverlayEl.classList.remove('hidden');
  // Restart CSS animation
  fxOverlayEl.style.animation = 'none';
  void fxOverlayEl.offsetWidth;
  fxOverlayEl.style.animation = '';
  if (shake && boardFrameEl) {
    boardFrameEl.classList.remove('shake');
    void boardFrameEl.offsetWidth;
    boardFrameEl.classList.add('shake');
  }
  if (fxTimer) clearTimeout(fxTimer);
  fxTimer = setTimeout(() => {
    fxOverlayEl.classList.add('hidden');
    if (boardFrameEl) boardFrameEl.classList.remove('shake');
  }, 1250);
}

// --- Bản đồ Tử Chiến (Chỉ hoạt động ở Solo Online) ---
// 5 vòng Bo theo đúng thứ tự: Đỏ -> Xanh dương -> Hồng -> Xanh lục -> Đen
const STORM_STAGES = [
  { id: 1, icon: '🔴', label: 'Bo 1 (Đỏ)', desc: 'giữa cột A & I', warnAt: 8, lockAt: 10, color: '#ef4444', match: (r, c) => (c === 0 || c === 8) && r >= 3 && r <= 6 },
  { id: 2, icon: '🔵', label: 'Bo 2 (Xanh dương)', desc: 'toàn bộ cột A & I', warnAt: 16, lockAt: 18, color: '#3b82f6', match: (r, c) => c === 0 || c === 8 },
  { id: 3, icon: '🩷', label: 'Bo 3 (Hồng)', desc: '2 đầu cột B & H', warnAt: 24, lockAt: 26, color: '#ec4899', match: (r, c) => (c === 1 || c === 7) && (r <= 2 || r >= 7) },
  { id: 4, icon: '🟢', label: 'Bo 4 (Xanh lục)', desc: 'toàn bộ cột B & H', warnAt: 32, lockAt: 34, color: '#22c55e', match: (r, c) => c === 1 || c === 7 },
  { id: 5, icon: '⚫', label: 'Bo 5 (Đen)', desc: 'hàng đáy 1 & 10', warnAt: 40, lockAt: 42, color: '#a855f7', match: (r, c) => r === 0 || r === 9 },
];

const CHECK_MEMES = [
  '👀 Chạy đi đâu bạn ei!',
  '💀 Alo 115 tới hốt Vua!',
  '😏 Né đi gà ơi!',
  '🔥 Chiếu phát rụng nụ!',
  '🗿 Hết cứu rồi bro!',
  '⚡ Tới công chuyện!',
  '😂 Khoanh tay chịu trói!',
  '🫡 Kiếp này bỏ đi bro!',
];

let isFullscreen = false;

function isDeathmatchActive() {
  return gameVariant === 'hybrid' && gameMode === 'online' && onlineMap === 'deathmatch';
}

function isBluffActive() {
  return gameVariant === 'hybrid' && gameMode === 'online' && onlineMap === 'bluff';
}

function controllerOf(p, r) {
  if (!p) return null;
  if (!isBluffActive() || p.revealed) return p.side;
  return r <= 4 ? SIDE_XIANGQI : SIDE_CHESS;
}

function getCellStormLockStage(r, c, plies = history.length) {
  if (!isDeathmatchActive()) return 0;
  for (let i = 0; i < STORM_STAGES.length; i++) {
    const st = STORM_STAGES[i];
    if (plies >= st.lockAt && st.match(r, c)) return st.id;
  }
  return 0;
}

function getCellStormWarnStage(r, c, plies = history.length) {
  if (!isDeathmatchActive()) return 0;
  if (getCellStormLockStage(r, c, plies) > 0) return 0;
  for (let i = 0; i < STORM_STAGES.length; i++) {
    const st = STORM_STAGES[i];
    if (plies >= st.warnAt && plies < st.lockAt && st.match(r, c)) return st.id;
  }
  return 0;
}

function isCellStormLocked(r, c, plies = history.length) {
  return getCellStormLockStage(r, c, plies) > 0;
}

// --- Donghua Tiên Nghịch Canvas VFX Engine ---
let vfxItems = [];
let vfxRaf = null;

function isBoardFlipped() {
  return (gameMode === 'online' && mySide === SIDE_XIANGQI) || (gameMode === 'ai' && aiSide === SIDE_CHESS);
}

function cellCenterPx(r, c, w, h) {
  const flipped = isBoardFlipped();
  const vr = flipped ? ROWS - 1 - r : r;
  const vc = flipped ? COLS - 1 - c : c;
  return { x: ((vc + 0.5) / COLS) * w, y: ((vr + 0.5) / ROWS) * h };
}

function startVfxLoop() {
  if (vfxRaf || !vfxCanvasEl) return;
  const ctx = vfxCanvasEl.getContext('2d');
  const tick = (now) => {
    const rect = vfxCanvasEl.getBoundingClientRect();
    if (vfxCanvasEl.width !== Math.round(rect.width) || vfxCanvasEl.height !== Math.round(rect.height)) {
      vfxCanvasEl.width = Math.max(1, Math.round(rect.width));
      vfxCanvasEl.height = Math.max(1, Math.round(rect.height));
    }
    const w = vfxCanvasEl.width;
    const h = vfxCanvasEl.height;
    ctx.clearRect(0, 0, w, h);

    vfxItems = vfxItems.filter((it) => now - it.start < it.dur);
    for (const it of vfxItems) {
      const t = Math.min(1, (now - it.start) / it.dur);
      const alpha = 1 - t;

      if (it.kind === 'slash') {
        // Kiếm khí xé ngang từ quân đánh tới quân bị ăn
        const p1 = cellCenterPx(it.fromR, it.fromC, w, h);
        const p2 = cellCenterPx(it.toR, it.toC, w, h);
        const curX = p1.x + (p2.x - p1.x) * Math.min(1, t * 2.4);
        const curY = p1.y + (p2.y - p1.y) * Math.min(1, t * 2.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = it.color;
        ctx.shadowColor = it.color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = (it.heavy ? 7 : 4) * (1 - t * 0.6);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(curX, curY);
        ctx.stroke();
        // Lõi sáng trắng bên trong kiếm khí
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (it.heavy ? 2.5 : 1.5) * alpha;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(curX, curY);
        ctx.stroke();
        ctx.restore();
      } else if (it.kind === 'array') {
        // Trận pháp Tu Tiên xoay + sóng xung kích tại ô bị ăn
        const pt = cellCenterPx(it.r, it.c, w, h);
        const maxRad = (w / COLS) * (it.heavy ? 1.55 : 0.95);
        const rad = maxRad * (0.35 + t * 0.75);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(t * Math.PI * 1.4);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = it.color;
        ctx.shadowColor = it.color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = it.heavy ? 2.8 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
        // Ngôi sao 6 cánh / ấn ký bát quái
        if (it.heavy) {
          for (let tri = 0; tri < 2; tri++) {
            ctx.beginPath();
            for (let k = 0; k < 3; k++) {
              const a = (k * 2 * Math.PI) / 3 + (tri * Math.PI) / 3;
              const px = Math.cos(a) * rad * 0.85;
              const py = Math.sin(a) * rad * 0.85;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (it.kind === 'sparks') {
        const pt = cellCenterPx(it.r, it.c, w, h);
        ctx.save();
        for (const sp of it.list) {
          const dist = sp.speed * t * (w / 9);
          const x = pt.x + Math.cos(sp.ang) * dist;
          const y = pt.y + Math.sin(sp.ang) * dist;
          ctx.globalAlpha = Math.max(0, 1 - t * 1.15);
          ctx.fillStyle = sp.color;
          ctx.shadowColor = sp.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(x, y, sp.size * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (it.kind === 'bolt') {
        // Tia sét Thiên Kiếp đánh từ trên xuống ô bo
        const pt = cellCenterPx(it.r, it.c, w, h);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = it.color;
        ctx.shadowColor = it.color;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 3 * alpha + 1;
        ctx.beginPath();
        ctx.moveTo(pt.x + it.seed * 12, 0);
        const segs = 6;
        for (let s = 1; s <= segs; s++) {
          const ratio = s / segs;
          const jitter = s === segs ? 0 : Math.sin(s * 9 + it.seed * 20) * 14;
          ctx.lineTo(pt.x + jitter, pt.y * ratio);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    if (vfxItems.length > 0) {
      vfxRaf = requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, w, h);
      vfxRaf = null;
    }
  };
  vfxRaf = requestAnimationFrame(tick);
}

function spawnCaptureVFX(fromR, fromC, toR, toC, attackerSide, heavy) {
  if (!isDeathmatchActive()) return;
  const now = performance.now();
  const mainColor = attackerSide === SIDE_XIANGQI ? '#ff4d4f' : '#38bdf8';
  const subColor = heavy ? '#facc15' : '#e879f9';
  const count = heavy ? 42 : 20;
  const sparks = [];
  for (let i = 0; i < count; i++) {
    sparks.push({
      ang: Math.random() * Math.PI * 2,
      speed: (heavy ? 0.5 : 0.3) + Math.random() * (heavy ? 1.45 : 0.85),
      size: (heavy ? 2.5 : 1.8) + Math.random() * 2.5,
      color: i % 2 === 0 ? mainColor : subColor,
    });
  }
  vfxItems.push({ kind: 'slash', fromR, fromC, toR, toC, color: mainColor, heavy, start: now, dur: heavy ? 680 : 420 });
  vfxItems.push({ kind: 'array', r: toR, c: toC, color: subColor, heavy, start: now, dur: heavy ? 880 : 520 });
  vfxItems.push({ kind: 'sparks', r: toR, c: toC, list: sparks, start: now, dur: heavy ? 780 : 480 });
  startVfxLoop();
}

function spawnLightningVFX(cells, color) {
  if (!isDeathmatchActive()) return;
  const now = performance.now();
  cells.slice(0, 14).forEach((pos, idx) => {
    vfxItems.push({ kind: 'bolt', r: pos.r, c: pos.c, color, seed: idx + Math.random(), start: now + idx * 25, dur: 650 });
  });
  startVfxLoop();
}

function applyStormCollapse() {
  if (!isDeathmatchActive()) return false;
  const plies = history.length;
  const stage = STORM_STAGES.find((st) => st.lockAt === plies);
  if (!stage) return false;

  const struck = [];
  const struckCells = [];
  let kingDead = false;
  let genDead = false;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (stage.match(r, c)) {
        struckCells.push({ r, c });
        if (board[r][c]) {
          const p = board[r][c];
          struck.push(PIECE_META[p.type].symbol);
          if (p.type === 'K') kingDead = true;
          if (p.type === 'k') genDead = true;
          captured[p.side].push(p.type);
          board[r][c] = null;
        }
      }
    }
  }

  playSfx('storm');
  spawnLightningVFX(struckCells, stage.color);
  const sub = struck.length ? `${stage.icon} ${stage.label} (${stage.desc}) — Sét đánh tan: ${struck.join(' ')}` : `${stage.icon} ${stage.label} đã đóng băng ${stage.desc}!`;
  triggerFX('⚡ THIÊN KIẾP GIÁNG LÂM!', sub, true);

  if (kingDead || genDead) {
    gameOver = true;
    gameResult = kingDead && genDead ? 'draw' : kingDead ? SIDE_XIANGQI : SIDE_CHESS;
    recordScore(gameResult);
    playSfx('win');
    return true;
  }
  return false;
}

function updateDeathmatchHUD() {
  const show = isDeathmatchActive() && onlineConnected;
  deathmatchBarEl.classList.toggle('hidden', !show);
  if (btnExitFullscreen) btnExitFullscreen.classList.toggle('hidden', !isFullscreen);
  if (!show) return;

  const plies = history.length;
  const nextStage = STORM_STAGES.find((st) => plies < st.lockAt);
  if (nextStage) {
    const left = nextStage.lockAt - plies;
    if (plies >= nextStage.warnAt) {
      stormStatusEl.textContent = `🚨 SẮP GIẬT ${nextStage.icon} ${nextStage.label}: còn ${left} nước! Rời khỏi ${nextStage.desc}!`;
    } else {
      stormStatusEl.textContent = `${nextStage.icon} ${nextStage.label}: còn ${left} nước (khóa ${nextStage.desc})`;
    }
  } else {
    stormStatusEl.textContent = '⚫ BO CUỐI ĐÃ KHÉP — TỬ CHIẾN TRUNG TÂM!';
  }

  oppMindHintEl.textContent = oppIsSelecting
    ? '👁️ Đối thủ đang chạm vào 1 quân...'
    : oppHoverCell
      ? '👁️ Đối thủ vừa quan sát bàn cờ'
      : '👁️ Chờ đối thủ chạm quân...';

  if (!sidesAgreed || gameOver) {
    btnMindRead.disabled = true;
    btnMindRead.textContent = '👁️ Đọc Tâm Thuật';
  } else if (mindReadCooldown > 0) {
    btnMindRead.disabled = true;
    btnMindRead.textContent = `👁️ Hồi chiêu (${mindReadCooldown} lượt)`;
  } else {
    btnMindRead.disabled = !oppHoverCell;
    btnMindRead.textContent = oppHoverCell ? '👁️ Đọc Tâm Thuật (Sẵn sàng)' : '👁️ Đọc Tâm Thuật (Chờ địch)';
  }
}

function updateMapCardsUI() {
  const mapWrap = document.querySelector('.map-selector-wrap');
  if (mapWrap) mapWrap.classList.toggle('hidden', gameVariant !== 'hybrid');
  btnMapClassic.classList.toggle('active', onlineMap === 'classic');
  btnMapDeathmatch.classList.toggle('active', onlineMap === 'deathmatch');
  btnMapDeathmatch.classList.toggle('deathmatch', onlineMap === 'deathmatch');
  if (btnMapBluff) {
    btnMapBluff.classList.toggle('active', onlineMap === 'bluff');
    btnMapBluff.classList.toggle('bluff', onlineMap === 'bluff');
  }
  const lockForGuest = onlineConnected && !isHost;
  btnMapClassic.disabled = lockForGuest;
  btnMapDeathmatch.disabled = lockForGuest;
  if (btnMapBluff) btnMapBluff.disabled = lockForGuest;
}

function updateVariantLabels() {
  btnVarHybrid.classList.toggle('active', gameVariant === 'hybrid');
  btnVarChess.classList.toggle('active', gameVariant === 'chess');
  btnVarXiangqi.classList.toggle('active', gameVariant === 'xiangqi');

  const lockVarForGuest = gameMode === 'online' && onlineConnected && !isHost;
  btnVarHybrid.disabled = lockVarForGuest;
  btnVarChess.disabled = lockVarForGuest;
  btnVarXiangqi.disabled = lockVarForGuest;

  // Cập nhật nhãn chọn phe trong Đấu Máy & Thỏa thuận Online
  if (selAiSide && selAiSide.options.length >= 2) {
    if (gameVariant === 'chess') {
      selAiSide.options[0].textContent = '♔ Quân Trắng (đi trước)';
      selAiSide.options[1].textContent = '♚ Quân Đen';
    } else if (gameVariant === 'xiangqi') {
      selAiSide.options[0].textContent = '帥 Quân Đỏ (đi trước)';
      selAiSide.options[1].textContent = '將 Quân Đen';
    } else {
      selAiSide.options[0].textContent = '♔ Cờ Vua (Trắng)';
      selAiSide.options[1].textContent = '帥 Cờ Tướng (Đỏ — đi trước)';
    }
  }
  btnPickChess.textContent = `Chọn ${sideShortName(SIDE_CHESS)}`;
  btnPickXiangqi.textContent = `Chọn ${sideShortName(SIDE_XIANGQI)}`;
}

function setVariant(v, fromRemote = false) {
  if (!fromRemote && gameMode === 'online' && onlineConnected && !isHost) return;
  gameVariant = v === 'chess' || v === 'xiangqi' ? v : 'hybrid';
  ROWS = gameVariant === 'chess' ? 8 : 10;
  COLS = gameVariant === 'chess' ? 8 : 9;
  if (gameVariant !== 'hybrid') onlineMap = 'classic';
  if (!fromRemote && gameMode === 'online' && isHost && conn && conn.open) {
    conn.send({ type: 'variant_config', variant: gameVariant, map: onlineMap });
  }
  updateVariantLabels();
  updateMapCardsUI();
  updateDeathmatchHUD();
  initGame();
}

function findCheckingPieces(b, checkedSide) {
  const royal = findRoyal(b, checkedSide);
  if (!royal) return [];
  const enemySide = checkedSide === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS;
  const attackers = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = b[r][c];
      if (p && controllerOf(p, r) === enemySide) {
        const attacks = getPseudoMoves(b, r, c);
        if (attacks.some((m) => m.r === royal.r && m.c === royal.c)) {
          attackers.push({ r, c });
        }
      }
    }
  }
  return attackers;
}

function toggleFullscreen(forceState = null) {
  isFullscreen = forceState !== null ? forceState : !isFullscreen;
  document.body.classList.toggle('fullscreen-mode', isFullscreen);
  if (fsMiniBarEl) fsMiniBarEl.classList.toggle('hidden', !isFullscreen);
  if (btnFullscreen) btnFullscreen.textContent = isFullscreen ? '✕ Thoát Full' : '⛶ Full';
  updateDeathmatchHUD();
  try {
    if (isFullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!isFullscreen && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch (e) { /* fallback CSS fullscreen works seamlessly */ }
}

function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function inPalace(r, c) {
  if (gameVariant === 'chess') return false;
  if (r >= 0 && r <= 2 && c >= 3 && c <= 5) return true;
  if (gameVariant === 'xiangqi' && r >= 7 && r <= 9 && c >= 3 && c <= 5) return true;
  return false;
}

function inPalaceForSide(r, c, side) {
  if (side === SIDE_XIANGQI) return r >= 0 && r <= 2 && c >= 3 && c <= 5;
  return gameVariant === 'xiangqi' && r >= 7 && r <= 9 && c >= 3 && c <= 5;
}

function inAdvisorZone(r, c, side) {
  if (side === SIDE_XIANGQI && gameVariant === 'hybrid') {
    return r >= 0 && r <= 2 && c >= 2 && c <= 6;
  }
  return inPalaceForSide(r, c, side);
}

function inGuardZone(r, c) {
  return r >= 8 && r <= 9 && c >= 3 && c <= 5;
}

// Generate pseudo-legal moves (without self-check filtering)
function getPseudoMoves(b, r, c) {
  const piece = b[r][c];
  if (!piece) return [];
  const moves = [];
  const side = controllerOf(piece, r);
  // Trong Cờ Bịp (như Cờ Úp): mọi quân chưa lộ diện đi theo vị trí ô ban đầu (slotType)
  const type = (isBluffActive() && !piece.revealed && piece.slotType) ? piece.slotType : piece.type;

  const canCaptureTarget = (target, tr) => {
    if (!target) return false;
    if (controllerOf(target, tr) !== side) return true;
    // Cho phép dùng quân mình ăn vào Vua/Tướng chưa lộ diện của phe mình để giải cứu về vùng 3x3
    return isBluffActive() && (target.type === 'K' || target.type === 'k') && target.side === side && !target.revealed;
  };

  const addIfValid = (nr, nc, canCapture = true, mustCapture = false) => {
    if (!inBounds(nr, nc) || isCellStormLocked(nr, nc)) return false;
    const target = b[nr][nc];
    if (!target) {
      if (!mustCapture) moves.push({ r: nr, c: nc });
      return true;
    }
    if (canCapture && canCaptureTarget(target, nr)) {
      moves.push({ r: nr, c: nc });
    }
    return false;
  };

  const slide = (dirs, maxSteps = 10) => {
    for (const [dr, dc] of dirs) {
      for (let step = 1; step <= maxSteps; step++) {
        const nr = r + dr * step;
        const nc = c + dc * step;
        if (!inBounds(nr, nc) || isCellStormLocked(nr, nc)) break;
        const target = b[nr][nc];
        if (!target) {
          moves.push({ r: nr, c: nc });
        } else {
          if (canCaptureTarget(target, nr)) moves.push({ r: nr, c: nc });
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
      if (gameVariant === 'chess') {
        slide(all8, 10);
      } else {
        slide(diag, 2);
        slide(ortho, 1);
      }
      break;
    case 'R':
    case 'r':
      slide(ortho, 10);
      break;
    case 'B':
      slide(diag, gameVariant === 'chess' ? 10 : 2);
      break;
    case 'N': {
      const jumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
      for (const [dr, dc] of jumps) addIfValid(r + dr, c + dc);
      break;
    }
    case 'P': {
      const dir = side === SIDE_CHESS ? -1 : 1;
      const canDouble = gameVariant === 'chess' && r === (side === SIDE_CHESS ? 6 : 1);
      if (inBounds(r + dir, c) && !isCellStormLocked(r + dir, c) && !b[r + dir][c]) {
        moves.push({ r: r + dir, c });
        if (canDouble && !isCellStormLocked(r + dir * 2, c) && !b[r + dir * 2][c]) {
          moves.push({ r: r + dir * 2, c });
        }
      }
      for (const dc of [-1, 1]) {
        addIfValid(r + dir, c + dc, true, true);
      }
      break;
    }

    // --- XIANGQI ---
    case 'k': {
      const kDirs = gameVariant === 'hybrid' ? all8 : ortho;
      const freeBluffK = isBluffActive() && !royalRevealed[side];
      for (const [dr, dc] of kDirs) {
        if (freeBluffK || inPalaceForSide(r + dr, c + dc, side)) addIfValid(r + dr, c + dc);
      }
      break;
    }
    case 'a':
      for (const [dr, dc] of diag) {
        if (isBluffActive() || inAdvisorZone(r + dr, c + dc, side)) addIfValid(r + dr, c + dc);
      }
      if (isDeathmatchActive()) {
        for (const [dr, dc] of [[0, -1], [0, 1]]) {
          if (inAdvisorZone(r + dr, c + dc, side)) addIfValid(r + dr, c + dc);
        }
      }
      break;
    case 'e':
      if (gameVariant === 'hybrid') {
        slide(diag, 2);
      } else {
        for (const [dr, dc] of diag) {
          const mr = r + dr;
          const mc = c + dc;
          const nr = r + dr * 2;
          const nc = c + dc * 2;
          if (side === SIDE_XIANGQI ? nr > 4 : nr < 5) continue;
          if (inBounds(nr, nc) && !b[mr][mc]) {
            addIfValid(nr, nc);
          }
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
          if (!inBounds(nr, nc) || isCellStormLocked(nr, nc)) break;
          const target = b[nr][nc];
          if (!jumped) {
            if (!target) {
              moves.push({ r: nr, c: nc });
            } else {
              jumped = true;
            }
          } else {
            if (target) {
              if (canCaptureTarget(target, nr)) moves.push({ r: nr, c: nc });
              break;
            }
          }
        }
      }
      break;
    }
    case 'p': {
      const dir = side === SIDE_XIANGQI ? 1 : -1;
      const crossed = side === SIDE_XIANGQI ? r >= 5 : r <= 4;
      addIfValid(r + dir, c);
      if (crossed) {
        addIfValid(r, c - 1);
        addIfValid(r, c + 1);
      }
      break;
    }
  }

  return moves;
}

function findRoyal(b, side) {
  const targetType = gameVariant === 'chess' ? 'K' : gameVariant === 'xiangqi' ? 'k' : (side === SIDE_CHESS ? 'K' : 'k');
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (b[r][c] && b[r][c].side === side && b[r][c].type === targetType) return { r, c };
    }
  }
  return null;
}

function royalsFacing(b) {
  if (gameVariant === 'chess') return false;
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
      if (p && controllerOf(p, r) === enemySide) {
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
  const ctrlSide = controllerOf(piece, r);
  if (isBluffActive() && !royalRevealed[ctrlSide]) {
    return pseudo;
  }
  return pseudo.filter((m) => {
    const next = cloneBoard(b);
    next[m.r][m.c] = next[r][c];
    next[r][c] = null;
    return !isInCheck(next, ctrlSide);
  });
}

function getAllLegalMovesForSide(b, side) {
  const all = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (b[r][c] && controllerOf(b[r][c], r) === side) {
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

function findBluffRescueSquare(side) {
  const rows = side === SIDE_CHESS ? [9, 8, 7] : [0, 1, 2];
  const cols = [4, 3, 5];
  for (const r of rows) {
    for (const c of cols) {
      if (!board[r][c]) return { r, c, occupied: false };
    }
  }
  return { r: rows[0], c: 4, occupied: true };
}

function executeMove(fromR, fromC, toR, toC, promoChoice = null, fromRemote = false) {
  const moving = board[fromR][fromC];
  const target = board[toR][toC];
  const moverCtrl = controllerOf(moving, fromR);
  const isBluffSelfRescue =
    isBluffActive() &&
    target &&
    (target.type === 'K' || target.type === 'k') &&
    target.side === moverCtrl &&
    !target.revealed;

  // Save snapshot for Undo (trong Cờ Bịp giấu ký hiệu mọi quân chưa lộ, chỉ hiện Vua/Tướng đã lộ)
  const hideMoveNotation = isBluffActive() && !moving.revealed;
  const moveSym = hideMoveNotation ? '🎭' : PIECE_META[moving.type].symbol;
  const hideTargetNotation = isBluffActive() && target && !target.revealed && !isBluffSelfRescue;
  const targetSym = target ? (hideTargetNotation ? '🎭' : PIECE_META[target.type].symbol) : '';
  history.push({
    board: cloneBoard(board),
    turn,
    captured: {
      chess: [...captured.chess],
      xiangqi: [...captured.xiangqi],
    },
    lastMove,
    notation: `${moveSym} ${formatCoord(fromR, fromC)} → ${formatCoord(toR, toC)}${target ? ' ×' + targetSym : ''}`,
    side: moverCtrl,
  });

  if (isBluffSelfRescue) {
    // Giải cứu Vua/Tướng chưa lộ diện về vùng 3x3 (ưu tiên từ dưới lên, từ trung tâm sang 2 bên)
    royalRevealed[target.side] = true;
    halfMoveClock = 0;

    const flippedMover = { ...moving };
    if (!flippedMover.revealed) flippedMover.revealed = true;

    board[toR][toC] = flippedMover;
    board[fromR][fromC] = null;

    const dest = findBluffRescueSquare(target.side);
    if (dest.occupied) {
      const occ = board[dest.r][dest.c];
      board[fromR][fromC] = { ...occ };
    }
    board[dest.r][dest.c] = { type: target.type, side: target.side, revealed: true };
    lastMove = { fromR, fromC, toR, toC };

    playMemeSound(target.type);
    const royalName = target.side === SIDE_CHESS ? 'Vua Trắng (♔)' : 'Tướng Đỏ (帥)';
    triggerFX('🎭 GIẢI CỨU THÀNH CÔNG!', `${royalName} đã lộ diện và trở về vùng 3×3!`, true);
  } else {
    if (target) {
      captured[target.side].push(target.type);
      halfMoveClock = 0;
    } else if (moving.type === 'P' || moving.type === 'p') {
      halfMoveClock = 0;
    } else {
      halfMoveClock++;
    }

    // Lật quân ngay sau nước đi đầu tiên trong Cờ Bịp (kể cả nếu là Vua/Tướng tự đi)
    const flippedPiece = { ...moving };
    if (isBluffActive() && !flippedPiece.revealed) {
      flippedPiece.revealed = true;
      if (flippedPiece.type === 'K' || flippedPiece.type === 'k') {
        royalRevealed[flippedPiece.side] = true;
      }
    }
    board[toR][toC] = flippedPiece;
    board[fromR][fromC] = null;
    lastMove = { fromR, fromC, toR, toC };
  }

  // Check Pawn promotion
  const needsChessPromo = moving.type === 'P' && (
    gameVariant === 'chess'
      ? (moving.side === SIDE_CHESS ? toR === 0 : toR === ROWS - 1)
      : toR === 0
  );
  const needsXiangqiPromo = gameVariant === 'hybrid' && moving.type === 'p' && toR === ROWS - 1;

  if ((needsChessPromo || needsXiangqiPromo) && !promoChoice) {
    if ((gameMode === 'ai' && moving.side === aiSide) || gameMode === 'aivai') {
      board[toR][toC].type = gameVariant === 'chess' ? 'Q' : (moving.side === SIDE_CHESS ? 'R' : 'c');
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

  // Giảm hồi chiêu Đọc Tâm Thuật sau mỗi lượt đi của chính mình
  if (isDeathmatchActive() && moving.side === mySide && mindReadCooldown > 0) {
    mindReadCooldown--;
  }
  if (moving.side !== mySide) {
    oppIsSelecting = false;
  }

  // Âm thanh Meme & Tuyệt Kỹ Tiên Nghịch khi ăn quân
  const heavyTypes = ['Q', 'R', 'r', 'c', 'B', 'N', 'h', 'e'];
  if (target && !isBluffSelfRescue) {
    const isMajor = target.type !== 'P' && target.type !== 'p';
    const isHeavy = heavyTypes.includes(target.type);
    spawnCaptureVFX(fromR, fromC, toR, toC, moving.side, isHeavy);
    if (isMajor) {
      playMemeSound(target.type);
    } else {
      playSfx('capture');
    }
    if (isHeavy && !isBluffActive()) {
      const xSkills = ['⚡ CỰC CẢNH THẦN THỨC!', '🔥 CẤM PHIÊN TẾ THIÊN!', '⚔️ ĐẠP THIÊN NHẤT KIẾM!', '☄️ SÁT LỤC TIÊN QUYẾT!'];
      const cSkills = ['👑 THÁNH QUANG TRẢM PHÁ!', '⚡ LÔI ĐÌNH VẠN QUÂN!', '🔥 PHÁ THIÊN NHẤT KÍCH!', '⚔️ HỦY DIỆT CHI KIẾM!'];
      const pool = moving.side === SIDE_XIANGQI ? xSkills : cSkills;
      const title = pool[(history.length + toR + toC) % pool.length];
      triggerFX(title, `${PIECE_META[moving.type].symbol} ${PIECE_META[moving.type].name} tiêu diệt ${PIECE_META[target.type].symbol} ${PIECE_META[target.type].name}!`, true);
    }
  } else {
    playSfx('move');
  }

  finishTurn();
}

function finishTurn() {
  selected = null;
  validMoves = [];
  turn = turn === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS;

  // Kiểm tra Lôi Kiếp thu hẹp vòng Bo (chỉ trong Bản đồ Tử Chiến)
  const stormEndedGame = applyStormCollapse();
  if (stormEndedGame) {
    render();
    return;
  }

  const key = boardKey(board, turn);
  const count = (positionCounts.get(key) || 0) + 1;
  positionCounts.set(key, count);

  const oppMoves = getAllLegalMovesForSide(board, turn);
  const royalAlive = findRoyal(board, turn) !== null;
  const enemyRoyalAlive = findRoyal(board, turn === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS) !== null;
  if (!royalAlive || !enemyRoyalAlive || (oppMoves.length === 0 && (!isBluffActive() || royalRevealed[turn]))) {
    gameOver = true;
    gameResult = !enemyRoyalAlive ? turn : (turn === SIDE_CHESS ? SIDE_XIANGQI : SIDE_CHESS);
    recordScore(gameResult);
    playSfx('win');
    triggerFX('👑 ĐẠP THIÊN NHẤT KÍCH!', `CHIẾU BÍ — ${gameResult === SIDE_XIANGQI ? 'Phe Cờ Tướng' : 'Phe Cờ Vua'} toàn thắng!`, true);
  } else if (count >= 3 || halfMoveClock >= 120) {
    gameOver = true;
    gameResult = 'draw';
    recordScore('draw');
  } else if (isInCheck(board, turn) && (!isBluffActive() || royalRevealed[turn])) {
    playSfx('check');
    triggerFX('⚔️ KIẾM KHÍ BỨC NHÂN!', `${turn === SIDE_CHESS ? 'Vua Trắng' : 'Tướng Đỏ'} đang bị CHIẾU!`, false);
  }

  render();

  if (gameOver) {
    const entry = recordMatchReportEntry();
    const shouldAnalyze = geminiEnabled && !!geminiKey && (gameMode === 'ai' || gameMode === 'aivai');
    const reqId = aiRequestId;
    (async () => {
      if (shouldAnalyze) {
        const aiText = await analyzeMatchWithGemini();
        if (aiText && entry) {
          entry.geminiNote = aiText;
          saveMatchReports();
        }
      }
      if (reqId === aiRequestId && gameMode === 'aivai' && aivaiRunning && chkAivaiAuto.checked) {
        setTimeout(() => {
          if (reqId === aiRequestId && gameMode === 'aivai' && aivaiRunning) initGame();
        }, 1400);
      }
    })();
    return;
  }

  if (gameMode === 'ai' && turn === aiSide) {
    scheduleAI(250);
  } else if (gameMode === 'aivai' && aivaiRunning) {
    scheduleAI(aivaiDelay());
  }
}

function showPromoModal(side) {
  promoOptionsEl.innerHTML = '';
  const options = gameVariant === 'chess'
    ? ['Q', 'R', 'N', 'B']
    : (side === SIDE_CHESS ? ['R', 'N', 'B'] : ['c', 'h']);
  for (const type of options) {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    const sym = getPieceSymbol({ type, side });
    btn.innerHTML = `<span class="promo-icon">${sym}</span><span>${PIECE_META[type].name}</span>`;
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

// ===================== AI: 21 Cảnh Giới (Bước 1 → Bước 4) + Gemini cố vấn =====================
const DEFAULT_GEMINI_KEY = 'AQ.Ab8RN6IYZ5emrfp46uDbLJ6YwY_DbGun5LBVNfDQuPZKRj6xUw';

const AI_LEVELS = [
  // Bước 1: Tân thủ → Nghiệp dư → Phong trào
  { step: 'Bước 1', name: 'Ngưng Khí', ref: 'Tân thủ mới tập chơi, hay bỏ quân', depth: 1, time: 120, noise: 260, blunder: 0.35, margin: 600 },
  { step: 'Bước 1', name: 'Trúc Cơ', ref: 'Mới quen luật, hay sót nước ăn', depth: 1, time: 160, noise: 200, blunder: 0.24, margin: 500 },
  { step: 'Bước 1', name: 'Kết Đan', ref: 'Bắt đầu biết ăn quân có lợi', depth: 2, time: 200, noise: 160, blunder: 0.16, margin: 420 },
  { step: 'Bước 1', name: 'Nguyên Anh', ref: 'Nhìn được đòn 1–2 nước', depth: 2, time: 260, noise: 120, blunder: 0.1, margin: 350 },
  { step: 'Bước 1', name: 'Hoá Thần', ref: 'Nghiệp dư, biết phòng thủ cơ bản', depth: 3, time: 340, noise: 85, blunder: 0.06, margin: 260 },
  { step: 'Bước 1', name: 'Anh Biến', ref: 'Bắt đầu phối hợp Pháo/Xe/Tượng', depth: 3, time: 450, noise: 60, blunder: 0.03, margin: 200 },
  { step: 'Bước 1', name: 'Vấn Đỉnh', ref: 'Trình câu lạc bộ, ít sai lầm ngớ ngẩn', depth: 4, time: 600, noise: 40, blunder: 0.01, margin: 150 },
  { step: 'Bước 1', name: 'Âm Hư', ref: 'Tính sâu 4 nước, tấn công sắc bén', depth: 4, time: 800, noise: 25, blunder: 0, margin: 100 },
  { step: 'Bước 1', name: 'Dương Thực', ref: 'Đỉnh cao Bước 1, gần như không hở sườn', depth: 5, time: 1000, noise: 15, blunder: 0, margin: 70 },

  // Bước 2: Bán chuyên → Cao thủ
  { step: 'Bước 2', name: 'Khuy Niết', ref: 'Bán chuyên, tính 5–6 nước cực chắc', depth: 5, time: 1300, noise: 8, blunder: 0, margin: 50 },
  { step: 'Bước 2', name: 'Tịnh Niết', ref: 'Cao thủ phòng trào, ép trận liên tục', depth: 6, time: 1700, noise: 4, blunder: 0, margin: 40 },
  { step: 'Bước 2', name: 'Toái Niết', ref: 'Chuẩn Kiện tướng, tính sâu 6–7 nước', depth: 6, time: 2200, noise: 0, blunder: 0, margin: 35 },
  { step: 'Bước 2', name: 'Thiên Nhân Suy Kiếp', ref: 'Đỉnh cao Bước 2, đòn chiến thuật hiểm hóc', depth: 7, time: 2800, noise: 0, blunder: 0, margin: 30 },

  // Bước 3: Đại kiện tướng → Kỳ vương
  { step: 'Bước 3', name: 'Không Niết', ref: 'Đại kiện tướng, tính sâu 7–8 nước', depth: 8, time: 3400, noise: 0, blunder: 0, margin: 28 },
  { step: 'Bước 3', name: 'Không Linh', ref: 'Nhìn thấu bẫy đổi quân từ xa', depth: 9, time: 4000, noise: 0, blunder: 0, margin: 26 },
  { step: 'Bước 3', name: 'Không Huyền', ref: 'Kiểm soát trung tâm và tàn cuộc cực mạnh', depth: 10, time: 4600, noise: 0, blunder: 0, margin: 24 },
  { step: 'Bước 3', name: 'Huyền Kiếp', ref: 'Áp lực toàn bàn, ít kẽ hở', depth: 12, time: 5400, noise: 0, blunder: 0, margin: 22 },
  { step: 'Bước 3', name: 'Không Kiếp', ref: 'Tư duy sâu ~10+ nước, phản công sắc lẹm', depth: 14, time: 6200, noise: 0, blunder: 0, margin: 20 },
  { step: 'Bước 3', name: 'Ngưng tụ Đại Thiên Tôn chi dương', ref: 'Cận đỉnh cao, nghĩ 7.2 giây/nước', depth: 16, time: 7200, noise: 0, blunder: 0, margin: 18 },
  { step: 'Bước 3', name: 'Đạp Thiên Cửu Kiều', ref: 'Siêu cao thủ, nghĩ 8.5 giây/nước', depth: 20, time: 8500, noise: 0, blunder: 0, margin: 16 },

  // Bước 4: Tối thượng
  { step: 'Bước 4', name: 'Đạp Thiên Cảnh', ref: 'Cảnh giới tối thượng — tối đa sức mạnh engine + Gemini', depth: 30, time: 10000, noise: 0, blunder: 0, margin: 15 },
];
const GEMINI_MIN_LEVEL = 13; // Từ Bước 3 (Không Niết) trở lên

const TYPE_CODE = { K: 1, Q: 2, R: 3, B: 4, N: 5, G: 6, P: 7, k: 9, a: 10, e: 11, h: 12, r: 13, c: 14, p: 15 };
const CODE_TYPE = {};
for (const [t, code] of Object.entries(TYPE_CODE)) CODE_TYPE[code] = t;

let aiSide = SIDE_XIANGQI;
let aiLevelIdx = 6; // Vấn Đỉnh mặc định
let aiRedLevelIdx = 12; // Thiên Nhân Suy Kiếp
let aiWhiteLevelIdx = 12;
let aivaiRunning = false;
let aiThinking = false;
let aiRequestId = 0;
let geminiEnabled = false;
let geminiKey = '';
let geminiModel = 'gemini-2.5-flash';
let geminiTokens = 0;
const geminiCache = new Map();
let scoreboard = { xiangqi: 0, chess: 0, draw: 0 };

const aiBarEl = document.getElementById('ai-bar');
const aiSingleRowEl = document.getElementById('ai-single-row');
const aiVsAiRowEl = document.getElementById('ai-vs-ai-row');
const selAiLevel = document.getElementById('sel-ai-level');
const selAiSide = document.getElementById('sel-ai-side');
const selAiRed = document.getElementById('sel-ai-red');
const selAiWhite = document.getElementById('sel-ai-white');
const selAiSpeed = document.getElementById('sel-ai-speed');
const btnAivaiToggle = document.getElementById('btn-aivai-toggle');
const chkAivaiAuto = document.getElementById('chk-aivai-auto');
const aiLevelDescEl = document.getElementById('ai-level-desc');
const chkGemini = document.getElementById('chk-gemini');
const inputGeminiKey = document.getElementById('input-gemini-key');
const inputGeminiModel = document.getElementById('input-gemini-model');
const btnSaveGemini = document.getElementById('btn-save-gemini');
const btnClearGemini = document.getElementById('btn-clear-gemini');
const geminiStatusEl = document.getElementById('gemini-status');
const aiCommentCardEl = document.getElementById('ai-comment-card');
const aiCommentEl = document.getElementById('ai-comment');
const winsXiangqiEl = document.getElementById('wins-xiangqi');
const winsDrawEl = document.getElementById('wins-draw');
const winsChessEl = document.getElementById('wins-chess');
const btnResetScore = document.getElementById('btn-reset-score');

function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (e) { return fallback; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
}
function lsRemove(key) {
  try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
}

function populateLevelSelect(selectEl) {
  selectEl.innerHTML = '';
  const groups = new Map();
  AI_LEVELS.forEach((lv, i) => {
    let g = groups.get(lv.step);
    if (!g) {
      g = document.createElement('optgroup');
      g.label = lv.step;
      groups.set(lv.step, g);
      selectEl.appendChild(g);
    }
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `${i + 1}. ${lv.name}`;
    g.appendChild(opt);
  });
}

function renderScoreboard() {
  winsXiangqiEl.textContent = String(scoreboard.xiangqi);
  winsDrawEl.textContent = String(scoreboard.draw);
  winsChessEl.textContent = String(scoreboard.chess);
}

function recordScore(winner) {
  if (winner === SIDE_XIANGQI) scoreboard.xiangqi++;
  else if (winner === SIDE_CHESS) scoreboard.chess++;
  else scoreboard.draw++;
  lsSet('dtdq_scoreboard', JSON.stringify(scoreboard));
  renderScoreboard();
}

function loadAISettings() {
  aiLevelIdx = Math.min(AI_LEVELS.length - 1, Math.max(0, parseInt(lsGet('dtdq_ai_level', '6'), 10) || 0));
  aiRedLevelIdx = Math.min(AI_LEVELS.length - 1, Math.max(0, parseInt(lsGet('dtdq_ai_red', '12'), 10) || 0));
  aiWhiteLevelIdx = Math.min(AI_LEVELS.length - 1, Math.max(0, parseInt(lsGet('dtdq_ai_white', '12'), 10) || 0));
  aiSide = lsGet('dtdq_ai_side', SIDE_XIANGQI) === SIDE_CHESS ? SIDE_CHESS : SIDE_XIANGQI;
  const savedKey = lsGet('dtdq_gemini_key', null);
  geminiKey = savedKey === null ? DEFAULT_GEMINI_KEY : savedKey;
  const ALLOWED_MODELS = ['gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];
  const savedModel = lsGet('dtdq_gemini_model', 'gemini-flash-lite-latest');
  geminiModel = ALLOWED_MODELS.includes(savedModel) ? savedModel : 'gemini-flash-lite-latest';
  lsSet('dtdq_gemini_model', geminiModel);
  geminiEnabled = lsGet('dtdq_gemini_on', '0') === '1';
  geminiTokens = parseInt(lsGet('dtdq_gemini_tokens', '0'), 10) || 0;

  try {
    const sb = JSON.parse(lsGet('dtdq_scoreboard', 'null'));
    if (sb && typeof sb.xiangqi === 'number') scoreboard = sb;
  } catch (e) { /* ignore */ }
  renderScoreboard();

  populateLevelSelect(selAiLevel);
  populateLevelSelect(selAiRed);
  populateLevelSelect(selAiWhite);

  selAiLevel.value = String(aiLevelIdx);
  selAiRed.value = String(aiRedLevelIdx);
  selAiWhite.value = String(aiWhiteLevelIdx);
  selAiSide.value = aiSide === SIDE_CHESS ? 'xiangqi' : 'chess';
  inputGeminiKey.value = geminiKey;
  inputGeminiModel.value = geminiModel;
  chkGemini.checked = geminiEnabled;
  updateAILevelDesc();
  updateGeminiStatus();
}

function updateAILevelDesc() {
  const lv = AI_LEVELS[aiLevelIdx];
  const geminiNote = aiLevelIdx >= GEMINI_MIN_LEVEL ? ' • Hỗ trợ Gemini cố vấn' : '';
  aiLevelDescEl.textContent = `[${lv.step}] ${lv.ref}${geminiNote}`;
}

function updateGeminiStatus(extra = '', state = '') {
  let base;
  if (!geminiEnabled) base = 'Gemini: tắt';
  else if (!geminiKey) base = 'Gemini: chưa có key';
  else base = 'Gemini: bật (phân tích cuối trận)';
  geminiStatusEl.textContent = `${base}${extra ? ' • ' + extra : ''} • Tokens đã dùng: ${geminiTokens}`;
  geminiStatusEl.className = `online-status ${state}`.trim();
}

function aivaiDelay() {
  return parseInt(selAiSpeed.value, 10) || 450;
}

function setAIComment(text) {
  aiCommentEl.textContent = text;
}

const CHESS_KIND = { K: 1, Q: 2, R: 3, B: 4, N: 5, G: 6, P: 7 };
const XQ_KIND = { k: 1, a: 2, e: 3, h: 4, r: 5, c: 6, p: 7 };
const CHESS_KIND_TYPE = { 1: 'K', 2: 'Q', 3: 'R', 4: 'B', 5: 'N', 6: 'G', 7: 'P' };
const XQ_KIND_TYPE = { 1: 'k', 2: 'a', 3: 'e', 4: 'h', 5: 'r', 6: 'c', 7: 'p' };

function pieceToCode(p) {
  if (!p) return 0;
  const off = p.side === SIDE_CHESS ? 0 : 8;
  if (gameVariant === 'chess') return (CHESS_KIND[p.type] || 0) + off;
  if (gameVariant === 'xiangqi') return (XQ_KIND[p.type] || 0) + off;
  return TYPE_CODE[p.type] || 0;
}

function decodePromoCode(code) {
  if (!code) return null;
  const kind = code > 8 ? code - 8 : code;
  if (gameVariant === 'chess') return CHESS_KIND_TYPE[kind] || null;
  if (gameVariant === 'xiangqi') return XQ_KIND_TYPE[kind] || null;
  return CODE_TYPE[code] || null;
}

function boardToCodes(b) {
  const codes = new Array(ROWS * COLS).fill(0);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = b[r][c];
      if (p) codes[r * COLS + c] = pieceToCode(p);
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

const GEMINI_BALANCE_SYSTEM =
  'Bạn là chuyên gia cân bằng game Cờ Lai 9x10 (Cờ Tướng Đỏ 16 quân đi trước vs Cờ Vua Trắng 13 quân — 5 Tốt, bỏ 1 Tịnh cánh phải; Hậu & Tịnh tối đa 2 ô; Tượng Đỏ qua sông; Pháo dùng ngòi 2 phe). ' +
  'Dựa vào kết quả ván vừa xong, hãy trả lời cực ngắn (tối đa 3 dòng tiếng Việt, không markdown): ' +
  '1) Nguyên nhân chính thắng/thua; 2) Đề xuất 1 chỉnh sửa Buff/Nerf cụ thể để 2 bên cân 50-50.';

async function analyzeMatchWithGemini() {
  if (!geminiEnabled || !geminiKey) return;
  const { cScore, xScore } = calcMaterial();
  const winnerLabel = gameResult === 'draw' ? 'Hòa' : sideShortName(gameResult);
  const tailMoves = history.slice(-6).map((h) => h.notation).join(', ');
  const prompt =
    `Thể loại:${gameVariant}|Thắng:${winnerLabel}|Tổng nước:${history.length}|` +
    `Quân còn Đỏ/Đen:${xScore.toFixed(1)} vs Trắng/Đỏ:${cScore.toFixed(1)}|` +
    `Tỉ số:${scoreboard.xiangqi}-${scoreboard.draw}-${scoreboard.chess}|6 nước cuối:${tailMoves}`;

  const body = {
    systemInstruction: { parts: [{ text: GEMINI_BALANCE_SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 160,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  const MODELS_FALLBACK = ['gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  const call = (modelId) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });

  try {
    updateGeminiStatus('đang phân tích ván...');
    let res = await call(geminiModel);
    if (res.status === 400 && body.generationConfig.thinkingConfig) {
      delete body.generationConfig.thinkingConfig;
      res = await call(geminiModel);
    }
    if (res.status === 404) {
      for (const alt of MODELS_FALLBACK) {
        if (alt === geminiModel) continue;
        res = await call(alt);
        if (res.ok) {
          geminiModel = alt;
          inputGeminiModel.value = alt;
          lsSet('dtdq_gemini_model', alt);
          break;
        }
      }
    }
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        if (errJson && errJson.error && errJson.error.message) detail = ` (${errJson.error.message.slice(0, 50)})`;
      } catch (e) { /* ignore */ }
      updateGeminiStatus(`lỗi ${res.status}${detail}`, 'error');
      return;
    }

    const data = await res.json();
    const used = (data.usageMetadata && data.usageMetadata.totalTokenCount) || 0;
    geminiTokens += used;
    lsSet('dtdq_gemini_tokens', String(geminiTokens));

    const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    const text = parts.map((p) => p.text || '').join('').trim();
    if (text) {
      setAIComment(`📊 Đánh giá cân bằng (Gemini - ${used} tokens):\n${text}`);
      updateGeminiStatus(`ván vừa xong +${used} tokens`, 'connected');
      return text;
    }
    return null;
  } catch (e) {
    updateGeminiStatus(e.name === 'AbortError' ? 'quá lâu' : 'không kết nối được', 'error');
  } finally {
    clearTimeout(timer);
  }
}

function currentAILevelIdx() {
  if (gameMode === 'aivai') {
    return turn === SIDE_XIANGQI ? aiRedLevelIdx : aiWhiteLevelIdx;
  }
  return aiLevelIdx;
}

function scheduleAI(delay = 250) {
  if (gameOver || pendingPromo) return;
  if (gameMode === 'ai' && turn !== aiSide) return;
  if (gameMode === 'aivai' && !aivaiRunning) return;
  if (gameMode !== 'ai' && gameMode !== 'aivai') return;
  const reqId = ++aiRequestId;
  aiThinking = true;
  render();
  setTimeout(() => runAIMove(reqId), delay);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runAIMove(reqId) {
  if (reqId !== aiRequestId || gameOver) return;
  if (gameMode === 'ai' && turn !== aiSide) return;
  if (gameMode === 'aivai' && !aivaiRunning) return;
  if (gameMode !== 'ai' && gameMode !== 'aivai') return;

  const movingSide = turn;
  const lvlIdx = currentAILevelIdx();
  const level = AI_LEVELS[lvlIdx];
  const sideNum = movingSide === SIDE_CHESS ? 0 : 1;
  const needMargin = level.noise || level.blunder;
  const t0 = performance.now();

  // Gửi tối đa 16 thế cờ gần nhất để engine tránh lặp nước
  const recentHistory = history.slice(-16).map((h) => ({
    codes: boardToCodes(h.board),
    side: h.turn === SIDE_CHESS ? 0 : 1,
  }));

  const result = await runEngine({
    variant: gameVariant,
    board: boardToCodes(board),
    side: sideNum,
    maxDepth: level.depth,
    timeMs: level.time,
    margin: needMargin ? level.margin : 0,
    history: recentHistory,
  });
  if (reqId !== aiRequestId) return;
  if (!result || !result.moves.length) {
    aiThinking = false;
    render();
    return;
  }

  const chosen = pickMoveForLevel(result.moves, level);
  const comment = `[${level.name}] độ sâu ${result.depth}, ${result.nodes.toLocaleString('vi-VN')} thế cờ, đánh giá ${fmtScore(result.moves[0].s)}`;

  const minWait = gameMode === 'aivai' ? aivaiDelay() : 280;
  const elapsed = performance.now() - t0;
  if (elapsed < minWait) await sleep(minWait - elapsed);
  if (reqId !== aiRequestId || turn !== movingSide) return;
  if (gameMode === 'aivai' && !aivaiRunning) {
    aiThinking = false;
    render();
    return;
  }

  aiThinking = false;
  setAIComment(`${moveLabel(chosen)} — ${comment}`);
  const promoType = decodePromoCode(chosen.promo);
  executeMove(chosen.fromR, chosen.fromC, chosen.toR, chosen.toC, promoType);
}

function onCellClick(r, c) {
  if (gameOver || pendingPromo) return;
  if (gameMode === 'aivai') return;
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

  if (clicked && controllerOf(clicked, r) === turn) {
    if (selected && selected.r === r && selected.c === c) {
      selected = null;
      validMoves = [];
      if (isDeathmatchActive() && conn && conn.open) {
        conn.send({ type: 'hover_select', r: null, c: null });
      }
    } else {
      selected = { r, c };
      validMoves = getLegalMoves(board, r, c);
      if (isDeathmatchActive() && conn && conn.open) {
        conn.send({ type: 'hover_select', r, c });
      }
    }
    render();
  } else {
    selected = null;
    validMoves = [];
    if (isDeathmatchActive() && conn && conn.open) {
      conn.send({ type: 'hover_select', r: null, c: null });
    }
    render();
  }
}

const PURE_CHESS_VAL = { Q: 9, R: 5, B: 3.3, N: 3.2, P: 1 };
const PURE_XQ_VAL = { r: 9, c: 4.5, h: 4, e: 2, a: 2, p: 1 };

function calcMaterial() {
  let cScore = 0;
  let xScore = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.type === 'K' || p.type === 'k') continue;
      let v = PIECE_META[p.type].value;
      if (gameVariant === 'chess') v = PURE_CHESS_VAL[p.type] || v;
      else if (gameVariant === 'xiangqi') v = PURE_XQ_VAL[p.type] || v;
      if (p.side === SIDE_CHESS) cScore += v;
      else xScore += v;
    }
  }
  return { cScore, xScore };
}

function render() {
  boardEl.innerHTML = '';
  boardEl.classList.toggle('board-chess', gameVariant === 'chess');
  const rawInCheck = isInCheck(board, turn) ? turn : null;
  const inCheckSide = rawInCheck && (!isBluffActive() || royalRevealed[rawInCheck]) ? rawInCheck : null;
  const royalPos = inCheckSide ? findRoyal(board, inCheckSide) : null;
  const checkingAttackers = inCheckSide && isDeathmatchActive() ? findCheckingPieces(board, inCheckSide) : [];
  const isFlipped = isBoardFlipped();

  const topSide = isFlipped ? SIDE_CHESS : SIDE_XIANGQI;
  const botSide = isFlipped ? SIDE_XIANGQI : SIDE_CHESS;
  boardLabelTopEl.textContent = sideDisplayName(topSide).toUpperCase();
  boardLabelTopEl.style.color = topSide === SIDE_CHESS ? '#a8d5ff' : '#ff9c9c';
  boardLabelBottomEl.textContent = sideDisplayName(botSide).toUpperCase();
  boardLabelBottomEl.style.color = botSide === SIDE_CHESS ? '#a8d5ff' : '#ff9c9c';

  for (let vr = 0; vr < ROWS; vr++) {
    for (let vc = 0; vc < COLS; vc++) {
      const r = isFlipped ? ROWS - 1 - vr : vr;
      const c = isFlipped ? COLS - 1 - vc : vc;

      const cell = document.createElement('div');
      const isLight = (r + c) % 2 === 0;
      cell.className = `cell ${isLight ? 'light' : 'dark'}`;

      if (inPalace(r, c)) cell.classList.add('palace');
      if (isBluffActive() && r >= 7 && r <= 9 && c >= 3 && c <= 5) cell.classList.add('guard-zone');
      const lockSt = getCellStormLockStage(r, c);
      const warnSt = getCellStormWarnStage(r, c);
      if (lockSt > 0) cell.classList.add('storm-locked', `storm-locked-${lockSt}`);
      else if (warnSt > 0) cell.classList.add('storm-warn', `storm-warn-${warnSt}`);
      if (mindRevealedCell && mindRevealedCell.r === r && mindRevealedCell.c === c) {
        cell.classList.add('mind-revealed');
      }
      if (gameVariant !== 'chess') {
        if (!isFlipped) {
          if (r === 4) cell.classList.add('river-top');
          if (r === 5) cell.classList.add('river-bottom');
        } else {
          if (r === 5) cell.classList.add('river-top');
          if (r === 4) cell.classList.add('river-bottom');
        }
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
        const isMyOwnRoyal = (p.type === 'K' || p.type === 'k') && p.side === mySide;
        const hidePiece = isBluffActive() && !p.revealed && !isMyOwnRoyal;
        const pieceEl = document.createElement('div');
        if (hidePiece) {
          pieceEl.className = `piece ${getPieceCssClass(p)} bluff-hidden`;
          pieceEl.title = p.side === mySide ? 'Quân ẩn của bạn (bấm để xem nước đi)' : 'Quân ẩn đối thủ';
          pieceEl.textContent = '?';
        } else {
          const isCrossedPawn = p.type === 'p' && (p.side === SIDE_XIANGQI ? r >= 5 : r <= 4);
          pieceEl.className = `piece ${getPieceCssClass(p)}${isCrossedPawn ? ' crossed' : ''}`;
          pieceEl.title = PIECE_META[p.type].name;
          pieceEl.textContent = getPieceSymbol(p);
          if (gameVariant === 'hybrid' && (p.type === 'Q' || p.type === 'B' || p.type === 'e')) {
            const badge = document.createElement('span');
            badge.className = 'piece-badge';
            badge.textContent = '≤2';
            pieceEl.appendChild(badge);
          }
        }
        cell.appendChild(pieceEl);

        // Meme hài hước trên quân đang Chiếu Tướng (Map Tử Chiến)
        if (checkingAttackers.length > 0 && checkingAttackers[0].r === r && checkingAttackers[0].c === c) {
          const memeEl = document.createElement('div');
          memeEl.className = 'meme-bubble';
          memeEl.textContent = CHECK_MEMES[(history.length + r + c) % CHECK_MEMES.length];
          cell.appendChild(memeEl);
        }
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
        ? `${sideName} — ${AI_LEVELS[aiLevelIdx].name} đang nghĩ...`
        : `${sideName} — Lượt bạn!`;
    } else if (gameMode === 'aivai') {
      const lvName = AI_LEVELS[currentAILevelIdx()].name;
      turnTextEl.textContent = aivaiRunning
        ? `${sideName} — ${lvName} đang đánh...`
        : `${sideName} — Đang tạm dừng`;
    } else {
      turnTextEl.textContent = sideName;
    }
  }

  // Status banner
  if (gameOver) {
    if (gameResult === 'draw') {
      statusBannerEl.textContent = '🤝 HÒA CỜ! (Lặp lại 3 lần hoặc quá 60 nước không ăn quân)';
      statusBannerEl.className = 'card status-banner win';
    } else {
      const winner = turn === SIDE_CHESS ? 'Phe Cờ Tướng (Đỏ)' : 'Phe Cờ Vua (Trắng)';
      statusBannerEl.textContent = `🏆 CHIẾU BÍ! ${winner} chiến thắng!`;
      statusBannerEl.className = 'card status-banner win';
    }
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

  // Captured lists (trong Cờ Bịp giấu mặt quân đã mất cho đến khi hết ván)
  const hideCap = isBluffActive() && !gameOver;
  capturedXiangqiEl.innerHTML = captured.xiangqi.map((t) => `<span>${hideCap ? '❓' : PIECE_META[t].symbol}</span>`).join('') || '<span style="color:#657086;font-size:0.78rem">Chưa có</span>';
  capturedChessEl.innerHTML = captured.chess.map((t) => `<span>${hideCap ? '❓' : PIECE_META[t].symbol}</span>`).join('') || '<span style="color:#657086;font-size:0.78rem">Chưa có</span>';

  // Move history
  moveHistoryEl.innerHTML = '';
  history.forEach((item, idx) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="move-side ${item.side === SIDE_XIANGQI ? 'xiangqi-text' : 'chess-text'}">#${idx + 1}</span><span>${item.notation}</span>`;
    moveHistoryEl.appendChild(li);
  });
  moveHistoryEl.scrollTop = moveHistoryEl.scrollHeight;

  btnUndo.disabled = gameMode === 'online' || gameMode === 'aivai' || history.length === 0 || pendingPromo !== null;
  if (fsTurnTextEl) fsTurnTextEl.textContent = turnTextEl.textContent;
  updateDeathmatchHUD();
  updateMapCardsUI();
}

// Event listeners
btnUndo.addEventListener('click', () => {
  if (gameMode === 'online' || gameMode === 'aivai' || history.length === 0 || pendingPromo) return;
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
    if (isBluffActive()) {
      conn.send({ type: 'bluff_reset', board });
    } else {
      conn.send({ type: 'reset' });
    }
  }
});

function setMode(mode) {
  gameMode = mode;
  aivaiRunning = false;
  btnAivaiToggle.textContent = '▶ Bắt đầu';
  btnPvP.classList.toggle('active', mode === 'pvp');
  btnAI.classList.toggle('active', mode === 'ai');
  btnAivai.classList.toggle('active', mode === 'aivai');
  btnOnline.classList.toggle('active', mode === 'online');
  onlineBarEl.classList.toggle('hidden', mode !== 'online');
  const isAnyAI = mode === 'ai' || mode === 'aivai';
  aiBarEl.classList.toggle('hidden', !isAnyAI);
  aiCommentCardEl.classList.toggle('hidden', !isAnyAI);
  aiSingleRowEl.classList.toggle('hidden', mode !== 'ai');
  aiVsAiRowEl.classList.toggle('hidden', mode !== 'aivai');
  if (mode !== 'online') {
    disconnectOnline();
  }
  updateGeminiStatus();
  initGame();
}

selAiLevel.addEventListener('change', () => {
  aiLevelIdx = parseInt(selAiLevel.value, 10) || 0;
  lsSet('dtdq_ai_level', String(aiLevelIdx));
  updateAILevelDesc();
  updateGeminiStatus();
  render();
});

selAiRed.addEventListener('change', () => {
  aiRedLevelIdx = parseInt(selAiRed.value, 10) || 0;
  lsSet('dtdq_ai_red', String(aiRedLevelIdx));
  updateGeminiStatus();
  render();
});

selAiWhite.addEventListener('change', () => {
  aiWhiteLevelIdx = parseInt(selAiWhite.value, 10) || 0;
  lsSet('dtdq_ai_white', String(aiWhiteLevelIdx));
  updateGeminiStatus();
  render();
});

btnAivaiToggle.addEventListener('click', () => {
  if (gameMode !== 'aivai') return;
  aivaiRunning = !aivaiRunning;
  btnAivaiToggle.textContent = aivaiRunning ? '⏸ Tạm dừng' : '▶ Tiếp tục';
  if (aivaiRunning) {
    if (gameOver) initGame();
    else scheduleAI(150);
  } else {
    aiRequestId++;
    aiThinking = false;
    render();
  }
});

btnResetScore.addEventListener('click', () => {
  scoreboard = { xiangqi: 0, chess: 0, draw: 0 };
  lsSet('dtdq_scoreboard', JSON.stringify(scoreboard));
  renderScoreboard();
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

inputGeminiModel.addEventListener('change', () => {
  geminiModel = inputGeminiModel.value.trim() || 'gemini-2.5-flash';
  lsSet('dtdq_gemini_model', geminiModel);
  updateGeminiStatus(`đã chọn ${geminiModel}`);
});

btnSaveGemini.addEventListener('click', () => {
  geminiKey = inputGeminiKey.value.trim();
  geminiModel = inputGeminiModel.value.trim() || 'gemini-flash-lite-latest';
  lsSet('dtdq_gemini_key', geminiKey);
  lsSet('dtdq_gemini_model', geminiModel);
  updateGeminiStatus(geminiKey ? 'đã lưu key' : 'chưa có key', geminiKey ? 'connected' : '');
});

btnClearGemini.addEventListener('click', () => {
  geminiKey = '';
  inputGeminiKey.value = '';
  lsSet('dtdq_gemini_key', '');
  updateGeminiStatus('đã xoá key');
});

loadAISettings();

btnVarHybrid.addEventListener('click', () => setVariant('hybrid'));
btnVarChess.addEventListener('click', () => setVariant('chess'));
btnVarXiangqi.addEventListener('click', () => setVariant('xiangqi'));
updateVariantLabels();

btnPvP.addEventListener('click', () => setMode('pvp'));
btnAI.addEventListener('click', () => setMode('ai'));
btnAivai.addEventListener('click', () => setMode('aivai'));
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
  deathmatchBarEl.classList.add('hidden');
  updateVariantLabels();
  updateMapCardsUI();
  setOnlineStatus('Chưa kết nối phòng nào');
}

function sideLabel(side) {
  if (!side) return 'Chưa chọn';
  return sideShortName(side);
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
    if (isHost && isBluffActive() && conn && conn.open) {
      conn.send({ type: 'bluff_reset', board });
    }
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
  if (isHost && isBluffActive() && conn && conn.open) {
    conn.send({ type: 'bluff_reset', board });
  }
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
    if (isHost) {
      conn.send({ type: 'variant_config', variant: gameVariant, map: onlineMap });
      conn.send({ type: 'map_config', map: onlineMap });
    }
    resetNegotiation();
    updateVariantLabels();
    updateMapCardsUI();
  });

  conn.on('data', (data) => {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'move') {
      executeMove(data.fromR, data.fromC, data.toR, data.toC, data.promoChoice || null, true);
    } else if (data.type === 'reset') {
      initGame();
    } else if (data.type === 'bluff_reset' && Array.isArray(data.board)) {
      initGame(data.board);
    } else if (data.type === 'pick_side') {
      oppPref = data.side;
      checkNegotiationAgreement();
    } else if (data.type === 'random_sides') {
      applyRandomSides(data.hostSide);
    } else if (data.type === 'renegotiate') {
      resetNegotiation();
    } else if (data.type === 'variant_config') {
      onlineMap = ['deathmatch', 'bluff'].includes(data.map) ? data.map : 'classic';
      setVariant(data.variant, true);
    } else if (data.type === 'map_config') {
      onlineMap = ['deathmatch', 'bluff'].includes(data.map) ? data.map : 'classic';
      initGame();
      updateMapCardsUI();
      updateDeathmatchHUD();
      render();
    } else if (data.type === 'hover_select') {
      if (data.r !== null && data.c !== null) {
        oppHoverCell = { r: data.r, c: data.c };
        oppIsSelecting = true;
      } else {
        oppIsSelecting = false;
      }
      updateDeathmatchHUD();
    } else if (data.type === 'mind_read_used') {
      playSfx('mind');
      triggerFX('👁️ CẢNH BÁO TÂM MA!', 'Đối thủ vừa dùng Đọc Tâm Thuật soi ý đồ của bạn!', false);
    }
  });

  conn.on('close', () => {
    onlineConnected = false;
    sidesAgreed = false;
    updateNegotiationUI();
    updateMapCardsUI();
    updateDeathmatchHUD();
    setOnlineStatus('Đối thủ đã thoát phòng.', 'error');
    render();
  });

  conn.on('error', () => {
    setOnlineStatus('Lỗi kết nối với đối thủ.', 'error');
  });
}

function selectOnlineMap(mapType) {
  if (onlineConnected && !isHost) return;
  onlineMap = ['deathmatch', 'bluff'].includes(mapType) ? mapType : 'classic';
  if (onlineConnected && isHost && conn && conn.open) {
    conn.send({ type: 'map_config', map: onlineMap });
    if (onlineMap === 'bluff') {
      initGame();
      conn.send({ type: 'bluff_reset', board });
    }
  } else {
    initGame();
  }
  updateMapCardsUI();
  updateDeathmatchHUD();
  render();
}

btnMapClassic.addEventListener('click', () => selectOnlineMap('classic'));
btnMapDeathmatch.addEventListener('click', () => selectOnlineMap('deathmatch'));
if (btnMapBluff) btnMapBluff.addEventListener('click', () => selectOnlineMap('bluff'));

btnMindRead.addEventListener('click', () => {
  if (!isDeathmatchActive() || !onlineConnected || !sidesAgreed || gameOver) return;
  if (mindReadCooldown > 0 || !oppHoverCell) return;

  mindReadCooldown = 5;
  mindRevealedCell = { ...oppHoverCell };
  playSfx('mind');
  const p = board[mindRevealedCell.r][mindRevealedCell.c];
  const pName = p ? `${PIECE_META[p.type].symbol} ${PIECE_META[p.type].name}` : formatCoord(mindRevealedCell.r, mindRevealedCell.c);
  triggerFX('👁️ THẤU THỊ TÂM MA!', `Đối thủ vừa chạm vào: ${pName} (${formatCoord(mindRevealedCell.r, mindRevealedCell.c)})`, false);

  if (conn && conn.open) {
    conn.send({ type: 'mind_read_used' });
  }
  render();

  if (mindRevealTimer) clearTimeout(mindRevealTimer);
  mindRevealTimer = setTimeout(() => {
    mindRevealedCell = null;
    mindRevealTimer = null;
    render();
  }, 3000);
});

function toggleSound() {
  soundEnabled = !soundEnabled;
  const icon = soundEnabled ? '🔊' : '🔇';
  btnSound.textContent = icon;
  if (btnFsSound) btnFsSound.textContent = icon;
}

btnSound.addEventListener('click', toggleSound);
if (btnFsSound) btnFsSound.addEventListener('click', toggleSound);
if (btnFullscreen) btnFullscreen.addEventListener('click', () => toggleFullscreen());
if (btnFsExit) btnFsExit.addEventListener('click', () => toggleFullscreen(false));
if (btnExitFullscreen) btnExitFullscreen.addEventListener('click', () => toggleFullscreen(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isFullscreen) toggleFullscreen(false);
});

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

// ===================== Bảng Tổng Hợp Dữ Liệu & Gửi Về Máy Chủ =====================
const btnReport = document.getElementById('btn-report');
const reportModal = document.getElementById('report-modal');
const btnCloseReport = document.getElementById('btn-close-report');
const reportStatsEl = document.getElementById('report-stats');
const reportTbodyEl = document.getElementById('report-tbody');
const inputReportNote = document.getElementById('input-report-note');
const inputWebhookUrl = document.getElementById('input-webhook-url');
const btnSaveWebhook = document.getElementById('btn-save-webhook');
const btnSendReport = document.getElementById('btn-send-report');
const btnCopyReport = document.getElementById('btn-copy-report');
const btnDownloadReport = document.getElementById('btn-download-report');
const btnClearReports = document.getElementById('btn-clear-reports');
const reportStatusEl = document.getElementById('report-status');

let matchReports = [];
try {
  const raw = lsGet('dtdq_match_reports', '[]');
  const parsed = JSON.parse(raw);
  if (Array.isArray(parsed)) matchReports = parsed;
} catch (e) { /* ignore */ }

let webhookUrl = lsGet('dtdq_webhook_url', DEFAULT_WEBHOOK_URL) || DEFAULT_WEBHOOK_URL;
if (inputWebhookUrl) inputWebhookUrl.value = webhookUrl;

function saveMatchReports() {
  if (matchReports.length > 100) matchReports = matchReports.slice(-100);
  lsSet('dtdq_match_reports', JSON.stringify(matchReports));
}

function recordMatchReportEntry() {
  const { cScore, xScore } = calcMaterial();
  const vName = gameVariant === 'chess' ? 'Cờ Vua' : gameVariant === 'xiangqi' ? 'Cờ Tướng' : 'Cờ Lai';
  const entry = {
    time: new Date().toLocaleString('vi-VN'),
    variant: vName,
    mode: gameMode,
    winner: gameResult === 'draw' ? 'Hòa' : sideShortName(gameResult),
    winnerSide: gameResult,
    plies: history.length,
    scoreDiff: `${xScore.toFixed(1)} vs ${cScore.toFixed(1)}`,
    geminiNote: '',
  };
  matchReports.push(entry);
  saveMatchReports();
  return entry;
}

function setReportStatus(msg, state = '') {
  if (!reportStatusEl) return;
  reportStatusEl.textContent = msg;
  reportStatusEl.className = `online-status ${state}`.trim();
}

function computeReportSummary() {
  const total = matchReports.length;
  const xWins = matchReports.filter((r) => r.winnerSide === SIDE_XIANGQI).length;
  const cWins = matchReports.filter((r) => r.winnerSide === SIDE_CHESS).length;
  const draws = matchReports.filter((r) => r.winnerSide === 'draw').length;
  const avgPlies = total ? Math.round(matchReports.reduce((s, r) => s + (r.plies || 0), 0) / total) : 0;
  return { total, xWins, cWins, draws, avgPlies };
}

function renderReportModal() {
  if (!reportStatsEl || !reportTbodyEl) return;
  const st = computeReportSummary();
  const xPct = st.total ? ((st.xWins / st.total) * 100).toFixed(0) : 0;
  const cPct = st.total ? ((st.cWins / st.total) * 100).toFixed(0) : 0;

  reportStatsEl.innerHTML = `
    <div class="report-stat-box"><div class="stat-k">Tổng số ván</div><div class="stat-v">${st.total}</div></div>
    <div class="report-stat-box"><div class="stat-k xiangqi-text">Đỏ / Đen (Trên)</div><div class="stat-v xiangqi-text">${st.xWins} (${xPct}%)</div></div>
    <div class="report-stat-box"><div class="stat-k chess-text">Trắng / Đỏ (Dưới)</div><div class="stat-v chess-text">${st.cWins} (${cPct}%)</div></div>
    <div class="report-stat-box"><div class="stat-k">Hòa • TB nước</div><div class="stat-v">${st.draws} • ${st.avgPlies}</div></div>
  `;

  reportTbodyEl.innerHTML = '';
  if (matchReports.length === 0) {
    reportTbodyEl.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#9aa4b8;padding:16px">Chưa có ván nào hoàn thành. Hãy đánh (hoặc cho AI vs AI tự đánh) để thu thập dữ liệu!</td></tr>';
    return;
  }

  [...matchReports].reverse().forEach((r, idx) => {
    const tr = document.createElement('tr');
    const num = matchReports.length - idx;
    tr.innerHTML = `
      <td>#${num}</td>
      <td>${r.variant} (${r.mode})</td>
      <td><strong>${r.winner}</strong></td>
      <td>${r.plies}</td>
      <td style="white-space:pre-line">${r.geminiNote || '<span style="color:#657086">—</span>'}</td>
    `;
    reportTbodyEl.appendChild(tr);
  });
}

function buildPlainReportText() {
  const st = computeReportSummary();
  const note = (inputReportNote?.value || '').trim();
  const lines = [
    `=== BÁO CÁO CÂN BẰNG ĐÔNG TÂY ĐỐI QUYẾT (v${APP_VERSION}) ===`,
    `Tổng ván: ${st.total} | Trên (Đỏ/Đen) thắng: ${st.xWins} | Dưới (Trắng/Đỏ) thắng: ${st.cWins} | Hòa: ${st.draws} | TB nước: ${st.avgPlies}`,
    `Tỉ số hiện tại: ${scoreboard.xiangqi} - ${scoreboard.draw} - ${scoreboard.chess}`,
  ];
  if (note) lines.push(`Góp ý thêm: ${note}`);
  lines.push('--- Chi tiết gần nhất ---');
  matchReports.slice(-15).forEach((r, i) => {
    lines.push(`${i + 1}. [${r.variant}/${r.mode}] Thắng: ${r.winner} (${r.plies} nước, còn ${r.scoreDiff})${r.geminiNote ? ' | AI: ' + r.geminiNote.replace(/\n+/g, ' ') : ''}`);
  });
  return lines.join('\n');
}

if (btnReport) {
  btnReport.addEventListener('click', () => {
    renderReportModal();
    setReportStatus('');
    reportModal.classList.remove('hidden');
  });
}
if (btnCloseReport) btnCloseReport.addEventListener('click', () => reportModal.classList.add('hidden'));
if (reportModal) {
  reportModal.addEventListener('click', (e) => {
    if (e.target === reportModal) reportModal.classList.add('hidden');
  });
}

if (btnSaveWebhook) {
  btnSaveWebhook.addEventListener('click', () => {
    webhookUrl = (inputWebhookUrl.value || '').trim();
    lsSet('dtdq_webhook_url', webhookUrl);
    setReportStatus(webhookUrl ? 'Đã lưu link máy chủ!' : 'Đã xoá link máy chủ.', webhookUrl ? 'connected' : '');
  });
}

if (btnCopyReport) {
  btnCopyReport.addEventListener('click', () => {
    navigator.clipboard?.writeText(buildPlainReportText()).then(() => {
      setReportStatus('Đã copy toàn bộ báo cáo vào clipboard!', 'connected');
    });
  });
}

if (btnDownloadReport) {
  btnDownloadReport.addEventListener('click', () => {
    const blob = new Blob([buildPlainReportText()], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bao-cao-co-lai-v${APP_VERSION}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    setReportStatus('Đã tải file báo cáo .txt!', 'connected');
  });
}

if (btnClearReports) {
  btnClearReports.addEventListener('click', () => {
    matchReports = [];
    saveMatchReports();
    renderReportModal();
    setReportStatus('Đã xoá nhật ký tổng hợp.');
  });
}

if (btnSendReport) {
  btnSendReport.addEventListener('click', async () => {
    const url = (inputWebhookUrl?.value || '').trim() || webhookUrl;
    if (!url) {
      setReportStatus('Chưa có link máy chủ! Hãy dán Discord Webhook / Formspree vào ô trên.', 'error');
      return;
    }
    const textReport = buildPlainReportText();
    const isDiscord = url.includes('discord.com/api/webhooks') || url.includes('discordapp.com/api/webhooks');
    const payload = isDiscord
      ? { content: textReport.slice(0, 1950) }
      : {
          version: APP_VERSION,
          summary: computeReportSummary(),
          scoreboard,
          note: (inputReportNote?.value || '').trim(),
          reports: matchReports.slice(-20),
          text: textReport,
        };

    setReportStatus('Đang gửi báo cáo về máy chủ...');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setReportStatus('✅ Đã gửi báo cáo về máy chủ thành công!', 'connected');
      } else {
        setReportStatus(`❌ Máy chủ trả về lỗi HTTP ${res.status}.`, 'error');
      }
    } catch (e) {
      setReportStatus('❌ Không gửi được (kiểm tra mạng hoặc CORS của máy chủ nhận).', 'error');
    }
  });
}
