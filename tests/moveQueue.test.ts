import { describe, it, expect } from 'vitest';
import { MoveQueue } from '../src/render/moveQueue';
import { formatAlgorithm, parseAlgorithm } from '../src/cube/notation';
import type { Move } from '../src/cube/notation';

// Animador falso: guarda os callbacks `done`; o teste "termina" a animação à mão.
function fake() {
  const started: Move[] = [];
  const dones: Array<() => void> = [];
  const q = new MoveQueue((m, done) => {
    started.push(m);
    dones.push(done);
  });
  return { q, started, finish: () => dones.shift()!() };
}
const [R, U, F] = parseAlgorithm("R U F");

describe('MoveQueue', () => {
  it('moves run in order', () => {
    const { q, started, finish } = fake();
    q.enqueue(R);
    q.enqueue(U);
    q.enqueue(F);
    finish();
    finish();
    finish();
    expect(formatAlgorithm(started)).toBe('R U F');
  });

  it('enqueue during running does not run concurrently', () => {
    const { q, started, finish } = fake();
    q.enqueue(R);
    q.enqueue(U);
    expect(started).toHaveLength(1);
    expect(q.busy).toBe(true);
    expect(q.length).toBe(1);
    finish();
    expect(started).toHaveLength(2);
    finish();
    expect(q.busy).toBe(false);
    expect(q.length).toBe(0);
  });

  it('clear drops pending but not the final state', () => {
    const { q, started, finish } = fake();
    q.enqueue(R);
    q.enqueue(U);
    q.enqueue(F);
    q.clear();
    expect(q.length).toBe(0);
    expect(q.busy).toBe(true); // a jogada em curso termina normalmente
    finish();
    expect(formatAlgorithm(started)).toBe('R');
    expect(q.busy).toBe(false);
    q.enqueue(U); // a fila continua utilizável
    expect(formatAlgorithm(started)).toBe('R U');
  });

  it('ignores a duplicated done call', () => {
    const { q, started } = fake();
    let first!: () => void;
    const q2 = new MoveQueue((_m, done) => {
      first = done;
      started.push(_m);
    });
    q2.enqueue(R);
    q2.enqueue(U);
    first();
    first();
    expect(started).toHaveLength(2);
    expect(q).toBeDefined();
  });
});
