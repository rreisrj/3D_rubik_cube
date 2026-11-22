import { describe, it, expect } from 'vitest';
import { parseAlgorithm, type Move } from '../src/cube/notation';
import { DemoPlayer } from '../src/practice/demoPlayer';
import { notationCursor } from '../src/practice/demo';
import type { AlgorithmDef } from '../src/methods/types';

const A = (x: string) => parseAlgorithm(x);
const mk = (x: string) => {
  const ran: [Move, number][] = [];
  const p = new DemoPlayer(A(x), (m, i) => ran.push([m, i]));
  return { p, ran };
};

describe('DemoPlayer', () => {
  it('plays one move at a time, advancing on moveDone, then is done', () => {
    const { p, ran } = mk("R U R'");
    expect(p.status).toBe('idle');
    p.play();
    expect(p.status).toBe('playing');
    expect(ran.map((r) => r[1])).toEqual([0]);
    expect(p.current).toBe(0);
    p.moveDone();
    expect(ran.map((r) => r[1])).toEqual([0, 1]);
    expect(p.current).toBe(1);
    p.moveDone();
    p.moveDone();
    expect(ran.length).toBe(3);
    expect(p.status).toBe('done');
    expect(p.current).toBe(-1);
  });

  it('pause lets the in-flight move finish and starts no new one; play resumes', () => {
    const { p, ran } = mk("R U R'");
    p.play();
    p.pause();
    expect(p.status).toBe('paused');
    p.moveDone();
    expect(ran.length).toBe(1);
    expect(p.current).toBe(1); // próximo a tocar fica destacado
    p.play();
    expect(ran.map((r) => r[1])).toEqual([0, 1]);
  });

  it('play while a move is in flight does not start a second one', () => {
    const { p, ran } = mk('R U');
    p.play();
    p.pause();
    p.play(); // ainda em curso
    expect(ran.length).toBe(1);
    p.moveDone();
    expect(ran.length).toBe(2);
  });

  it('stop ends playback: later moveDone and play are ignored', () => {
    const { p, ran } = mk('R U F');
    p.play();
    p.stop();
    expect(p.status).toBe('stopped');
    p.moveDone();
    p.play();
    expect(ran.length).toBe(1);
  });

  it('stray moveDone without a move in flight is ignored', () => {
    const { p, ran } = mk('R U');
    p.moveDone();
    expect(p.current).toBe(0);
    expect(ran.length).toBe(0);
  });

  it('an empty sequence is done immediately on play', () => {
    const { p } = mk('');
    p.play();
    expect(p.status).toBe('done');
  });
});

describe('notationCursor', () => {
  const alg: AlgorithmDef = { id: 'x', nome: 'x', notacao: "R U R' U'", setup: '', repeticoes: 3, alvo: 'solvedState', preserva: [] };
  it('maps a move index of the expanded sequence to repetition and token', () => {
    expect(notationCursor(alg, 0)).toEqual({ rep: 1, reps: 3, token: 0 });
    expect(notationCursor(alg, 5)).toEqual({ rep: 2, reps: 3, token: 1 });
    expect(notationCursor(alg, 11)).toEqual({ rep: 3, reps: 3, token: 3 });
  });
  it('returns null past the end or for negative indices', () => {
    expect(notationCursor(alg, 12)).toBeNull();
    expect(notationCursor(alg, -1)).toBeNull();
  });
  it('defaults to one repetition', () => {
    expect(notationCursor({ ...alg, repeticoes: undefined }, 2)).toEqual({ rep: 1, reps: 1, token: 2 });
  });
});
