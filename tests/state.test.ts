import { describe, it, expect } from 'vitest';
import { parseAlgorithm, invertAlgorithm, type Face } from '../src/cube/notation';
import {
  createSolved,
  applyMove,
  applyAlgorithm,
  statesEqual,
  isSolved,
  layerOf,
  normalizeOrientation,
} from '../src/cube/state';

const FACES: Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const alg = (t: string) => parseAlgorithm(t);

describe('state', () => {
  it('solved cube has 26 cubies and isSolved', () => {
    const s = createSolved();
    expect(s.cubies).toHaveLength(26);
    expect(isSolved(s)).toBe(true);
  });

  it('each face move applied 4 times returns to solved', () => {
    for (const f of FACES) {
      let s = createSolved();
      for (let i = 0; i < 4; i++) s = applyMove(s, { face: f, turns: 1 });
      expect(isSolved(s)).toBe(true);
      expect(isSolved(applyMove(createSolved(), { face: f, turns: 1 }))).toBe(false);
    }
  });

  it("X then X' is identity and X2 equals X twice", () => {
    for (const f of FACES) {
      const base = applyAlgorithm(createSolved(), alg("R U F"));
      const a = applyAlgorithm(base, alg(`${f} ${f}'`));
      expect(statesEqual(a, base)).toBe(true);
      const b = applyAlgorithm(base, alg(`${f}2`));
      const c = applyAlgorithm(base, alg(`${f} ${f}`));
      expect(statesEqual(b, c)).toBe(true);
    }
  });

  it("(R U R' U') applied 6 times is solved, 1 to 5 not", () => {
    const sexy = alg("R U R' U'");
    let s = createSolved();
    for (let i = 1; i <= 6; i++) {
      s = applyAlgorithm(s, sexy);
      expect(isSolved(s)).toBe(i === 6);
    }
  });

  it('R moves only the 9 pieces with x=1', () => {
    const before = createSolved();
    const after = applyMove(before, { face: 'R', turns: 1 });
    let moved = 0;
    before.cubies.forEach((c, i) => {
      const d = after.cubies[i];
      if (c.pos[0] !== 1) {
        expect(d.pos).toEqual(c.pos);
        expect(d.rot).toEqual(c.rot);
      } else moved++;
    });
    expect(moved).toBe(9);
  });

  it("R U R' U' differs from U' R U R'", () => {
    const a = applyAlgorithm(createSolved(), alg("R U R' U'"));
    const b = applyAlgorithm(createSolved(), alg("U' R U R'"));
    expect(statesEqual(a, b)).toBe(false);
  });

  it('R sends the UFR corner to UBR', () => {
    const s = applyMove(createSolved(), { face: 'R', turns: 1 });
    const c = s.cubies.find((x) => x.home.join() === '1,1,1')!;
    expect(c.pos).toEqual([1, 1, -1]);
  });

  it('is immutable and keeps integer matrices without -0', () => {
    const s0 = createSolved();
    const s1 = applyAlgorithm(s0, alg("R U F' L2 D B"));
    expect(isSolved(s0)).toBe(true);
    for (const c of s1.cubies) {
      for (const v of [...c.pos, ...c.rot.flat()]) {
        expect(Number.isInteger(v)).toBe(true);
        expect(Object.is(v, -0)).toBe(false);
      }
    }
  });

  it('layerOf maps faces to axis/index/sign', () => {
    expect(layerOf('R')).toEqual({ axis: 0, indices: [1], sign: -1 });
    expect(layerOf('L')).toEqual({ axis: 0, indices: [-1], sign: 1 });
    expect(layerOf('U')).toEqual({ axis: 1, indices: [1], sign: -1 });
    expect(layerOf('D')).toEqual({ axis: 1, indices: [-1], sign: 1 });
    expect(layerOf('F')).toEqual({ axis: 2, indices: [1], sign: -1 });
    expect(layerOf('B')).toEqual({ axis: 2, indices: [-1], sign: 1 });
  });

  it('each face turn moves a known piece in the expected direction', () => {
    const pins: [Face, number[], number[]][] = [
      ['U', [1, 1, 1], [-1, 1, 1]],
      ['F', [1, 1, 1], [1, -1, 1]],
      ['L', [-1, 1, 1], [-1, -1, 1]],
      ['D', [1, -1, 1], [1, -1, -1]],
      ['B', [1, 1, -1], [-1, 1, -1]],
    ];
    for (const [face, home, pos] of pins) {
      const s = applyMove(createSolved(), { face, turns: 1 });
      const c = s.cubies.find((x) => x.home.join() === home.join())!;
      expect(c.pos, face).toEqual(pos);
    }
  });

  it('statesEqual is false for different piece counts', () => {
    const a = createSolved();
    expect(statesEqual(a, { cubies: a.cubies.slice(0, 25) })).toBe(false);
    expect(statesEqual({ cubies: a.cubies.slice(0, 25) }, a)).toBe(false);
  });

  describe('fatias e giros do cubo inteiro', () => {
    const ALL = ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z'];
    const at = (s: ReturnType<typeof createSolved>, home: number[]) =>
      s.cubies.find((c) => c.home.every((v, i) => v === home[i]))!.pos;

    it('layerOf de fatias e giros', () => {
      expect(layerOf('M')).toEqual({ axis: 0, indices: [0], sign: 1 });
      expect(layerOf('E')).toEqual({ axis: 1, indices: [0], sign: 1 });
      expect(layerOf('S')).toEqual({ axis: 2, indices: [0], sign: -1 });
      expect(layerOf('x')).toEqual({ axis: 0, indices: [-1, 0, 1], sign: -1 });
      expect(layerOf('y')).toEqual({ axis: 1, indices: [-1, 0, 1], sign: -1 });
      expect(layerOf('z')).toEqual({ axis: 2, indices: [-1, 0, 1], sign: -1 });
    });
    it('M gira como L, E como D, S como F', () => {
      expect(at(applyAlgorithm(createSolved(), alg('M')), [0, 1, 1])).toEqual([0, -1, 1]);
      expect(at(applyAlgorithm(createSolved(), alg('E')), [1, 0, 1])).toEqual([1, 0, -1]);
      expect(at(applyAlgorithm(createSolved(), alg('S')), [1, 1, 0])).toEqual([1, -1, 0]);
    });
    it("x = R M' L', y = U E' D', z = F S B'", () => {
      const eq = (a: string, b: string) =>
        expect(statesEqual(applyAlgorithm(createSolved(), alg(a)), applyAlgorithm(createSolved(), alg(b)))).toBe(true);
      eq('x', "R M' L'");
      eq('y', "U E' D'");
      eq('z', "F S B'");
    });
    it.each(ALL)('%s quatro vezes, X2 X2 e X X\' voltam ao resolvido', (n) => {
      expect(isSolved(applyAlgorithm(createSolved(), alg(`${n} ${n} ${n} ${n}`)))).toBe(true);
      expect(isSolved(applyAlgorithm(createSolved(), alg(`${n}2 ${n}2`)))).toBe(true);
      expect(isSolved(applyAlgorithm(createSolved(), alg(`${n} ${n}'`)))).toBe(true);
    });
    it('passeio aleatório de 30 movimentos e a inversa voltam ao resolvido', () => {
      let seed = 12345;
      const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
      const names = [...ALL];
      const moves = Array.from({ length: 30 }, () => ({
        face: names[Math.floor(rng() * names.length)],
        turns: (1 + Math.floor(rng() * 3)) as 1 | 2 | 3,
      })) as ReturnType<typeof alg>;
      const there = applyAlgorithm(createSolved(), moves);
      expect(isSolved(applyAlgorithm(there, invertAlgorithm(moves)))).toBe(true);
    });
    it('só o plano certo muda', () => {
      const m = applyAlgorithm(createSolved(), alg('M'));
      expect(m.cubies.filter((c) => c.pos[0] !== 0).every((c) => c.pos.every((v, i) => v === c.home[i]))).toBe(true);
      expect(m.cubies.filter((c) => c.home[0] === 0 && c.home[1] !== 0 || c.home[0] === 0 && c.home[2] !== 0)
        .every((c) => c.pos[0] === 0)).toBe(true);
      const x = applyAlgorithm(createSolved(), alg('x'));
      expect(x.cubies.filter((c) => c.pos.some((v, i) => v !== c.home[i]))).toHaveLength(24);
      expect(x.cubies.every((c) => c.rot.some((r, i) => r.some((v, j) => v !== (i === j ? 1 : 0))))).toBe(true);
    });
  });
});

