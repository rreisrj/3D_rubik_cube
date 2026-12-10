import { describe, it, expect } from 'vitest';
import {
  AUDIO_KEY,
  MAX_VOICES,
  NullSound,
  RECIPES,
  SOLVED_DELAY_MS,
  SOUND_EVENTS,
  SoundEngine,
  recipeDuration,
  unlockOnFirstGesture,
  wireSound,
  type SoundEvent,
  type SoundPlayer,
} from '../src/audio/sound';
import type { Move } from '../src/cube/notation';

// ---------- AudioContext falso: registra o que é criado ----------
class FakeParam {
  value = 0;
  calls: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) {
    this.calls.push(['set', v, t]);
    return this;
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.calls.push(['lin', v, t]);
    return this;
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.calls.push(['exp', v, t]);
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}
class FakeNode {
  connected: unknown[] = [];
  connect(n: unknown) {
    this.connected.push(n);
    return n;
  }
  disconnect() {
    this.connected = [];
  }
}
class FakeSource extends FakeNode {
  started: number | null = null;
  stopped: number | null = null;
  onended: (() => void) | null = null;
  start(t = 0) {
    this.started = t;
  }
  stop(t = 0) {
    this.stopped = t;
  }
}
class FakeOsc extends FakeSource {
  type = 'sine';
  frequency = new FakeParam();
}
class FakeBufferSource extends FakeSource {
  buffer: unknown = null;
}
class FakeGain extends FakeNode {
  gain = new FakeParam();
}
class FakeFilter extends FakeNode {
  type = 'lowpass';
  frequency = new FakeParam();
  Q = new FakeParam();
}

