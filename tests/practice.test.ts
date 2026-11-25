import { describe, it, expect } from 'vitest';
import { parseAlgorithm } from '../src/cube/notation';
import { createSolved, applyAlgorithm, statesEqual } from '../src/cube/state';
import { PracticeSession } from '../src/practice/practice';
import { demoSteps } from '../src/practice/demo';
import type { AlgorithmDef } from '../src/methods/types';

const mk = (notacao: string, extra: Partial<AlgorithmDef> = {}): AlgorithmDef => ({
  id: 't',
  nome: 't',
  notacao,
  setup: '',
  alvo: 'solvedState',
  preserva: [],
  ...extra,
});
const mv = (t: string) => parseAlgorithm(t)[0];
const session = (notacao: string, extra: Partial<AlgorithmDef> = {}) => {
  const alg = mk(notacao, extra);
  const start = applyAlgorithm(createSolved(), parseAlgorithm(alg.setup));
  return new PracticeSession(alg, start);
};

describe('PracticeSession', () => {
  it('correct moves advance and end with done', () => {
    const s = session("R U R' U'");
    expect(s.expected).toEqual(mv('R'));
    expect(s.feed(mv('R'))).toBe('ok');
    expect(s.expected).toEqual(mv('U'));
    expect(s.feed(mv('U'))).toBe('ok');
    expect(s.feed(mv("R'"))).toBe('ok');
    expect(s.feed(mv("U'"))).toBe('done');
    expect(s.expected).toBeNull();
    expect(s.errors).toBe(0);
  });

  it('wrong move returns wrong, does not advance and increments errors', () => {
    const s = session("R U R' U'");
    expect(s.feed(mv('L'))).toBe('wrong');
    expect(s.errors).toBe(1);
    expect(s.expected).toEqual(mv('R'));
    expect(s.feed(mv("R'"))).toBe('wrong'); // sentido errado
    expect(s.errors).toBe(2);
    expect(s.feed(mv('R'))).toBe('ok');
  });

  it('an equivalent sequence ending in the same state is accepted as done (U U for U2)', () => {
    const s = session("F U2 F'");
    expect(s.feed(mv('F'))).toBe('ok');
    expect(s.feed(mv('U'))).toBe('ok');
    expect(s.expected).toEqual(mv('U'));
    expect(s.feed(mv('U'))).toBe('ok');
    expect(s.feed(mv("F'"))).toBe('done');
    expect(s.errors).toBe(0);
  });

  it("half-moves must keep the same direction (U' U' for U2 ok, U then U' wrong)", () => {
    const a = session('U2');
    expect(a.feed(mv("U'"))).toBe('ok');
    expect(a.expected).toEqual(mv("U'"));
    expect(a.feed(mv("U'"))).toBe('done');
    const b = session('U2');
    expect(b.feed(mv('U'))).toBe('ok');
    expect(b.feed(mv("U'"))).toBe('wrong');
    expect(b.expected).toEqual(mv('U'));
    const c = session('U2');
    expect(c.feed(mv('U2'))).toBe('done');
  });

  it('a quarter-turn expected is not satisfied by a half-turn', () => {
    const s = session('R U');
    expect(s.feed(mv('R2'))).toBe('wrong');
  });

  it('undo steps checker back one move (including half-moves)', () => {
    const s = session("R U R' U'");
    s.feed(mv('R'));
    s.feed(mv('U'));
    s.undo();
    expect(s.expected).toEqual(mv('U'));
    expect(s.feed(mv('U'))).toBe('ok');
    const h = session('U2');
    h.feed(mv('U'));
    h.undo();
    expect(h.expected).toEqual(mv('U2'));
    session('R').undo(); // no-op
  });

  it('undoing a wrong move does not corrupt the prefix', () => {
    const s = session("R U R' U'");
    s.feed(mv('R'));
    s.feed(mv('F')); // wrong
    s.undo(); // desfaz o movimento errado, o prefixo (R) fica
    expect(s.expected).toEqual(mv('U'));
    expect(s.errors).toBe(1);
    s.feed(mv('U'));
    s.feed(mv("R'"));
    expect(s.feed(mv("U'"))).toBe('done');
  });

  it('undo after done reopens the last move', () => {
    const s = session('R U');
    s.feed(mv('R'));
    expect(s.feed(mv('U'))).toBe('done');
    s.undo();
    expect(s.expected).toEqual(mv('U'));
    expect(s.feed(mv('U'))).toBe('done');
  });

  it('honours repeticoes and compares the final state', () => {
    const s = session("R U R' U'", { repeticoes: 2 });
    for (const m of parseAlgorithm("R U R' U' R U R' U'").slice(0, 7)) expect(s.feed(m)).toBe('ok');
    expect(s.feed(mv("U'"))).toBe('done');
    expect(s.finalState).toBeDefined();
    expect(
      statesEqual(
        s.finalState,
        applyAlgorithm(createSolved(), parseAlgorithm("R U R' U' R U R' U'")),
      ),
    ).toBe(true);
  });
});

describe('PracticeSession final-state mismatch', () => {
  it('a last move whose final state differs is wrong, counts an error and does not advance', () => {
    const s = session('R U');
    (s as unknown as { finalState: unknown }).finalState = createSolved(); // força divergência
    expect(s.feed(mv('R'))).toBe('ok');
    expect(s.feed(mv('U'))).toBe('wrong');
    expect(s.errors).toBe(1);
    expect(s.expected).toEqual(mv('U'));
    s.undo(); // desfaz o U errado: o prefixo (R) continua
    expect(s.expected).toEqual(mv('U'));
  });
});

describe('demoSteps', () => {
  it('repeats the algorithm repeticoes times', () => {
    expect(demoSteps(mk("R U R' U'", { repeticoes: 3 }))).toEqual(
      parseAlgorithm("R U R' U' R U R' U' R U R' U'"),
    );
    expect(demoSteps(mk('F U2 F\''))).toEqual(parseAlgorithm("F U2 F'"));
  });
});

describe('PracticeSession.position', () => {
  it('is the index of the expected move in the expanded sequence (null when finished)', () => {
    const s = session("R U2 R'", { repeticoes: 2 });
    expect(s.position).toBe(0);
    s.feed(mv('R'));
    expect(s.position).toBe(1);
    s.feed(mv('U')); // meio giro pela metade: continua no U2
    expect(s.position).toBe(1);
    s.feed(mv('U'));
    expect(s.position).toBe(2);
    s.feed(mv('F')); // errado: não avança
    expect(s.position).toBe(2);
    s.undo();
    for (const m of parseAlgorithm("R' R U2 R'")) s.feed(m);
    expect(s.position).toBeNull();
  });

  describe('símbolos de fatia', () => {
    it("Praticar aceita M' U M U2 na ordem e conclui", () => {
      const s = session("M' U M U2");
      expect(s.expected).toEqual(mv("M'"));
      expect(s.feed(mv("M'"))).toBe('ok');
      expect(s.feed(mv('U'))).toBe('ok');
      expect(s.feed(mv('M'))).toBe('ok');
      expect(s.feed(mv('U'))).toBe('ok');
      expect(s.feed(mv('U'))).toBe('done');
      expect(s.errors).toBe(0);
    });
    it('demoSteps devolve os movimentos com M', () => {
      expect(demoSteps(mk("M' U M U2"))).toEqual([
        { face: 'M', turns: 3 },
        { face: 'U', turns: 1 },
        { face: 'M', turns: 1 },
        { face: 'U', turns: 2 },
      ]);
    });
  });
});
