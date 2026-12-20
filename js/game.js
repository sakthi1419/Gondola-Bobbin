import { circleTouchesBox, Player } from "./entities.js";
import { LEVELS, SHEAVE_COST, WORLD } from "./levels.js";

const COLORS = {
  ink: "#29483b",
  cream: "#f7f0dc",
  muted: "#728879",
  green: "#4c7955",
  thread: "#b95845",
  gold: "#d69d42",
};

export class Game {
  constructor(canvas, context) {
    this.canvas = canvas;
    this.ctx = context;
    this.levelIndex = 0;
    this.score = 0;
    this.state = "ready";
    this.keys = new Set();
    this.message = "";
    this.messageTimer = 0;
    this.errorCount = 0;
    this.completedSheaves = [];
    this.thread = 0;
    this.collectedSpools = new Set();
    this.player = null;
    this.loadLevel();
  }

  get level() {
    return LEVELS[this.levelIndex];
  }

  loadLevel() {
    this.player = new Player(WORLD.startX, WORLD.groundY);
    this.thread = this.level.initialThread;
    this.completedSheaves = [];
    this.collectedSpools = new Set();
    this.errorCount = 0;
    this.state = "ready";
    this.message = "Press Enter to begin";
    this.messageTimer = 0;
  }

  handleKeyDown(event) {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", " "].includes(key)) {
      event.preventDefault();
    }
    this.keys.add(key);

