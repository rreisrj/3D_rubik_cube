import { describe, it, expect } from 'vitest';
import { Decorar, stageOf, type Storage } from '../src/practice/decorar';
import { DecorarFlow } from '../src/practice/decorarFlow';

class Mem implements Storage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

const T0 = 1_700_000_000_000;
const mk = () => {
  let t = T0;
  const d = new Decorar(['a', 'b'], new Mem());
  const f = new DecorarFlow(d, () => t);
  return { d, f, tick: (ms: number) => (t += ms) };
};

describe('stageOf', () => {
  it('maps boxes to stages', () => {
    expect(stageOf(1)).toBe('notacao');
    expect(stageOf(2)).toBe('nome');
    expect(stageOf(3)).toBe('memoria');
  });
});

describe('DecorarFlow (cartão do Decorar)', () => {
  it('starts idle; start() picks Decorar.next and shows the card', () => {
    const { f } = mk();
    expect(f.phase).toBe('idle');
    const c = f.start();
    expect(c).toEqual({ id: 'a', stage: 'notacao', box: 1 });
    expect(f.phase).toBe('card');
    expect(f.notationVisible).toBe(true);
  });

  it('start(id) opens that algorithm at the stage of its box', () => {
    const { d, f } = mk();
    d.answer('b', true, T0);
    expect(f.start('b')).toEqual({ id: 'b', stage: 'nome', box: 2 });
    expect(f.notationVisible).toBe(false);
  });

  it('start(unknown id) falls back to next()', () => {
    const { f } = mk();
    expect(f.start('zzz').id).toBe('a');
  });

  it('completion with zero errors and no peek is a hit (box up)', () => {
    const { d, f } = mk();
    f.start();
    const r = f.complete(0);
    expect(r).toEqual({ id: 'a', correct: true, errors: 0, peeked: false });
    expect(f.phase).toBe('result');
    expect(d.cards()[0]).toMatchObject({ box: 2, hits: 1, misses: 0, lastSeen: T0 });
  });

  it('completion with errors is a miss', () => {
    const { d, f } = mk();
    f.start();
    expect(f.complete(2)?.correct).toBe(false);
    expect(d.cards()[0]).toMatchObject({ box: 1, hits: 0, misses: 1 });
  });

  it('peeking at the notation in the nome/memoria stages counts as a miss', () => {
    const { d, f } = mk();
    d.answer('a', true, T0);
    d.answer('a', true, T0); // caixa 3
    f.start('a');
    expect(f.card?.stage).toBe('memoria');
    expect(f.notationVisible).toBe(false);
    f.peek();
    expect(f.peeked).toBe(true);
    expect(f.notationVisible).toBe(true);
    expect(f.complete(0)).toMatchObject({ correct: false, peeked: true });
    expect(d.cards()[0]).toMatchObject({ box: 1, misses: 1 });
  });

  it('peek on the notacao stage is not a miss (notation is already visible)', () => {
    const { f } = mk();
    f.start();
    f.peek();
    expect(f.peeked).toBe(false);
    expect(f.complete(0)?.correct).toBe(true);
  });

  it('skip counts as a miss', () => {
    const { d, f } = mk();
    f.start();
    expect(f.skip()).toMatchObject({ id: 'a', correct: false });
    expect(d.cards()[0].misses).toBe(1);
  });

  it('answers exactly once per card; complete/skip/peek outside a card do nothing', () => {
    const { d, f } = mk();
    expect(f.complete(0)).toBeNull();
    f.start();
    f.complete(0);
    expect(f.complete(0)).toBeNull();
    expect(f.skip()).toBeNull();
    f.peek();
    expect(d.cards()[0].hits).toBe(1);
  });

  it('next card after a result: start() again picks the next due card and resets peek', () => {
    const { f, tick } = mk();
    f.start();
    f.complete(0);
    tick(1000);
    const c = f.start();
    expect(c.id).toBe('b'); // nunca visto sai antes
    expect(f.peeked).toBe(false);
    expect(f.result).toBeNull();
  });

  it('uses the injected clock (real epoch ms) for answers', () => {
    const { d, f, tick } = mk();
    tick(5000);
    f.start();
    f.complete(0);
    expect(d.cards()[0].lastSeen).toBe(T0 + 5000);
  });
});
