import { Game } from "./game.js";
import { LEVELS } from "./levels.js";

const canvas = document.querySelector("#game");
if (!canvas) {
  throw new Error("Gondola Bobbin could not find its game canvas.");
}
const context = canvas.getContext("2d");
const menu = document.querySelector("#menu");
const menuStatus = document.querySelector("#menu-status");
const levelOptions = document.querySelector("#level-options");
const difficultySelect = document.querySelector("#level-two-difficulty");

if (!context) {
  throw new Error("Gondola Bobbin needs a browser with HTML5 Canvas support.");
}
if (!menu || !menuStatus || !levelOptions || !difficultySelect) {
  throw new Error("Gondola Bobbin's main menu is missing required controls.");
}

const LEVEL_TWO_UNLOCK_KEY = "gondola-bobbin.level-2-unlocked";
const DIFFICULTY_KEY = "gondola-bobbin.level-2-difficulty";
const levelTwo = LEVELS[1];
const difficultyPresets = levelTwo.difficultySettings.presets;
const game = new Game(canvas, context);

let menuOpen = true;
let activeView = "home";
let lastObservedState = game.state;
let unlockNoticePending = false;
let levelTwoUnlocked = false;
let selectedDifficulty = levelTwo.difficultySettings.default;

function setMenuStatus(message) {
  menuStatus.textContent = message;
}

function readStorage(key, label) {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.error(`Unable to read saved ${label}.`, error);
    setMenuStatus(`Saved ${label} are unavailable in this browser session.`);
    return null;
  }
}

function writeStorage(key, value, label) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.error(`Unable to save ${label}.`, error);
    setMenuStatus(`Unable to save ${label}; the change lasts only for this visit.`);
    return false;
  }
}

levelTwoUnlocked = readStorage(LEVEL_TWO_UNLOCK_KEY, "level progress") === "true";
const storedDifficulty = readStorage(DIFFICULTY_KEY, "difficulty");
if (difficultyPresets.some((preset) => preset.id === storedDifficulty)) {
  selectedDifficulty = storedDifficulty;
}

difficultyPresets.forEach((preset) => {
  const option = document.createElement("option");
  option.value = preset.id;
  option.textContent = `${preset.label} — ${preset.summary}`;
  difficultySelect.append(option);
});
difficultySelect.value = selectedDifficulty;