class FakeCtx {
  currentTime = 0;
  state: 'suspended' | 'running' = 'running';
  destination = new FakeNode();
  oscs: FakeOsc[] = [];
  noises: FakeBufferSource[] = [];
  gains: FakeGain[] = [];
  buffers = 0;
  resumes = 0;
  sampleRate = 8000;
  createOscillator() {
    const o = new FakeOsc();
    this.oscs.push(o);
    return o;
  }
  createBufferSource() {
    const s = new FakeBufferSource();
    this.noises.push(s);
    return s;
  }
  createGain() {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createBiquadFilter() {
    return new FakeFilter();
  }
  createBuffer(_ch: number, length: number) {
    this.buffers++;
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  resume() {
    this.resumes++;
    this.state = 'running';
    return Promise.resolve();
  }
  /** Fontes (osciladores + ruído) criadas. */
  get sources(): FakeSource[] {
    return [...this.oscs, ...this.noises];
  }
}

class MemStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
}

function setup(opts: { storage?: MemStorage | null } = {}) {
  const ctx = new FakeCtx();
  let t = 1000;
  const clock = {
    advance: (ms: number) => {
      t += ms;
      ctx.currentTime = (t - 1000) / 1000; // o relógio do áudio anda junto
    },
  };
  const engine = new SoundEngine({
    createContext: () => ctx as unknown as AudioContext,
    storage: opts.storage === undefined ? new MemStorage() : opts.storage,
    now: () => t,
  });
  return { ctx, engine, clock };
}

const voicesOf = (e: SoundEvent) => RECIPES[e].length;

describe('SoundEngine', () => {
  it('não toca nada antes de unlock()', () => {
    const { ctx, engine } = setup();
    let created = 0;
    const lazy = new SoundEngine({
      createContext: () => {
        created++;
        return ctx as unknown as AudioContext;
      },
      storage: null,
      now: () => 0,
    });
    lazy.play('move');
    engine.play('move');
    engine.play('solved');
    expect(created).toBe(0); // nem cria o AudioContext antes do gesto
    expect(ctx.sources).toHaveLength(0);
  });

  it('depois de unlock() cria as vozes da receita, ligadas ao master com ganho 0,25', () => {
    const { ctx, engine } = setup();
    engine.unlock();
    engine.play('move');
    expect(ctx.sources).toHaveLength(voicesOf('move'));
    expect(ctx.oscs).toHaveLength(RECIPES.move.filter((v) => v.type !== 'noise').length);
    expect(ctx.noises).toHaveLength(RECIPES.move.filter((v) => v.type === 'noise').length);
    for (const s of ctx.sources) {
      expect(s.started).not.toBeNull();
      expect(s.stopped).not.toBeNull();
    }
    const master = ctx.gains.find((g) => g.connected.includes(ctx.destination));
    expect(master?.gain.value).toBe(0.25);
  });

  it('unlock() retoma um contexto suspenso', () => {
    const { ctx, engine } = setup();
    ctx.state = 'suspended';
    engine.unlock();
    expect(ctx.resumes).toBe(1);
  });

  it('20 "move" no mesmo instante criam só um conjunto de vozes', () => {
    const { ctx, engine } = setup();
    engine.unlock();
    for (let i = 0; i < 20; i++) engine.play(i % 2 ? 'move' : 'slice');
    expect(ctx.sources).toHaveLength(voicesOf('slice'));
  });

  it('com 35 ms entre eles, todos tocam', () => {
    const { ctx, engine, clock } = setup();
    engine.unlock();
    for (let i = 0; i < 20; i++) {
      engine.play('move');
      clock.advance(400); // espera as vozes acabarem para isolar o limite de taxa
    }
    expect(ctx.sources).toHaveLength(20 * voicesOf('move'));
    const { ctx: ctx2, engine: e2, clock: c2 } = setup();
    e2.unlock();
    e2.play('move');
    c2.advance(34);
    e2.play('move');
    expect(ctx2.sources).toHaveLength(voicesOf('move'));
    c2.advance(1);
    e2.play('move');
    expect(ctx2.sources.length).toBeGreaterThan(voicesOf('move'));
  });

  it('a afinação do "move" varia de jogada em jogada', () => {
    const { ctx, engine, clock } = setup();
    engine.unlock();
    const firstFreqs = () => ctx.oscs.map((o) => o.frequency.calls[0]?.[1]);
    engine.play('move');
    const a = firstFreqs();
    clock.advance(400);
    engine.play('move');
    const b = firstFreqs().slice(a.length);
    expect(b).not.toEqual(a);
  });

  it('nunca passa de 8 vozes ao vivo', () => {
    const { ctx, engine, clock } = setup();
    engine.unlock();
    const live = () => ctx.sources.filter((s) => s.stopped === null || s.stopped > ctx.currentTime + 0.005).length; // corte = rampa de 4 ms
    const events: SoundEvent[] = ['solved', 'done', 'stepYes', 'move', 'stepDone', 'wrong', 'slice', 'ok', 'undo', 'stepNo'];
    for (let round = 0; round < 3; round++)
      for (const e of events) {
        engine.play(e);
        clock.advance(36);
        expect(engine.liveVoices).toBeLessThanOrEqual(MAX_VOICES);
        expect(live()).toBeLessThanOrEqual(MAX_VOICES);
      }
  });

  it('eventos de retorno abrem espaço cortando as vozes mais antigas; um estalo sem espaço é descartado', () => {
    const { ctx, engine, clock } = setup();
    engine.unlock();
    engine.play('solved');
    const solvedSources = [...ctx.sources];
    clock.advance(36);
    engine.play('done'); // cabe ou corta as mais antigas
    expect(engine.liveVoices).toBeLessThanOrEqual(MAX_VOICES);
    const cut = solvedSources.filter((s) => s.stopped !== null && s.stopped <= ctx.currentTime + 0.005);
    expect(cut.length).toBe(Math.max(0, voicesOf('solved') + voicesOf('done') - MAX_VOICES));
    // estalo de giro sem espaço: descartado (não corta a melodia)
    const before = ctx.sources.length;
    if (engine.liveVoices + voicesOf('move') > MAX_VOICES) {
      clock.advance(36);
      engine.play('move');
      expect(ctx.sources.length).toBe(before);
    }
  });

  it('contexto suspenso (resume sem efeito): não agenda nada, sem rajada ao voltar', () => {
    const { ctx, engine, clock } = setup();
    ctx.resume = () => {
      ctx.resumes++;
      return Promise.resolve(); // bloqueado: o estado não muda
    };
    ctx.state = 'suspended';
    engine.unlock();
    expect(engine.needsGesture).toBe(true);
    for (let i = 0; i < 50; i++) {
      engine.play(i % 3 ? 'move' : 'ok');
      clock.advance(36);
    }
    expect(ctx.sources).toHaveLength(0);
    expect(ctx.resumes).toBeGreaterThan(1); // tenta retomar de novo a cada som
    ctx.state = 'running';
    expect(engine.needsGesture).toBe(false);
    engine.play('move');
    expect(ctx.sources).toHaveLength(voicesOf('move'));
  });

  it('needsGesture: verdadeiro até o contexto rodar; falso se não há Web Audio', () => {
    const { ctx, engine } = setup();
    expect(engine.needsGesture).toBe(true); // ainda não destravou
    engine.unlock();
    expect(ctx.state).toBe('running');
    expect(engine.needsGesture).toBe(false);
    const none = new SoundEngine({ createContext: () => null, storage: null, now: () => 0 });
    none.unlock();
    expect(none.needsGesture).toBe(false);
    let calls = 0;
    const throwing = new SoundEngine({
      createContext: () => {
        calls++;
        throw new Error('x');
      },
      storage: null,
      now: () => 0,
    });
    throwing.unlock();
    throwing.unlock();
    expect(throwing.needsGesture).toBe(false);
    expect(calls).toBe(1); // não tenta criar de novo a cada gesto
  });

  it('melodia tocada depois de SOLVED_DELAY_MS não corta o estalo anterior', () => {
    const { ctx, engine, clock } = setup();
    engine.unlock();
    engine.play('slice');
    const click = [...ctx.sources];
    const scheduled = click.map((s) => s.stopped);
    clock.advance(SOLVED_DELAY_MS);
    engine.play('solved');
    expect(click.map((s) => s.stopped)).toEqual(scheduled); // ninguém foi cortado
    expect(ctx.sources).toHaveLength(voicesOf('slice') + voicesOf('solved'));
  });

  it('setMuted(true) silencia e persiste; nova engine com o mesmo storage começa muda', () => {
    const storage = new MemStorage();
    const { ctx, engine } = setup({ storage });
    expect(engine.muted).toBe(false); // padrão ligado
    engine.unlock();
    engine.setMuted(true);
    engine.play('solved');
    expect(ctx.sources).toHaveLength(0);
    expect(JSON.parse(storage.getItem(AUDIO_KEY)!)).toEqual({ v: 1, muted: true });
    const { engine: again } = setup({ storage });
    expect(again.muted).toBe(true);
    again.setMuted(false);
    expect(JSON.parse(storage.getItem(AUDIO_KEY)!)).toEqual({ v: 1, muted: false });
    expect(setup({ storage }).engine.muted).toBe(false);
  });

  it('valor salvo inválido ou de outra versão = padrão ligado', () => {
    for (const raw of ['nada', '{"v":2,"muted":true}', '{"v":1,"muted":"sim"}', 'null']) {
      const storage = new MemStorage();
      storage.setItem(AUDIO_KEY, raw);
      expect(setup({ storage }).engine.muted).toBe(false);
    }
  });

  it('storage que lança não derruba (padrão ligado)', () => {
    const broken = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('cheio');
      },
    };
    const ctx = new FakeCtx();
    const engine = new SoundEngine({ createContext: () => ctx as unknown as AudioContext, storage: broken, now: () => 0 });
    expect(engine.muted).toBe(false);
    expect(() => engine.setMuted(true)).not.toThrow();
    expect(engine.muted).toBe(true);
    engine.setMuted(false);
    engine.unlock();
    engine.play('move');
    expect(ctx.sources.length).toBe(voicesOf('move'));
  });

