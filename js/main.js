import { generateUniqueLevelFromSeed, randomSeedString } from "./generator.js";
import { HANDCRAFTED_LEVELS } from "./handcrafted.js";
import { PonyPastureGame } from "./game.js";
import { createSoundKit } from "./sounds.js";

const sfx = createSoundKit();

const RULES_SEEN_KEY = "ponyPasture_rulesSeen_v1";

const STACK_MAX = 48;
const MAX_LIVES = 3;
/** 移动超过此像素才视为「拖动画叉」，避免和双击打架 */
const PAINT_DRAG_PX = 7;
/** 单击与双击区分：晚于此毫秒才算单击画叉 */
const SINGLE_TAP_MS = 280;

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status-line");
const levelLabel = document.getElementById("level-label");
const levelSub = document.getElementById("level-sub");
const livesEl = document.getElementById("lives-line");
const rulesDialog = document.getElementById("rules-dialog");
const selectN = document.getElementById("select-n");
const selectMode = document.getElementById("select-mode");
const btnBack = document.getElementById("btn-back");
const btnNew = document.getElementById("btn-new");

/** @type {PonyPastureGame | null} */
let game = null;
let hintTimer = null;
/** 当前关剩余命数 */
let lives = MAX_LIVES;
/** @type {{ mode: "add"|"clear"|null, painted: Set<string>, startX: number, startY: number, startHit: {r:number,c:number,key:string}, pointerId: number } | null} */
let paintDrag = null;
let paintRenderRaf = 0;
/** 涂抹时音效节流 */
let lastPaintSfx = 0;
/** 涂抹结束后忽略紧随的一次 click，避免误触单击 */
let ignoreNextBoardClick = false;
let ignoreBoardClickTimer = 0;
let excludeTapTimer = null;

let endlessStack = [];
let endlessPos = -1;

function message(text) {
  statusEl.textContent = text;
}

function renderLives() {
  if (!livesEl) return;
  const hearts = "❤️".repeat(Math.max(0, lives)) + "🤍".repeat(Math.max(0, MAX_LIVES - lives));
  livesEl.textContent = `本关命数：${hearts} ${lives}/${MAX_LIVES}`;
}

function isEndlessMode() {
  return selectMode.value === "endless";
}

function getPracticeIndex() {
  const v = selectMode.value;
  if (v.startsWith("p")) return parseInt(v.slice(1), 10);
  return -1;
}

function clearHintClass() {
  boardEl.querySelectorAll(".cell.hint-pulse").forEach((el) => el.classList.remove("hint-pulse"));
  if (hintTimer) {
    clearTimeout(hintTimer);
    hintTimer = null;
  }
}

function syncUrlFromTop() {
  if (!isEndlessMode() || endlessPos < 0) return;
  const top = endlessStack[endlessPos];
  if (!top?.seed) return;
  const params = new URLSearchParams();
  params.set("n", String(top.n));
  params.set("seed", top.seed);
  const url = `${window.location.pathname}?${params.toString()}`;
  window.history.replaceState(null, "", url);
}

function tryLoadUrlPuzzle() {
  const params = new URLSearchParams(window.location.search);
  const n = parseInt(params.get("n") || "", 10);
  const seed = params.get("seed");
  if (!seed || Number.isNaN(n) || n < 4 || n > 8) return false;

  const tries = n >= 8 ? 12_000 : n >= 7 ? 8000 : 5000;
  const g = generateUniqueLevelFromSeed(n, seed, tries);
  if (!g) return false;

  endlessStack = [
    {
      n: g.n,
      seed: g.seed,
      regions: g.regions,
      solution: g.solution,
      colors: g.colors,
    },
  ];
  endlessPos = 0;
  selectN.value = String(n);
  selectMode.value = "endless";
  return true;
}

function pushEndlessEntry(entry) {
  const cut = endlessStack.slice(0, endlessPos + 1);
  cut.push(entry);
  endlessStack = cut;
  endlessPos = cut.length - 1;
  while (endlessStack.length > STACK_MAX) {
    endlessStack.shift();
    endlessPos--;
  }
}

function generateOneEndless(n) {
  const attempts = n >= 8 ? 12 : n >= 7 ? 10 : 8;
  for (let k = 0; k < attempts; k++) {
    const seed = randomSeedString();
    const tries = n >= 8 ? 12_000 : n >= 7 ? 8000 : 5000;
    const g = generateUniqueLevelFromSeed(n, seed, tries);
    if (g) {
      return {
        n: g.n,
        seed: g.seed,
        regions: g.regions,
        solution: g.solution,
        colors: g.colors,
      };
    }
  }
  return null;
}

function startRound() {
  lives = MAX_LIVES;
  renderLives();
}

