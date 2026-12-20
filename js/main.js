import { Game } from "./game.js";

const canvas = document.querySelector("#game");
const context = canvas.getContext("2d");

if (!context) {
  throw new Error("Gondola Bobbin needs a browser with HTML5 Canvas support.");
}

const game = new Game(canvas, context);
let previousTime = 0;

function frame(timestamp) {
  const elapsed = previousTime === 0 ? 0 : (timestamp - previousTime) / 1000;
  previousTime = timestamp;
  game.update(Math.min(elapsed, 1 / 30));
  game.render();
  requestAnimationFrame(frame);
}

window.addEventListener("keydown", (event) => game.handleKeyDown(event));
window.addEventListener("keyup", (event) => game.handleKeyUp(event));
window.addEventListener("blur", () => game.clearKeys());
canvas.addEventListener("pointerdown", (event) => {
  canvas.focus();
  game.handlePointerDown(event);
});
canvas.addEventListener("pointermove", (event) => game.handlePointerMove(event));
canvas.addEventListener("pointerleave", () => game.handlePointerLeave());
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("pointerup", (event) => game.handlePointerUp(event));
window.addEventListener("pointercancel", (event) => game.handlePointerUp(event));

requestAnimationFrame(frame);
