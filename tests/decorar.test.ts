import { describe, it, expect } from 'vitest';
import { Decorar, STORAGE_KEY, type Storage } from '../src/practice/decorar';

class FakeStorage implements Storage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}
const throwingSet: Storage = {
  getItem: () => null,
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};
const throwingGet: Storage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {},
};
const card = (id: string, extra: object = {}) => ({ id, box: 1, hits: 0, misses: 0, lastSeen: 0, ...extra });
const seed = (s: FakeStorage, cards: unknown[], version: unknown = 1) =>
  s.setItem(STORAGE_KEY, JSON.stringify({ version, cards }));
const byId = (d: Decorar, id: string) => d.cards().find((c) => c.id === id)!;

describe('Decorar', () => {
  it('uses the versioned storage key', () => {
    expect(STORAGE_KEY).toBe('rubik-simulador:decorar:v1');
  });

  it('new ids start in box 1 with zeroed counters', () => {
    const d = new Decorar(['alg-a', 'alg-b'], new FakeStorage());
    expect(d.cards()).toEqual([card('alg-a'), card('alg-b')]);
  });

  it('correct answer moves box 1→2→3 and caps at 3', () => {
    const d = new Decorar(['alg-a'], new FakeStorage());
    d.answer('alg-a', true, 10);
    expect(byId(d, 'alg-a').box).toBe(2);
    d.answer('alg-a', true, 20);
    expect(byId(d, 'alg-a').box).toBe(3);
    d.answer('alg-a', true, 30);
    const c = byId(d, 'alg-a');
    expect(c.box).toBe(3);
    expect(c.hits).toBe(3);
    expect(c.lastSeen).toBe(30);
  });

  it('wrong answer returns to box 1 and counts a miss', () => {
    const d = new Decorar(['alg-a'], new FakeStorage());
    d.answer('alg-a', true, 10);
    d.answer('alg-a', true, 20);
    d.answer('alg-a', false, 30);
    expect(byId(d, 'alg-a')).toEqual({ id: 'alg-a', box: 1, hits: 2, misses: 1, lastSeen: 30 });
  });

  it('answer for an unknown id is ignored', () => {
    const s = new FakeStorage();
    const d = new Decorar(['alg-a'], s);
    d.answer('alg-zzz', true, 5);
    expect(d.cards()).toEqual([card('alg-a')]);
  });

  it('box 1 maps to stage notacao, box 2 to nome, box 3 to memoria', () => {
    const d = new Decorar(['alg-a'], new FakeStorage());
    expect(d.next(1000).stage).toBe('notacao');
    d.answer('alg-a', true, 1000);
    expect(d.next(1e9).stage).toBe('nome');
    d.answer('alg-a', true, 1e9);
    expect(d.next(1e12).stage).toBe('memoria');
    expect(d.next(1e12).card.id).toBe('alg-a');
  });

  it('next returns a copy, not the internal card', () => {
    const d = new Decorar(['alg-a'], new FakeStorage());
    d.next(1).card.box = 3;
    expect(byId(d, 'alg-a').box).toBe(1);
  });

  it('next is deterministic: same state and time give the same card', () => {
    const d = new Decorar(['alg-a', 'alg-b', 'alg-c'], new FakeStorage());
    expect(d.next(5000).card.id).toBe(d.next(5000).card.id);
  });

  it('unseen cards come first, in list order', () => {
    const d = new Decorar(['alg-a', 'alg-b'], new FakeStorage());
    expect(d.next(1000).card.id).toBe('alg-a');
    d.answer('alg-a', false, 1000);
    expect(d.next(1001).card.id).toBe('alg-b');
  });

  it('box 1 comes back before box 2 and box 3 after the same elapsed time', () => {
    const s = new FakeStorage();
    seed(s, [card('alg-a', { box: 3, lastSeen: 1000 }), card('alg-b', { box: 2, lastSeen: 1000 }), card('alg-c', { box: 1, lastSeen: 1000 })]);
    const d = new Decorar(['alg-a', 'alg-b', 'alg-c'], s);
    expect(d.next(1000 + 60_000).card.id).toBe('alg-c');
    d.answer('alg-c', false, 1000 + 60_000);
    expect(d.next(1000 + 60_000 + 1).card.id).toBe('alg-b');
  });

  it('a mastered card still resurfaces when it has waited long enough', () => {
    const s = new FakeStorage();
    const day = 24 * 3600 * 1000;
    const now = 10 * day;
    // alg-b (box 1) foi visto há 10 s (ainda não venceu); alg-a (box 3) espera há 2 dias.
    seed(s, [card('alg-a', { box: 3, lastSeen: now - 2 * day }), card('alg-b', { box: 1, lastSeen: now - 10_000 })]);
    const d = new Decorar(['alg-a', 'alg-b'], s);
    expect(d.next(now).card.id).toBe('alg-a');
  });

  it('with a single card, next always returns it', () => {
    const d = new Decorar(['alg-a'], new FakeStorage());
    d.answer('alg-a', true, 10);
    expect(d.next(11).card.id).toBe('alg-a');
  });

  it('empty id list: cards() is empty and next throws a clear error', () => {
    const d = new Decorar([], new FakeStorage());
    expect(d.cards()).toEqual([]);
    expect(() => d.next(1)).toThrow(/nenhum algoritmo/i);
  });

  it('duplicate ids are collapsed', () => {
    const d = new Decorar(['alg-a', 'alg-a'], new FakeStorage());
    expect(d.cards()).toHaveLength(1);
  });

  describe('persistence', () => {
    it('state persists across new Decorar instances using the same storage', () => {
      const s = new FakeStorage();
      const d1 = new Decorar(['alg-a', 'alg-b'], s);
      d1.answer('alg-a', true, 10);
      d1.answer('alg-b', false, 20);
      const d2 = new Decorar(['alg-a', 'alg-b'], s);
      expect(d2.cards()).toEqual(d1.cards());
      expect(byId(d2, 'alg-a')).toEqual({ id: 'alg-a', box: 2, hits: 1, misses: 0, lastSeen: 10 });
      const raw = JSON.parse(s.getItem(STORAGE_KEY)!);
      expect(raw.version).toBe(1);
    });

    it('corrupt JSON in storage falls back to fresh cards without throwing', () => {
      const s = new FakeStorage();
      s.setItem(STORAGE_KEY, '{not json');
      const d = new Decorar(['alg-a'], s);
      expect(d.cards()).toEqual([card('alg-a')]);
      d.answer('alg-a', true, 1);
      expect(new Decorar(['alg-a'], s).cards()[0].box).toBe(2);
    });

    it.each([
      ['wrong version', { version: 2, cards: [card('alg-a', { box: 3 })] }],
      ['missing version', { cards: [card('alg-a', { box: 3 })] }],
      ['cards not an array', { version: 1, cards: 'x' }],
      ['null payload', null],
      ['array payload', []],
    ])('%s → fresh cards', (_n, payload) => {
      const s = new FakeStorage();
      s.setItem(STORAGE_KEY, JSON.stringify(payload));
      expect(new Decorar(['alg-a'], s).cards()).toEqual([card('alg-a')]);
    });

    it('storage that throws on setItem still works in memory', () => {
      const d = new Decorar(['alg-a'], throwingSet);
      expect(() => d.answer('alg-a', true, 1)).not.toThrow();
      expect(byId(d, 'alg-a').box).toBe(2);
    });

    it('storage that throws on getItem starts fresh', () => {
      const d = new Decorar(['alg-a'], throwingGet);
      expect(d.cards()).toEqual([card('alg-a')]);
    });

    it('works without storage when globalThis.localStorage is absent', () => {
      const d = new Decorar(['alg-a']);
      d.answer('alg-a', true, 1);
      expect(byId(d, 'alg-a').box).toBe(2);
    });

    it('works when accessing globalThis.localStorage throws', () => {
      const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() {
          throw new Error('SecurityError');
        },
      });
      try {
        const d = new Decorar(['alg-a']);
        d.answer('alg-a', true, 1);
        expect(byId(d, 'alg-a').box).toBe(2);
      } finally {
        if (desc) Object.defineProperty(globalThis, 'localStorage', desc);
        else delete (globalThis as Record<string, unknown>).localStorage;
      }
    });

    it('uses globalThis.localStorage by default when present', () => {
      const s = new FakeStorage();
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: s });
      try {
        new Decorar(['alg-a']).answer('alg-a', true, 1);
        expect(s.getItem(STORAGE_KEY)).not.toBeNull();
      } finally {
        delete (globalThis as Record<string, unknown>).localStorage;
      }
    });

    it('stored card with invalid values is discarded (fresh card), valid ones kept', () => {
      const s = new FakeStorage();
      seed(s, [
        card('alg-a', { box: 7 }),
        card('alg-b', { hits: -1 }),
        card('alg-c', { misses: 1.5 }),
        card('alg-d', { lastSeen: null }),
        { id: 'alg-e', box: 'x', hits: 'y', misses: NaN, lastSeen: 'z' },
        card('alg-f', { box: 3, hits: 4, misses: 1, lastSeen: 99 }),
        'garbage',
        null,
      ]);
      const ids = ['alg-a', 'alg-b', 'alg-c', 'alg-d', 'alg-e', 'alg-f'];
      const d = new Decorar(ids, s);
      for (const id of ids.slice(0, 5)) expect(byId(d, id)).toEqual(card(id));
      expect(byId(d, 'alg-f')).toEqual({ id: 'alg-f', box: 3, hits: 4, misses: 1, lastSeen: 99 });
    });

    it('ids removed from the list are ignored but their stored data survives', () => {
      const s = new FakeStorage();
      const d1 = new Decorar(['alg-a', 'alg-b'], s);
      d1.answer('alg-b', true, 10);
      const d2 = new Decorar(['alg-a'], s);
      expect(d2.cards().map((c) => c.id)).toEqual(['alg-a']);
      d2.answer('alg-a', true, 20);
      const d3 = new Decorar(['alg-a', 'alg-b'], s);
      expect(byId(d3, 'alg-b')).toEqual({ id: 'alg-b', box: 2, hits: 1, misses: 0, lastSeen: 10 });
    });

    it('new ids added later get fresh cards while existing cards keep progress', () => {
      const s = new FakeStorage();
      new Decorar(['alg-a'], s).answer('alg-a', true, 10);
      const d = new Decorar(['alg-a', 'alg-n'], s);
      expect(byId(d, 'alg-a').box).toBe(2);
      expect(byId(d, 'alg-n')).toEqual(card('alg-n'));
    });
  });
});