function mountFromEndlessEntry(entry) {
  const L = {
    id: 0,
    name: "随机草场",
    n: entry.n,
    regions: entry.regions,
    solution: entry.solution,
    colors: entry.colors,
    seed: entry.seed,
  };
  game = new PonyPastureGame(L);
  levelLabel.textContent = "无尽随机";
  const short =
    entry.seed && entry.seed.length > 10 ? `${entry.seed.slice(0, 8)}…` : entry.seed || "";
  levelSub.textContent = short ? `${entry.n}×${entry.n} · ${short}` : `${entry.n}×${entry.n}`;
  startRound();
  renderBoard();
  btnBack.disabled = endlessPos <= 0;
  btnNew.disabled = false;
  message("单击切换叉叉；也可按住左键拖过画一排。双击确认小马。每关 3 条命。");
  syncUrlFromTop();
}

function mountPractice(index) {
  const L = HANDCRAFTED_LEVELS[index];
  if (!L) return;
  game = new PonyPastureGame(L);
  levelLabel.textContent = `练习 ${index + 1} / ${HANDCRAFTED_LEVELS.length}`;
  levelSub.textContent = `${L.name} · ${L.n}×${L.n}`;
  startRound();
  renderBoard();
  btnBack.disabled = true;
  btnNew.disabled = true;
  message(`固定练习「${L.name}」：单击/拖叉、双击确认，通关后进下一练习`);
}

function ensureEndlessBoot() {
  btnNew.disabled = false;
  if (endlessStack.length > 0 && endlessPos >= 0) {
    mountFromEndlessEntry(endlessStack[endlessPos]);
    return;
  }
  const n = parseInt(selectN.value, 10) || 5;
  const entry = generateOneEndless(n);
  if (!entry) {
    message("这一规格暂时难生成，换小一号规格或再点一次「新题」试试");
    return;
  }
  endlessStack = [entry];
  endlessPos = 0;
  mountFromEndlessEntry(entry);
}

function cellFromClientPoint(clientX, clientY) {
  const el = document.elementFromPoint(clientX, clientY);
  const cell = el && el.closest && el.closest(".cell");
  if (!cell || !boardEl.contains(cell)) return null;
  const r = parseInt(cell.dataset.r, 10);
  const c = parseInt(cell.dataset.c, 10);
  if (Number.isNaN(r) || Number.isNaN(c)) return null;
  return { r, c, key: `${r},${c}` };
}

function schedulePaintBoardRender() {
  if (paintRenderRaf) return;
  paintRenderRaf = requestAnimationFrame(() => {
    paintRenderRaf = 0;
    renderBoard();
  });
}

function paintApplyCell(r, c) {
  if (!paintDrag || !game || paintDrag.mode === null) return;
  const k = `${r},${c}`;
  if (paintDrag.painted.has(k)) return;
  paintDrag.painted.add(k);
  const res = game.paintStrokeCell(r, c, paintDrag.mode);
  if (res.changed) {
    const now = performance.now();
    if (now - lastPaintSfx > 45) {
      lastPaintSfx = now;
      if (paintDrag.mode === "add") sfx.exclude();
      else sfx.unexclude();
    }
    schedulePaintBoardRender();
  }
}

function onBoardPointerDown(ev) {
  if (!game) return;
  if (ev.pointerType === "mouse" && ev.button !== 0) return;
  clearExcludeTapTimer();
  const hit = cellFromClientPoint(ev.clientX, ev.clientY);
  if (!hit) return;
  if (game.isConfirmed(hit.r, hit.c)) {
    message("小马已确认的格子不能拖叉叉哦～");
    return;
  }
  clearHintClass();
  paintDrag = {
    mode: null,
    painted: new Set(),
    startX: ev.clientX,
    startY: ev.clientY,
    startHit: hit,
    pointerId: ev.pointerId,
  };
  try {
    boardEl.setPointerCapture(ev.pointerId);
  } catch (_) {}
}

function onBoardPointerMove(ev) {
  if (!paintDrag || !game) return;
  if (ev.pointerId !== paintDrag.pointerId) return;
  const dx = ev.clientX - paintDrag.startX;
  const dy = ev.clientY - paintDrag.startY;
  if (paintDrag.mode === null) {
    if (Math.hypot(dx, dy) < PAINT_DRAG_PX) return;
    paintDrag.mode = game.isExcluded(paintDrag.startHit.r, paintDrag.startHit.c) ? "clear" : "add";
    paintApplyCell(paintDrag.startHit.r, paintDrag.startHit.c);
  }
  const hit = cellFromClientPoint(ev.clientX, ev.clientY);
  if (hit) paintApplyCell(hit.r, hit.c);
}

