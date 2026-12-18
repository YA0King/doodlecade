"use strict";
// Node tests for Doodlecade's pure logic, extracted from index.html via vm.
// Run: node test.js
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const m = html.match(/<script>([\s\S]*)<\/script>/);
assert(m, "script block found");
new vm.Script(m[1]); // syntax check (node --check equivalent for inline script)

const sandbox = { module: { exports: {} }, console, performance, btoa, atob };
sandbox.exports = sandbox.module.exports;
vm.createContext(sandbox);
vm.runInContext(m[1], sandbox);
const D = sandbox.module.exports;

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("ok - " + name);
}
function line(x1, y1, x2, y2, type) {
  const pts = [];
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 12));
  for (let i = 0; i <= n; i++) pts.push({ x: x1 + (x2 - x1) * i / n, y: y1 + (y2 - y1) * i / n });
  return { type: type || "wall", points: pts };
}
const example = () => [
  line(150, 30, 150, 330), line(150, 330, 360, 330), line(300, 90, 300, 450),
  line(450, 30, 450, 300), line(450, 300, 630, 300), line(570, 150, 570, 450),
  line(210, 180, 390, 180, "hazard"), line(90, 420, 240, 420)
];
const layout = (lv) => JSON.stringify({
  stars: lv.stars.map(s => [s.x, s.y]),
  key: lv.key && [lv.key.x, lv.key.y],
  enemies: lv.enemies.map(e => [e.x, e.y])
});

// --- P0-1: negation / zero rules ---
check("'no enemies' -> 0 enemies in config and level", () => {
  assert.strictEqual(D.compileRules("collect 3 stars, no enemies").config.enemies, 0);
  assert.strictEqual(D.buildLevel(example(), "collect 3 stars, no enemies", 42).enemies.length, 0);
});
check("'0 stars' -> 0 stars (not forced to 1)", () => {
  assert.strictEqual(D.compileRules("0 stars, avoid 1 enemy").config.stars, 0);
  assert.strictEqual(D.buildLevel(example(), "0 stars, avoid 1 enemy", 42).stars.length, 0);
});
check("'no stars' -> 0 stars", () => {
  assert.strictEqual(D.compileRules("no stars, just reach the flag").config.stars, 0);
});
check("'not fast' -> normal speed, player not sped up", () => {
  const c = D.compileRules("collect 3 stars, not fast").config;
  assert.strictEqual(c.speedLabel, "normal");
  assert.strictEqual(c.playerMoveMs, D.SPEEDS.normal.playerMoveMs);
  assert.ok(c.playerMoveMs > D.SPEEDS.fast.playerMoveMs);
});
check("'fast' speeds player AND enemy separately", () => {
  const c = D.compileRules("fast").config;
  assert.strictEqual(c.playerMoveMs, D.SPEEDS.fast.playerMoveMs);
  assert.strictEqual(c.enemyMoveMs, D.SPEEDS.fast.enemyMoveMs);
  assert.notStrictEqual(c.playerMoveMs, c.enemyMoveMs);
});
check("'no key' -> no key, no door", () => {
  const lv = D.buildLevel(example(), "collect 3 stars, no key", 42);
  assert.strictEqual(lv.rules.key, false);
  assert.strictEqual(lv.key, null);
  assert.strictEqual(lv.door, null);
});
check("key quest -> door merged with goal", () => {
  const lv = D.buildLevel(example(), "collect 3 stars, get the key to open the door", 42);
  assert.ok(lv.key, "key placed");
  assert.deepStrictEqual([lv.door.x, lv.door.y], [D.GOAL.x, D.GOAL.y]);
});
check("'don't touch the red lines' keeps hazards ON", () => {
  assert.strictEqual(D.compileRules("don't touch the red lines").config.hazard, true);
});
check("'no red lines' turns hazards OFF", () => {
  assert.strictEqual(D.compileRules("no red lines, collect 3 stars").config.hazard, false);
});
check("unsupported rule is reported, not silently dropped", () => {
  const r = D.compileRules("collect 3 stars, enemies can fly");
  assert.ok(r.unsupported.some(u => /fly/.test(u)), JSON.stringify(r.unsupported));
  assert.ok(r.recognized.some(u => /star/.test(u)));
});

