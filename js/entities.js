export function overlaps(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function circleTouchesBox(circle, box) {
  const nearestX = Math.max(box.x, Math.min(circle.x, box.x + box.width));
  const nearestY = Math.max(box.y, Math.min(circle.y, box.y + box.height));
  const dx = circle.x - nearestX;
  const dy = circle.y - nearestY;
  return dx * dx + dy * dy <= circle.radius * circle.radius;
}

export class Player {
  constructor(x, groundY) {
    this.width = 25;
    this.height = 36;
    this.x = x;
    this.y = groundY - this.height;
    this.vx = 0;
    this.vy = 0;
    this.speed = 215;
    this.facing = "right";
    this.walkTime = 0;
    this.hopTime = 0;
  }

  update(dt, input, obstacles, groundY, worldWidth, playTop) {
    let horizontal = Number(input.right) - Number(input.left);
    let vertical = Number(input.down) - Number(input.up);
    const magnitude = Math.hypot(horizontal, vertical);
    if (magnitude > 0) {
      horizontal /= magnitude;
      vertical /= magnitude;
      if (Math.abs(horizontal) > Math.abs(vertical)) {
        this.facing = horizontal < 0 ? "left" : "right";
      } else {
        this.facing = vertical < 0 ? "up" : "down";
      }
    }

    const smoothing = 1 - Math.exp(-16 * dt);
    this.vx += (horizontal * this.speed - this.vx) * smoothing;
    this.vy += (vertical * this.speed - this.vy) * smoothing;
    if (magnitude === 0) {
      if (Math.abs(this.vx) < 2) this.vx = 0;
      if (Math.abs(this.vy) < 2) this.vy = 0;
    }

    const previousX = this.x;
    this.x = Math.max(8, Math.min(worldWidth - this.width - 8, this.x + this.vx * dt));
    for (const obstacle of obstacles) {
      if (!overlaps(this, obstacle)) continue;
      if (this.vx > 0) this.x = obstacle.x - this.width;
      else if (this.vx < 0) this.x = obstacle.x + obstacle.width;
      this.vx = 0;
    }
    if (this.x === 8 || this.x === worldWidth - this.width - 8) this.vx = 0;
    if (this.x === previousX && this.vx !== 0) this.vx = 0;

    const previousY = this.y;
    this.y = Math.max(playTop, Math.min(groundY - this.height, this.y + this.vy * dt));
    for (const obstacle of obstacles) {
      if (!overlaps(this, obstacle)) continue;
      if (this.vy > 0) this.y = obstacle.y - this.height;
      else if (this.vy < 0) this.y = obstacle.y + obstacle.height;
      this.vy = 0;
    }
    if (this.y === playTop || this.y === groundY - this.height) this.vy = 0;
    if (this.y === previousY && this.vy !== 0) this.vy = 0;

    const moving = Math.abs(this.vx) + Math.abs(this.vy) > 18;
    this.walkTime = moving ? this.walkTime + dt : 0;
    this.hopTime = Math.max(0, this.hopTime - dt);
  }

  hop() {
    if (this.hopTime > 0) return false;
    this.hopTime = 0.42;
    return true;
  }

  get moving() {
    return Math.abs(this.vx) + Math.abs(this.vy) > 18;
  }

  get hopHeight() {
    if (this.hopTime <= 0) return 0;
    return Math.sin(((0.42 - this.hopTime) / 0.42) * Math.PI) * 11;
  }

  get center() {
    return { x: this.x + this.width / 2, y: this.y + this.height / 2 };
  }
}