function endPaintDrag(ev) {
  if (!paintDrag) return;
  if (ev.pointerId !== undefined && ev.pointerId !== paintDrag.pointerId) return;
  const strokeWasPaint = paintDrag.mode !== null;
  if (strokeWasPaint) {
    if (paintRenderRaf) {
      cancelAnimationFrame(paintRenderRaf);
      paintRenderRaf = 0;
    }
    renderBoard();
    message(
      paintDrag.mode === "add"
        ? "继续拖过可以加叉；从有叉格起拖可擦掉；单击也能切换一格叉叉～"
        : "叉叉擦掉了；空格起拖再画，或单击切换～"
    );
  }
  try {
    if (paintDrag.pointerId != null) boardEl.releasePointerCapture(paintDrag.pointerId);
  } catch (_) {}
  paintDrag = null;
  if (strokeWasPaint) {
    ignoreNextBoardClick = true;
    if (ignoreBoardClickTimer) clearTimeout(ignoreBoardClickTimer);
    ignoreBoardClickTimer = window.setTimeout(() => {
      ignoreNextBoardClick = false;
      ignoreBoardClickTimer = 0;
    }, 450);
  }
}

function clearExcludeTapTimer() {
  if (excludeTapTimer !== null) {
    clearTimeout(excludeTapTimer);
    excludeTapTimer = null;
  }
}

function onSingleTapToggle(r, c) {
  if (!game) return;
  clearHintClass();
  const res = game.toggleExclude(r, c);
  if (!res.ok) {
    if (res.reason === "confirmed") {
      message("已确认的小马位不能改叉叉，请先点「重来」～");
    }
    return;
  }
  renderBoard();
  if (res.action === "exclude") {
    sfx.exclude();
    message("这一格画上叉叉啦～也可以按住左键拖一串");
  } else {
    sfx.unexclude();
    message("叉叉取消了～");
  }
}

function renderBoard() {
  clearHintClass();
  if (!game) return;
  const n = game.n;
  boardEl.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
  boardEl.style.gridTemplateRows = `repeat(${n}, minmax(0, 1fr))`;
  boardEl.innerHTML = "";

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.role = "gridcell";
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      const reg = game.regions[r][c];
      cell.style.background = game.colors[reg];
      cell.style.touchAction = "none";

      if (game.isConfirmed(r, c)) {
        cell.classList.add("has-pony");
        const pony = document.createElement("span");
        pony.className = "pony";
        pony.textContent = "🐴";
        pony.setAttribute("aria-hidden", "true");
        cell.appendChild(pony);
      } else if (game.isExcluded(r, c)) {
        cell.classList.add("cell-excluded");
        const x = document.createElement("span");
        x.className = "mark-x";
        x.textContent = "✕";
        x.setAttribute("aria-hidden", "true");
        cell.appendChild(x);
      }

      boardEl.appendChild(cell);
    }
  }
}

function flashCell(r, c, cls = "invalid-flash") {
  const el = boardEl.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 450);
}

function onDoubleConfirm(r, c) {
  if (!game) return;
  clearHintClass();
  if (game.isSolved()) {
    message("已经全部找对啦～");
    return;
  }

  const res = game.tryConfirm(r, c);
  if (!res.ok) {
    if (res.reason === "excluded") {
      message("这里有叉叉，先单击去掉或从叉叉格拖过擦掉，再双击确认小马～");
      flashCell(r, c);
    }
    return;
  }

  if (res.duplicate) {
    message("这一格已经确认过啦");
    return;
  }

  if (res.correct) {
    renderBoard();
    if (game.isSolved()) {
      sfx.win();
      message("太棒了！全部找对，进入下一关～ 🌸");
      window.setTimeout(() => advanceLevel(), 650);
      return;
    }
    sfx.confirmOk();
    message("对啦！继续找出剩下的小马～");
    return;
  }

  lives -= 1;
  renderLives();
  sfx.wrong();
  message("这一格没有小马……失去 1 条命 QAQ");
  flashCell(r, c);

  if (lives <= 0) {
    sfx.lifeReset();
    message("命用完了，本关重置：叉叉和确认都会清空，重新来过～");
    game.reset();
    lives = MAX_LIVES;
    renderLives();
    renderBoard();
  }
}

function advanceLevel() {
  if (!game) return;
  if (isEndlessMode()) {
    onNewPuzzle();
  } else {
    const i = getPracticeIndex();
    const next = (i + 1) % HANDCRAFTED_LEVELS.length;
    selectMode.value = `p${next}`;
    mountPractice(next);
  }
}