// --- P0-2: safe placement, wall priority, actual counts ---
check("wall wins over hazard on overlap", () => {
  const { walls, hazards } = D.rasterize([line(150, 30, 150, 330, "wall"), line(150, 30, 150, 330, "hazard")]);
  for (const h of hazards) assert.ok(!walls.has(h), "hazard cell is also wall: " + h);
  assert.ok(walls.size > 0);
});
check("stars/key/enemies are safely reachable (no hazard crossing, locked exit blocked)", () => {
  for (const seed of [1, 7, 42, 123456, 0]) {
    const lv = D.buildLevel(example(),
      "collect 8 stars, avoid 3 enemies, don't touch the red lines, get the key to open the door", seed);
    const safe = D.safeReachable(lv.walls, lv.hazards, true);
    for (const s of lv.stars) assert.ok(safe.has(s.x + "," + s.y), `star safe seed=${seed}`);
    assert.ok(safe.has(lv.key.x + "," + lv.key.y), `key safe seed=${seed}`);
    for (const e of lv.enemies) assert.ok(safe.has(e.x + "," + e.y), `enemy safe seed=${seed}`);
    for (const s of lv.stars) assert.ok(!lv.hazards.has(s.x + "," + s.y));
    assert.strictEqual(lv.actual.stars, lv.stars.length);
    assert.strictEqual(lv.actual.enemies, lv.enemies.length);
  }
});
check("hazard wall across the map does not strand the key behind it", () => {
  // Full-height danger line: anything placed must be on the safe side or carved.
  const strokes = [line(360, 0, 360, 480, "hazard")];
  const lv = D.buildLevel(strokes,
    "collect 5 stars, don't touch the red lines, get the key to open the door", 99);
  const safe = D.safeReachable(lv.walls, lv.hazards, true);
  assert.ok(lv.key && safe.has(lv.key.x + "," + lv.key.y), "key safely reachable");
  for (const s of lv.stars) assert.ok(safe.has(s.x + "," + s.y), "star safely reachable");
});

// --- P0-3: snapshot / seed / share reproducibility ---
check("same seed -> identical layout; seed 0 is honoured", () => {
  const a = D.buildLevel(example(), "collect 5 stars, avoid 2 enemies, get the key", 0);
  const b = D.buildLevel(example(), "collect 5 stars, avoid 2 enemies, get the key", 0);
  assert.strictEqual(layout(a), layout(b));
  assert.strictEqual(a.seed, 0);
});
check("different seed -> (almost surely) different layout", () => {
  const a = D.buildLevel(example(), "collect 8 stars, avoid 3 enemies, get the key", 1);
  const b = D.buildLevel(example(), "collect 8 stars, avoid 3 enemies, get the key", 2);
  assert.notStrictEqual(layout(a), layout(b));
});
check("share encoding carries seed + config and reproduces the level", () => {
  const spec = { v: 1, seed: 424242, strokes: D.simplifyStrokes(example()),
    ruleText: "collect 5 stars, avoid 2 enemies, get the key to open the door",
    config: D.compileRules("collect 5 stars, avoid 2 enemies, get the key to open the door").config };
  const code = D.encodeShare(spec);
  const back = D.decodeShare(code);
  assert.strictEqual(back.seed, 424242);
  assert.strictEqual(back.config.stars, 5);
  const mine = D.buildLevel(spec.strokes, spec.config, spec.seed);
  const theirs = D.buildLevel(back.strokes, back.config, back.seed);
  assert.strictEqual(layout(mine), layout(theirs));
  assert.strictEqual(JSON.stringify([...mine.walls].sort()), JSON.stringify([...theirs.walls].sort()));
});

