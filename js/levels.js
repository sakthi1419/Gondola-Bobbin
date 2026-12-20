export const LEVELS = [
  {
    name: "Fern & Feather",
    subtitle: "Thread the old mountain tramway",
    initialThread: 6,
    threadCapacity: 9,
    lowThreadThreshold: 3,
    timeLimit: 180,
    sheaves: [
      {
        id: "brook",
        x: 190,
        glyph: "O",
        name: "Brook",
        seamPattern: ["cw", "ccw", "cw"],
      },
      {
        id: "fern",
        x: 390,
        glyph: "V",
        name: "Fern",
        seamPattern: ["ccw", "cw", "ccw"],
      },
      {
        id: "pine",
        x: 595,
        glyph: "X",
        name: "Pine",
        seamPattern: ["cw", "cw", "ccw"],
      },
    ],
    pattern: ["fern", "brook", "pine"],
    spools: [
      { x: 300, amount: 2 },
      { x: 515, amount: 2 },
    ],
    obstacles: [
      { x: 278, y: 391, width: 42, height: 29 },
      { x: 478, y: 399, width: 35, height: 21 },
      { x: 675, y: 390, width: 48, height: 30 },
    ],
  },
  {
    name: "Moss & Moonflower",
    subtitle: "Keep the valley's night-blooming line aloft",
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
// The upper tram cables are solid; the foreground seam cable at y=385 is passable.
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
    y: 364,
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
