export const LEVELS = [
  {
    name: "Fern & Feather",
    subtitle: "A gentle first stitch along the mountain tramway",
    instruction: "Collect the +2 spool, select Fern, then wind CW / CCW / CW",
    cloudDrift: 0.55,
    requiresSpoolBeforeWinding: true,
    playerStart: { x: 48, groundY: 420 },
    boundaries: { left: 8, right: 792, top: 124, bottom: 420 },
    sheaveY: 385,
    spoolY: 398,
    initialThread: 2,
    threadCapacity: 4,
    lowThreadThreshold: 1,
    timeLimit: 300,
    sheaves: [
      {
        id: "fern",
        x: 470,
        glyph: "V",
        name: "Fern",
        seamPattern: ["cw", "ccw", "cw"],
      },
    ],
    pattern: ["fern"],
    spools: [{ x: 270, amount: 2 }],
    obstacles: [],
  },
  {
    name: "Moss & Moonflower",
    subtitle: "Keep the valley's night-blooming line aloft",
    instruction: "Follow the stitch order and match each bobbin's seam arrows.",
    cloudDrift: 1,
    playerStart: { x: 48, groundY: 420 },
    boundaries: { left: 8, right: 792, top: 124, bottom: 420 },
    sheaveY: 385,
    spoolY: 398,
    initialThread: 6,
    threadCapacity: 12,
    lowThreadThreshold: 3,
    timeLimit: 240,
    sheaves: [
      {
        id: "willow",
        x: 160,
        glyph: "V",
        name: "Willow",
        seamPattern: ["ccw", "cw", "ccw"],
      },
      {
        id: "clover",
        x: 345,
        glyph: "O",
        name: "Clover",
        seamPattern: ["cw", "ccw", "cw"],
      },
      {
        id: "moss",
        x: 530,
        glyph: "X",
        name: "Moss",
        seamPattern: ["ccw", "ccw", "cw"],
      },
      {
        id: "moonflower",
        x: 690,
        glyph: "+",
        name: "Moonflower",
        seamPattern: ["cw", "ccw", "cw"],
      },
    ],
    pattern: ["willow", "moss", "clover", "moonflower"],
    spools: [
      { x: 250, amount: 2 },
      { x: 455, amount: 2 },
      { x: 610, amount: 2 },
    ],
    obstacles: [
      { x: 235, y: 392, width: 38, height: 28 },
      { x: 418, y: 398, width: 43, height: 22 },
      { x: 600, y: 390, width: 38, height: 30 },
    ],
  },
];

export const THREAD_PER_SECTION = 1;
export const WORLD = {
  width: 800,
  height: 500,
  groundY: 420,
  playTop: 124,
  startX: 48,
  exitX: 755,
};

// These bounds match the shared station and pylon structures in the scene.
const STRUCTURE_COLLIDERS = [
  { x: 32, y: 293, width: 96, height: 47 },
  { x: 48, y: 337, width: 7, height: 33 },
  { x: 105, y: 337, width: 7, height: 33 },
  { x: 671, y: 205, width: 96, height: 47 },
  { x: 687, y: 249, width: 7, height: 33 },
  { x: 744, y: 249, width: 7, height: 33 },
  { x: 252, y: 247, width: 52, height: 18 },
  { x: 261, y: 254, width: 34, height: 100 },
  { x: 497, y: 214, width: 52, height: 18 },
  { x: 506, y: 221, width: 34, height: 133 },
];

const cableY = (x) => {
  const progress = (x - 77) / (728 - 77);
  return 278 - progress * 88 - Math.sin(progress * Math.PI) * 9;
};
const CABLEWAY_COLLIDERS = [];
const CABLE_SEGMENTS = 32;
// The upper tram cables are solid; the foreground seam cable remains passable.
for (let index = 0; index < CABLE_SEGMENTS; index += 1) {
  const x1 = 77 + ((728 - 77) * index) / CABLE_SEGMENTS;
  const x2 = 77 + ((728 - 77) * (index + 1)) / CABLE_SEGMENTS;
  const y1 = cableY(x1);
  const y2 = cableY(x2);
  [0, 10].forEach((offset) => {
    CABLEWAY_COLLIDERS.push({
      x: x1,
      y: Math.min(y1, y2) + offset - 2,
      width: x2 - x1,
      height: Math.abs(y2 - y1) + 4,
    });
  });
}

export function getLevelColliders(level) {
  const bobbinColliders = level.sheaves.map((sheave) => ({
    x: sheave.x - 21,
    y: level.sheaveY - 21,
    width: 42,
    height: 44,
  }));
  return [
    ...level.obstacles,
    ...STRUCTURE_COLLIDERS,
    ...CABLEWAY_COLLIDERS,
    ...bobbinColliders,
  ];
}
