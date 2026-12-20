# Gondola Bobbin

**Game ID:** G0974

A dependency-free 2D alpine puzzle game made with HTML5 Canvas, CSS, and vanilla JavaScript modules.

## Run

Serve this directory with a static web server; browser modules do not reliably run directly from `file://`.

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000`. No build step or external packages are required.

## Objective

Repair the mountain tramway by winding every bobbin's seam in the displayed order and direction before the timer expires or thread runs out. Each completed seam section consumes one thread unit. Incorrect directions do not advance the pattern. Release the winding control between sections, and touch spool stations to collect more thread.

- **Level 1 — Fern & Feather:** A calm introduction. Collect the +2 spool, then complete Fern's three-section **CW → CCW → CW** seam. The level starts with 2 thread and has a 4-unit capacity.
- **Level 2 — Moss & Moonflower:** Complete the four linked nodes in order: Willow, Clover, Moss, and Moonflower. Each has a four-section seam. Collect the three +4 spools, match each target, and manage the changing crosswinds. Neighboring gears counter-rotate and carry momentum between nodes.

Choose **Story**, **Advanced**, or **Expert** for Level 2. Story allows 5 minutes with a 12-unit capacity; Advanced allows 4 minutes with a 10-unit capacity; Expert allows 3 minutes 30 seconds with an 8-unit capacity and stronger wind. Level 2 unlocks after winning Level 1 and the unlock is saved in browser storage.

Complete every required seam to win. Running out of thread before the route is complete or reaching zero time ends the run. Victory and game-over screens show the route and score; Level 1 victory unlocks Level 2.

## Controls

- **W / A / S / D** or **Arrow keys:** Move
- **Space:** Hop
- **Click a bobbin:** Select it
- **Hold E** or **left-click and hold a bobbin:** Wind clockwise
- **Shift + E** or **right-click and hold a bobbin:** Wind counter-clockwise
- **Drag while winding:** Reposition the visible thread strand
- **Enter:** Start, continue to Level 2, or retry after failure
- **1 / 2 / 3:** Select Story / Advanced / Expert on Level 2's intro
- **P** or **Escape:** Pause or resume; the timer stops while paused
- **R:** Restart the current level immediately
- **M:** Return to the main menu

## Audio and presentation

Peaceful background music and gameplay sound effects are synthesized with the browser's Web Audio API. Interact with the menu or start a level to enable playback. Settings lets you mute music and sound effects independently; both choices are saved. The game also includes animated pixel-art characters, thread and gear effects, moving gondolas, cable sway, wind particles, transitions, and a responsive 800 × 500 canvas. CSS transitions respect the system's reduced-motion preference.

## Project structure

- `index.html` — accessible game shell, menu, and canvas
- `style.css` — responsive layout and menu styling
- `js/main.js` — menu navigation, saved settings, and animation loop
- `js/audio.js` — synthesized music and sound effects
- `js/game.js` — game state, input, scoring, and rendering
- `js/entities.js` — player movement and collision helpers
- `js/levels.js` — level, difficulty, and puzzle data
- `assets/leaf.svg` — local game icon