describe('orientação normalizada', () => {
  const solved = createSolved();
  const rotAboutAxis = (axis: 0 | 1 | 2): number[][] => {
    const a = (axis + 1) % 3;
    const b = (axis + 2) % 3;
    const m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    m[a][a] = 0; m[b][b] = 0; m[a][b] = -1; m[b][a] = 1;
    return m;
  };

  it('giros do cubo inteiro continuam resolvido', () => {
    for (const t of ['x', 'y', 'z', 'x2', "x' y z2"]) {
      expect(isSolved(applyAlgorithm(solved, alg(t))), t).toBe(true);
    }
  });

  it('M deixa de ser resolvido', () => {
    expect(isSolved(applyMove(solved, { face: 'M', turns: 1 }))).toBe(false);
  });

  it('giro de um centro em torno do próprio eixo ainda é resolvido', () => {
    const s = createSolved();
    const c = s.cubies.find((q) => q.home[0] === 1 && q.home[1] === 0 && q.home[2] === 0)!;
    c.rot = rotAboutAxis(0);
    expect(isSolved(s)).toBe(true);
  });

  it('rot trocada de uma aresta não é resolvido', () => {
    const s = createSolved();
    const e = s.cubies.find((q) => q.home[0] === 1 && q.home[1] === 1 && q.home[2] === 0)!;
    e.rot = rotAboutAxis(2);
    expect(isSolved(s)).toBe(false);
  });

  it('fatias e inversa voltam ao resolvido; só giro de centros conta como resolvido', () => {
    const s = applyAlgorithm(solved, alg("M E S S' E' M'"));
    expect(isSolved(s)).toBe(true);
    // estado montado direto: centros trocados só por giro dos centros (sem mexer em arestas)
    const t = createSolved();
    for (const c of t.cubies) {
      if (c.home.filter((v) => v !== 0).length === 1) c.rot = rotAboutAxis(1);
    }
    expect(isSolved(t)).toBe(true);
  });

  it('normalizeOrientation de um estado girado devolve o resolvido exato', () => {
    const s = applyAlgorithm(solved, alg("x y z2"));
    const n = normalizeOrientation(s);
    for (const c of n.cubies) expect(c.pos).toEqual(c.home);
  });

  it('normalizeOrientation sem rotação válida devolve o mesmo estado', () => {
    // trocar dois centros de lugar não é nenhuma rotação do cubo (inalcançável por jogadas)
    const s = createSolved();
    const u = s.cubies.find((q) => q.home[1] === 1 && q.home[0] === 0 && q.home[2] === 0)!;
    const d = s.cubies.find((q) => q.home[1] === -1 && q.home[0] === 0 && q.home[2] === 0)!;
    [u.pos, d.pos] = [d.pos, u.pos];
    expect(normalizeOrientation(s)).toBe(s);
    expect(isSolved(s)).toBe(false);
  });
});