function showHint() {
  if (!game) return;
  clearHintClass();
  if (game.isSolved()) {
    message(isEndlessMode() ? "已经全部找对啦，等进入下一关或点「新题」～" : "已经全部找对啦～");
    return;
  }
  const h = game.getHintCell();
  if (!h) {
    message("暂时没有更温柔的线索，要么重来理清一下？");
    return;
  }
  const el = boardEl.querySelector(`.cell[data-r="${h.r}"][data-c="${h.c}"]`);
  if (el) {
    el.classList.add("hint-pulse");
    message(`提示：留意第 ${h.r + 1} 行附近，想想谜底可能蹲在哪～`);
    hintTimer = window.setTimeout(() => {
      el.classList.remove("hint-pulse");
    }, 4200);
  }
}

function onNewPuzzle() {
  if (!isEndlessMode()) return;
  const n = parseInt(selectN.value, 10) || 5;
  const entry = generateOneEndless(n);
  if (!entry) {
    message("生成稍微卡了一下，再点一次「新题」或换小规格试试～");
    return;
  }
  pushEndlessEntry(entry);
  mountFromEndlessEntry(entry);
}

function onBack() {
  if (!isEndlessMode() || endlessPos <= 0) return;
  endlessPos--;
  mountFromEndlessEntry(endlessStack[endlessPos]);
}

function onModeChange() {
  clearHintClass();
  if (isEndlessMode()) {
    selectN.disabled = false;
    ensureEndlessBoot();
  } else {
    selectN.disabled = true;
    const i = getPracticeIndex();
    if (i >= 0) mountPractice(i);
  }
}

function bootstrap() {
  if (!tryLoadUrlPuzzle()) {
    selectMode.value = "endless";
    ensureEndlessBoot();
  } else {
    mountFromEndlessEntry(endlessStack[endlessPos]);
  }
}

document.getElementById("btn-hint").addEventListener("click", showHint);

document.getElementById("btn-reset").addEventListener("click", () => {
  if (!game) return;
  clearHintClass();
  clearExcludeTapTimer();
  endPaintDrag({});
  game.reset();
  lives = MAX_LIVES;
  renderLives();
  renderBoard();
  sfx.reset();
  message("本关重来：叉叉与确认清空，命数恢复到 3～");
});

btnBack.addEventListener("click", onBack);

btnNew.addEventListener("click", onNewPuzzle);

selectMode.addEventListener("change", onModeChange);

selectN.addEventListener("change", () => {
  if (!isEndlessMode()) return;
  message(`已选 ${selectN.value}×${selectN.value}，点「新题」生成新盘面`);
});

document.getElementById("btn-rules").addEventListener("click", () => {
  rulesDialog.showModal?.();
});

function hasSeenRules() {
  try {
    return localStorage.getItem(RULES_SEEN_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function markRulesSeen() {
  try {
    localStorage.setItem(RULES_SEEN_KEY, "1");
  } catch (_) {}
}

rulesDialog.addEventListener("close", () => {
  markRulesSeen();
});

document.body.addEventListener(
  "pointerdown",
  () => {
    sfx.unlock();
  },
  { once: true, passive: true }
);

boardEl.addEventListener("pointerdown", onBoardPointerDown);
boardEl.addEventListener("pointermove", onBoardPointerMove);
boardEl.addEventListener("pointerup", endPaintDrag);
boardEl.addEventListener("pointercancel", endPaintDrag);

boardEl.addEventListener("click", (ev) => {
  const cell = ev.target.closest && ev.target.closest(".cell");
  if (!cell || !boardEl.contains(cell)) return;
  if (ignoreNextBoardClick) {
    ignoreNextBoardClick = false;
    if (ignoreBoardClickTimer) {
      clearTimeout(ignoreBoardClickTimer);
      ignoreBoardClickTimer = 0;
    }
    return;
  }
  const r = parseInt(cell.dataset.r, 10);
  const c = parseInt(cell.dataset.c, 10);
  if (Number.isNaN(r) || Number.isNaN(c)) return;
  if (ev.detail >= 2) {
    clearExcludeTapTimer();
    ev.preventDefault();
    onDoubleConfirm(r, c);
    return;
  }
  if (ev.detail === 1) {
    clearExcludeTapTimer();
    excludeTapTimer = window.setTimeout(() => {
      excludeTapTimer = null;
      onSingleTapToggle(r, c);
    }, SINGLE_TAP_MS);
  }
});

function showRulesOnFirstVisitOnly() {
  if (hasSeenRules()) return;
  if (typeof rulesDialog.showModal !== "function") return;
  requestAnimationFrame(() => {
    try {
      rulesDialog.showModal();
    } catch (_) {}
  });
}

bootstrap();
showRulesOnFirstVisitOnly();
