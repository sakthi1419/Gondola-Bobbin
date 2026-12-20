# Gondola Bobbin

**Game ID:** G0974

A small, dependency-free 2D alpine puzzle game built with HTML5 Canvas, CSS, and vanilla JavaScript modules.

Fern & Feather is the calm beginner stage: one Fern bobbin, one spool along the route, no snow obstacles, and a guided three-section seam.

The mountain-themed main menu opens on launch. Play Game starts Level 1; Level Selection lets you replay unlocked routes; How to Play explains the controls and puzzle systems; Settings saves the default Level 2 difficulty and independent music/effects mute choices. Level 2 unlocks after a Level 1 victory and the unlock is saved in browser localStorage. Press M during gameplay to return to the menu.

Peaceful, synthesized mountain music and gameplay sound effects use the browser's built-in Web Audio API, so no external audio files or dependencies are needed. Start the game or interact with the menu to enable audio playback; music and sound effects can be muted independently from Settings. Canvas transitions, thread highlights, subtle cable and gondola sway, animated worker movement, snow glints, and gameplay particles provide additional visual feedback.

## Run

Serve the project directory with any static web server (ES modules are not reliably loaded from `file://`). For example, run `python -m http.server` in the project directory, then open `http://localhost:8000`. No build step or external assets are required.

## Controls

- **W / A / S / D** or **Arrow keys**: move
- **Space**: hop
- **Hold E** or **click and hold a bobbin**: wind the next bobbin in the seam pattern
- **Click a bobbin**: select it; **drag while winding** to position the visible thread strand
- **Shift + E** or **right-click and hold a bobbin**: reverse winding direction
- **Enter**: start or continue
- **1 / 2 / 3**: choose Story / Advanced / Expert on Level 2's intro
- **M**: return to the main menu
- **P** or **Escape**: pause or resume (the countdown stops while paused)
- **R**: immediately restart the current level

Each level has a limited thread capacity (4 units in Fern & Feather, difficulty-dependent in Moss & Moonflower). Fern & Feather begins with 2 thread and has one +2 spool along the route; collect it before selecting Fern, then follow the visible clockwise/counter-clockwise targets. Moss & Moonflower has three selectable presets on its intro: Story (5 minutes, 12-unit capacity, gentler wind), Advanced (4 minutes, 10-unit capacity), and Expert (3 minutes 30 seconds, 8-unit capacity and stronger gust effects). Expert starts with 4 thread and has three +4 spools, so every unit is needed for the four four-section seams. All modes preserve the same four-node puzzle and gear-linked seam directions.

Moss & Moonflower connects four neighboring bobbins with 1:1 gears that transfer momentum and counter-rotate adjacent rings. The route HUD tracks each node's section count, highlights the active node, and shows the selected difficulty. Complete nodes in stitch order; each correctly wound section consumes one thread unit, and every node replenishes momentum for the next linked ring. Collect the first spool before winding, then restock between nodes. Release and wind again for each section. Crosswinds shift direction, sway cables, push the worker, and slow winding; reposition during strong gusts. Completing every required seam before the thread runs out wins the route. Running out of thread mid-route or reaching zero time shows a game-over screen with the level, score, and route progress.

Victory screens show the completed level and score bonus; the final victory shows the total score. Press **Enter** to continue or start a new game, and press **R** to instantly replay the current level. Restarting restores the player's start position, thread and spool supply, bobbin and gear state, wind cycle, timer, and puzzle progress while preserving score earned in earlier levels.

The HUD shows the 5-minute timer for Fern & Feather and the selected timer for Moss & Moonflower. The advanced second route has a moonlit, aurora-lit mountain setting, an additional cable support, moving gondolas, and animated mechanical links. Changing crosswinds push the worker, sway the cables, and slow bobbin winding; watch the wind and cable-stability meters and brace close during gusts. Time pauses with the game; if it reaches zero, retry the level with Enter or R.

The worker collides with snow obstacles, bobbin wheels, tramway stations, pylon supports, and the overhead tram cables. Move within range to wind a bobbin; spools are collected by touching them.

## Project structure

- `index.html` — accessible game shell and canvas
- `style.css` — responsive layout and visual styling
- `js/main.js` — menu navigation, saved unlocks/settings, and animation loop
- `js/audio.js` — synthesized background music and sound effects
- `js/game.js` — game state, input, scoring, and rendering
- `js/entities.js` — player movement and collision helpers
- `js/levels.js` — level and puzzle data
- `assets/leaf.svg` — local game icon
