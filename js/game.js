import { circleTouchesBox, Player } from "./entities.js";
import { getLevelColliders, LEVELS, THREAD_PER_SECTION, WORLD } from "./levels.js";

const COLORS = {
  ink: "#29483b",
  cream: "#f7f0dc",
  muted: "#728879",
  green: "#4c7955",
  thread: "#b95845",
  gold: "#d69d42",
};
const SECTION_WINDING_SECONDS = 0.5;
const INTERACTION_RADIUS = 62;

function directionName(direction) {
  return direction > 0 ? "clockwise" : "counter-clockwise";
}

function requiredDirection(bobbin) {
  return bobbin.seamPattern[bobbin.completedSections] === "cw" ? 1 : -1;
}

function formatTime(seconds) {
  const totalSeconds = Math.ceil(Math.max(0, seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export class Game {
  constructor(canvas, context) {
    this.canvas = canvas;
    this.ctx = context;
    this.levelIndex = 0;
    this.score = 0;
    this.state = "ready";
    this.keys = new Set();
    this.audio = null;
    this.particles = [];
    this.transitionAlpha = 0;
    this.overlayAlpha = 1;
    this.message = "";
    this.messageTimer = 0;
    this.errorCount = 0;
    this.completedSheaves = [];
    this.bobbinStates = new Map();
    this.windingInput = null;
    this.pointerPosition = null;
    this.pointerDrag = null;
    this.selectedSheaveId = null;
    this.thread = 0;
    this.collectedSpools = new Set();
    this.player = null;
    this.difficultyId = null;
    this.preferredDifficultyId = null;
    this.loadLevel();
  }

  get level() {
    return LEVELS[this.levelIndex];
  }

  get difficultyProfile() {
    const settings = this.level.difficultySettings;
    if (!settings) return null;
    return settings.presets.find((preset) => preset.id === this.difficultyId) || null;
  }

  get activeRules() {
    return this.difficultyProfile || this.level;
  }

  loadLevel() {
    const settings = this.level.difficultySettings;
    if (settings) {
      const selectedExists = settings.presets.some(
        (preset) => preset.id === this.difficultyId,
      );
      if (!selectedExists) {
        const preferredExists = settings.presets.some(
          (preset) => preset.id === this.preferredDifficultyId,
        );
        this.difficultyId = preferredExists
          ? this.preferredDifficultyId
          : settings.default;
      }
    } else {
      this.difficultyId = null;
    }
    this.keys.clear();
    this.particles = [];
    this.transitionAlpha = 0.72;
    this.overlayAlpha = 1;
    this.levelStartScore = this.score;
    this.lastLevelBonus = 0;
    this.lastCompletedLevelName = "";
    this.solidColliders = getLevelColliders(this.level);
    this.player = new Player(this.level.playerStart.x, this.level.playerStart.groundY);
    const crosswind =
      this.level.environment && this.level.environment.crosswind
        ? this.level.environment.crosswind
        : null;
    this.wind = crosswind
      ? {
          time: 0,
          direction: 1,
          strength: 0,
          forceX: 0,
          cableStability: 1,
        }
      : null;
    if (this.wind) this.updateWind(0);
    this.gearDriverId =
      this.level.mechanicalLinks && this.level.mechanicalLinks.length > 0
        ? this.level.mechanicalLinks[0].from
        : null;
    this.gearMomentum = 0;
    this.thread = Math.min(this.activeRules.initialThread, this.activeRules.threadCapacity);
    this.timeRemaining = this.activeRules.timeLimit;
    this.completedSheaves = [];
    this.bobbinStates = new Map(
      this.level.sheaves.map((sheave, index) => [
        sheave.id,
        {
          rotation: index * 0.42,
          angularVelocity: 0.42 + index * 0.04,
          rotationDirection: 1,
          coupledMomentum: 0,
          coupledFrom: null,
          isGearDriver: false,
          windingDirection: 1,
          seamPattern: [...sheave.seamPattern],
          completedSections: 0,
          sectionProgress: 0,
          engaged: false,
          isWinding: false,
          windingProgress: 0,
          windingPoints: 0,
          feedback: 0,
          errorFeedback: 0,
        },
      ]),
    );
    this.windingInput = null;
    this.pointerDrag = null;
    this.pointerPosition = null;
    this.selectedSheaveId = null;
    this.collectedSpools = new Set();
    this.spoolWarnings = new Set();
    this.errorCount = 0;
    this.state = "ready";
    this.message = "Press Enter to begin";
    this.messageTimer = 0;
  }

  selectDifficulty(difficultyId) {
    const settings = this.level.difficultySettings;
    if (this.state !== "ready" || !settings) return;
    if (!settings.presets.some((preset) => preset.id === difficultyId)) return;
    if (this.difficultyId === difficultyId) return;
    this.difficultyId = difficultyId;
    this.loadLevel();
  }

  handleKeyDown(event) {
    const key = event.key.toLowerCase();
    if (this.state === "menu") return;
    if (
      ["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "escape"].includes(key)
    ) {
      event.preventDefault();
    }

    if (this.state === "ready" && this.level.difficultySettings) {
      const preset = this.level.difficultySettings.presets[Number(key) - 1];
      if (preset) {
        this.selectDifficulty(preset.id);
        return;
      }
    }

    if ((key === "p" || key === "escape") && !event.repeat) {
      if (this.state === "playing") this.pause();
      else if (this.state === "paused") this.resume();
      return;
    }
    if (key === "r") {
      this.score = this.levelStartScore;
      this.loadLevel();
      this.state = "playing";
      this.setMessage("Level restarted");
      return;
    }
    if (key === "enter") {
      if (this.state === "ready") this.state = "playing";
      else if (this.state === "outOfThread") {
        this.loadLevel();
        this.state = "playing";
      } else if (this.state === "timeExpired") {
        this.loadLevel();
        this.state = "playing";
      } else if (this.state === "levelComplete") {
        if (this.levelIndex + 1 < LEVELS.length) {
          this.levelIndex += 1;
          this.loadLevel();
        } else {
          this.levelIndex = 0;
          this.score = 0;
          this.loadLevel();
        }
      } else if (this.state === "gameComplete") {
        this.levelIndex = 0;
        this.score = 0;
        this.loadLevel();
      }
      return;
    }
    if (this.state !== "playing") return;
    this.keys.add(key);
    if (key === "e" && !event.repeat) {
      const nextId = this.level.pattern[this.completedSheaves.length];
      this.beginWinding(nextId, event.shiftKey ? -1 : 1, "keyboard");
    }
    if (key === " " && !event.repeat) {
      this.player.hop();
    }
  }

  handleKeyUp(event) {
    const key = event.key.toLowerCase();
    this.keys.delete(key);
    if (key === "e") this.stopWinding("keyboard");
  }

  pause() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.keys.clear();
    this.handlePointerUp();
    this.windingInput = null;
    this.setMessage("Trail paused — timer stopped");
    this.bobbinStates.forEach((bobbin) => {
      bobbin.isWinding = false;
    });
  }

  resume() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.setMessage("Back to the trail");
  }

  clearKeys() {
    this.keys.clear();
    this.handlePointerUp();
    this.windingInput = null;
    this.bobbinStates.forEach((bobbin) => {
      bobbin.isWinding = false;
    });
  }

  handlePointerDown(event) {
    if (![0, 2].includes(event.button)) return;
    event.preventDefault();
    const point = this.getPointerPosition(event);
    this.pointerPosition = point;
    if (this.state !== "playing") return;
    const clickedSheave = this.level.sheaves.find(
      (sheave) => Math.hypot(point.x - sheave.x, point.y - this.level.sheaveY) <= 28,
    );
    this.selectedSheaveId = clickedSheave ? clickedSheave.id : null;
    if (!clickedSheave) return;
    this.pointerDrag = {
      pointerId: event.pointerId,
      sheaveId: clickedSheave.id,
      position: point,
    };
    if (typeof this.canvas.setPointerCapture === "function") {
      this.canvas.setPointerCapture(event.pointerId);
    }
    this.beginWinding(clickedSheave.id, event.button === 2 ? -1 : 1, "mouse");
  }

  handlePointerMove(event) {
    if (this.pointerDrag && event.pointerId !== this.pointerDrag.pointerId) return;
    this.pointerPosition = this.getPointerPosition(event);
    if (this.pointerDrag) this.pointerDrag.position = this.pointerPosition;
  }

  handlePointerLeave() {
    if (this.pointerDrag) return;
    this.pointerPosition = null;
  }

  handlePointerUp(event) {
    if (
      this.pointerDrag &&
      event &&
      event.pointerId !== this.pointerDrag.pointerId
    ) {
      return;
    }
    const drag = this.pointerDrag;
    this.pointerDrag = null;
    this.stopWinding("mouse");
    if (
      drag &&
      typeof this.canvas.hasPointerCapture === "function" &&
      typeof this.canvas.releasePointerCapture === "function" &&
      this.canvas.hasPointerCapture(drag.pointerId)
    ) {
      this.canvas.releasePointerCapture(drag.pointerId);
    }
  }

  getPointerPosition(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * WORLD.width,
      y: ((event.clientY - bounds.top) / bounds.height) * WORLD.height,
    };
  }

  updateWind(dt) {
    if (!this.wind) return;
    const config = this.level.environment.crosswind;
    const profile = this.difficultyProfile;
    const wasStrong = this.isStrongCrosswind();
    this.wind.time += dt;
    const directionWave = Math.sin(this.wind.time * config.directionRate + 0.5);
    const gustWave = 0.5 + 0.5 * Math.sin(this.wind.time * config.gustRate + 1.1);
    const gustStrength = 0.55 + gustWave * 0.45;
    this.wind.direction = directionWave >= 0 ? 1 : -1;
    const windIntensity = profile ? profile.windIntensity : 1;
    const playerForceMultiplier = profile ? profile.playerForceMultiplier : 1;
    this.wind.strength = Math.min(1, Math.abs(directionWave) * gustStrength * windIntensity);
    this.wind.forceX =
      this.wind.direction * this.wind.strength * config.playerForce * playerForceMultiplier;
    this.wind.cableStability = 1 - this.wind.strength * 0.55;
    const isStrong = this.isStrongCrosswind();
    if (dt > 0 && !wasStrong && isStrong) {
      this.playSound("wind");
      this.emitParticles(400, 250, 12, "#dceef2", 54);
    }
  }

  isStrongCrosswind() {
    return (
      this.wind !== null &&
      this.wind.strength >= this.level.environment.crosswind.strongThreshold
    );
  }

  getWindingRadius() {
    if (!this.wind || !this.isStrongCrosswind()) return INTERACTION_RADIUS;
    const threshold = this.level.environment.crosswind.strongThreshold;
    const intensity = (this.wind.strength - threshold) / (1 - threshold);
    return INTERACTION_RADIUS - intensity * this.level.environment.crosswind.radiusPenalty;
  }

  getCableSway(x) {
    const progress = Math.max(0, Math.min(1, (x - 77) / (728 - 77)));
    if (!this.wind) {
      const time = performance.now() / 1000;
      return Math.sin(progress * Math.PI * 3 + time * 0.65) * 2.4 * Math.sin(progress * Math.PI);
    }
    const config = this.level.environment.crosswind;
    const profile = this.difficultyProfile;
    const stabilityLoss = (1 - this.wind.cableStability) / 0.55;
    const phase = this.wind.time * 1.4 * this.wind.direction;
    const wave = Math.sin(progress * Math.PI * 4 + phase);
    const swayMultiplier = profile ? profile.cableSwayMultiplier : 1;
    return wave * stabilityLoss * config.cableSway * swayMultiplier * Math.sin(progress * Math.PI);
  }

  getBobbinTargetSpeed(bobbin) {
    const baseSpeed = bobbin.engaged ? 2.4 : bobbin.isWinding ? 1.8 : 0.42;
    if (!this.wind) return baseSpeed;
    const profile = this.difficultyProfile;
    const dragMultiplier = profile ? profile.mechanismDragMultiplier : 1;
    return (
      baseSpeed *
      (1 - this.wind.strength * this.level.environment.crosswind.mechanismDrag * dragMultiplier)
    );
  }

  update(dt) {
    if (this.state === "menu") return;
    this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 1.8);
    this.overlayAlpha =
      this.state === "playing" ? 0 : Math.min(1, this.overlayAlpha + dt * 4.5);
    this.updateParticles(dt);
    if (this.state === "playing" && this.messageTimer > 0) {
      this.messageTimer = Math.max(0, this.messageTimer - dt);
    }
    if (this.state === "playing") {
      this.updateWind(dt);
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining === 0) this.failForTime();
    }
    if (this.state === "playing") {
      this.player.update(
        dt,
        {
          left: this.keys.has("a") || this.keys.has("arrowleft"),
          right: this.keys.has("d") || this.keys.has("arrowright"),
          up: this.keys.has("w") || this.keys.has("arrowup"),
          down: this.keys.has("s") || this.keys.has("arrowdown"),
        },
        this.solidColliders,
        this.level.boundaries,
        this.wind ? this.wind.forceX : 0,
      );
      this.collectSpools();
      this.updateWinding(dt);
    } else {
      this.windingInput = null;
      this.bobbinStates.forEach((bobbin) => {
        bobbin.isWinding = false;
      });
    }
    if (this.state !== "paused") this.updateBobbins(dt);
  }

  beginWinding(sheaveId, direction, source) {
    if (this.windingInput && this.windingInput.source !== source) return;
    const nextId = this.level.pattern[this.completedSheaves.length];
    if (!nextId || this.state !== "playing") return;
    if (sheaveId !== nextId) {
      this.errorCount += 1;
      const wrongBobbin = this.bobbinStates.get(sheaveId);
      if (wrongBobbin) wrongBobbin.errorFeedback = 1;
      this.setMessage("Follow the stitch order to wind this bobbin");
      return;
    }

    const sheave = this.level.sheaves.find((item) => item.id === sheaveId);
    this.selectedSheaveId = sheaveId;
    if (this.level.requiresSpoolBeforeWinding && this.collectedSpools.size === 0) {
      this.setMessage(`Tutorial: ${this.firstSpoolInstruction().replace(/^Collect/, "collect")}`);
      return;
    }
    const center = this.player.center;
    const distance = Math.hypot(center.x - sheave.x, center.y - this.level.sheaveY);
    if (distance > this.getWindingRadius()) {
      this.setMessage(
        this.isStrongCrosswind()
          ? `Strong crosswind! Brace close to the ${sheave.name} bobbin`
          : `Move closer to the ${sheave.name} bobbin`,
      );
      return;
    }
    if (this.thread < THREAD_PER_SECTION) {
      this.failForEmptyThread();
      return;
    }

    const bobbin = this.bobbinStates.get(sheaveId);
    if (direction !== requiredDirection(bobbin)) {
      this.rejectWinding(sheave, bobbin);
      return;
    }
    bobbin.windingDirection = direction;
    this.windingInput = { sheaveId, direction, source };
    this.playSound("bobbin");
    this.playSound("thread");
    if (this.level.mechanicalLinks && this.gearMomentum <= 0.05) {
      this.playSound("gear");
    }
    this.setMessage(
      `Winding ${sheave.name} ${directionName(direction)}`,
    );
  }

  firstSpoolInstruction() {
    const firstSpool = this.level.spools[0];
    const firstSheave = this.level.sheaves.find(
      (item) => item.id === this.level.pattern[0],
    );
    return `collect the +${firstSpool.amount} spool before winding ${firstSheave.name}`;
  }

  getGearInputDirection(sheaveId) {
    if (
      !this.gearDriverId ||
      this.gearMomentum <= 0.05 ||
      !this.level.mechanicalLinks
    ) {
      return null;
    }
    const driver = this.bobbinStates.get(this.gearDriverId);
    if (!driver) return null;
    const link = this.level.mechanicalLinks.find(
      (item) =>
        (item.from === this.gearDriverId && item.to === sheaveId) ||
        (item.to === this.gearDriverId && item.from === sheaveId),
    );
    return link ? driver.rotationDirection * link.direction : null;
  }

  stopWinding(source) {
    if (!this.windingInput || (source && this.windingInput.source !== source)) return;
    const bobbin = this.bobbinStates.get(this.windingInput.sheaveId);
    if (bobbin) bobbin.isWinding = false;
    this.windingInput = null;
  }

  updateWinding(dt) {
    this.bobbinStates.forEach((bobbin) => {
      bobbin.isWinding = false;
    });
    if (!this.windingInput) return;

    const nextId = this.level.pattern[this.completedSheaves.length];
    if (this.windingInput.sheaveId !== nextId) {
      this.windingInput = null;
      return;
    }
    const sheave = this.level.sheaves.find((item) => item.id === nextId);
    const bobbin = this.bobbinStates.get(nextId);
    const center = this.player.center;
    const distance = Math.hypot(center.x - sheave.x, center.y - this.level.sheaveY);
    if (distance > this.getWindingRadius()) {
      this.stopWinding();
      this.setMessage(
        this.isStrongCrosswind()
          ? `Crosswind! Reposition close to ${sheave.name} and re-engage`
          : "Stay close to the bobbin while winding",
      );
      return;
    }
    if (this.thread < THREAD_PER_SECTION) {
      this.failForEmptyThread();
      return;
    }

    if (this.windingInput.direction !== requiredDirection(bobbin)) {
      this.rejectWinding(sheave, bobbin);
      return;
    }

    bobbin.isWinding = true;
    bobbin.windingDirection = this.windingInput.direction;
    bobbin.rotationDirection = this.windingInput.direction;
    this.gearDriverId = nextId;
    this.gearMomentum = 1;
    const profile = this.difficultyProfile;
    const windingDragMultiplier = profile ? profile.windingDragMultiplier : 1;
    const windRate = this.wind
      ? 1 -
        this.wind.strength *
          this.level.environment.crosswind.windingDrag *
          windingDragMultiplier
      : 1;
    bobbin.sectionProgress = Math.min(
      1,
      bobbin.sectionProgress + (dt * windRate) / SECTION_WINDING_SECONDS,
    );
    bobbin.windingProgress =
      (bobbin.completedSections + bobbin.sectionProgress) / bobbin.seamPattern.length;
    if (bobbin.sectionProgress >= 1) this.finishWindingSection(sheave, bobbin);
  }

  rejectWinding(sheave, bobbin) {
    bobbin.sectionProgress = 0;
    bobbin.windingProgress = bobbin.completedSections / bobbin.seamPattern.length;
    bobbin.isWinding = false;
    bobbin.errorFeedback = 1;
    this.errorCount += 1;
    this.windingInput = null;
    const expected = directionName(requiredDirection(bobbin));
    this.setMessage(
      `Wrong direction at ${sheave.name} — section ${bobbin.completedSections + 1} needs ${expected}`,
    );
  }

  finishWindingSection(sheave, bobbin) {
    this.thread -= THREAD_PER_SECTION;
    bobbin.completedSections += 1;
    bobbin.windingPoints += 1;
    bobbin.sectionProgress = 0;
    bobbin.windingProgress = bobbin.completedSections / bobbin.seamPattern.length;
    bobbin.feedback = 0.65;
    bobbin.isWinding = false;
    this.windingInput = null;
    this.playSound("seam");
    this.emitParticles(sheave.x, this.level.sheaveY, 10, "#f5d477", 46);

    if (bobbin.completedSections === bobbin.seamPattern.length) {
      this.finishWinding(sheave, bobbin);
    } else {
      const nextDirection = requiredDirection(bobbin);
      this.setMessage(
        `Section ${bobbin.completedSections}/${bobbin.seamPattern.length} set — release, then wind ${directionName(nextDirection)}`,
      );
    }

    if (this.state !== "playing") return;
    if (this.thread === 0) {
      this.failForEmptyThread();
    } else if (this.thread <= this.activeRules.lowThreadThreshold) {
      this.setMessage(`LOW THREAD — ${this.thread} winding units remain`);
    }
  }

  finishWinding(sheave, bobbin) {
    if (bobbin.completedSections !== bobbin.seamPattern.length) return;
    bobbin.engaged = true;
    bobbin.feedback = 1;
    this.completedSheaves.push(sheave.id);
    this.setMessage(`${sheave.name} bobbin activated — ${bobbin.windingPoints} thread units wound`);
    if (this.completedSheaves.length === this.level.pattern.length) {
      this.finishLevel();
    }
  }

  failForEmptyThread() {
    if (this.state !== "playing") return;
    this.windingInput = null;
    this.bobbinStates.forEach((bobbin) => {
      bobbin.isWinding = false;
    });
    this.state = "outOfThread";
    this.overlayAlpha = 0;
    this.message = "Thread spool empty";
    this.messageTimer = 0;
    this.playSound("empty");
    this.playSound("gameOver");
    this.emitParticles(this.player.center.x, this.player.center.y, 18, "#dc8977", 55);
  }

  failForTime() {
    if (this.state !== "playing") return;
    this.windingInput = null;
    this.keys.clear();
    this.bobbinStates.forEach((bobbin) => {
      bobbin.isWinding = false;
    });
    this.state = "timeExpired";
    this.overlayAlpha = 0;
    this.message = "Time is up";
    this.messageTimer = 0;
    this.playSound("gameOver");
    this.emitParticles(this.player.center.x, this.player.center.y, 18, "#a9c5d2", 55);
  }

  updateBobbins(dt) {
    if (this.level.mechanicalLinks) {
      this.updateGearTrain(dt);
    } else {
      this.bobbinStates.forEach((bobbin) => {
        const targetSpeed = bobbin.engaged ? 2.4 : bobbin.isWinding ? 1.8 : 0.42;
        const response = 1 - Math.exp(-4.5 * dt);
        bobbin.angularVelocity += (targetSpeed - bobbin.angularVelocity) * response;
      });
    }
    this.bobbinStates.forEach((bobbin) => {
      bobbin.rotation =
        (bobbin.rotation + bobbin.angularVelocity * bobbin.rotationDirection * dt + Math.PI * 2) %
        (Math.PI * 2);
      bobbin.feedback = Math.max(0, bobbin.feedback - dt * 1.5);
      bobbin.errorFeedback = Math.max(0, bobbin.errorFeedback - dt * 1.8);
    });
  }

  updateGearTrain(dt) {
    this.bobbinStates.forEach((bobbin) => {
      bobbin.coupledMomentum = Math.max(0, bobbin.coupledMomentum - dt * 1.6);
      bobbin.coupledFrom = null;
      bobbin.isGearDriver = false;
    });

    if (this.windingInput) {
      this.gearDriverId = this.windingInput.sheaveId;
      this.gearMomentum = 1;
    } else {
      this.gearMomentum = Math.max(0, this.gearMomentum - dt * 1.5);
    }

    const driver = this.bobbinStates.get(this.gearDriverId);
    if (!driver) {
      this.updateFreeBobbins(dt);
      return;
    }
    if (driver.engaged) this.gearMomentum = 1;

    const momentum = this.gearMomentum;
    driver.isGearDriver = momentum > 0.02;
    driver.coupledMomentum = momentum;
    this.easeBobbinSpeed(driver, dt);
    const queue = [{ id: this.gearDriverId, direction: driver.rotationDirection, ratio: 1 }];
    const visited = new Set([this.gearDriverId]);

    while (queue.length > 0) {
      const current = queue.shift();
      this.level.mechanicalLinks.forEach((link) => {
        let nextId;
        let ratio;
        if (link.from === current.id) {
          nextId = link.to;
          ratio = link.speedRatio;
        } else if (link.to === current.id) {
          nextId = link.from;
          ratio = 1 / link.speedRatio;
        } else {
          return;
        }
        if (visited.has(nextId)) return;
        const next = this.bobbinStates.get(nextId);
        if (!next) return;

        visited.add(nextId);
        const transfer = momentum;
        const direction = current.direction * link.direction;
        const speedRatio = current.ratio * ratio;
        const idleSpeed = this.getBobbinTargetSpeed(next);
        const drivenSpeed = driver.angularVelocity * speedRatio;
        const targetSpeed = idleSpeed + (drivenSpeed - idleSpeed) * transfer;
        const response = 1 - Math.exp(-9 * dt);

        next.angularVelocity += (targetSpeed - next.angularVelocity) * response;
        next.rotationDirection = direction;
        next.coupledMomentum = transfer;
        next.coupledFrom = current.id;
        queue.push({ id: nextId, direction, ratio: speedRatio });
      });
    }

    this.bobbinStates.forEach((bobbin, id) => {
      if (!visited.has(id)) this.easeBobbinSpeed(bobbin, dt);
    });
  }

  updateFreeBobbins(dt) {
    this.bobbinStates.forEach((bobbin) => this.easeBobbinSpeed(bobbin, dt));
  }

  easeBobbinSpeed(bobbin, dt) {
    const targetSpeed = this.getBobbinTargetSpeed(bobbin);
    const response = 1 - Math.exp(-4.5 * dt);
    bobbin.angularVelocity += (targetSpeed - bobbin.angularVelocity) * response;
  }

  collectSpools() {
    const playerBox = {
      x: this.player.x,
      y: this.player.y,
      width: this.player.width,
      height: this.player.height,
    };
    this.level.spools.forEach((spool, index) => {
      if (this.collectedSpools.has(index)) return;
      if (circleTouchesBox({ x: spool.x, y: this.level.spoolY, radius: 20 }, playerBox)) {
        const remainingCapacity = this.activeRules.threadCapacity - this.thread;
        const gained = Math.min(spool.amount, remainingCapacity);
        if (gained <= 0) {
          if (!this.spoolWarnings.has(index)) {
            this.spoolWarnings.add(index);
            this.setMessage("Thread capacity full — spool left for later");
          }
          return;
        }
        this.collectedSpools.add(index);
        this.thread += gained;
        this.playSound("spool");
        this.emitParticles(spool.x, this.level.spoolY, 12, "#f1d27e", 42);
        const lowWarning = this.thread <= this.activeRules.lowThreadThreshold ? " · LOW THREAD" : "";
        this.setMessage(
          `Spool collected +${gained} · ${this.thread}/${this.activeRules.threadCapacity}${lowWarning}`,
        );
      }
    });
  }

  finishLevel() {
    this.lastLevelBonus = Math.max(0, 100 + this.thread * 5 - this.errorCount * 10);
    this.lastCompletedLevelName = this.level.name;
    this.score += this.lastLevelBonus;
    this.state = this.levelIndex + 1 < LEVELS.length ? "levelComplete" : "gameComplete";
    this.overlayAlpha = 0;
    this.message = "";
    this.playSound("victory");
    const finalSheave = this.level.sheaves.find(
      (sheave) => sheave.id === this.completedSheaves[this.completedSheaves.length - 1],
    );
    if (finalSheave) {
      this.emitParticles(finalSheave.x, this.level.sheaveY, 32, "#f4d57d", 74);
    }
  }

  playSound(name) {
    if (this.audio) this.audio.playEffect(name);
  }

  emitParticles(x, y, count, color, speed) {
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count + (Math.random() - 0.5) * 0.42;
      const velocity = speed * (0.45 + Math.random() * 0.75);
      const lifetime = 0.45 + Math.random() * 0.6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - speed * 0.14,
        life: lifetime,
        maxLife: lifetime,
        radius: 1.5 + Math.random() * 2.4,
        color,
      });
    }
  }

  updateParticles(dt) {
    let remaining = 0;
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 46 * dt;
      particle.vx *= Math.exp(-1.35 * dt);
      particle.life -= dt;
      if (particle.life > 0) this.particles[remaining++] = particle;
    }
    this.particles.length = remaining;
  }

  setMessage(text) {
    this.message = text;
    this.messageTimer = 2.2;
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    if (this.state === "menu") {
      this.drawLandscape();
      this.drawCable();
      this.drawSpools();
      this.drawObstacles();
      this.drawSheaves();
      this.drawPlayer();
      return;
    }
    this.drawLandscape();
    this.drawCable();
    this.drawSpools();
    this.drawObstacles();
    this.drawWindingThread();
    this.drawSheaves();
    this.drawPlayer();
    this.drawWindParticles();
    this.drawParticles();
    this.drawHud();
    this.drawObjective();
    this.drawStatus();
    if (this.state !== "playing") {
      ctx.save();
      ctx.globalAlpha = this.overlayAlpha;
      this.drawOverlay();
      ctx.restore();
    }
    if (this.transitionAlpha > 0) {
      ctx.fillStyle = `rgba(19, 38, 42, ${this.transitionAlpha * 0.62})`;
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    }
  }

  drawLandscape() {
    const ctx = this.ctx;
    const time = performance.now() / 1000;
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    const eveningLevel = this.levelIndex === 1;
    const environment = this.level.environment;
    const palette = environment && environment.palette;
    sky.addColorStop(0, palette ? palette.skyTop : eveningLevel ? "#75aed4" : "#80c8e8");
    sky.addColorStop(0.62, palette ? palette.skyMid : eveningLevel ? "#c4e0ea" : "#d3edf0");
    sky.addColorStop(1, palette ? palette.skyBottom : "#eaf3e9");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    if (palette) {
      this.drawMoonlitAurora(time);
      ctx.fillStyle = "rgba(201, 224, 242, 0.14)";
      ctx.beginPath();
      ctx.arc(683, 151, 43, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.moon;
      ctx.beginPath();
      ctx.arc(683, 151, 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.skyTop;
      ctx.beginPath();
      ctx.arc(693, 143, 21, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = eveningLevel
        ? "rgba(255, 226, 173, 0.24)"
        : "rgba(255, 250, 216, 0.5)";
      ctx.beginPath();
      ctx.arc(683, 151, 43, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = eveningLevel ? "#ffe2a5" : "#fff3c8";
      ctx.beginPath();
      ctx.arc(683, 151, 23, 0, Math.PI * 2);
      ctx.fill();
    }

    const cloudTime = time * this.level.cloudDrift;
    this.drawCloud(((cloudTime * 7 + 34) % 970) - 85, 151, 1);
    this.drawCloud(((cloudTime * 4.5 + 405) % 1040) - 100, 206, 0.68);
    this.drawCloud(((cloudTime * 5.5 + 720) % 1100) - 100, 126, 0.5);

    if (palette) {
      this.drawMountainRange(
        [
          [0, 315], [62, 258], [125, 179], [168, 237], [232, 199], [286, 122],
          [327, 196], [381, 164], [431, 99], [476, 194], [531, 151], [584, 226],
          [651, 112], [702, 185], [758, 143], [800, 204], [800, 420], [0, 420],
        ],
        palette.farMountain,
      );
      this.drawSnowCap([[125, 179], [111, 208], [127, 198], [141, 215], [152, 195]], palette.snow);
      this.drawSnowCap([[286, 122], [265, 165], [284, 151], [301, 169], [316, 151]], palette.snow);
      this.drawSnowCap([[431, 99], [409, 146], [430, 129], [447, 150], [463, 132]], palette.snow);
      this.drawSnowCap([[651, 112], [628, 159], [649, 143], [666, 164], [683, 144]], palette.snow);
      this.drawMountainRange(
        [
          [0, 352], [75, 314], [150, 333], [222, 270], [285, 318], [356, 242],
          [420, 312], [491, 263], [557, 322], [624, 238], [693, 302], [757, 258],
          [800, 284], [800, 420], [0, 420],
        ],
        palette.nearMountain,
      );
      this.drawSnowCap([[222, 270], [208, 291], [224, 286], [237, 299], [247, 286]], palette.snow);
      this.drawSnowCap([[356, 242], [339, 276], [357, 263], [374, 281], [389, 263]], palette.snow);
      this.drawSnowCap([[624, 238], [605, 274], [624, 258], [641, 278], [656, 260]], palette.snow);
      this.drawMoonlitMountainFacets();
    } else {
      this.drawMountainRange(
        [
          [0, 310], [73, 220], [126, 134], [169, 208], [202, 166], [266, 283],
          [319, 230], [376, 140], [418, 213], [456, 180], [518, 294], [590, 193],
          [638, 116], [685, 205], [740, 161], [800, 250], [800, 420], [0, 420],
        ],
        "#9dbdce",
      );
      this.drawSnowCap([[126, 134], [108, 174], [124, 163], [139, 179], [148, 166]], "#f4f7ed");
      this.drawSnowCap([[376, 140], [354, 185], [375, 169], [393, 185], [404, 165]], "#f5f7ef");
      this.drawSnowCap([[638, 116], [615, 163], [636, 151], [651, 169], [668, 154]], "#f8f7ed");
      this.drawMountainRange(
        [
          [0, 348], [80, 284], [149, 322], [220, 220], [282, 298], [342, 276],
          [406, 340], [486, 243], [546, 317], [622, 269], [698, 214], [756, 298],
          [800, 273], [800, 420], [0, 420],
        ],
        eveningLevel ? "#68889e" : "#7095a8",
      );
      this.drawSnowCap([[220, 220], [201, 260], [218, 247], [235, 263], [245, 249]], "#edf4ef");
      this.drawSnowCap([[486, 243], [467, 278], [484, 265], [500, 280], [511, 263]], "#edf4ef");
      this.drawSnowCap([[698, 214], [679, 251], [697, 237], [715, 256], [727, 239]], "#f0f5ee");
      this.drawMountainFacets();
    }
    this.drawPines(palette);

    ctx.fillStyle = palette ? "#afc0d0" : "#c5dadd";
    ctx.beginPath();
    ctx.moveTo(0, 397);
    ctx.lineTo(115, 377);
    ctx.lineTo(213, 397);
    ctx.lineTo(327, 366);
    ctx.lineTo(432, 395);
    ctx.lineTo(551, 370);
    ctx.lineTo(671, 397);
    ctx.lineTo(800, 380);
    ctx.lineTo(800, WORLD.groundY);
    ctx.lineTo(0, WORLD.groundY);
    ctx.closePath();
    ctx.fill();

    const ground = ctx.createLinearGradient(0, WORLD.groundY, 0, WORLD.height);
    ground.addColorStop(0, palette ? palette.groundTop : "#f1f5ed");
    ground.addColorStop(0.38, palette ? palette.groundMid : "#dce9e9");
    ground.addColorStop(1, palette ? palette.groundBottom : "#b6d2d9");
    ctx.fillStyle = ground;
    ctx.fillRect(0, WORLD.groundY, WORLD.width, WORLD.height - WORLD.groundY);
    ctx.fillStyle = "#f8f8ef";
    ctx.fillRect(0, WORLD.groundY, WORLD.width, 4);
    ctx.fillStyle = "rgba(115, 159, 177, 0.24)";
    for (let x = 24; x < WORLD.width; x += 86) {
      const driftY = WORLD.groundY + 19 + ((x * 11) % 44);
      ctx.fillRect(x, driftY, 25 + (x % 17), 2);
      ctx.fillRect(x + 13, driftY + 5, 12, 1);
    }

    this.drawAmbientGlints(time);
    this.drawCableway(time);
  }

  drawAmbientGlints(time) {
    const ctx = this.ctx;
    for (let index = 0; index < 18; index += 1) {
      const x = (index * 71 + 23) % WORLD.width;
      const y = 392 + ((index * 29) % 98);
      const shimmer = 0.22 + (0.5 + 0.5 * Math.sin(time * 1.4 + index * 2.1)) * 0.48;
      ctx.fillStyle = `rgba(255, 255, 239, ${shimmer})`;
      ctx.fillRect(x, y, index % 4 === 0 ? 2 : 1, index % 4 === 0 ? 2 : 1);
      if (index % 4 === 0) {
        ctx.fillStyle = `rgba(255, 255, 248, ${shimmer * 0.48})`;
        ctx.fillRect(x - 2, y + 1, 6, 1);
      }
    }
  }

  drawMoonlitAurora(time) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.66 + Math.sin(time * 0.5) * 0.08;
    const aurora = ctx.createLinearGradient(0, 48, 0, 176);
    aurora.addColorStop(0, "rgba(87, 190, 185, 0.02)");
    aurora.addColorStop(0.55, "rgba(104, 214, 190, 0.22)");
    aurora.addColorStop(1, "rgba(138, 161, 220, 0.02)");
    ctx.fillStyle = aurora;
    ctx.beginPath();
    ctx.moveTo(-20, 128);
    ctx.bezierCurveTo(150, 82 + Math.sin(time * 0.35) * 9, 250, 165, 410, 112);
    ctx.bezierCurveTo(560, 63, 681, 132, 820, 79);
    ctx.lineTo(820, 110);
    ctx.bezierCurveTo(665, 164, 560, 95, 416, 143);
    ctx.bezierCurveTo(251, 196, 123, 108, -20, 157);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawMoonlitMountainFacets() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(19, 39, 72, 0.26)";
    [
      [[168, 237], [232, 199], [214, 268]],
      [[327, 196], [381, 164], [356, 242]],
      [[476, 194], [531, 151], [557, 322]],
      [[702, 185], [758, 143], [757, 258]],
      [[285, 318], [356, 242], [338, 329]],
      [[491, 263], [557, 322], [526, 338]],
      [[693, 302], [757, 258], [744, 334]],
    ].forEach((triangle) => {
      ctx.beginPath();
      ctx.moveTo(triangle[0][0], triangle[0][1]);
      ctx.lineTo(triangle[1][0], triangle[1][1]);
      ctx.lineTo(triangle[2][0], triangle[2][1]);
      ctx.closePath();
      ctx.fill();
    });
  }

  drawCloud(x, y, scale) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(109, 151, 174, 0.16)";
    ctx.fillRect(2, 14, 66, 12);
    ctx.fillRect(13, 7, 45, 17);
    ctx.fillStyle = "rgba(250, 253, 249, 0.9)";
    ctx.fillRect(0, 10, 17, 12);
    ctx.fillRect(10, 3, 19, 20);
    ctx.fillRect(25, 0, 23, 23);
    ctx.fillRect(43, 7, 18, 16);
    ctx.fillRect(57, 12, 14, 10);
    ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
    ctx.fillRect(17, 5, 8, 3);
    ctx.fillRect(31, 2, 12, 3);
    ctx.restore();
  }

  drawMountainRange(points, color) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    points.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  drawSnowCap(points, color) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    points.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  drawMountainFacets() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(69, 111, 137, 0.18)";
    [
      [[169, 208], [266, 283], [220, 255]],
      [[418, 213], [518, 294], [456, 253]],
      [[685, 205], [740, 161], [756, 298]],
      [[282, 298], [342, 276], [406, 340]],
      [[546, 317], [622, 269], [600, 348]],
    ].forEach((triangle) => {
      ctx.beginPath();
      ctx.moveTo(triangle[0][0], triangle[0][1]);
      ctx.lineTo(triangle[1][0], triangle[1][1]);
      ctx.lineTo(triangle[2][0], triangle[2][1]);
      ctx.closePath();
      ctx.fill();
    });
  }

  drawPines(palette) {
    const ctx = this.ctx;
    const pines = [
      [55, 379, 0.75], [126, 373, 0.58], [188, 385, 0.52], [294, 373, 0.72],
      [367, 385, 0.55], [454, 378, 0.7], [568, 376, 0.62], [647, 380, 0.7],
      [761, 377, 0.72],
    ];
    pines.forEach(([x, y, scale]) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = palette ? "#344d70" : "#547b8a";
      ctx.fillRect(-2, -13, 4, 17);
      ctx.fillStyle = palette ? "#294365" : "#477587";
      ctx.fillRect(-11, -9, 22, 5);
      ctx.fillRect(-8, -16, 16, 5);
      ctx.fillRect(-5, -23, 10, 6);
      ctx.fillStyle = "#edf4ef";
      ctx.fillRect(-6, -22, 7, 2);
      ctx.fillRect(-9, -15, 7, 2);
      ctx.fillRect(1, -8, 8, 2);
      ctx.restore();
    });
  }

  drawCableway(time) {
    const ctx = this.ctx;
    const startX = 77;
    const endX = 728;
    const cableY = (x) => {
      const progress = (x - startX) / (endX - startX);
      return 278 - progress * 88 - Math.sin(progress * Math.PI) * 9 + this.getCableSway(x) * 0.55;
    };

    this.drawStation(37, cableY(77), false);
    this.drawStation(676, cableY(728), true);

    const drawCableStroke = (color, lineWidth, offset) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      const segments = this.wind ? 32 : 1;
      ctx.moveTo(startX, cableY(startX) + offset);
      for (let index = 1; index <= segments; index += 1) {
        const x = startX + ((endX - startX) * index) / segments;
        ctx.lineTo(x, cableY(x) + offset);
      }
      ctx.stroke();
    };
    drawCableStroke("rgba(44, 70, 91, 0.75)", 4, 0);
    drawCableStroke("rgba(225, 241, 238, 0.8)", 1, -2);
    drawCableStroke("rgba(52, 81, 99, 0.56)", 2, 10);

    const extraPylons =
      this.level.environment && this.level.environment.extraPylons
        ? this.level.environment.extraPylons
        : [];
    [278, 523, ...extraPylons].forEach((x) => this.drawPylon(x, cableY(x)));
    const progressOnLine = (phase) => {
      const position = (time * 0.045 + phase) % 2;
      return position <= 1 ? position : 2 - position;
    };
    const cabinPhases =
      (this.level.environment && this.level.environment.cabinPhases) || [0.12, 1.12];
    cabinPhases.forEach((phase, index) => {
      const progress = progressOnLine(phase);
      const x = startX + 30 + progress * (endX - startX - 60);
      const cabinSway =
        Math.sin(time * 1.1 + phase * Math.PI) * (this.wind ? 2.8 : 0.8);
      this.drawGondolaCabin(
        x + cabinSway,
        cableY(x) + (index % 2) * 10,
        index === 0,
      );
    });
  }

  drawStation(x, y, upper) {
    const ctx = this.ctx;
    const bodyY = y + 24;
    const moonlit = this.level.environment && this.level.environment.theme === "moonlit-ridge";
    ctx.fillStyle = moonlit ? "#344c70" : "#55768a";
    ctx.fillRect(x + 11, bodyY + 35, 7, 33);
    ctx.fillRect(x + 68, bodyY + 35, 7, 33);
    ctx.fillStyle = moonlit ? (upper ? "#506a91" : "#405d83") : upper ? "#6d8fa1" : "#557f91";
    ctx.fillRect(x, bodyY, 86, 38);
    ctx.fillStyle = moonlit ? "#263f62" : "#45677b";
    ctx.fillRect(x - 5, bodyY - 5, 96, 9);
    ctx.fillStyle = "#edf3e9";
    ctx.fillRect(x + 7, bodyY + 5, 20, 15);
    ctx.fillRect(x + 34, bodyY + 5, 20, 15);
    ctx.fillRect(x + 61, bodyY + 5, 18, 15);
    ctx.fillStyle = moonlit ? "#9bc8d4" : "#83b8c5";
    ctx.fillRect(x + 10, bodyY + 8, 14, 9);
    ctx.fillRect(x + 37, bodyY + 8, 14, 9);
    ctx.fillRect(x + 64, bodyY + 8, 12, 9);
    ctx.fillStyle = moonlit ? "#243b5c" : "#334f63";
    ctx.fillRect(x + 37, bodyY + 24, 13, 14);
    ctx.fillStyle = "#f2f4e9";
    ctx.fillRect(x - 3, bodyY - 9, 92, 4);
    ctx.fillStyle = "#e3edf0";
    ctx.fillRect(x + 21, y - 4, 44, 5);
    ctx.fillStyle = moonlit ? "#263e5f" : "#354f62";
    ctx.fillRect(x + 27, y - 9, 4, 13);
    ctx.fillRect(x + 55, y - 9, 4, 13);
  }

  drawPylon(x, cableY) {
    const ctx = this.ctx;
    const baseY = 354;
    ctx.fillStyle = "rgba(51, 79, 96, 0.68)";
    ctx.fillRect(x - 3, cableY + 7, 6, baseY - cableY - 7);
    ctx.fillRect(x - 22, cableY + 8, 44, 5);
    ctx.fillRect(x - 15, cableY + 18, 30, 4);
    ctx.fillStyle = "rgba(236, 244, 238, 0.76)";
    ctx.fillRect(x - 26, cableY + 4, 52, 4);
    ctx.beginPath();
    ctx.moveTo(x - 16, baseY);
    ctx.lineTo(x, cableY + 11);
    ctx.lineTo(x + 16, baseY);
    ctx.closePath();
    ctx.strokeStyle = "rgba(51, 79, 96, 0.72)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  drawGondolaCabin(x, cableY, sunlit) {
    const ctx = this.ctx;
    const cabinY = cableY + 17;
    const moonlit = this.level.environment && this.level.environment.theme === "moonlit-ridge";
    ctx.fillStyle = moonlit ? "#304866" : "#465d6e";
    ctx.fillRect(Math.round(x) - 2, cableY - 2, 4, 17);
    ctx.fillRect(Math.round(x) - 8, cabinY - 3, 16, 4);
    ctx.fillStyle = sunlit ? (moonlit ? "#c37b65" : "#c76d4b") : moonlit ? "#3d587d" : "#526e81";
    ctx.beginPath();
    ctx.roundRect(Math.round(x) - 16, cabinY, 32, 27, 5);
    ctx.fill();
    ctx.fillStyle = sunlit ? (moonlit ? "#db9a79" : "#e98b5b") : moonlit ? "#6281a5" : "#7396a7";
    ctx.fillRect(Math.round(x) - 18, cabinY - 2, 36, 5);
    ctx.fillStyle = moonlit ? "#b9dbe5" : "#d9eff0";
    ctx.fillRect(Math.round(x) - 10, cabinY + 5, 7, 10);
    ctx.fillRect(Math.round(x) + 3, cabinY + 5, 7, 10);
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fillRect(Math.round(x) - 9, cabinY + 6, 2, 4);
    ctx.fillRect(Math.round(x) + 4, cabinY + 6, 2, 4);
    ctx.fillStyle = moonlit ? "#304866" : "#465d6e";
    ctx.fillRect(Math.round(x) - 12, cabinY + 19, 24, 3);
  }

  drawCable() {
    const ctx = this.ctx;
    const cableY = this.level.sheaveY;
    ctx.save();
    ctx.lineCap = "round";
    const drawSwayingCable = (color, lineWidth, offset) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      const segments = this.wind ? 32 : 1;
      ctx.moveTo(27, cableY + offset + this.getCableSway(27) * 0.45);
      for (let index = 1; index <= segments; index += 1) {
        const x = 27 + ((773 - 27) * index) / segments;
        ctx.lineTo(x, cableY + offset + this.getCableSway(x) * 0.45);
      }
      ctx.stroke();
    };
    drawSwayingCable("rgba(45, 70, 83, 0.92)", 7, 0);
    drawSwayingCable("rgba(202, 221, 218, 0.92)", 2, -2);
    ctx.restore();

    if (this.level.mechanicalLinks) this.drawMechanicalLinks();

    const points = [{ x: this.level.playerStart.x + 10, y: cableY }];
    this.completedSheaves.forEach((id) => {
      const sheave = this.level.sheaves.find((item) => item.id === id);
      points.push({ x: sheave.x, y: cableY });
    });
    const partialSheaveId = this.level.sheaves.find((sheave) => {
      const bobbin = this.bobbinStates.get(sheave.id);
      return bobbin.windingProgress > 0 && !bobbin.engaged;
    });
    if (partialSheaveId) {
      points.push({ x: partialSheaveId.x, y: cableY });
    }
    if (points.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(75, 53, 44, 0.26)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach((point, index) => {
      const previous = points[index];
      ctx.quadraticCurveTo(
        (previous.x + point.x) / 2,
        cableY - 29,
        point.x,
        point.y,
      );
    });
    ctx.stroke();
    ctx.strokeStyle = COLORS.thread;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 5]);
    const partialBobbin = partialSheaveId
      ? this.bobbinStates.get(partialSheaveId.id)
      : null;
    const direction = partialBobbin ? partialBobbin.windingDirection : 1;
    ctx.lineDashOffset = (-performance.now() / 45) * direction;
    ctx.stroke();
    ctx.restore();
  }

  drawMechanicalLinks() {
    const ctx = this.ctx;
    this.level.mechanicalLinks.forEach((link, index) => {
      const from = this.level.sheaves.find((sheave) => sheave.id === link.from);
      const to = this.level.sheaves.find((sheave) => sheave.id === link.to);
      const fromBobbin = this.bobbinStates.get(link.from);
      const toBobbin = this.bobbinStates.get(link.to);
      if (!from || !to || !fromBobbin || !toBobbin) return;
      const startX = from.x + 20;
      const endX = to.x - 20;
      const middleX = (startX + endX) / 2;
      const middleY = this.level.sheaveY - 35 - (index % 2) * 9;
      const transfer = Math.max(fromBobbin.coupledMomentum, toBobbin.coupledMomentum);
      const fromDirection = fromBobbin.rotationDirection > 0 ? "CW" : "CCW";
      const toDirection =
        fromBobbin.rotationDirection * link.direction > 0 ? "CW" : "CCW";
      ctx.save();
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, this.level.sheaveY);
      ctx.quadraticCurveTo(middleX, middleY, endX, this.level.sheaveY);
      ctx.strokeStyle = "rgba(25, 45, 70, 0.8)";
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle =
        transfer > 0.05
          ? `rgba(146, 235, 206, ${0.55 + transfer * 0.4})`
          : "rgba(125, 210, 196, 0.72)";
      ctx.lineWidth = 2 + transfer * 2;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -fromBobbin.rotation * link.direction * 5;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(middleX, middleY);
      ctx.rotate(fromBobbin.rotation * link.direction * link.speedRatio);
      ctx.fillStyle = transfer > 0.05 ? "#b18449" : "#294564";
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = transfer > 0.05 ? "#fff0a8" : "#c1dfd5";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      for (let tooth = 0; tooth < 8; tooth += 1) {
        const angle = (tooth / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * 8, Math.sin(angle) * 8);
        ctx.lineTo(Math.cos(angle) * 12, Math.sin(angle) * 12);
        ctx.stroke();
      }
      ctx.fillStyle = transfer > 0.05 ? "#fff0a8" : "#d7e6df";
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(-fromBobbin.rotation * link.direction * link.speedRatio);
      ctx.fillStyle = transfer > 0.05 ? "#fff0a8" : "#d7e6df";
      ctx.font = "bold 7px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        transfer > 0.05
          ? `${fromDirection}/${toDirection} ${Math.round(transfer * 100)}%`
          : `${fromDirection}/${toDirection}`,
        0,
        -14,
      );
      ctx.fillStyle = "#d7e6df";
      ctx.fillText(
        `${link.speedRatio.toFixed(1)}:1 · ${toBobbin.angularVelocity.toFixed(1)}`,
        0,
        20,
      );
      ctx.restore();
    });
  }

  drawWindingThread() {
    if (!this.windingInput) return;
    const bobbin = this.bobbinStates.get(this.windingInput.sheaveId);
    if (!bobbin || bobbin.windingProgress <= 0) return;
    const sheave = this.level.sheaves.find(
      (item) => item.id === this.windingInput.sheaveId,
    );
    const from = {
      x: this.player.x + this.player.width / 2 + (this.player.facing === "left" ? 9 : -9),
      y: this.player.y + 22,
    };
    const to = { x: sheave.x, y: this.level.sheaveY };
    const dragPoint =
      this.windingInput.source === "mouse" &&
      this.pointerDrag &&
      this.pointerDrag.sheaveId === this.windingInput.sheaveId
        ? this.pointerDrag.position
        : null;
    const time = performance.now() / 1000;
    const cableFlutter = this.wind ? this.wind.forceX * 0.12 : 0;
    const controlX = dragPoint ? dragPoint.x : (from.x + to.x) / 2 + Math.sin(time * 8) * 3 + cableFlutter;
    const controlY = dragPoint
      ? dragPoint.y
      : (from.y + to.y) / 2 - this.windingInput.direction * (18 + Math.sin(time * 7) * 3);
    const ctx = this.ctx;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(controlX, controlY, to.x, to.y);
    ctx.strokeStyle = "rgba(51, 42, 45, 0.36)";
    ctx.lineWidth = 6;
    ctx.shadowColor = "rgba(239, 154, 111, 0.7)";
    ctx.shadowBlur = 9;
    ctx.setLineDash([]);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(controlX, controlY, to.x, to.y);
    ctx.strokeStyle = COLORS.thread;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 4]);
    ctx.lineDashOffset = (-time * 48) * this.windingInput.direction;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(from.x, from.y + 2);
    ctx.quadraticCurveTo(controlX + 1, controlY + 2, to.x, to.y + 2);
    ctx.strokeStyle = "rgba(255, 220, 166, 0.82)";
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.stroke();
    const beadProgress = (time * 0.7) % 1;
    const inverseProgress = 1 - beadProgress;
    const beadX =
      inverseProgress * inverseProgress * from.x +
      2 * inverseProgress * beadProgress * controlX +
      beadProgress * beadProgress * to.x;
    const beadY =
      inverseProgress * inverseProgress * from.y +
      2 * inverseProgress * beadProgress * controlY +
      beadProgress * beadProgress * to.y;
    ctx.fillStyle = "#fff0c4";
    ctx.beginPath();
    ctx.arc(beadX, beadY, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawWindParticles() {
    if (!this.wind || this.wind.strength < 0.08) return;
    const ctx = this.ctx;
    const { direction, strength, time } = this.wind;
    ctx.save();
    ctx.lineCap = "round";
    for (let index = 0; index < 24; index += 1) {
      const travel = (time * (85 + strength * 120) + index * 67) % (WORLD.width + 60);
      const x = direction > 0 ? -30 + travel : WORLD.width + 30 - travel;
      const y = 148 + ((index * 59 + Math.sin(time * 1.7 + index) * 8 + 260) % 260);
      const length = 4 + strength * (6 + (index % 4) * 2);
      const drift = Math.sin(time * 2 + index) * strength * 2;
      ctx.strokeStyle = `rgba(226, 242, 245, ${0.22 + strength * 0.42})`;
      ctx.lineWidth = index % 5 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x - direction * length, y - drift);
      ctx.lineTo(x, y + drift);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles() {
    const ctx = this.ctx;
    ctx.save();
    this.particles.forEach((particle) => {
      const alpha = Math.min(1, particle.life / particle.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.radius * (0.6 + alpha * 0.4), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  drawSpools() {
    const ctx = this.ctx;
    this.level.spools.forEach((spool, index) => {
      if (this.collectedSpools.has(index)) return;
      const time = performance.now() / 1000;
      const y = this.level.spoolY + Math.sin(time * 2.3 + index) * 1.8;
      ctx.save();
      ctx.translate(spool.x, y);
      ctx.rotate(Math.sin(time * 1.5 + index) * 0.045);
      ctx.fillStyle = "rgba(37, 61, 43, 0.2)";
      ctx.beginPath();
      ctx.ellipse(0, 17, 17, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#a95f43";
      ctx.fillRect(-11, -7, 22, 19);
      ctx.fillStyle = "#e6c477";
      ctx.fillRect(-13, -9, 26, 5);
      ctx.fillRect(-13, 9, 26, 5);
      ctx.strokeStyle = "#f4d99a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -4);
      ctx.bezierCurveTo(7, -1, -8, 5, 7, 10);
      ctx.stroke();
      ctx.restore();
    });
  }

  drawObstacles() {
    const ctx = this.ctx;
    this.level.obstacles.forEach((obstacle) => {
      ctx.fillStyle = "#7b98a4";
      ctx.beginPath();
      ctx.roundRect(obstacle.x, obstacle.y + 4, obstacle.width, obstacle.height - 4, 7);
      ctx.fill();
      ctx.fillStyle = "#a9c1c6";
      ctx.beginPath();
      ctx.roundRect(obstacle.x + 2, obstacle.y, obstacle.width - 4, 9, 6);
      ctx.fill();
      ctx.fillStyle = "#f4f6ed";
      ctx.beginPath();
      ctx.moveTo(obstacle.x + 3, obstacle.y + 7);
      ctx.lineTo(obstacle.x + 10, obstacle.y + 1);
      ctx.lineTo(obstacle.x + obstacle.width * 0.45, obstacle.y + 4);
      ctx.lineTo(obstacle.x + obstacle.width * 0.68, obstacle.y);
      ctx.lineTo(obstacle.x + obstacle.width - 3, obstacle.y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(69, 105, 121, 0.48)";
      ctx.fillRect(obstacle.x + 8, obstacle.y + 12, Math.max(5, obstacle.width * 0.24), 2);
    });
  }

  drawSheaves() {
    const ctx = this.ctx;
    const nextId = this.level.pattern[this.completedSheaves.length];
    this.level.sheaves.forEach((sheave) => {
      const complete = this.completedSheaves.includes(sheave.id);
      const isNext = sheave.id === nextId && this.state === "playing";
      const bobbin = this.bobbinStates.get(sheave.id);
      const hovered =
        this.pointerPosition &&
        Math.hypot(
          this.pointerPosition.x - sheave.x,
          this.pointerPosition.y - this.level.sheaveY,
        ) <= 28;
      const selected = this.selectedSheaveId === sheave.id;
      const y = this.level.sheaveY;
      ctx.save();
      ctx.translate(sheave.x, y);
      if (bobbin.feedback > 0) {
        const progress = 1 - bobbin.feedback;
        ctx.globalAlpha = bobbin.feedback;
        ctx.strokeStyle = "#ffe08a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 25 + progress * 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = bobbin.engaged ? "#fff0b7" : "#d9f1dc";
        ctx.font = "bold 9px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(bobbin.engaged ? "ENGAGED" : "SECTION SET", 0, -40 - progress * 8);
        ctx.globalAlpha = 1;
      }
      if (bobbin.errorFeedback > 0) {
        ctx.globalAlpha = bobbin.errorFeedback;
        ctx.strokeStyle = "#e77867";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#ffe1d4";
        ctx.font = "bold 9px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("WRONG WAY", 0, -49);
        ctx.globalAlpha = 1;
      }
      if (isNext) {
        ctx.strokeStyle = "rgba(246, 212, 125, 0.9)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 39 + Math.sin(performance.now() / 220) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (bobbin.coupledMomentum > 0.05) {
        const alpha = Math.min(0.82, 0.2 + bobbin.coupledMomentum * 0.62);
        ctx.strokeStyle = bobbin.isGearDriver
          ? `rgba(255, 195, 112, ${alpha})`
          : `rgba(112, 223, 201, ${alpha})`;
        ctx.lineWidth = bobbin.isGearDriver ? 3 : 2;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, 43, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (hovered) {
        ctx.strokeStyle = "rgba(255, 246, 205, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 45, 0, Math.PI * 2);
        ctx.stroke();
        if (isNext && bobbin.windingProgress === 0) {
          ctx.fillStyle = COLORS.cream;
          ctx.font = "bold 9px Trebuchet MS, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("HOLD TO WIND", 0, -39);
        }
      }
      if (selected) {
        ctx.strokeStyle = "rgba(255, 224, 138, 0.95)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 50, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = COLORS.cream;
        ctx.font = "bold 9px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        const dragActive =
          this.pointerDrag &&
          this.pointerDrag.sheaveId === sheave.id &&
          this.windingInput &&
          this.windingInput.source === "mouse";
        ctx.fillText(dragActive ? "DRAG TO POSITION THREAD" : "SELECTED", 0, -57);
      }
      this.drawSeamTargets(bobbin);

      ctx.fillStyle = complete ? "#a96945" : "#80694a";
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d9e3dd";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
      if (bobbin.isWinding) {
        ctx.fillStyle = COLORS.cream;
        ctx.font = "bold 9px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        const direction = directionName(bobbin.windingDirection).toUpperCase();
        const progress = Math.round(bobbin.sectionProgress * 100);
        ctx.fillText(
          `${bobbin.completedSections + 1}/${bobbin.seamPattern.length} ${direction} ${progress}%`,
          0,
          -39,
        );
      } else if (bobbin.windingProgress > 0 && !complete) {
        ctx.fillStyle = COLORS.cream;
        ctx.font = "bold 9px Trebuchet MS, sans-serif";
        ctx.textAlign = "center";
        const sectionProgress =
          bobbin.sectionProgress > 0 ? ` ${Math.round(bobbin.sectionProgress * 100)}%` : "";
        ctx.fillText(
          `SEAM ${bobbin.completedSections}/${bobbin.seamPattern.length}${sectionProgress}`,
          0,
          -39,
        );
      }

      ctx.save();
      ctx.rotate(bobbin.rotation);
      ctx.strokeStyle = complete ? "#f0bd69" : "#c5d5d4";
      ctx.lineWidth = 2;
      for (let spoke = 0; spoke < 8; spoke += 1) {
        const angle = (spoke / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * 7, Math.sin(angle) * 7);
        ctx.lineTo(Math.cos(angle) * 16, Math.sin(angle) * 16);
        ctx.stroke();
        ctx.fillStyle = "#f0d998";
        ctx.beginPath();
        ctx.arc(Math.cos(angle) * 18, Math.sin(angle) * 18, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (bobbin.windingPoints > 0) {
        ctx.strokeStyle = COLORS.thread;
        ctx.lineWidth = 2;
        const turns = Math.min(3, bobbin.windingPoints);
        for (let turn = 0; turn < turns; turn += 1) {
          ctx.beginPath();
          ctx.ellipse(0, 0, 7 + turn * 1.7, 3.5 + turn * 0.4, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.fillStyle = complete ? "#efd7a0" : "#d9e5dd";
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#526c78";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#516e52";
      ctx.beginPath();
      ctx.ellipse(-4, -26, 6, 3, -0.6, 0, Math.PI * 2);
      ctx.ellipse(5, -27, 6, 3, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.ink;
      ctx.font = "bold 11px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.ink;
      ctx.fillText(sheave.glyph, 0, 1);
      ctx.fillStyle = "rgba(38, 63, 47, 0.85)";
      ctx.font = "bold 10px Trebuchet MS, sans-serif";
      ctx.fillText(sheave.name.toUpperCase(), 0, 38);
      if (complete) {
        ctx.fillStyle = "#f3d37e";
        ctx.font = "bold 14px sans-serif";
        ctx.fillText("✓", 17, -16);
      }
      ctx.restore();
    });
  }

  drawSeamTargets(bobbin) {
    const ctx = this.ctx;
    const count = bobbin.seamPattern.length;
    const step = (Math.PI * 2) / count;
    for (let section = 0; section < count; section += 1) {
      const direction = bobbin.seamPattern[section] === "cw" ? 1 : -1;
      const start = -Math.PI / 2 + section * step + 0.12;
      const end = -Math.PI / 2 + (section + 1) * step - 0.12;
      const center = (start + end) / 2;
      const completed = section < bobbin.completedSections;
      const current = section === bobbin.completedSections;
      const color = completed
        ? "#74aa85"
        : current
          ? "#f4cf77"
          : "rgba(221, 235, 230, 0.72)";

      if (current && !completed) {
        ctx.shadowColor = "rgba(255, 215, 125, 0.7)";
        ctx.shadowBlur = 7;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, 29, start, end);
      ctx.stroke();
      ctx.shadowBlur = 0;

      if (current && bobbin.sectionProgress > 0) {
        const progressStart = direction > 0 ? start : end;
        const progressEnd = progressStart + direction * (end - start) * bobbin.sectionProgress;
        ctx.strokeStyle = COLORS.thread;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, 29, progressStart, progressEnd, direction < 0);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(Math.cos(center) * 34, Math.sin(center) * 34);
      ctx.rotate(center + direction * Math.PI / 2);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.lineTo(3.5, 3);
      ctx.lineTo(-3.5, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawPlayer() {
    const ctx = this.ctx;
    const player = this.player;
    const centerX = player.x + player.width / 2;
    const baseY = player.y;
    const hopHeight = player.hopHeight;
    const stride = player.moving ? Math.sin(player.walkTime * 10) : 0;
    const bob = player.moving ? Math.sin(player.walkTime * 20) * 0.65 : Math.sin(performance.now() / 430) * 0.28;

    ctx.fillStyle = "rgba(47, 74, 83, 0.2)";
    ctx.beginPath();
    ctx.ellipse(centerX, baseY + player.height + 2, 15 - hopHeight * 0.25, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(centerX, baseY - hopHeight + bob);
    ctx.scale(1.8, 1.8);
    ctx.rotate(player.moving ? stride * 0.025 : 0);
    if (player.facing === "left") ctx.scale(-1, 1);

    const pixel = (color, x, y, width, height) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
    };

    const leftLeg = Math.round(stride * 1.5);
    const rightLeg = -leftLeg;
    pixel("#263f4c", -5 + leftLeg, 15 + Math.abs(leftLeg) * 0.25, 4, 3);
    pixel("#263f4c", 1 + rightLeg, 15 + Math.abs(rightLeg) * 0.25, 4, 3);
    pixel("#394e57", -5 + leftLeg, 13 + Math.abs(leftLeg) * 0.25, 4, 4);
    pixel("#394e57", 1 + rightLeg, 13 + Math.abs(rightLeg) * 0.25, 4, 4);
    pixel("#344b58", -6, 8, 12, 7);
    pixel("#e28c4e", -4, 8, 8, 6);
    pixel("#f2c276", -4, 9, 1, 4);
    pixel("#f2c276", 3, 9, 1, 4);
    pixel("#263f4c", -1, 8, 2, 6);
    pixel("#d8e6d9", -3, 11, 6, 1);

    const armOffset = Math.round(stride);
    pixel("#344b58", -8, 9 + armOffset, 2, 5);
    pixel("#344b58", 6, 9 - armOffset, 2, 5);
    pixel("#e6b278", -8, 13 + armOffset, 2, 2);
    pixel("#e6b278", 6, 13 - armOffset, 2, 2);
    pixel("#a95f43", -8, 10, 4, 5);
    pixel("#f2c276", -8, 10, 4, 1);
    pixel("#f2c276", -8, 14, 4, 1);
    pixel("#f8e6b5", -6, 11, 1, 3);

    pixel("#d79b6a", -4, 3, 8, 5);
    pixel("#c78058", -5, 5, 1, 2);
    pixel("#c78058", 4, 5, 1, 2);
    pixel("#f0c58c", -3, 4, 6, 3);
    if (player.facing !== "up") {
      pixel("#33434a", player.facing === "down" ? -2 : 1, 5, 1, 1);
      pixel("#33434a", player.facing === "down" ? 1 : 3, 5, 1, 1);
    } else {
      pixel("#bd7546", -4, 3, 8, 2);
    }
    pixel("#9b583d", -2, 7, 4, 1);

    pixel("#e28c4e", -6, 1, 12, 3);
    pixel("#c86c3d", -5, 0, 10, 2);
    pixel("#f2c276", -4, 1, 8, 1);
    pixel("#f7d99a", -1, 0, 2, 1);
    const windFlutter = this.wind ? this.wind.direction * this.wind.strength * 2 : 0;
    const scarfFlutter = Math.round(Math.sin(performance.now() / 85) * 1.5 + windFlutter);
    pixel("#d96949", -9, 10, 4, 2);
    pixel("#c75840", -12 - Math.max(-1, scarfFlutter), 11 + scarfFlutter, 4, 1);
    pixel("#f2a35d", -14 - Math.max(0, scarfFlutter), 12 + scarfFlutter, 3, 1);
    ctx.restore();
  }

  drawHudPanel(x, y, width, height, fill, stroke) {
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = "rgba(25, 48, 42, 0.2)";
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 13);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.beginPath();
    ctx.moveTo(x + 13, y + 1);
    ctx.lineTo(x + width - 13, y + 1);
    ctx.stroke();
    ctx.restore();
  }

  drawHud() {
    const ctx = this.ctx;
    const panelGradient = ctx.createLinearGradient(0, 14, 0, 122);
    panelGradient.addColorStop(0, "rgba(252, 249, 236, 0.97)");
    panelGradient.addColorStop(1, "rgba(231, 239, 223, 0.96)");
    this.drawHudPanel(16, 14, 768, 108, panelGradient, "rgba(73, 101, 69, 0.24)");

    ctx.fillStyle = "#d4e2d7";
    ctx.beginPath();
    ctx.moveTo(299, 109);
    ctx.lineTo(314, 88);
    ctx.lineTo(327, 102);
    ctx.lineTo(337, 92);
    ctx.lineTo(348, 109);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fdfcf3";
    ctx.beginPath();
    ctx.moveTo(309, 95);
    ctx.lineTo(314, 88);
    ctx.lineTo(320, 95);
    ctx.lineTo(315, 93);
    ctx.closePath();
    ctx.fill();

    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.fillText("GONDOLA BOBBIN  ·  G0974", 34, 36);
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`LEVEL ${this.levelIndex + 1} / ${LEVELS.length}`, 320, 36);
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 22px Georgia, serif";
    ctx.fillText(this.level.name, 34, 63);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "12px Trebuchet MS, sans-serif";
    ctx.fillText(this.level.subtitle, 34, 84, 260);

    const meterX = 350;
    const meterWidth = 162;
    const threadRatio = Math.max(0, Math.min(1, this.thread / this.activeRules.threadCapacity));
    const lowThread =
      (this.state === "playing" || this.state === "paused") &&
      this.thread <= this.activeRules.lowThreadThreshold;
    ctx.fillStyle = COLORS.muted;
    ctx.font = "bold 10px Trebuchet MS, sans-serif";
    ctx.fillText("THREAD", meterX, 32);
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 12px Trebuchet MS, sans-serif";
    ctx.fillText(`${this.thread} / ${this.activeRules.threadCapacity}`, meterX + meterWidth, 32);
    ctx.fillStyle = "#dbe4dc";
    ctx.beginPath();
    ctx.roundRect(meterX, 40, meterWidth, 9, 5);
    ctx.fill();
    if (threadRatio > 0) {
      const threadGradient = ctx.createLinearGradient(meterX, 40, meterX, 49);
      threadGradient.addColorStop(
        0,
        this.thread === 0 ? "#c86b58" : lowThread ? "#e5aa58" : "#83aa75",
      );
      threadGradient.addColorStop(
        1,
        this.thread === 0 ? "#9e4439" : lowThread ? "#bd793b" : "#4f7659",
      );
      ctx.fillStyle = threadGradient;
      ctx.beginPath();
      ctx.roundRect(meterX, 40, meterWidth * threadRatio, 9, 5);
      ctx.fill();
      if (threadRatio > 0.18) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
        ctx.fillRect(meterX + 5, 42, Math.max(0, meterWidth * threadRatio - 10), 1);
      }
    }

    ctx.textAlign = "left";
    ctx.fillStyle = this.thread === 0 ? "#b95845" : lowThread ? "#b56b38" : COLORS.muted;
    ctx.font = "bold 9px Trebuchet MS, sans-serif";
    ctx.fillText(
      this.thread === 0 ? "EMPTY SPOOL" : lowThread ? "LOW THREAD" : "THREAD SUPPLY",
      meterX,
      64,
    );
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.fillText(`SCORE  ${this.score}`, meterX + meterWidth, 64);

    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "bold 9px Trebuchet MS, sans-serif";
    ctx.fillText("TIME", meterX, 91);
    ctx.textAlign = "right";
    ctx.fillStyle = this.timeRemaining <= 30 ? COLORS.thread : COLORS.ink;
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText(formatTime(this.timeRemaining), meterX + meterWidth, 94);
    if (this.wind) this.drawWindIndicator(meterX, meterWidth);

    const nextId = this.level.pattern[this.completedSheaves.length];
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "bold 9px Trebuchet MS, sans-serif";
    const routeProgress =
      this.completedSheaves.length === this.level.pattern.length
        ? `${this.level.pattern.length}/${this.level.pattern.length} COMPLETE`
        : `NODE ${this.completedSheaves.length + 1}/${this.level.pattern.length}`;
    ctx.fillText(
      this.difficultyProfile
        ? `${this.difficultyProfile.label.toUpperCase()} · ${routeProgress}`
        : "STITCH ORDER",
      540,
      29,
    );
    const patternX = 546;
    this.level.pattern.forEach((id, index) => {
      const sheave = this.level.sheaves.find((item) => item.id === id);
      const bobbin = this.bobbinStates.get(id);
      const done = index < this.completedSheaves.length;
      const progress = Math.min(
        1,
        (bobbin.completedSections + bobbin.sectionProgress) / bobbin.seamPattern.length,
      );
      const x = patternX + index * 56;
      ctx.fillStyle = done ? "#d8e2c5" : "#e9e4ce";
      ctx.beginPath();
      ctx.arc(x + 13, 54, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = done ? COLORS.green : id === nextId ? COLORS.gold : "#c5cfbf";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + 13, 54, 17, 0, Math.PI * 2);
      ctx.stroke();
      if (progress > 0) {
        ctx.strokeStyle = done ? COLORS.green : id === nextId ? COLORS.gold : "#8ba08b";
        ctx.beginPath();
        ctx.arc(x + 13, 54, 17, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = done ? COLORS.green : "#b9b797";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x + 13, 54, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = done ? COLORS.green : COLORS.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 11px Trebuchet MS, sans-serif";
      ctx.fillText(sheave.glyph, x + 13, 54);
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = COLORS.muted;
      ctx.font = "bold 8px Trebuchet MS, sans-serif";
      ctx.fillText(sheave.name.toUpperCase(), x + 13, 80);
      ctx.font = "bold 8px Trebuchet MS, sans-serif";
      ctx.fillText(`${bobbin.completedSections}/${bobbin.seamPattern.length}`, x + 13, 94);
    });
    ctx.textAlign = "left";
  }

  drawWindIndicator(x, width) {
    const ctx = this.ctx;
    const strong = this.isStrongCrosswind();
    const windPercent = Math.round(this.wind.strength * 100);
    const stabilityPercent = Math.round(this.wind.cableStability * 100);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = strong ? "#b95845" : COLORS.muted;
    ctx.font = "bold 8px Trebuchet MS, sans-serif";
    ctx.fillText(
      `${strong ? "GUST" : "WIND"} ${this.wind.direction > 0 ? "→" : "←"} ${windPercent}%`,
      x,
      76,
    );
    ctx.textAlign = "right";
    ctx.fillStyle = stabilityPercent < 50 ? "#b95845" : COLORS.muted;
    ctx.fillText(`CABLE ${stabilityPercent}%`, x + width, 76);

    ctx.fillStyle = "#dbe4dc";
    ctx.beginPath();
    ctx.roundRect(x, 79, width, 5, 3);
    ctx.fill();
    ctx.fillStyle =
      stabilityPercent < 50 ? "#b95845" : stabilityPercent < 75 ? "#d28a43" : "#628c69";
    ctx.beginPath();
    ctx.roundRect(x, 79, width * this.wind.cableStability, 5, 3);
    ctx.fill();
  }

  drawObjective() {
    const ctx = this.ctx;
    this.drawHudPanel(
      16,
      423,
      768,
      27,
      "rgba(249, 245, 224, 0.95)",
      "rgba(73, 101, 69, 0.24)",
    );
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.green;
    ctx.font = "bold 9px Trebuchet MS, sans-serif";
    ctx.fillText("OBJECTIVE", 31, 436);

    let objective;
    if (this.state === "ready") {
      objective = `${this.level.instruction} · ENTER to begin`;
    } else if (this.state === "paused") {
      objective = "Paused · Countdown and worker are on hold";
    } else if (this.state === "timeExpired") {
      objective = "Time limit reached · Retry the level to try the seam again";
    } else if (this.state === "outOfThread") {
      objective = "Thread depleted · Retry and collect the spools along the route";
    } else if (this.state === "levelComplete" || this.state === "gameComplete") {
      objective = "Seam route complete · Every bobbin is safely stitched";
    } else if (this.level.requiresSpoolBeforeWinding && this.collectedSpools.size === 0) {
      const routePrefix = this.difficultyProfile
        ? `NODE 1/${this.level.pattern.length} · `
        : "";
      objective = `${routePrefix}STEP 1 · ${this.firstSpoolInstruction()} · ` +
        `${this.thread}/${this.activeRules.threadCapacity} thread`;
    } else {
      const nextId = this.level.pattern[this.completedSheaves.length];
      const sheave = this.level.sheaves.find((item) => item.id === nextId);
      const bobbin = nextId ? this.bobbinStates.get(nextId) : null;
      if (!sheave || !bobbin) {
        objective = "All seam sections complete";
      } else {
        const direction = requiredDirection(bobbin) > 0 ? "CW" : "CCW";
        const lowThread = this.thread <= this.activeRules.lowThreadThreshold;
        const gearInputDirection = this.getGearInputDirection(sheave.id);
        const gearHint = this.level.mechanicalLinks
          ? gearInputDirection === null
            ? " · Linked gears counter-rotate"
            : ` · Gear feed ${gearInputDirection > 0 ? "CW" : "CCW"} = target ${direction}`
          : "";
        const objectivePrefix = this.difficultyProfile
          ? `NODE ${this.completedSheaves.length + 1}/${this.level.pattern.length} · ${sheave.name} · `
          : `STEP 2 · Approach & select ${sheave.name} · `;
        objective = this.level.requiresSpoolBeforeWinding
          ? `${objectivePrefix}Wind ${direction} ` +
            `${bobbin.completedSections + 1}/${bobbin.seamPattern.length} · Hold E/click; ` +
            `release between sections${gearHint}`
          : `${this.completedSheaves.length}/${this.level.pattern.length} bobbins · ` +
            `Next ${sheave.name}: ${direction} section ${bobbin.completedSections + 1}/` +
            `${bobbin.seamPattern.length} · ${lowThread ? "LOW THREAD — " : ""}collect spools` +
            gearHint;
      }
    }
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 10px Trebuchet MS, sans-serif";
    ctx.fillText(objective, 105, 436, 660);
    ctx.textBaseline = "alphabetic";
  }

  drawStatus() {
    const ctx = this.ctx;
    this.drawHudPanel(16, 454, 768, 32, "rgba(24, 58, 45, 0.88)", "rgba(231, 215, 164, 0.42)");
    const nextId = this.level.pattern[this.completedSheaves.length];
    const next = this.level.sheaves.find((sheave) => sheave.id === nextId);
    const bobbin = next ? this.bobbinStates.get(next.id) : null;
    const activeBobbin = this.windingInput
      ? this.bobbinStates.get(this.windingInput.sheaveId)
      : null;
    let status;
    let color = COLORS.cream;
    if (this.state === "paused") {
      status = "PAUSED  ·  Timer and movement stopped  ·  Press P or Esc to resume";
      color = "#f3d888";
    } else if (this.state === "timeExpired") {
      status = "TIME IS UP  ·  Press Enter to retry the level";
      color = "#ffc2a9";
    } else if (this.state === "outOfThread") {
      status = "THREAD EMPTY  ·  Press Enter to retry the level";
      color = "#ffc2a9";
    } else if (this.messageTimer > 0) {
      status = this.message;
      if (/wrong|low thread|empty|time is up/i.test(status)) color = "#ffc2a9";
      else if (/spool collected|activated|section set/i.test(status)) color = "#d6e8ba";
    } else if (this.level.requiresSpoolBeforeWinding && this.collectedSpools.size === 0) {
      status = `TUTORIAL  ·  ${this.firstSpoolInstruction().replace(" spool", " thread spool")}`;
      color = "#f3d888";
    } else if (activeBobbin) {
      const direction = directionName(activeBobbin.windingDirection).toUpperCase();
      const sheave = this.level.sheaves.find((item) => item.id === this.windingInput.sheaveId);
      const transferStatus = this.level.mechanicalLinks
        ? ` · GEAR TRAIN ${Math.round(activeBobbin.coupledMomentum * 100)}%`
        : "";
      status =
        `${sheave.name}  ·  SECTION ${activeBobbin.completedSections + 1}/` +
        `${activeBobbin.seamPattern.length} ${direction}  ·  ` +
        `${Math.round(activeBobbin.sectionProgress * 100)}%${transferStatus}`;
    } else if (next && bobbin) {
      const gearInputDirection = this.getGearInputDirection(next.id);
      const gearStatus = this.level.mechanicalLinks
        ? gearInputDirection === null
          ? "  ·  LINKED GEARS COUNTER-ROTATE"
          : `  ·  GEAR FEED ${gearInputDirection > 0 ? "CW" : "CCW"}`
        : "";
      status =
        `NEXT  ${next.name.toUpperCase()}  ·  SECTION ${bobbin.completedSections + 1}/` +
        `${bobbin.seamPattern.length} ${directionName(requiredDirection(bobbin)).toUpperCase()}` +
        `  ·  HOLD E OR CLICK TO WIND${gearStatus}`;
    } else {
      status = "All line sections complete";
    }
    if (this.state === "playing" && this.isStrongCrosswind()) {
      const braceDirection = this.wind.direction > 0 ? "LEFT" : "RIGHT";
      status += activeBobbin
        ? ` · GUST: ${braceDirection} TO STAY BRACED`
        : ` · STRONG CROSSWIND: MOVE ${braceDirection}`;
      if (color === COLORS.cream || color === "#d6e8ba") color = "#f3d888";
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.fillText(status, WORLD.width / 2, 470, 730);
    ctx.textBaseline = "alphabetic";
  }

  drawOverlay() {
    const ctx = this.ctx;
    const victory = this.state === "levelComplete" || this.state === "gameComplete";
    const gameOver = this.state === "outOfThread" || this.state === "timeExpired";
    const accent = victory ? "#c99738" : gameOver ? "#bb6253" : "#8aa28b";
    const panelGradient = ctx.createLinearGradient(0, 159, 0, 349);
    panelGradient.addColorStop(0, victory ? "#fff9e7" : gameOver ? "#fff4ee" : "#fbf8eb");
    panelGradient.addColorStop(1, victory ? "#f5ebcb" : gameOver ? "#f1dfd5" : "#e8efdf");

    ctx.fillStyle = victory
      ? "rgba(25, 49, 39, 0.44)"
      : gameOver
        ? "rgba(42, 37, 39, 0.58)"
        : "rgba(25, 49, 39, 0.5)";
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = panelGradient;
    ctx.beginPath();
    ctx.roundRect(190, 159, 420, 190, 22);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = victory || gameOver ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(190, 159, 420, 7, 5);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = victory ? COLORS.green : gameOver ? COLORS.thread : COLORS.green;
    ctx.font = "bold 10px Trebuchet MS, sans-serif";
    const eyebrow = victory
      ? this.state === "gameComplete"
        ? "VICTORY · ROUTE COMPLETE"
        : "LEVEL COMPLETE"
      : gameOver
        ? "GAME OVER"
        : "GONDOLA BOBBIN  ·  G0974";
    ctx.fillText(eyebrow, 400, 193);
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 29px Georgia, serif";

    let title;
    let subtitle;
    let detail = "";
    if (this.state === "ready") {
      title = this.level.name;
      subtitle = this.level.instruction;
    } else if (this.state === "paused") {
      title = "Trail paused";
      subtitle = "Your worker, winding progress, and countdown are safely on hold.";
    } else if (this.state === "timeExpired") {
      title = "Time is up";
      subtitle = `LEVEL ${this.levelIndex + 1} · ${this.level.name}${
        this.difficultyProfile ? ` · ${this.difficultyProfile.label.toUpperCase()}` : ""
      }`;
      detail =
        `${this.completedSheaves.length}/${this.level.pattern.length} nodes complete · ` +
        `${this.thread}/${this.activeRules.threadCapacity} thread · Score ${this.score}`;
    } else if (this.state === "outOfThread") {
      title = "Thread depleted";
      subtitle = `LEVEL ${this.levelIndex + 1} · ${this.level.name}${
        this.difficultyProfile ? ` · ${this.difficultyProfile.label.toUpperCase()}` : ""
      }`;
      detail =
        `${this.completedSheaves.length}/${this.level.pattern.length} nodes complete · ` +
        `${this.thread}/${this.activeRules.threadCapacity} thread · Score ${this.score}`;
    } else if (this.state === "levelComplete") {
      title = this.levelIndex === 0 ? "Fern's line is stitched!" : "Level complete!";
      subtitle = `LEVEL ${this.levelIndex + 1} · ${this.lastCompletedLevelName || this.level.name}`;
      detail = `+${this.lastLevelBonus} level bonus · Total score ${this.score} · ${this.thread} thread left`;
    } else {
      title = "Mountain route stitched!";
      subtitle = `LEVEL ${this.levelIndex + 1} · ${this.lastCompletedLevelName || this.level.name}${
        this.difficultyProfile ? ` · ${this.difficultyProfile.label.toUpperCase()}` : ""
      }`;
      detail =
        `${this.completedSheaves.length}/${this.level.pattern.length} nodes complete · ` +
        `Final score ${this.score} · ${this.thread} thread left`;
    }
    ctx.fillText(title, 400, 238);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "14px Trebuchet MS, sans-serif";
    ctx.fillText(subtitle, 400, 270, 370);
    if (detail) {
      ctx.fillStyle = victory ? COLORS.green : gameOver ? COLORS.thread : COLORS.muted;
      ctx.font = "bold 11px Trebuchet MS, sans-serif";
      ctx.fillText(detail, 400, 294, 390);
    }
    const hasDifficultySelection = this.state === "ready" && this.level.difficultySettings;
    if (hasDifficultySelection) {
      const presets = this.level.difficultySettings.presets;
      const buttonWidth = 122;
      const buttonHeight = 40;
      const buttonGap = 6;
      const startX = 400 - (presets.length * buttonWidth + (presets.length - 1) * buttonGap) / 2;
      presets.forEach((preset, index) => {
        const x = startX + index * (buttonWidth + buttonGap);
        const selected = preset.id === this.difficultyId;
        ctx.fillStyle = selected ? "#dce9cf" : "#ebe8d8";
        ctx.beginPath();
        ctx.roundRect(x, 282, buttonWidth, buttonHeight, 8);
        ctx.fill();
        ctx.strokeStyle = selected ? COLORS.gold : "#c8cfbd";
        ctx.lineWidth = selected ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = selected ? COLORS.green : COLORS.ink;
        ctx.font = "bold 9px Trebuchet MS, sans-serif";
        ctx.fillText(`${index + 1} · ${preset.label.toUpperCase()}`, x + buttonWidth / 2, 297);
        ctx.fillStyle = COLORS.muted;
        ctx.font = "8px Trebuchet MS, sans-serif";
        ctx.fillText(preset.summary, x + buttonWidth / 2, 311);
      });
    }
    ctx.fillStyle = COLORS.thread;
    ctx.font = "bold 13px Trebuchet MS, sans-serif";
    let action;
    if (this.state === "paused") action = "PRESS P OR ESC TO RESUME";
    else if (this.state === "outOfThread" || this.state === "timeExpired") {
      action = "ENTER TO RETRY  ·  R TO RESTART NOW";
    } else if (this.state === "levelComplete") {
      action =
        this.levelIndex === 0
          ? "ENTER FOR NEXT LEVEL  ·  R TO REPLAY LEVEL"
          : "ENTER TO CONTINUE  ·  R TO REPLAY LEVEL";
    }
    else if (this.state === "gameComplete") action = "ENTER FOR NEW GAME  ·  R TO REPLAY LEVEL";
    else if (this.state === "ready") {
      action = hasDifficultySelection
        ? "PRESS 1-3 TO CHOOSE  ·  ENTER TO BEGIN"
        : "PRESS ENTER TO BEGIN";
    }
    else action = "PRESS ENTER TO CONTINUE";
    ctx.fillText(
      action,
      400,
      hasDifficultySelection ? 336 : victory || gameOver ? 327 : 315,
    );
    ctx.textAlign = "left";
  }
}
