# Gondola Bobbin

**Game ID:** G0974

A small, dependency-free 2D alpine puzzle game built with HTML5 Canvas, CSS, and vanilla JavaScript modules.

## Run

Serve the project directory with any static web server (ES modules are not reliably loaded from `file://`). For example, run `python -m http.server` in the project directory, then open `http://localhost:8000`. No build step or external assets are required.

## Controls

- **W / A / S / D** or **Arrow keys**: move
- **Space**: hop
- **E**: activate and wind the next bobbin in the seam pattern
- **Enter**: start or continue
- **R**: restart the current level

Collect thread spools, follow the seam pattern shown at the top, and wind each cable sheave in order. Ride through both snowy mountain levels to finish the game.

## Project structure

- `index.html` — accessible game shell and canvas
- `style.css` — responsive layout and visual styling
- `js/main.js` — canvas setup and animation loop
- `js/game.js` — game state, input, scoring, and rendering
- `js/entities.js` — player movement and collision helpers
- `js/levels.js` — level and puzzle data
- `assets/leaf.svg` — local game icon
