# Big Fish

A small fish game for a phone browser, in portrait or landscape. You are the gold fish. Touch anywhere and push to swim, eat anyone smaller than you, and stay away from the ones that are bigger.

The page is static: `index.html`, one stylesheet, and a few plain scripts. There is no build step and no game server. GitHub Pages, or any other static host, is enough.

## Run it

From this folder:

```bash
python3 -m http.server 8741
```

Open http://127.0.0.1:8741

Opening `index.html` directly also works on a desktop browser. Click and drag there, or use the arrow keys.

## Play

1. The ocean is already moving behind the title. Tap **Tap to start**. You cannot be eaten for about two seconds.
2. Touch anywhere and push. A joystick appears under your thumb. The fish swims the way you push, faster as the knob moves out, and glides to a stop when you let go. Arrow keys and WASD do the same on a desktop.
3. Swim into a smaller fish to eat it. You grow a little and the score goes up. Smaller fish edge away when you get close. The best score stays on this device and lights up when you pass it.
4. You start with three lives, shown as small fish by the score. A bigger fish that catches you spends one life and drops you back in open water, blinking, with your size and score kept. The last life ends the run. The first time a run passes a saved best (when you already had one), you gain an extra life.
5. At 150 points the age changes. Level 1 is the Age of Fishes, 415 million years ago. Level 2 is the Late Devonian, 375 million years ago: you are a Tiktaalik, and the water holds armored fish and sea scorpions. **Tap to restart** begins again at Level 1 with three lives.

The fish stays inside the screen, including the area clear of the notch and the home indicator. The page fills the viewport, does not scroll, and does not zoom or bounce.

## What this round covers

- Full-viewport canvas in portrait and landscape, sized with the device pixel ratio
- Smaller fish, so most of the screen is open water
- A few drawn species: tapered bodies, tails, fins, an eye, shading, and a wagging tail
- Left-facing fish are mirrored, with only a slight pitch, so none swim upside down
- A floating joystick, plus arrow keys and WASD
- Bigger fish chase and can end the game; smaller fish flee a little

## Files

- `index.html` — page, viewport lock, start and game-over overlays, HUD
- `css/style.css` — full-viewport layout
- `js/fish.js` — fish data and vector drawing
- `js/input.js` — joystick, arrow keys, and WASD
- `js/game.js` — spawning, chase, eating, game over
- `js/main.js` — wires the page to the game
