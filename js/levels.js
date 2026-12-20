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
    subtitle: "Cross the moonlit ridge's four linked sheave rings",
    instruction: "Watch the wind; collect each spool and follow the gear-linked seam directions.",
    cloudDrift: 1,
    requiresSpoolBeforeWinding: true,
    difficultySettings: {
      default: "advanced",
      presets: [
        {
          id: "story",
          label: "Story",
          summary: "5:00 · 12 thread · light wind",
          timeLimit: 300,
          initialThread: 8,
          threadCapacity: 12,
          lowThreadThreshold: 5,
          windIntensity: 0.65,
          playerForceMultiplier: 0.8,
          cableSwayMultiplier: 0.8,
          windingDragMultiplier: 0.65,
          mechanismDragMultiplier: 0.75,
        },
        {
          id: "advanced",
          label: "Advanced",
          summary: "4:00 · 10 thread · crosswinds",
          timeLimit: 240,
          initialThread: 6,
          threadCapacity: 10,
          lowThreadThreshold: 4,
          windIntensity: 1,
          playerForceMultiplier: 1,
          cableSwayMultiplier: 1,
          windingDragMultiplier: 1,
          mechanismDragMultiplier: 1,
        },
        {
          id: "expert",
          label: "Expert",
          summary: "3:30 · 8 thread · fierce gusts",
          timeLimit: 210,
          initialThread: 4,
          threadCapacity: 8,
          lowThreadThreshold: 4,
          windIntensity: 1.18,
          playerForceMultiplier: 1.2,
          cableSwayMultiplier: 1.25,
          windingDragMultiplier: 1.35,
          mechanismDragMultiplier: 1.25,
        },
      ],
    },
    environment: {
      theme: "moonlit-ridge",
      extraPylons: [400],
      cabinPhases: [0.12, 0.72, 1.35],
      palette: {
        skyTop: "#14294c",
        skyMid: "#536c8d",
        skyBottom: "#ccd9df",
        moon: "#f7efcf",
        farMountain: "#657d9c",
        nearMountain: "#405979",
        snow: "#edf2f2",
        groundTop: "#e4ecee",
        groundMid: "#bdccd9",
        groundBottom: "#8199b3",
      },
      crosswind: {
        directionRate: 0.28,
        gustRate: 0.76,
        strongThreshold: 0.72,
        playerForce: 120,
        cableSway: 14,
        windingDrag: 0.32,
        radiusPenalty: 18,
        mechanismDrag: 0.2,
      },
    },
    mechanicalLinks: [
      { from: "willow", to: "clover", direction: -1, speedRatio: 1 },
      { from: "clover", to: "moss", direction: -1, speedRatio: 1 },
      { from: "moss", to: "moonflower", direction: -1, speedRatio: 1 },
    ],
    playerStart: { x: 48, groundY: 420 },
    boundaries: { left: 8, right: 792, top: 124, bottom: 420 },
    sheaveY: 385,
    spoolY: 398,
    initialThread: 6,
    threadCapacity: 10,
    lowThreadThreshold: 4,
    timeLimit: 240,
    sheaves: [
      {
        id: "willow",
        x: 160,
        glyph: "V",
        name: "Willow",
        seamPattern: ["ccw", "cw", "ccw", "cw"],
      },
      {
        id: "clover",
        x: 345,
        glyph: "O",
        name: "Clover",
        seamPattern: ["ccw", "cw", "cw", "cw"],
      },
      {
        id: "moss",
        x: 530,
        glyph: "X",
        name: "Moss",
        seamPattern: ["ccw", "ccw", "cw", "cw"],
      },
      {
        id: "moonflower",
        x: 690,
        glyph: "+",
        name: "Moonflower",
        seamPattern: ["ccw", "cw", "ccw", "cw"],
      },
    ],
    pattern: ["willow", "clover", "moss", "moonflower"],
    spools: [
      { x: 120, amount: 4 },
      { x: 300, amount: 4 },
      { x: 480, amount: 4 },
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
  const extraPylonColliders = [];
  const extraPylons = level.environment ? level.environment.extraPylons || [] : [];
  extraPylons.forEach((x) => {
    const supportY = cableY(x);
    extraPylonColliders.push(
      { x: x - 26, y: supportY + 4, width: 52, height: 8 },
      { x: x - 17, y: supportY + 11, width: 34, height: 354 - supportY - 11 },
    );
  });
  return [
    ...level.obstacles,
    ...STRUCTURE_COLLIDERS,
    ...extraPylonColliders,
    ...CABLEWAY_COLLIDERS,
    ...bobbinColliders,
  ];
}
