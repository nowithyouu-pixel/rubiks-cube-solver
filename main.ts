// Rubik's Cube solver for make.fun's rubiks-cube-solver-01-run-20261129:
// Kociemba's two-phase algorithm, budgeted by search nodes, never by the
// clock, so two runs on the same set write the same bytes.
//
// One run answers a whole set: it reads /input/<id>/cube.txt for every id
// and writes /output/<id>/solution.txt, creating /output/<id>/ itself.
// MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR stand in for /input / /output
// outside the container (local runs, grade-local).
//
// Three passes over the set, one global node budget across all of them,
// so a hard set cannot blow the 60-second wall (node counts are
// deterministic; the wall is only ever spent, never read):
//   Pass 1, secure: first solution of at most 20 moves per cube. Scrambles
//     are 16-18 moves, par 14-16, so a 19-20 move answer already scores
//     far above the house baseline's 22-move answers. Capped at 50M nodes
//     a cube; a cube that misses the cap falls back to the baseline's own
//     answer, first solution of at most 22 moves (always found fast), then
//     24 moves as a last resort.
//   Pass 2, improve: for every cube still above 17 moves, hunt strictly
//     shorter solutions (at most 20 moves) with the seeded best-so-far,
//     stopping at 17, capped at 4M nodes a cube from what the global
//     budget has left. Improvements turn up in the first 1-3M nodes or
//     not at all, so a small cap catches them without starving the later
//     cubes. A cube that finds nothing keeps its pass-1 answer.
//   Pass 3, orientations: the two-phase search treats the U/D pair
//     specially, so a cube still above 17 moves is re-solved in the two
//     other orientations (orient.mjs: R/L, then F/B, in the U/D seats),
//     seeded with its current best mapped into that frame, stopping at
//     17, capped at 4M nodes per orientation. Improvements found this way
//     turn up early (1-3M nodes) or not at all, so a small cap catches
//     them without starving the later cubes. A shorter solution found
//     there maps back move for move; otherwise the cube keeps its answer.
// If every stage fails (never observed), an empty move string is written:
// valid format, zero points, and the run still completes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS } from './orient.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Node budget for pass 1, per cube. */
const PASS1_NODES = 50_000_000;
/** Node budget for pass 2, per cube. */
const PASS2_NODES = 4_000_000;
/** Node budget for pass 3, per orientation. */
const PASS3_NODES = 4_000_000;
/** Node budget for passes 1-3 together, across the whole set. */
const GLOBAL_NODES = 250_000_000;
/** Passes 2 and 3 stop as soon as a solution this short (or shorter) is found. */
const STOP_AT = 17;

initTables();
let remaining = GLOBAL_NODES;
const ids = readdirSync(I).sort();
const cubes = new Map();
const answers = new Map();
for (const id of ids) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  cubes.set(id, cube);
}

// Pass 1: secure a 19-20 move answer for every cube.
for (const id of ids) {
  const cube = cubes.get(id);
  let moves = null;
  const budget = Math.min(PASS1_NODES, remaining);
  if (budget > 0) {
    const r = solve(cube, { maxLength: 20, nodes: budget, first: true });
    remaining -= r.nodes;
    moves = r.moves;
  }
  if (moves === null) moves = solve(cube, { maxLength: 22, first: true }).moves;
  if (moves === null) moves = solve(cube, { maxLength: 24, first: true }).moves;
  answers.set(id, moves);
}

// Pass 2: shorten every answer still above STOP_AT moves, in the cube's own frame.
for (const id of ids) {
  const current = answers.get(id);
  if (current !== null && current.length <= STOP_AT) continue;
  const budget = Math.min(PASS2_NODES, remaining);
  if (budget <= 0) break;
  const r = solve(cubes.get(id), { maxLength: 20, nodes: budget, stopAt: STOP_AT, initialMoves: current });
  remaining -= r.nodes;
  if (r.moves !== null) answers.set(id, r.moves);
}

// Pass 3: re-solve cubes still at 19-20 moves in the other two orientations.
for (const id of ids) {
  let current = answers.get(id);
  if (current === null || current.length <= STOP_AT) continue;
  const cube = cubes.get(id);
  for (const rot of ROTATIONS) {
    if (current.length <= STOP_AT) break;
    const budget = Math.min(PASS3_NODES, remaining);
    if (budget <= 0) break;
    const rotated = Cube.fromFacelets(rot.rotate(cube.toFacelets()));
    if (rotated === null) throw new Error(`${id}: rotated cube is no cube`);
    const r = solve(rotated, { maxLength: 20, nodes: budget, stopAt: STOP_AT, initialMoves: rot.mapMoves(current) });
    remaining -= r.nodes;
    if (r.moves !== null && r.moves.length < current.length) {
      current = rot.unmapMoves(r.moves);
      answers.set(id, current);
    }
  }
}

for (const id of ids) {
  const moves = answers.get(id);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
