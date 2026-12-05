# Big Fish

A deep-time eat-or-be-eaten game for iPhone and desktop browsers. Swim through
three eras of early ocean life, eat creatures smaller than you, avoid the bigger
ones, and survive each era's boss predator. Every creature has a short,
real-science fact, and everything you find goes into your Field Guide.

Play it at https://abmoll.github.io/deep-time/big-fish/ (add it to the iPhone
Home Screen for full screen).

## How it plays

- **Levels** (`js/levels.js`)
  1. **The Cambrian Explosion, 510 Mya.** You are *Pikaia*. Prey: plankton,
     *Hallucigenia*, trilobites. Hunters: *Anomalocaris*, *Opabinia*, big
     trilobites. Goal: 100 points, then the boss.
  2. **The Age of Fishes, 415 Mya.** You are *Guiyu oneiros*, one of the
     oldest known bony fishes (Late Silurian, about 423 Mya, a little older
     than the level). Prey: *Doryaspis* (a jawless fish with a saw-toothed
     rostrum), *Materpiscis* (a small placoderm, the oldest known live birth),
     and *Gemuendina* (a flat, ray-shaped placoderm). Threats: orthocone
     nautiloids (straight-shelled cephalopods) and *Bothriolepis* (an armored
     antiarch with jointed, crab-leg-like fins). *Bothriolepis* and
     *Materpiscis* are somewhat later Devonian animals, included for interest.
     Goal: 100 points, then the boss.
  3. **Late Devonian, 375 Mya.** You are *Tiktaalik*. Others: *Cephalaspis*,
     eurypterids, *Dunkleosteus*. This is the last level. At 150 points the boss
     comes. Survive it to win, then keep swimming for a high score.
- Goals count the points earned in the current level. Your score carries over
  between levels.
- **Bosses.** When you reach the goal, a giant era predator hunts you for 20
  seconds: *Anomalocaris* (Cambrian), *Pterygotus* (a giant sea scorpion, Age of
  Fishes), or *Dunkleosteus* (Late Devonian). A boss cannot be eaten. A touch
  costs a life, and then the boss backs off briefly. While the boss is out, no
  new regular hunters appear. Survive the chase for +50 points and the next
  level.
- **Power-ups.** A glowing pickup drifts in about every 22 to 36 seconds:
  - ⚡ Speed burst: 6 s, 45% faster.
  - 🛡 Shield: 7 s. Hunters and bosses bounce off.
  - 🧲 Prey magnet: 8 s. Nearby smaller creatures are pulled to you.

  Active timers show at the top left.
- **Dash.** A short burst of speed. You can't be caught during the dash. The
  cooldown is 2.6 s and is shown on the Dash button.
- **Lives.** You start with 3, and lose one when something bigger catches you.
  You earn +1 for beating your best score, and +1 on your next swim for a right
  quiz answer at game over. Losing all lives restarts at Level 1.
- **Extras.** Eating fast (a frenzy) makes you grow faster. Rare golden bonus
  fish are worth +25.
- **Names.** The first time you eat each creature in a run, a short name
  pop-up appears. The full fact stays in the Field Guide.
- **Era cards.** The card for each era shows once per day. On later visits that
  day, a short banner shows instead.
- **Field Guide.** A collection book of every creature you have eaten or met
  (been caught by, or chased by as a boss), with its drawing and fact. Creatures
  you haven't found show only their name over a dark silhouette. Open it from the start
  screen, from game over, or with the book button during play, which pauses the
  game.

## Controls

| | Touch (iPhone) | Desktop |
|---|---|---|
| Swim | Touch anywhere and push (floating joystick) | Arrow keys or WASD (mouse drag also works) |
| Dash | Double-tap, or the **Dash** button (bottom right) | Space or Shift, or click **Dash** |
| Field Guide / pause | Book button (bottom left) | Book button; Esc closes |

## Files

- `index.html`: the page, overlays (start, game over, era card, Field Guide),
  the HUD, and the Dash and Guide buttons. Scripts use a `?v=N` cache-bust,
  which you bump on every publish.
- `css/style.css`: layout, HUD, cards, Field Guide, and buttons.
- `js/fish.js`: the creature model and vector drawings for every species.
- `js/levels.js`: the eras, with goals, bosses, era-card text, and the
  timeline span.
- `js/facts.js`: species facts (`BigFish.FACTS`), `factKey`, and the game-over
  quiz.
- `js/input.js`: the floating joystick, keys, and dash input (double-tap,
  Space/Shift).
- `js/game.js`: the game loop, spawning, chase, eating, lives, levels, bosses,
  power-ups, dash, and canvas drawing.
- `js/guide.js`: Field Guide data, storage, and rendering.
- `js/main.js`: wires the page to the game (HUD, cards, quiz, toasts, Field
  Guide, Dash button, saved progress).

It is plain HTML5 canvas and JavaScript, with no build step and no
dependencies.

## Run locally

```sh
cd big-fish
python3 -m http.server 8000
# open http://localhost:8000/  (add ?level=2 or ?level=3 to jump to a level)
```

## Saved data (localStorage)

| Key | What it holds |
|---|---|
| `bigfish.best` | Best score |
| `bigfish.maxLevel` | Highest level reached today. App opens later that day resume here |
| `bigfish.maxLevelDay` | Local date for `maxLevel`. The first game of a new day starts at Level 1 |
| `bigfish.eraSeen` | `{ levelId: date }`, so each era card shows once per day |
| `bigfish.levelVersion` | One-time migration marker from when the Cambrian level was added |
| `bigfish.quizlife` | `'1'` when a correct quiz answer earned a life for the next swim |
| `bigfish.fieldGuide` | `{ speciesKey: { n: timesFound, first: 'YYYY-MM-DD' } }` for the Field Guide. Old `fish:1` to `fish:5` keys from before v28 are removed on read |
