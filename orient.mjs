// Whole-cube rotations, for solving a cube in a different orientation.
//
// Kociemba's two-phase search treats the U/D pair specially (phase 1
// reaches the subgroup <U, D, R2, F2, L2, B2>), so the same cube solved with
// a different pair in the U/D seats searches a different space and often
// finds a shorter solution. A rotation is a rigid motion of the cube plus
// the relabelling that puts the centres back where the solver expects
// them, so the rotated cube is a valid cube.txt and its solutions map back
// move for move.
//
// Coordinates: x right, y up, z toward F. A facelet is a (position,
// normal) pair; a rotation permutes both. Two rotations are offered, each
// putting a new pair in the U/D seats: A puts R/L there (new U = old R),
// B puts F/B there (new U = old F). Together with the identity that is
// one orientation per axis pair.

const FACES = 'URFDLB';
const NORM = { U: [0, 1, 0], D: [0, -1, 0], F: [0, 0, 1], B: [0, 0, -1], R: [1, 0, 0], L: [-1, 0, 0] };

/** Position of facelet (face, r, c) in the net's picture order (r, c 0..2, top-left first). */
function posOf(face, r, c) {
  switch (face) {
    case 'U': return [c - 1, 1, r - 1];
    case 'D': return [c - 1, -1, 1 - r];
    case 'F': return [c - 1, 1 - r, 1];
    case 'B': return [1 - c, 1 - r, -1];
    case 'R': return [1, 1 - r, 1 - c];
    case 'L': return [-1, 1 - r, c - 1];
  }
}

const key = (p, n) => p.join(',') + '|' + n.join(',');
const idxByPN = new Map();
for (let fi = 0; fi < 6; fi++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      idxByPN.set(key(posOf(FACES[fi], r, c), NORM[FACES[fi]]), 9 * fi + r * 3 + c);
    }
  }
}

/** Rotation matrices as three row functions. A: new U = old R. B: new U = old F. */
const MATRICES = {
  A: [(p) => -p[1], (p) => p[0], (p) => p[2]],
  B: [(p) => p[0], (p) => p[2], (p) => -p[1]],
};

/** For a matrix: old face letter -> the face its stickers move to. */
function faceMapOf(M) {
  const out = {};
  for (const f of FACES) {
    const n = NORM[f];
    const nn = [M[0](n), M[1](n), M[2](n)];
    out[f] = FACES.split('').find((g) => NORM[g].join() === nn.join());
  }
  return out;
}

/** For a matrix: newString[i] = oldString[perm[i]]. */
function permOf(M) {
  const perm = new Array(54);
  for (let fi = 0; fi < 6; fi++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const p = posOf(FACES[fi], r, c);
        const n = NORM[FACES[fi]];
        const np = [M[0](p), M[1](p), M[2](p)];
        const nn = [M[0](n), M[1](n), M[2](n)];
        perm[idxByPN.get(key(np, nn))] = 9 * fi + r * 3 + c;
      }
    }
  }
  return perm;
}

function build(name) {
  const M = MATRICES[name];
  const fmap = faceMapOf(M);
  const perm = permOf(M);
  const inv = {};
  for (const f in fmap) inv[fmap[f]] = f;
  return {
    name,
    /** The rotated + relabelled facelet string of `s`. */
    rotate(s) {
      return perm.map((i) => fmap[s[i]]).join('');
    },
    /** Moves on the original cube, expressed in the rotated frame. */
    mapMoves(moves) {
      return moves.map((m) => FACES.indexOf(fmap[FACES[(m / 3) | 0]]) * 3 + (m % 3));
    },
    /** Moves in the rotated frame, expressed on the original cube. */
    unmapMoves(moves) {
      return moves.map((m) => FACES.indexOf(inv[FACES[(m / 3) | 0]]) * 3 + (m % 3));
    },
  };
}

/** The two non-identity orientations: A (R/L in the U/D seats), B (F/B there). */
export const ROTATIONS = [build('A'), build('B')];
