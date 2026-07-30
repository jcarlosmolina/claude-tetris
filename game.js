'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#b0bec5', // Nut - metallic grey
  '#ffe082', // 1x1 reward - gold
  '#f06292', // U - pink
  '#7986cb', // Y - índigo
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],        // I
  [[2,2],[2,2]],                                    // O
  [[0,3,0],[3,3,3],[0,0,0]],                        // T
  [[0,4,4],[4,4,0],[0,0,0]],                        // S
  [[5,5,0],[0,5,5],[0,0,0]],                        // Z
  [[6,0,0],[6,6,6],[0,0,0]],                        // J
  [[0,0,7],[7,7,7],[0,0,0]],                        // L
  [[8,8,8],[8,0,8],[8,8,8]],                        // Nut (tuerca, hueco central)
  [[9]],                                            // 1x1 (recompensa tras Tetris)
  [[10,0,10],[10,0,10],[10,10,10]],                 // U
  [[0,11,0,11],[0,11,0,11],[0,0,11,0],[0,0,11,0]],  // Y
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const SKIN_PALETTES = {
  retro: COLORS,
  neon: [
    null,
    '#00fff9', '#faff00', '#ff00ea', '#00ff85', '#ff0044',
    '#00aaff', '#ff8800', '#c0c0c0', '#ffffff', '#ff5fd0', '#7c4dff',
  ],
  pastel: [
    null,
    '#a8dadc', '#ffe5b4', '#d5b8e0', '#b8e0c8', '#f4b8c1',
    '#b8cbe0', '#f7cba4', '#d9d9d9', '#fff2c2', '#f6b8d9', '#c3b8e0',
  ],
  pixel: COLORS,
};

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggleBtn = document.getElementById('theme-toggle');
const pauseOverlay = document.getElementById('pause-overlay');
const pauseMainMenu = document.getElementById('pause-main-menu');
const pauseControlsView = document.getElementById('pause-controls-view');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const showControlsBtn = document.getElementById('show-controls-btn');
const backToMenuBtn = document.getElementById('back-to-menu-btn');
const startLevelSelect = document.getElementById('start-level');
const nameEntry = document.getElementById('name-entry');
const playerNameInput = document.getElementById('player-name');
const saveScoreBtn = document.getElementById('save-score-btn');
const recordsSection = document.getElementById('records');
const recordsListEl = document.getElementById('records-list');
const recordsStatsEl = document.getElementById('records-stats');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const skinSelect = document.getElementById('skin-select');

const MAX_START_LEVEL = 15;
const RECORDS_KEY = 'tetris-high-scores';
const STATS_KEY = 'tetris-stats';

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, pendingReward, startLevel, comboCount, maxCombo, skin;

function applyTheme(light) {
  document.body.classList.toggle('light', light);
  themeToggleBtn.textContent = light ? '☀️' : '🌙';
  themeToggleBtn.setAttribute('aria-pressed', String(light));
  themeToggleBtn.title = light ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro';
}

function applySkin(name) {
  skin = SKIN_PALETTES[name] ? name : 'retro';
  document.body.classList.remove('skin-retro', 'skin-neon', 'skin-pastel', 'skin-pixel');
  document.body.classList.add(`skin-${skin}`);
  if (skinSelect) skinSelect.value = skin;
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function makePiece(type) {
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPiece() {
  // tipos jugables (I, O, T, S, Z, J, L, Nut); el tipo 9 (1x1) solo se da como recompensa; 10 (U) y 11 (Y) desactivados
  const TYPES = [1, 2, 3, 4, 5, 6, 7, 8];
  return makePiece(TYPES[Math.floor(Math.random() * TYPES.length)]);
}

function rewardPiece() {
  return makePiece(9);
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    comboCount++;
    if (comboCount > maxCombo) maxCombo = comboCount;
    if (cleared === 4) pendingReward = true; // Tetris: la próxima pieza será la 1x1
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  } else {
    comboCount = 0;
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = pendingReward ? rewardPiece() : randomPiece();
  pendingReward = false;
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

function drawPixelTexture(context, px, py, size, color) {
  const cell = Math.max(3, Math.floor(size / 6));
  context.fillStyle = 'rgba(0,0,0,0.18)';
  for (let yy = 0; yy < size - 2; yy += cell * 2) {
    for (let xx = 0; xx < size - 2; xx += cell * 2) {
      context.fillRect(px + 1 + xx, py + 1 + yy, cell, cell);
    }
  }
  context.strokeStyle = 'rgba(255,255,255,0.3)';
  context.lineWidth = 1;
  context.strokeRect(px + 1.5, py + 1.5, size - 3, size - 3);
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const palette = SKIN_PALETTES[skin] || COLORS;
  const color = palette[colorIndex] || COLORS[colorIndex];
  const px = x * size;
  const py = y * size;
  context.globalAlpha = alpha ?? 1;

  if (skin === 'neon') {
    context.save();
    context.shadowColor = color;
    context.shadowBlur = 14;
    context.fillStyle = color;
    context.fillRect(px + 2, py + 2, size - 4, size - 4);
    context.shadowBlur = 0;
    context.strokeStyle = color;
    context.lineWidth = 1.5;
    context.strokeRect(px + 2.5, py + 2.5, size - 5, size - 5);
    context.restore();
  } else if (skin === 'pastel') {
    const r = Math.min(6, size / 5);
    context.fillStyle = color;
    roundedRectPath(context, px + 1.5, py + 1.5, size - 3, size - 3, r);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.4)';
    roundedRectPath(context, px + 1.5, py + 1.5, size - 3, (size - 3) / 3, r);
    context.fill();
  } else if (skin === 'pixel') {
    context.fillStyle = color;
    context.fillRect(px + 1, py + 1, size - 2, size - 2);
    drawPixelTexture(context, px, py, size, color);
  } else {
    context.fillStyle = color;
    context.fillRect(px + 1, py + 1, size - 2, size - 2);
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(px + 1, py + 1, size - 2, 4);
  }

  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--grid-line').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECORDS_KEY));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecords(records) {
  localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
}

function loadStats() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STATS_KEY)) || {};
    return { bestCombo: parsed.bestCombo || 0, maxLines: parsed.maxLines || 0 };
  } catch {
    return { bestCombo: 0, maxLines: 0 };
  }
}