function showView(name) {
  const views = menu.querySelectorAll("[data-menu-view]");
  let selectedView = null;
  views.forEach((view) => {
    const active = view.dataset.menuView === name;
    view.hidden = !active;
    if (active) selectedView = view;
  });
  if (!selectedView) throw new Error(`Unknown menu screen: ${name}`);
  activeView = name;
  menu.hidden = false;
  menuOpen = true;
  document.body.classList.add("menu-open");
  setMenuStatus("");
  const focusTarget = selectedView.querySelector(
    "button:not(:disabled), select",
  );
  if (focusTarget) focusTarget.focus();
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function renderLevelOptions() {
  levelOptions.replaceChildren();
  LEVELS.forEach((level, index) => {
    const unlocked = index === 0 || levelTwoUnlocked;
    const card = document.createElement("article");
    card.className = "level-card";

    const title = document.createElement("h4");
    title.textContent = `Level ${index + 1} · ${level.name}`;

    const description = document.createElement("p");
    description.textContent = level.subtitle;

    const sectionCount = level.sheaves.reduce(
      (total, sheave) => total + sheave.seamPattern.length,
      0,
    );
    const indicator = document.createElement("p");
    indicator.className = "level-indicator";
    indicator.textContent =
      index === 0
        ? `Beginner · 1 bobbin · ${sectionCount} seam sections · ${formatTime(level.timeLimit)}`
        : `Advanced · 4 linked nodes · ${sectionCount} sections · 3 difficulties`;

    const button = document.createElement("button");
    button.className = "menu-button";
    button.type = "button";
    button.disabled = !unlocked;
    button.textContent = unlocked
      ? `Play Level ${index + 1}`
      : "Locked · Complete Level 1";
    button.addEventListener("click", () => startLevel(index));

    card.append(title, description, indicator, button);
    levelOptions.append(card);
  });
}

function unlockLevelTwo() {
  if (levelTwoUnlocked) return;
  levelTwoUnlocked = true;
  const saved = writeStorage(LEVEL_TWO_UNLOCK_KEY, "true", "Level 2 unlock");
  renderLevelOptions();
  setMenuStatus(
    saved
      ? "Level 2 unlocked! The moonlit ridge is ready."
      : "Level 2 unlocked for this visit, but the unlock could not be saved.",
  );
  unlockNoticePending = true;
}

function observeProgress() {
  if (
    game.levelIndex === 0 &&
    game.state === "levelComplete" &&
    lastObservedState !== "levelComplete"
  ) {
    unlockLevelTwo();
  }
  lastObservedState = game.state;
}

function startLevel(levelIndex) {
  if (levelIndex === 1 && !levelTwoUnlocked) {
    setMenuStatus("Complete Level 1 to unlock the moonlit ridge.");
    return;
  }

  game.levelIndex = levelIndex;
  game.score = 0;
  game.preferredDifficultyId = selectedDifficulty;
  game.difficultyId = levelIndex === 1 ? selectedDifficulty : null;
  game.loadLevel();
  menuOpen = false;
  menu.hidden = true;
  document.body.classList.remove("menu-open");
  lastObservedState = game.state;
  canvas.focus();
}

function returnToMenu() {
  const justCompletedLevelOne =
    game.levelIndex === 0 && game.state === "levelComplete" && !levelTwoUnlocked;
  if (justCompletedLevelOne) unlockLevelTwo();
  game.clearKeys();
  game.state = "menu";
  showView("home");
  if (unlockNoticePending) {
    setMenuStatus(
      levelTwoUnlocked
        ? "Level 2 unlocked! The moonlit ridge is ready."
        : "Level 2 is unlocked for this visit.",
    );
    unlockNoticePending = false;
  }
  lastObservedState = game.state;
}

function startNewGame() {
  startLevel(0);
}

document.querySelector('[data-action="play"]').addEventListener("click", startNewGame);
document.querySelectorAll("[data-screen]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.screen));
});
document.querySelectorAll("[data-back]").forEach((button) => {
  button.addEventListener("click", () => showView("home"));
});
difficultySelect.addEventListener("change", () => {
  selectedDifficulty = difficultySelect.value;
  const preset = difficultyPresets.find((item) => item.id === selectedDifficulty);
  const saved = writeStorage(DIFFICULTY_KEY, selectedDifficulty, "difficulty");
  if (saved) setMenuStatus(`${preset.label} is now the default Level 2 difficulty.`);
});

renderLevelOptions();
game.state = "menu";
menu.hidden = false;
document.body.classList.add("menu-open");
document.querySelector('[data-action="play"]').focus();

let previousTime = 0;

function frame(timestamp) {
  const elapsed = previousTime === 0 ? 0 : (timestamp - previousTime) / 1000;
  previousTime = timestamp;
  if (!menuOpen) game.update(Math.min(elapsed, 1 / 30));
  observeProgress();
  game.render();
  requestAnimationFrame(frame);
}

window.addEventListener("keydown", (event) => {
  if (menuOpen) {
    if (event.key === "Escape" && activeView !== "home") {
      event.preventDefault();
      showView("home");
    } else if (event.key === "Tab") {
      const focusable = Array.from(
        menu.querySelectorAll("button:not(:disabled), select:not(:disabled)"),
      ).filter((element) => !element.closest("[hidden]"));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!menu.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    return;
  }
  if (event.key.toLowerCase() === "m") {
    event.preventDefault();
    returnToMenu();
    return;
  }
  game.handleKeyDown(event);
});
window.addEventListener("keyup", (event) => {
  if (!menuOpen) game.handleKeyUp(event);
});
window.addEventListener("blur", () => {
  if (!menuOpen) game.clearKeys();
});
canvas.addEventListener("pointerdown", (event) => {
  if (menuOpen) return;
  canvas.focus();
  game.handlePointerDown(event);
});
canvas.addEventListener("pointermove", (event) => {
  if (!menuOpen) game.handlePointerMove(event);
});
canvas.addEventListener("pointerleave", () => {
  if (!menuOpen) game.handlePointerLeave();
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("pointerup", (event) => {
  if (!menuOpen) game.handlePointerUp(event);
});
window.addEventListener("pointercancel", (event) => {
  if (!menuOpen) game.handlePointerUp(event);
});

requestAnimationFrame(frame);