  it('createContext devolvendo null ou lançando deixa tudo inofensivo', () => {
    const nulled = new SoundEngine({ createContext: () => null, storage: null, now: () => 0 });
    const throwing = new SoundEngine({
      createContext: () => {
        throw new Error('sem Web Audio');
      },
      storage: null,
      now: () => 0,
    });
    for (const e of [nulled, throwing]) {
      expect(() => {
        e.unlock();
        e.unlock();
        for (const ev of SOUND_EVENTS) e.play(ev);
        e.setMuted(true);
        e.setMuted(false);
      }).not.toThrow();
      expect(e.liveVoices).toBe(0);
    }
  });

  it('erro do navegador ao montar uma voz não escapa de play()', () => {
    const ctx = new FakeCtx();
    ctx.createOscillator = () => {
      throw new Error('estado inválido');
    };
    const engine = new SoundEngine({ createContext: () => ctx as unknown as AudioContext, storage: null, now: () => 0 });
    engine.unlock();
    expect(() => engine.play('ok')).not.toThrow();
  });
});

describe('RECIPES', () => {
  it('todo SoundEvent tem receita não vazia, dentro do limite de duração e de vozes', () => {
    const all: SoundEvent[] = ['move', 'slice', 'undo', 'ok', 'wrong', 'done', 'stepYes', 'stepNo', 'stepDone', 'solved'];
    expect([...SOUND_EVENTS].sort()).toEqual([...all].sort());
    for (const e of all) {
      const r = RECIPES[e];
      expect(r.length, e).toBeGreaterThan(0);
      expect(r.length, e).toBeLessThanOrEqual(MAX_VOICES);
      expect(recipeDuration(r), e).toBeLessThanOrEqual(e === 'solved' ? 1.5 : 0.4);
      for (const v of r) {
        expect(v.freq, e).toBeGreaterThan(0);
        expect(v.dur, e).toBeGreaterThan(0);
        expect(v.start, e).toBeGreaterThanOrEqual(0);
        expect(v.gain, e).toBeGreaterThan(0);
        expect(v.gain, e).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('NullSound', () => {
  it('aceita todas as chamadas sem fazer nada', () => {
    expect(() => {
      NullSound.unlock();
      for (const e of SOUND_EVENTS) NullSound.play(e);
      NullSound.setMuted(true);
    }).not.toThrow();
    expect(NullSound.muted).toBe(true);
  });
});

// ---------- ligação com a vista e o controlador ----------
class Recorder implements SoundPlayer {
  played: SoundEvent[] = [];
  muted = false;
  play(e: SoundEvent) {
    this.played.push(e);
  }
  setMuted(v: boolean) {
    this.muted = v;
  }
  unlock() {}
}
function fakeWiring() {
  const listeners: ((m: Move) => void)[] = [];
  const view = { addMoveListener: (fn: (m: Move) => void) => (listeners.push(fn), () => listeners.splice(listeners.indexOf(fn), 1)) };
  const controller: { onEvent: (e: 'scramble' | 'undo' | 'reset' | 'restore' | 'solved' | 'lesson') => void } = { onEvent: () => {} };
  const sound = new Recorder();
  const timers: { fn: () => void; ms: number; live: boolean }[] = [];
  const defer = (fn: () => void, ms: number) => {
    const t = { fn, ms, live: true };
    timers.push(t);
    return () => {
      t.live = false;
    };
  };
  const off = wireSound(sound, view, controller, defer);
  const done = (face: Move['face']) => listeners.forEach((f) => f({ face, turns: 1 } as Move));
  const flush = () => timers.splice(0).forEach((t) => t.live && t.fn());
  return { sound, controller, done, off, listeners, timers, flush };
}

describe('wireSound', () => {
  it('giro de face = move; fatia M/E/S = slice; giro do cubo inteiro = move', () => {
    const { sound, done } = fakeWiring();
    for (const f of ['R', 'U', 'M', 'E', 'S', 'x', 'y', 'z'] as Move['face'][]) done(f);
    expect(sound.played).toEqual(['move', 'move', 'slice', 'slice', 'slice', 'move', 'move', 'move']);
  });

  it('desfazer: o giro inverso soa como undo (no lugar do estalo)', () => {
    const { sound, controller, done } = fakeWiring();
    controller.onEvent('undo');
    expect(sound.played).toEqual([]); // espera a animação do inverso
    done('R');
    done('R');
    expect(sound.played).toEqual(['undo', 'move']);
  });

  it('resolvido: a melodia toca SOLVED_DELAY_MS depois do estalo do último giro', () => {
    const { sound, controller, done, timers, flush } = fakeWiring();
    controller.onEvent('solved');
    expect(sound.played).toEqual([]);
    done('M');
    expect(sound.played).toEqual(['slice']); // o estalo termina antes da melodia
    expect(timers.map((t) => t.ms)).toEqual([SOLVED_DELAY_MS]);
    flush();
    expect(sound.played).toEqual(['slice', 'solved']);
    done('R');
    flush();
    expect(sound.played).toEqual(['slice', 'solved', 'move']);
  });

  it('resetar/embaralhar descartam pendências (até a melodia já agendada); embaralhar não toca nada extra', () => {
    const { sound, controller, done, flush } = fakeWiring();
    controller.onEvent('undo');
    controller.onEvent('solved');
    controller.onEvent('reset');
    controller.onEvent('scramble');
    done('R');
    expect(sound.played).toEqual(['move']);
    controller.onEvent('solved');
    done('R');
    controller.onEvent('reset');
    flush();
    expect(sound.played).toEqual(['move', 'move']);
  });

  it('entrar/sair de aula descarta undo e resolvido pendentes', () => {
    const { sound, controller, done, flush } = fakeWiring();
    controller.onEvent('undo');
    controller.onEvent('lesson');
    done('R');
    expect(sound.played).toEqual(['move']);
    controller.onEvent('solved');
    done('R');
    controller.onEvent('lesson');
    flush();
    expect(sound.played).toEqual(['move', 'move']);
  });

  it('restaurar a posição salva também descarta pendências', () => {
    const { sound, controller, done } = fakeWiring();
    controller.onEvent('undo');
    controller.onEvent('restore');
    done('R');
    expect(sound.played).toEqual(['move']);
  });

  it('preserva um onEvent anterior e a função devolvida desliga tudo', () => {
    const listeners: ((m: Move) => void)[] = [];
    const view = { addMoveListener: (fn: (m: Move) => void) => (listeners.push(fn), () => listeners.splice(listeners.indexOf(fn), 1)) };
    const seen: string[] = [];
    const prev = (e: 'scramble' | 'undo' | 'reset' | 'restore' | 'solved' | 'lesson') => seen.push(e);
    const controller = { onEvent: prev };
    const sound = new Recorder();
    const off = wireSound(sound, view, controller);
    controller.onEvent('reset');
    expect(seen).toEqual(['reset']);
    off();
    expect(listeners).toHaveLength(0);
    expect(controller.onEvent).toBe(prev);
  });
});

describe('unlockOnFirstGesture', () => {
  function target() {
    const handlers = new Map<string, EventListener>();
    return {
      handlers,
      addEventListener: (t: string, fn: EventListener) => handlers.set(t, fn),
      removeEventListener: (t: string) => handlers.delete(t),
    };
  }

  it('escuta pointerdown, pointerup, click, touchend e keydown (toque ativa no pointerup/click)', () => {
    const tg = target();
    unlockOnFirstGesture(tg, NullSound);
    expect([...tg.handlers.keys()].sort()).toEqual(['click', 'keydown', 'pointerdown', 'pointerup', 'touchend']);
  });

  for (const type of ['pointerup', 'click', 'touchend', 'keydown', 'pointerdown']) {
    it(`${type} destrava e, com o contexto rodando, sai`, () => {
      const tg = target();
      let unlocks = 0;
      const sound = { ...new Recorder(), needsGesture: true, unlock: () => (unlocks++, (sound.needsGesture = false)) };
      unlockOnFirstGesture(tg, sound as unknown as SoundPlayer);
      tg.handlers.get(type)!(new Event(type));
      expect(unlocks).toBe(1);
      expect(tg.handlers.size).toBe(0);
    });
  }

  it('fica escutando enquanto o contexto não roda e retoma a cada gesto', () => {
    const tg = target();
    let unlocks = 0;
    const sound = { ...new Recorder(), needsGesture: true, unlock: () => unlocks++ };
    unlockOnFirstGesture(tg, sound as unknown as SoundPlayer);
    tg.handlers.get('pointerdown')!(new Event('pointerdown')); // toque: o pointerdown não ativa no iOS
    expect(tg.handlers.size).toBe(5);
    tg.handlers.get('pointerup')!(new Event('pointerup'));
    expect(unlocks).toBe(2);
    sound.needsGesture = false; // o resume() resolveu
    tg.handlers.get('click')!(new Event('click'));
    expect(unlocks).toBe(3);
    expect(tg.handlers.size).toBe(0);
  });

  it('com a engine real: sai só quando o contexto passa a rodar', () => {
    const tg = target();
    const ctx = new FakeCtx();
    ctx.state = 'suspended';
    let allow = false;
    ctx.resume = () => {
      ctx.resumes++;
      if (allow) ctx.state = 'running';
      return Promise.resolve();
    };
    const engine = new SoundEngine({ createContext: () => ctx as unknown as AudioContext, storage: null, now: () => 0 });
    unlockOnFirstGesture(tg, engine);
    tg.handlers.get('pointerdown')!(new Event('pointerdown'));
    expect(tg.handlers.size).toBe(5);
    allow = true;
    tg.handlers.get('click')!(new Event('click'));
    expect(ctx.state).toBe('running');
    expect(tg.handlers.size).toBe(0);
  });
});