    if (key === "r") {
      this.loadLevel();
      return;
    }
    if (key === "enter") {
      if (this.state === "ready") this.state = "playing";
      else if (this.state === "levelComplete") {
        if (this.levelIndex + 1 < LEVELS.length) {
          this.levelIndex += 1;
          this.loadLevel();
          this.state = "playing";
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
    }
    if (key === "e" && !event.repeat && this.state === "playing") {
      this.windSheave();
    }
    if (
      ["w", "arrowup", " "].includes(key) &&
      !event.repeat &&
      this.state === "playing"
    ) {
      this.player.jump();
    }
  }

  handleKeyUp(event) {
    this.keys.delete(event.key.toLowerCase());
  }

  clearKeys() {
    this.keys.clear();
  }

  update(dt) {
    if (this.messageTimer > 0) this.messageTimer = Math.max(0, this.messageTimer - dt);
    if (this.state !== "playing") return;

    this.player.update(
      dt,
      {
        left: this.keys.has("a") || this.keys.has("arrowleft"),
        right: this.keys.has("d") || this.keys.has("arrowright"),
      },
      this.level.obstacles,
      WORLD.groundY,
      WORLD.width,
    );
    this.collectSpools();
  }

  collectSpools() {
    const playerBox = {
      x: this.player.x,
      y: this.player.y,
      width: this.player.width,
      height: this.player.height,
    };
    const center = this.player.center;
    this.level.spools.forEach((spool, index) => {
      if (this.collectedSpools.has(index)) return;
      if (circleTouchesBox({ x: spool.x, y: 398, radius: 20 }, playerBox)) {
        this.collectedSpools.add(index);
        this.thread += spool.amount;
        this.setMessage(`Spool collected  +${spool.amount} thread`);
      }
    });
  }

  windSheave() {
    const nextId = this.level.pattern[this.completedSheaves.length];
    if (!nextId) return;
    const target = this.level.sheaves.find((sheave) => sheave.id === nextId);
    const playerCenter = this.player.center;
    if (Math.hypot(playerCenter.x - target.x, playerCenter.y - 385) > 62) {
      this.setMessage("Move closer to the highlighted sheave");
      return;
    }

    const nearby = this.level.sheaves.find(
      (sheave) => Math.abs(sheave.x - playerCenter.x) < 62,
    );
    if (!nearby || nearby.id !== nextId) {
      this.errorCount += 1;
      this.setMessage("Not that stitch — follow the pattern card");
      return;
    }
    if (this.thread < SHEAVE_COST) {
      this.setMessage("Not enough thread — collect a spool or press R to retry");
      return;
    }

    this.thread -= SHEAVE_COST;
    this.completedSheaves.push(nextId);
    this.setMessage(`${target.name} sheave wound`);
    if (this.completedSheaves.length === this.level.pattern.length) {
      this.finishLevel();
    }
  }

  finishLevel() {
    const levelBonus = 100 + this.thread * 5 - this.errorCount * 10;
    this.score += Math.max(0, levelBonus);
    this.state = this.levelIndex + 1 < LEVELS.length ? "levelComplete" : "gameComplete";
    this.message = "";
  }

  setMessage(text) {
    this.message = text;
    this.messageTimer = 2.2;
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    this.drawLandscape();
    this.drawCable();
    this.drawSpools();
    this.drawObstacles();
    this.drawSheaves();
    this.drawPlayer();
    this.drawHud();
    this.drawStatus();
    if (this.state !== "playing") this.drawOverlay();
  }

  drawLandscape() {
    const ctx = this.ctx;
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    sky.addColorStop(0, "#c8d8ba");
    sky.addColorStop(0.7, "#e5dfb9");
    sky.addColorStop(1, "#b7c790");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    ctx.fillStyle = "rgba(255, 250, 216, 0.55)";
    ctx.beginPath();
    ctx.arc(688, 150, 43, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#a9c39b";
    ctx.beginPath();
    ctx.moveTo(0, 310);
    ctx.quadraticCurveTo(155, 210, 305, 306);
    ctx.quadraticCurveTo(480, 195, 650, 300);
    ctx.quadraticCurveTo(735, 250, 800, 276);
    ctx.lineTo(800, 440);
    ctx.lineTo(0, 440);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#86aa7c";
    ctx.beginPath();
    ctx.moveTo(0, 355);
    ctx.quadraticCurveTo(190, 275, 370, 352);
    ctx.quadraticCurveTo(590, 260, 800, 340);
    ctx.lineTo(800, 440);
    ctx.lineTo(0, 440);
    ctx.closePath();
    ctx.fill();

    this.drawCloud(130, 158, 0.78);
    this.drawCloud(453, 205, 0.55);

    const ground = ctx.createLinearGradient(0, 412, 0, 500);
    ground.addColorStop(0, "#719365");
    ground.addColorStop(1, "#416c53");
    ctx.fillStyle = ground;
    ctx.fillRect(0, WORLD.groundY, WORLD.width, WORLD.height - WORLD.groundY);
    ctx.fillStyle = "#9bb878";
    ctx.fillRect(0, WORLD.groundY, WORLD.width, 5);

    for (let x = 25; x < WORLD.width; x += 53) {
      const stemY = 405 + ((x * 7) % 12);
      ctx.strokeStyle = "rgba(54, 100, 63, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, stemY + 13);
      ctx.lineTo(x + ((x % 3) - 1) * 5, stemY);
      ctx.stroke();
      ctx.fillStyle = x % 2 ? "#e5c76d" : "#e6e2c4";
      ctx.beginPath();
      ctx.arc(x + ((x % 3) - 1) * 5, stemY, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawTree(65, 299, 0.75);
    this.drawTree(748, 287, 0.86);
  }

  drawCloud(x, y, scale) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(250, 247, 221, 0.55)";
    ctx.beginPath();
    ctx.arc(0, 10, 17, 0, Math.PI * 2);
    ctx.arc(20, 1, 23, 0, Math.PI * 2);
    ctx.arc(44, 10, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawTree(x, y, scale) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#765f43";
    ctx.fillRect(-6, 32, 12, 65);
    ctx.fillStyle = "#557c50";
    ctx.beginPath();
    ctx.arc(0, 20, 31, 0, Math.PI * 2);
    ctx.arc(-19, 38, 22, 0, Math.PI * 2);
    ctx.arc(18, 39, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(201, 212, 137, 0.55)";
    ctx.beginPath();
    ctx.arc(-9, 12, 8, 0, Math.PI * 2);
    ctx.arc(15, 29, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawCable() {
    const ctx = this.ctx;
    const points = [{ x: WORLD.startX + 10, y: 385 }];
    this.completedSheaves.forEach((id) => {
      const sheave = this.level.sheaves.find((item) => item.id === id);
      points.push({ x: sheave.x, y: 385 });
    });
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
      ctx.quadraticCurveTo((previous.x + point.x) / 2, 356, point.x, point.y);
    });
    ctx.stroke();
    ctx.strokeStyle = COLORS.thread;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.restore();
  }

  drawSpools() {
    const ctx = this.ctx;
    this.level.spools.forEach((spool, index) => {
      if (this.collectedSpools.has(index)) return;
      const y = 398;
      ctx.save();
      ctx.translate(spool.x, y);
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
      ctx.fillStyle = "#755b3e";
      ctx.beginPath();
      ctx.roundRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height, 8);
      ctx.fill();
      ctx.fillStyle = "#9d8053";
      ctx.beginPath();
      ctx.ellipse(
        obstacle.x + obstacle.width / 2,
        obstacle.y + 3,
        obstacle.width / 2,
        5,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.strokeStyle = "rgba(62, 55, 37, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(obstacle.x + 8, obstacle.y + obstacle.height - 4);
      ctx.lineTo(obstacle.x + obstacle.width - 8, obstacle.y + 7);
      ctx.stroke();
    });
  }

  drawSheaves() {
    const ctx = this.ctx;
    const nextId = this.level.pattern[this.completedSheaves.length];
    this.level.sheaves.forEach((sheave) => {
      const complete = this.completedSheaves.includes(sheave.id);
      const isNext = sheave.id === nextId && this.state === "playing";
      const y = 385;
      ctx.save();
      ctx.translate(sheave.x, y);
      if (isNext) {
        ctx.strokeStyle = "rgba(246, 212, 125, 0.9)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 29 + Math.sin(performance.now() / 220) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = complete ? "#a96945" : "#80694a";
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d1b77b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#d9d4b8";
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#516e52";
      ctx.beginPath();
      ctx.ellipse(-4, -26, 6, 3, -0.6, 0, Math.PI * 2);
      ctx.ellipse(5, -27, 6, 3, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.ink;
      ctx.font = "bold 11px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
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

  drawPlayer() {
    const ctx = this.ctx;
    const player = this.player;
    const x = player.x;
    const y = player.y;
    ctx.save();
    ctx.translate(x + player.width / 2, y);
    ctx.scale(player.facing, 1);
    ctx.fillStyle = "rgba(39, 62, 45, 0.18)";
    ctx.beginPath();
    ctx.ellipse(0, player.height + 2, 15, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#385d4c";
    ctx.beginPath();
    ctx.roundRect(-9, 13, 18, 21, 7);
    ctx.fill();
    ctx.fillStyle = "#d5a77c";
    ctx.beginPath();
    ctx.arc(0, 9, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b58b51";
    ctx.beginPath();
    ctx.ellipse(0, 3, 12, 5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-12, 2, 24, 3);
    ctx.fillStyle = "#f4edcf";
    ctx.fillRect(3, 8, 2, 2);
    ctx.fillStyle = "#805940";
    ctx.fillRect(-7, 32, 6, 4);
    ctx.fillRect(2, 32, 6, 4);
    ctx.restore();
  }

  drawHud() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(249, 245, 224, 0.94)";
    ctx.beginPath();
    ctx.roundRect(16, 14, 768, 99, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(73, 101, 69, 0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.fillText(`G0974   •   LEVEL ${this.levelIndex + 1} / ${LEVELS.length}`, 34, 36);
    ctx.font = "bold 22px Georgia, serif";
    ctx.fillText(this.level.name, 34, 63);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "12px Trebuchet MS, sans-serif";
    ctx.fillText(this.level.subtitle, 34, 84);

    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 12px Trebuchet MS, sans-serif";
    ctx.fillText(`THREAD  ${this.thread}`, 512, 38);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.fillText(`SCORE  ${this.score}`, 512, 59);

    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "bold 9px Trebuchet MS, sans-serif";
    ctx.fillText("STITCH ORDER", 540, 30);
    const patternX = 546;
    this.level.pattern.forEach((id, index) => {
      const sheave = this.level.sheaves.find((item) => item.id === id);
      const done = index < this.completedSheaves.length;
      const x = patternX + index * 56;
      ctx.fillStyle = done ? "#d8e2c5" : "#e9e4ce";
      ctx.beginPath();
      ctx.arc(x + 13, 57, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = done ? COLORS.green : "#b9b797";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = done ? COLORS.green : COLORS.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 11px Trebuchet MS, sans-serif";
      ctx.fillText(sheave.glyph, x + 13, 57);
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = COLORS.muted;
      ctx.font = "bold 8px Trebuchet MS, sans-serif";
      ctx.fillText(sheave.name.toUpperCase(), x + 13, 83);
    });
    ctx.textAlign = "left";
  }

  drawStatus() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(24, 58, 45, 0.72)";
    ctx.beginPath();
    ctx.roundRect(16, 447, 768, 39, 11);
    ctx.fill();
    const nextId = this.level.pattern[this.completedSheaves.length];
    const next = this.level.sheaves.find((sheave) => sheave.id === nextId);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f7f0dc";
    ctx.font = "bold 12px Trebuchet MS, sans-serif";
    const fallback = next ? `Find ${next.name} and press E to wind` : "Line complete";
    ctx.fillText(
      this.messageTimer > 0 ? this.message : fallback,
      WORLD.width / 2,
      466,
      710,
    );
    ctx.textBaseline = "alphabetic";
  }

  drawOverlay() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(25, 49, 39, 0.5)";
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = "#f7f0dc";
    ctx.beginPath();
    ctx.roundRect(190, 159, 420, 190, 22);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.green;
    ctx.font = "bold 10px Trebuchet MS, sans-serif";
    ctx.fillText("GONDOLA BOBBIN  •  G0974", 400, 193);
    ctx.fillStyle = COLORS.ink;
    ctx.font = "bold 29px Georgia, serif";

    let title;
    let subtitle;
    if (this.state === "ready") {
      title = this.level.name;
      subtitle = "Follow the stitch order. Gather thread as you go.";
    } else if (this.state === "levelComplete") {
      title = "A lovely line!";
      subtitle = `Level score added. Total score: ${this.score}`;
    } else {
      title = "The valley is stitched!";
      subtitle = `Both gondola lines are safe. Final score: ${this.score}`;
    }
    ctx.fillText(title, 400, 238);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "14px Trebuchet MS, sans-serif";
    ctx.fillText(subtitle, 400, 270, 370);
    ctx.fillStyle = COLORS.thread;
    ctx.font = "bold 13px Trebuchet MS, sans-serif";
    const action = this.state === "gameComplete" ? "ENTER TO PLAY AGAIN" : "PRESS ENTER TO CONTINUE";
    ctx.fillText(action, 400, 315);
    ctx.textAlign = "left";
  }
}