// --- P0-4: collision both ways, invulnerability, frozen win timer ---
check("walking INTO an enemy hurts", () => {
  const lv = D.buildLevel([], "collect 0 stars, avoid 1 enemy", 5);
  lv.enemies = [{ x: lv.player.x + 1, y: lv.player.y, dir: 1, tick: 0 }];
  lv.invulnerableUntil = 0;
  assert.strictEqual(D.tryMove(lv, 1, 0), "hit");
  assert.strictEqual(lv.hits, 1);
  assert.deepStrictEqual([lv.player.x, lv.player.y], [D.START.x, D.START.y]);
  assert.ok(lv.invulnerableUntil > performance.now(), "invulnerability window set");
});
check("enemy walking into player hurts, but not during invulnerability", () => {
  const lv = D.buildLevel([], "collect 0 stars, avoid 1 enemy", 5);
  lv.enemies = [{ x: lv.player.x - 1, y: lv.player.y, dir: 1, tick: 0 }];
  lv.invulnerableUntil = performance.now() + 10000;
  assert.strictEqual(D.stepEnemies(lv), null);
  assert.strictEqual(lv.hits, 0);
  lv.enemies = [{ x: lv.player.x - 1, y: lv.player.y, dir: 1, tick: 0 }];
  lv.invulnerableUntil = 0;
  assert.strictEqual(D.stepEnemies(lv), "hit");
  assert.strictEqual(lv.hits, 1);
});
check("locked exit blocks entry until key is taken", () => {
  const lv = D.buildLevel([], "collect 0 stars, get the key to open the door", 5);
  lv.player = { x: D.GOAL.x - 1, y: D.GOAL.y };
  assert.strictEqual(D.tryMove(lv, 1, 0), "door");
  lv.key.got = true; lv.door.open = true;
  assert.strictEqual(D.tryMove(lv, 1, 0), "win");
});
check("win timer freezes", () => {
  const lv = D.buildLevel([], "collect 0 stars, no enemies, no key", 5);
  lv.player = { x: D.GOAL.x - 1, y: D.GOAL.y };
  lv.startedAt = performance.now() - 5000;
  assert.strictEqual(D.tryMove(lv, 1, 0), "win");
  const frozen = lv.elapsedMs;
  assert.ok(frozen >= 5000 && frozen < 6000, "elapsed ~5s, got " + frozen);
  assert.strictEqual(D.tryMove(lv, -1, 0), "won");
  assert.strictEqual(D.elapsedMs(lv, performance.now() + 60000), frozen);
});
check("timer does not run before first move", () => {
  const lv = D.buildLevel([], "collect 3 stars", 5);
  assert.strictEqual(D.elapsedMs(lv), 0);
  D.tryMove(lv, 1, 0);
  assert.ok(lv.startedAt !== null);
});


// --- P1: templates & daily challenge ---
check("three templates + example all build beatable levels", () => {
  for (const name of ["spiral","zigzag","fortress","example"]) {
    const lv = D.buildLevel(D.templateStrokes(name),
      "collect 5 stars, avoid 2 enemies, don't touch the red lines, get the key to open the door", 7);
    assert.strictEqual(lv.actual.stars, 5, name+" stars");
    assert.ok(lv.key, name+" key");
    const safe = D.safeReachable(lv.walls, lv.hazards, true);
    assert.ok(safe.has(lv.key.x+","+lv.key.y), name+" key reachable");
  }
});
check("daily challenge is deterministic per date, differs across dates", () => {
  const a = D.dailyChallenge("2026-12-17"), b = D.dailyChallenge("2026-12-17");
  const c = D.dailyChallenge("2026-12-18");
  assert.strictEqual(a.seed, b.seed); assert.strictEqual(a.template, b.template);
  assert.notStrictEqual(a.seed, c.seed);
  const lv1 = D.buildLevel(a.strokes, a.ruleText, a.seed);
  const lv2 = D.buildLevel(b.strokes, b.ruleText, b.seed);
  assert.strictEqual(layout(lv1), layout(lv2));
});

// --- Sol review 2026-12-18 regressions ---
check("two-digit star counts are not zeroed (10/20 stars)", () => {
  assert.strictEqual(D.compileRules("收集10颗星").config.stars, 10);
  assert.strictEqual(D.compileRules("收集20颗星").config.stars, 20);
  assert.strictEqual(D.compileRules("0颗星").config.stars, 0);
});
check("english negations are not inverted", () => {
  assert.strictEqual(D.compileRules("don't collect stars").config.stars, 0);
  assert.strictEqual(D.compileRules("don't add enemies").config.enemies, 0);
  assert.strictEqual(D.compileRules("don't need a key").config.key, false);
  assert.strictEqual(D.compileRules("not quick").config.speedLabel, "normal");
});


check("share limits reject instead of silently truncating (201 strokes / 2001 points)", () => {
  const one={type:"wall",points:[{x:10,y:10},{x:20,y:10}]};
  const many=Array.from({length:201},()=>one);
  assert.throws(()=>D.encodeShare(many,"collect 1 stars",0),/Too many strokes/);
  const long=[{type:"wall",points:Array.from({length:2001},(_,i)=>({x:i%700,y:10}))}];
  assert.throws(()=>D.encodeShare(long,"collect 1 stars",0),/too detailed/);
  // a payload crafted past the limit is rejected on decode, not cropped
  const payload={v:1,seed:0,r:"collect 1 stars",s:Array.from({length:201},()=>({t:0,p:[[10,10],[20,10]]}))};
  const code=Buffer.from(JSON.stringify(payload),"utf8").toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  assert.throws(()=>D.decodeShare(code),/too many strokes/);
  // at-limit roundtrip still reproduces exactly
  const ok=Array.from({length:200},()=>one);
  const back=D.decodeShare(D.encodeShare(ok,"collect 1 stars",0));
  assert.strictEqual(back.strokes.length,200);
  assert.strictEqual(back.seed,0);
});

console.log(`\n${passed} tests passed`);