function saveStats(stats) {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

function renderRecords(highlightEntry, recordsOverride) {
  const records = recordsOverride || loadRecords();
  recordsListEl.innerHTML = '';
  if (records.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Sin récords todavía';
    recordsListEl.appendChild(li);
  } else {
    records.forEach((r, i) => {
      const li = document.createElement('li');
      if (highlightEntry && r === highlightEntry) li.classList.add('highlight');
      const rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = `${i + 1}.`;
      const rname = document.createElement('span');
      rname.className = 'rname';
      rname.textContent = r.name;
      const rscore = document.createElement('span');
      rscore.className = 'rscore';
      rscore.textContent = r.score.toLocaleString();
      li.append(rank, rname, rscore);
      recordsListEl.appendChild(li);
    });
  }
  const stats = loadStats();
  recordsStatsEl.textContent = `Mejor combo: ${stats.bestCombo}  ·  Máx. líneas: ${stats.maxLines}`;
}

function saveScore() {
  const name = (playerNameInput.value.trim() || 'AAA').slice(0, 12);
  const records = loadRecords();
  const entry = { name, score, lines, combo: maxCombo };
  records.push(entry);
  records.sort((a, b) => b.score - a.score);
  records.splice(5);
  saveRecords(records);
  nameEntry.classList.add('hidden');
  renderRecords(entry, records);
}

function showRecords(highlightNameEntry) {
  const records = loadRecords();
  const qualifies = score > 0 && (records.length < 5 || score > records[records.length - 1].score);
  if (highlightNameEntry && qualifies) {
    nameEntry.classList.remove('hidden');
    playerNameInput.value = '';
    setTimeout(() => playerNameInput.focus(), 0);
  } else {
    nameEntry.classList.add('hidden');
  }
  recordsSection.classList.remove('hidden');
  renderRecords(null, records);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);

  const stats = loadStats();
  if (maxCombo > stats.bestCombo) stats.bestCombo = maxCombo;
  if (lines > stats.maxLines) stats.maxLines = lines;
  saveStats(stats);

  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()} · Líneas: ${lines} · Combo: ${maxCombo}`;
  restartBtn.textContent = 'Reiniciar';
  showRecords(true);
  overlay.classList.remove('hidden');
}

function showPauseMenu() {
  pauseControlsView.classList.add('hidden');
  pauseMainMenu.classList.remove('hidden');
  pauseOverlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    pauseOverlay.classList.add('hidden');
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showPauseMenu();
  }
}

function populateStartLevelSelect() {
  startLevelSelect.innerHTML = '';
  for (let lvl = 1; lvl <= MAX_START_LEVEL; lvl++) {
    const opt = document.createElement('option');
    opt.value = String(lvl);
    opt.textContent = lvl;
    startLevelSelect.appendChild(opt);
  }
  startLevelSelect.value = String(startLevel);
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (gameOver) return;
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  gameOver = false;
  pendingReward = false;
  comboCount = 0;
  maxCombo = 0;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  restartBtn.textContent = 'Reiniciar';
  nameEntry.classList.add('hidden');
  overlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (!started) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

saveScoreBtn.addEventListener('click', saveScore);

playerNameInput.addEventListener('keydown', e => {
  if (e.code === 'Enter') saveScore();
});

resetRecordsBtn.addEventListener('click', () => {
  if (!confirm('¿Resetear todos los récords?')) return;
  localStorage.removeItem(RECORDS_KEY);
  localStorage.removeItem(STATS_KEY);
  renderRecords(null);
});

themeToggleBtn.addEventListener('click', () => {
  const light = !document.body.classList.contains('light');
  applyTheme(light);
  localStorage.setItem('theme', light ? 'light' : 'dark');
  if (started) {
    draw();
    drawNext();
  }
});

resumeBtn.addEventListener('click', togglePause);

pauseRestartBtn.addEventListener('click', () => {
  init();
});

showControlsBtn.addEventListener('click', () => {
  pauseMainMenu.classList.add('hidden');
  pauseControlsView.classList.remove('hidden');
});

backToMenuBtn.addEventListener('click', () => {
  pauseControlsView.classList.add('hidden');
  pauseMainMenu.classList.remove('hidden');
});

startLevelSelect.addEventListener('change', () => {
  startLevel = Math.max(1, Math.min(MAX_START_LEVEL, Number(startLevelSelect.value) || 1));
  localStorage.setItem('startLevel', String(startLevel));
});

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  localStorage.setItem('skin', skin);
  if (started) {
    draw();
    drawNext();
  }
});

function showStartScreen() {
  overlayTitle.textContent = 'TETRIS';
  overlayScore.textContent = '';
  restartBtn.textContent = 'Jugar';
  nameEntry.classList.add('hidden');
  recordsSection.classList.remove('hidden');
  renderRecords(null);
  overlay.classList.remove('hidden');
}

applyTheme(localStorage.getItem('theme') === 'light');
applySkin(localStorage.getItem('skin') || 'retro');

startLevel = Math.max(1, Math.min(MAX_START_LEVEL, Number(localStorage.getItem('startLevel')) || 1));
populateStartLevelSelect();

let started = false;
restartBtn.addEventListener('click', () => { started = true; }, { once: true });
showStartScreen();
