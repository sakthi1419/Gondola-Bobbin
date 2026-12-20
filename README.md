# Gondola Bobbin

**Game ID:** G0974

A small, dependency-free 2D alpine puzzle game built with HTML5 Canvas, CSS, and vanilla JavaScript modules.

Fern & Feather is the calm beginner stage: one Fern bobbin, one spool along the route, no snow obstacles, and a guided three-section seam.

## Run

Serve the project directory with any static web server (ES modules are not reliably loaded from `file://`). For example, run `python -m http.server` in the project directory, then open `http://localhost:8000`. No build step or external assets are required.

## Controls

- **W / A / S / D** or **Arrow keys**: move
- **Space**: hop
- **Hold E** or **click and hold a bobbin**: wind the next bobbin in the seam pattern
- **Click a bobbin**: select it; **drag while winding** to position the visible thread strand
- **Shift + E** or **right-click and hold a bobbin**: reverse winding direction
- **Enter**: start or continue
- **P** or **Escape**: pause or resume (the countdown stops while paused)
- **R**: immediately restart the current level

Each level has a limited thread capacity (4 units in Fern & Feather, 10 in Moss & Moonflower). Fern & Feather begins with 2 thread and has one +2 spool along the route; collect it before selecting Fern, then follow the visible clockwise/counter-clockwise targets. Moss & Moonflower begins with 6 thread, has three +4 spool stations, and connects four neighboring bobbins with four-section seam patterns. Its 1:1 gear links transfer momentum and counter-rotate adjacent rings; later bobbin targets begin in the incoming gear direction. Collect the first spool before winding, then follow the route and restock between bobbins. Every correctly wound section consumes one thread unit; release and wind again for each section. If the thread runs out before the seam is complete, the level fails and can be retried with Enter or R. Completing Fern's three sections displays a victory screen.

The HUD shows a 5-minute timer for Fern & Feather and a 4-minute timer for Moss & Moonflower. The advanced second route has a moonlit, aurora-lit mountain setting, an additional cable support, moving gondolas, and animated mechanical links. Changing crosswinds push the worker, sway the cables, and slow bobbin winding; watch the wind and cable-stability meters and brace close during gusts. Time pauses with the game; if it reaches zero, retry the level with Enter or R.

The worker collides with snow obstacles, bobbin wheels, tramway stations, pylon supports, and the overhead tram cables. Move within range to wind a bobbin; spools are collected by touching them.

## Project structure

- `index.html` — accessible game shell and canvas
- `style.css` — responsive layout and visual styling
- `js/main.js` — canvas setup and animation loop
- `js/game.js` — game state, input, scoring, and rendering
- `js/entities.js` — player movement and collision helpers
- `js/levels.js` — level and puzzle data
- `assets/leaf.svg` — local game icon
