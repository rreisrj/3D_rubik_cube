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

  it('ignores a duplicated done call (no extra move starts)', () => {
    const started: Move[] = [];
    const dones: Array<() => void> = [];
    const q = new MoveQueue((m, d) => (started.push(m), dones.push(d)));
    q.enqueue(R);
    q.enqueue(U);
    q.enqueue(F);
    dones[0]();
    dones[0]();
    expect(formatAlgorithm(started)).toBe('R U');
    expect(q.length).toBe(1);
  });

  it('reset abandons running and pending: the old done starts nothing', () => {
    const { q, started, finish } = fake();
    q.enqueue(R);
    q.enqueue(U);
    q.reset();
    expect(q.busy).toBe(false);
    finish(); // done antigo
    expect(formatAlgorithm(started)).toBe('R');
    expect(q.busy).toBe(false);
    q.enqueue(F);
    expect(formatAlgorithm(started)).toBe('R F');
  });

  it('synchronous done (duration 0): onDone once per move, in order, no recursion', () => {
    const order: string[] = [];
    const started: string[] = [];
    const q = new MoveQueue(
      (m, done) => (started.push(m.face), done()),
      (m) => order.push(m.face + ':' + started.length),
    );
    const faces = 'RUFLDB'.repeat(500).split('') as Move['face'][];
    for (const face of faces) q.enqueue({ face, turns: 1 });
    expect(started.join('')).toBe(faces.join(''));
    // onDone da jogada i dispara antes de a i+1 começar
    expect(order.every((e, i) => e === faces[i] + ':' + (i + 1))).toBe(true);
    expect(order).toHaveLength(faces.length);
  });

  it('reset inside onDone (like setState in a callback) drops the rest safely', () => {
    const started: string[] = [];
    const done: string[] = [];
    let finishR!: () => void;
    const q: MoveQueue = new MoveQueue(
      (m, d) => {
        started.push(m.face);
        if (m.face === 'R') finishR = d;
        else d();
      },
      (m) => {
        done.push(m.face);
        if (m.face === 'U') q.reset();
      },
    );
    q.enqueue(R);
    q.enqueue(U);
    q.enqueue(F);
    finishR();
    expect(started).toEqual(['R', 'U']); // F foi descartada pelo reset
    expect(done).toEqual(['R', 'U']);
    q.enqueue(F);
    expect(started).toEqual(['R', 'U', 'F']);
  });
});
