# Big Fish

A portrait fish game for iPhone Safari. You are the gold fish. Tilt the phone to swim, and eat anyone smaller than you. Bigger fish are only scenery in this stage.

Stage 1 is a static page: `index.html`, one stylesheet, and a few plain scripts. There is no build step and no game server. GitHub Pages, or any other static host, is enough.

## Run it

From this folder:

```bash
python3 -m http.server 8741
```

Open http://127.0.0.1:8741

Opening `index.html` directly also works on a desktop browser. Arrow keys and click-drag are the controls there.

On an iPhone, motion sensors are only available in a secure context. Use HTTPS (GitHub Pages) or Safari pointed at this machine's `localhost`. A plain `http://` address on the local network will not show the tilt prompt.

## Play

1. Tap **Tap to start**. On iOS 13 and later, Safari asks to use motion and orientation. The prompt has to come from that tap.
2. Allow it, then tilt. Left and right follow the phone. Tip the top away from you to rise, and back toward you to dive. A few degrees of dead zone and a short smoothing filter keep the fish from shivering. The pose you are holding when play starts is "stop." That mapping lives in `js/input.js` (`_updateTilt`) if a real phone feels backwards.
3. Swim into a smaller fish to eat it. You grow a little and the score goes up. A smaller fish starts just to your left, so the first bite can happen if you hold still. Bright fish are smaller than you. Warm-colored fish are larger, and they do not hurt you yet.
4. If you deny the sensor prompt, or the browser has no gyroscope, drag on the water or use the arrow keys. WASD works too.

The fish stays inside the screen, including the area clear of the notch and the home indicator. The page does not scroll, zoom, or bounce while you play.

## What stage 1 covers

- Full-screen canvas and an ocean background, meant to be held in portrait
- Vector fish (body, tail, fin, eye) that face the way they are swimming
- Tilt steering through `DeviceOrientationEvent`, with the iOS permission call, smoothing, and a dead zone
- Keyboard and touch-drag fallback when tilt is denied or missing
- Eating smaller fish, a small growth step, a score, and a HUD

## Not in this stage

Larger fish do not chase or bite. There is no game over. Later stages can replace `js/input.js` or the rules in `js/game.js` without rewriting the drawing in `js/fish.js`.

## Files

- `index.html` — page, viewport lock, start overlay, HUD
- `css/style.css` — full-screen layout
- `js/fish.js` — fish data and vector drawing
- `js/input.js` — tilt, keys, and drag
- `js/game.js` — spawning, movement, eating, rendering
- `js/main.js` — wires the page to the game
