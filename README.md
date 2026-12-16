# Doodlecade

**Draw it. Say the rules. Play it.**

Doodlecade turns a rough sketch into a playable arcade game. Draw a maze, describe the rules in one sentence (or say them out loud), and instantly play the game you just invented — then share it with a single link. Replay and share links reproduce the **exact same level**, seed included.

Built for the **Product Hunt GPT-6.3 Astra Challenge** (launch: December 18, 2026).

> **Honest model note (2026-12-16 evening):** GPT-6.3 Astra was live-tested via Jarvis on 2026-12-16 and returned paused supply (switch to gpt-6-astra), so this build does **not** claim "Built with GPT-6.3 Astra" yet. A GPT-6.1 Sol P1 review was run the same evening (`review-sol-20261216.md`) and its top items shipped: editable templates, a deterministic daily challenge, and share card / copy-result. The 6.3 claim waits for a successful live 6.3 run.

## How to play

1. **Draw the maze** — mouse or touch. Cyan lines become walls, red "danger lines" hurt; where they overlap, the wall wins. Eraser (drag to erase), clear, and a one-click example maze are included.
2. **Say the rules** — type or use the microphone button (browser speech recognition, with text fallback). Understood rules include:
   - Star count: "collect 5 stars" — including "0 stars" / "no stars"
   - Enemies: "avoid 2 enemies" (patrolling 👾 that send you back to start) — including "no enemies"
   - Danger lines: "don't touch the red lines" turns them on; "no red lines" turns them off
   - Key & exit: "get the key to open the door" (the door *is* the exit; "no key" leaves it open)
   - Speed: "fast" / "slow and relaxing" — player and enemy speeds change separately; "not fast" stays normal
   - Chinese rules work too, e.g. "收集3颗星星，别碰红线，慢一点"
   - Anything not supported yet (flying enemies, gravity, jumping…) is called out on the page instead of being silently ignored, and the page lists exactly which rules were recognized and what actually landed in the level.
3. **Play & share** — hold WASD / arrow keys / on-screen touch buttons to move continuously. Collect every star, grab the key if required, reach the 🏁. The timer starts on your first move and freezes when you win. **Replay** restarts the identical level, **Shuffle** keeps your sketch and rules but re-rolls the layout, and the share link encodes the full level snapshot (sketch + rules + seed) in the URL hash — anyone opening it plays your exact level. Editing after generating shows an "unapplied changes" warning; the game and link keep showing the generated version until you press "Make my game" again.

Every doodle stays playable and beatable: stars, key and enemies are placed only where you can reach them without crossing a danger line or the locked exit, and if a sketch walls off the goal, Doodlecade carves a guaranteed path and tells you how many cells it changed.

## Run locally

No build step, no dependencies, no API key, no backend.

```bash
cd doodlecade
python3 -m http.server 8000
# open http://127.0.0.1:8000/index.html
```

Or simply open `index.html` in a browser (share links and microphone work best over http/https).

- **Templates & daily challenge** — Spiral / Zigzag / Fortress templates load as editable sketches (erase or draw over them); **Today's challenge** gives everyone the same maze, rules and seed for that date. **Download share card** exports a PNG with the level and your result; **Copy result** copies your time/hits plus the exact-level link.

## Tests

```bash
node test.js   # 23 tests over the pure logic extracted from index.html
```

Coverage includes negation/zero rules (`no enemies`, `0 stars`, `not fast`, `no key`), safe-reachable placement, same-seed identical layouts, share-link round-trip reproducing walls and layout, enemy collision in both directions, invulnerability, locked exit, the frozen win timer, all templates building beatable levels, and the daily challenge being deterministic per date.

## Tech

Single static `index.html` with inline CSS/JS:

- Sketch strokes are rasterized onto a 24×16 grid (segment-to-cell distance) to build maze walls and hazard cells; walls take priority over hazards.
- A rule compiler (`compileRules → validateConfig`) turns natural language into a validated config — stars / enemies / hazards / key-exit / separate player & enemy speeds — and reports recognized vs. unsupported rules.
- Flood-fill safe-reachability (hazards and the locked exit blocked) guarantees a solvable level and safe placement of stars, key, and enemies.
- Each generated game is an immutable snapshot (`gameSpec`: seed + simplified strokes + rule text + config); replay, shuffle and sharing all consume it.
- Share links are base64url-encoded JSON of that snapshot in the URL hash — no server storage.

## Roadmap: GPT-6.3 Astra

This MVP proves the loop with deterministic parsing. The Astra version uses the model's simultaneous vision + audio:

- **Watch the sketch**: Astra interprets the drawing semantically — a river becomes water physics, a castle becomes the goal, a scribbled dragon becomes a boss — instead of treating every line as a wall.
- **Listen to the rules**: spoken rules with nuance ("make it spooky, gravity flips when I grab a star") become a structured game config: theme, characters, physics, win/lose conditions.
- **Generate, don't just parse**: Astra outputs a validated game config (grid, entities, mechanics, art direction) that the same lightweight engine renders instantly, keeping the 30-second draw → say → play loop.

## Known limitations (MVP)

- Rule parsing is keyword-based; only the rule types listed above are understood (unsupported ones are reported on the page).
- Enemies patrol horizontally; no pathfinding AI yet.
- Voice input depends on browser support (`webkitSpeechRecognition`, best in Chrome); text input always works.
- Very dense sketches get simplified by grid rasterization and the guaranteed-path carve.
- Not deployed yet, and no Product Hunt page has been created.
