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
    this.speed = 225;
    this.jumpSpeed = 415;
    this.grounded = true;
    this.facing = 1;
  }

  update(dt, input, obstacles, groundY, worldWidth) {
    const direction = Number(input.right) - Number(input.left);
    this.vx = direction * this.speed;
    if (direction !== 0) this.facing = direction;

    this.x += this.vx * dt;
    this.x = Math.max(8, Math.min(worldWidth - this.width - 8, this.x));
    for (const obstacle of obstacles) {
      if (overlaps(this, obstacle)) {
        if (direction > 0) this.x = obstacle.x - this.width;
        if (direction < 0) this.x = obstacle.x + obstacle.width;
      }
    }

    const previousBottom = this.y + this.height;
    this.vy += 1120 * dt;
    this.y += this.vy * dt;
    this.grounded = false;

    if (this.y + this.height >= groundY) {
      this.y = groundY - this.height;
      this.vy = 0;
      this.grounded = true;
    }

    for (const obstacle of obstacles) {
      const horizontallyAligned =
        this.x + this.width > obstacle.x && this.x < obstacle.x + obstacle.width;
      if (
        horizontallyAligned &&
        this.vy >= 0 &&
        previousBottom <= obstacle.y &&
        this.y + this.height >= obstacle.y
      ) {
        this.y = obstacle.y - this.height;
        this.vy = 0;
        this.grounded = true;
      } else if (
        horizontallyAligned &&
        this.vy < 0 &&
        this.y <= obstacle.y + obstacle.height &&
        previousBottom > obstacle.y + obstacle.height
      ) {
        this.y = obstacle.y + obstacle.height;
        this.vy = 0;
      }
    }
  }

  jump() {
    if (!this.grounded) return false;
    this.vy = -this.jumpSpeed;
    this.grounded = false;
    return true;
  }

  get center() {
    return { x: this.x + this.width / 2, y: this.y + this.height / 2 };
  }
}
