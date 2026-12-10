/**
 * Sons sintetizados com a Web Audio API nativa (sem arquivos, sem biblioteca).
 *
 * Regras (spec v1.1, O4): nada toca antes do primeiro gesto do usuário (`unlock()`), tudo pode ser
 * silenciado (a escolha persiste), e sem Web Audio ou com o contexto quebrado o app segue mudo, sem erro.
 * As receitas são dados (`RECIPES`), então dá para trocar por gravações depois sem mexer em quem toca.
 */
import type { Move, MoveName } from '../cube/notation';

export type SoundEvent = 'move' | 'slice' | 'undo' | 'ok' | 'wrong' | 'done' | 'stepYes' | 'stepNo' | 'stepDone' | 'solved';

export const SOUND_EVENTS: readonly SoundEvent[] = ['move', 'slice', 'undo', 'ok', 'wrong', 'done', 'stepYes', 'stepNo', 'stepDone', 'solved'];

export interface SoundPlayer {
  play(e: SoundEvent): void;
  readonly muted: boolean;
  setMuted(v: boolean): void;
  unlock(): void;
  /**
   * Verdadeiro enquanto um gesto do usuário ainda pode destravar o áudio (contexto não criado ou suspenso).
   * Ausente/falso: nada a destravar (já roda, ou não há Web Audio).
   */
  readonly needsGesture?: boolean;
}

/**
 * Uma voz: um oscilador ou um ruído com envelope curto (ataque rápido, queda exponencial).
 * - `freq`/`endFreq`: frequência do oscilador (Hz), ou o centro do filtro passa-banda do ruído; com
 *   `endFreq` a frequência desliza até lá durante a voz.
 * - `start`/`dur`: segundos a partir do disparo do evento.
 * - `gain`: pico (0..1) antes do master.
 * - `filter`: corte de um passa-baixa opcional (Hz), para amaciar o timbre.
 */
export interface Voice {
  type: OscillatorType | 'noise';
  freq: number;
  endFreq?: number;
  start: number;
  dur: number;
  gain: number;
  filter?: number;
}

export const AUDIO_KEY = 'rubik-simulador:audio:v1';
export const MASTER_GAIN = 0.25;
export const MAX_VOICES = 8;
/** Intervalo mínimo entre dois estalos de giro ('move'/'slice'); o excesso é descartado. */
export const MIN_CLICK_GAP_MS = 35;
/** Atraso da melodia de vitória depois do estalo final (> duração do estalo mais longo, 80 ms): não o corta. */
export const SOLVED_DELAY_MS = 90;

// Notas (Hz)
const G4 = 392;
const B4 = 493.88;
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;
const E6 = 1318.51;
const G6 = 1567.98;

/**
 * Timbres. O estalo de plástico é um "tic" de ruído agudo (o encaixe), um "toc" de ruído médio (o corpo)
 * e um tom curto que cai de afinação (a ressonância da peça). Os retornos são senoides/triângulos suaves.
 */
export const RECIPES: Record<SoundEvent, Voice[]> = {
  move: [
    { type: 'noise', freq: 3400, endFreq: 2200, start: 0, dur: 0.03, gain: 0.7 },
    { type: 'noise', freq: 1100, endFreq: 700, start: 0.004, dur: 0.055, gain: 0.45, filter: 2400 },
    { type: 'triangle', freq: 460, endFreq: 300, start: 0, dur: 0.06, gain: 0.28, filter: 1800 },
  ],
  slice: [
    { type: 'noise', freq: 2300, endFreq: 1500, start: 0, dur: 0.035, gain: 0.65 },
    { type: 'noise', freq: 720, endFreq: 460, start: 0.005, dur: 0.07, gain: 0.5, filter: 1600 },
    { type: 'triangle', freq: 320, endFreq: 200, start: 0, dur: 0.08, gain: 0.3, filter: 1200 },
  ],
  undo: [
    { type: 'noise', freq: 1600, endFreq: 1000, start: 0, dur: 0.04, gain: 0.35, filter: 1800 },
    { type: 'sine', freq: 360, endFreq: 520, start: 0, dur: 0.07, gain: 0.22 },
  ],
  ok: [
    { type: 'sine', freq: E6, start: 0, dur: 0.16, gain: 0.32 },
    { type: 'triangle', freq: E5, start: 0, dur: 0.14, gain: 0.16, filter: 2500 },
  ],
  wrong: [
    { type: 'triangle', freq: 220, endFreq: 175, start: 0, dur: 0.22, gain: 0.42, filter: 900 },
    { type: 'sine', freq: 110, endFreq: 92, start: 0, dur: 0.24, gain: 0.3 },
  ],
  done: [
    { type: 'triangle', freq: C5, start: 0, dur: 0.36, gain: 0.26, filter: 3000 },
    { type: 'triangle', freq: E5, start: 0.025, dur: 0.34, gain: 0.22, filter: 3000 },
    { type: 'triangle', freq: G5, start: 0.05, dur: 0.33, gain: 0.2, filter: 3000 },
  ],
  stepYes: [
    { type: 'sine', freq: C6, start: 0, dur: 0.14, gain: 0.26 },
    { type: 'sine', freq: E6, start: 0.07, dur: 0.14, gain: 0.24 },
    { type: 'sine', freq: G6, start: 0.14, dur: 0.22, gain: 0.24 },
  ],
  stepNo: [
    { type: 'sine', freq: G4, start: 0, dur: 0.12, gain: 0.26 },
    { type: 'sine', freq: G4, start: 0.13, dur: 0.14, gain: 0.22 },
  ],
  stepDone: [
    { type: 'triangle', freq: G4, start: 0, dur: 0.34, gain: 0.24, filter: 2600 },
    { type: 'triangle', freq: B4, start: 0.03, dur: 0.33, gain: 0.2, filter: 2600 },
    { type: 'triangle', freq: D5, start: 0.06, dur: 0.32, gain: 0.2, filter: 2600 },
  ],
  solved: [
    { type: 'triangle', freq: C5, start: 0, dur: 0.15, gain: 0.3, filter: 3200 },
    { type: 'triangle', freq: E5, start: 0.11, dur: 0.15, gain: 0.3, filter: 3200 },
    { type: 'triangle', freq: G5, start: 0.22, dur: 0.15, gain: 0.3, filter: 3200 },
    { type: 'triangle', freq: C6, start: 0.33, dur: 0.6, gain: 0.32, filter: 3600 },
    { type: 'sine', freq: E6, start: 0.33, dur: 0.95, gain: 0.12 },
    { type: 'sine', freq: G4, start: 0.33, dur: 1.05, gain: 0.2 },
    { type: 'noise', freq: 7000, start: 0.33, dur: 0.25, gain: 0.08 },
  ],
};

/** Duração total de uma receita, em segundos. */
export function recipeDuration(r: Voice[]): number {
  return r.reduce((m, v) => Math.max(m, v.start + v.dur), 0);
}

/** Variação leve de afinação por giro (ciclo fixo: previsível nos testes, varia o bastante ao ouvido). */
const CLICK_DETUNE = [1, 1.035, 0.975, 1.015, 0.96, 1.025, 0.99];

type Storageish = Pick<Storage, 'getItem' | 'setItem'>;

export interface SoundDeps {
  createContext?: () => AudioContext | null;
  storage?: Storageish | null;
  now?: () => number;
}

function defaultContext(): AudioContext | null {
  const g = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const C = g.AudioContext ?? g.webkitAudioContext;
  return C ? new C() : null;
}

function defaultStorage(): Storageish | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

interface LiveVoice {
  src: AudioScheduledSourceNode;
  env: GainNode;
  endMs: number;
}

export class SoundEngine implements SoundPlayer {
  private readonly createContext: () => AudioContext | null;
  private readonly storage: Storageish | null;
  private readonly now: () => number;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private unlocked = false;
  /** createContext devolveu null ou lançou: sem Web Audio, não tenta de novo. */
  private unavailable = false;
  private live: LiveVoice[] = [];
  private lastClickMs = -Infinity;
  private clickCount = 0;
  private _muted: boolean;

  constructor(deps: SoundDeps = {}) {
    this.createContext = deps.createContext ?? defaultContext;
    this.storage = deps.storage === undefined ? defaultStorage() : deps.storage;
    this.now = deps.now ?? (() => performance.now());
    this._muted = this.load();
  }

  get muted(): boolean {
    return this._muted;
  }

  /** Vozes ainda soando (as que já acabaram saem da conta). */
  get liveVoices(): number {
    this.prune();
    return this.live.length;
  }

  setMuted(v: boolean): void {
    this._muted = v;
    if (v) this.cut(this.live.length);
    try {
      this.storage?.setItem(AUDIO_KEY, JSON.stringify({ v: 1, muted: v }));
    } catch {
      // armazenamento cheio/bloqueado: a escolha vale só nesta sessão
    }
  }

  get needsGesture(): boolean {
    if (this.unavailable) return false;
    if (!this.ctx) return true;
    return this.ctx.state === 'suspended';
  }

  /** Chamar dentro de um gesto do usuário: cria (uma vez) e retoma o AudioContext. */
  unlock(): void {
    this.unlocked = true;
    if (this.unavailable) return;
    try {
      if (!this.ctx) {
        const ctx = this.createContext();
        if (!ctx) {
          this.unavailable = true;
          return;
        }
        const master = ctx.createGain();
        master.gain.value = MASTER_GAIN;
        master.connect(ctx.destination);
        this.ctx = ctx;
        this.master = master;
      }
      this.resume();
    } catch {
      this.unavailable = true;
      this.ctx = null;
      this.master = null;
    }
  }

  play(e: SoundEvent): void {
    if (!this.unlocked || this._muted || !this.ctx || !this.master) return;
    // contexto suspenso (autoplay bloqueado, aba interrompida, iOS): currentTime parado; agendar aqui
    // acumularia vozes que disparariam todas juntas no próximo resume(). Tenta retomar e descarta o som.
    if (this.ctx.state !== 'running') {
      try {
        this.resume();
      } catch {
        // ignora
      }
      return;
    }
    const recipe = RECIPES[e];
    const isClick = e === 'move' || e === 'slice';
    const t = this.now();
    if (isClick && t - this.lastClickMs < MIN_CLICK_GAP_MS) return;
    this.prune();
    const room = MAX_VOICES - this.live.length;
    if (recipe.length > room) {
      // estalo sem espaço é descartado; retorno (acerto, erro, vitória) corta as vozes mais antigas
      if (isClick) return;
      this.cut(recipe.length - room);
    }
    if (isClick) {
      this.lastClickMs = t;
      this.clickCount++;
    }
    const detune = isClick ? CLICK_DETUNE[this.clickCount % CLICK_DETUNE.length] : 1;
    try {
      const t0 = this.ctx.currentTime;
      for (const v of recipe) this.voice(v, t0, t, detune);
    } catch {
      // nó recusado pelo navegador: fica sem este som, o app segue
    }
  }

  private voice(v: Voice, t0: number, nowMs: number, detune: number): void {
    const ctx = this.ctx!;
    const start = t0 + v.start;
    const end = start + v.dur;
    let src: AudioScheduledSourceNode;
    let out: AudioNode;
    if (v.type === 'noise') {
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuffer();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(v.freq * detune, start);
      if (v.endFreq) bp.frequency.exponentialRampToValueAtTime(v.endFreq * detune, end);
      s.connect(bp);
      src = s;
      out = bp;
    } else {
      const o = ctx.createOscillator();
      o.type = v.type;
      o.frequency.setValueAtTime(v.freq * detune, start);
      if (v.endFreq) o.frequency.exponentialRampToValueAtTime(v.endFreq * detune, end);
      src = o;
      out = o;
    }
    if (v.filter) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(v.filter, start);
      out.connect(lp);
      out = lp;
    }
    const env = ctx.createGain();
    // ataque quase instantâneo para estalos, um pouco mais macio para tons; queda exponencial
    const attack = v.type === 'noise' ? 0.002 : Math.min(0.01, v.dur * 0.15);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(v.gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    out.connect(env);
    env.connect(this.master!);
    src.start(start);
    src.stop(end);
    const lv: LiveVoice = { src, env, endMs: nowMs + (v.start + v.dur) * 1000 };
    src.onended = () => {
      try {
        env.disconnect();
      } catch {
        // já desligado
      }
    };
    this.live.push(lv);
  }

  /** 0,5 s de ruído branco, criado uma vez e reaproveitado. */
  private noiseBuffer(): AudioBuffer {
    if (!this.noise) {
      const ctx = this.ctx!;
      const len = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    return this.noise;
  }

  private prune(): void {
    const t = this.now();
    this.live = this.live.filter((v) => v.endMs > t);
  }

  /** Corta as `n` vozes mais antigas com uma rampa de 4 ms (evita estalo digital). */
  private cut(n: number): void {
    const ctx = this.ctx;
    const gone = this.live.splice(0, n);
    if (!ctx) return;
    for (const v of gone) {
      try {
        const t = ctx.currentTime;
        v.env.gain.cancelScheduledValues(t);
        v.env.gain.setValueAtTime(v.env.gain.value, t);
        v.env.gain.linearRampToValueAtTime(0, t + 0.004);
        v.src.stop(t + 0.004);
      } catch {
        // voz já parada
      }
    }
  }

  private resume(): void {
    const ctx = this.ctx;
    if (ctx && ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  private load(): boolean {
    try {
      const raw = this.storage?.getItem(AUDIO_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw) as { v?: unknown; muted?: unknown } | null;
      return !!d && d.v === 1 && d.muted === true;
    } catch {
      return false; // falha de armazenamento = padrão ligado
    }
  }
}

/** Jogador mudo: usado quando ninguém injeta som (testes, painel isolado). */
export const NullSound: SoundPlayer = {
  play() {},
  muted: true,
  setMuted() {},
  unlock() {},
};

const SLICES: ReadonlySet<MoveName> = new Set<MoveName>(['M', 'E', 'S']);

type ControllerEvent = 'scramble' | 'undo' | 'reset' | 'restore' | 'solved' | 'lesson';

/**
 * Liga o som à vista e ao controlador:
 * - cada giro concluído estala ('slice' para M/E/S, 'move' para faces e x/y/z);
 * - "Desfazer" troca o estalo do giro inverso pelo som de desfazer (toca quando a animação termina);
 * - "Resolvido" toca a melodia `SOLVED_DELAY_MS` depois do estalo do último giro;
 * - Embaralhar não tem som próprio: os giros animados já chacoalham.
 * Devolve a função que desfaz a ligação.
 */
export function wireSound(
  sound: SoundPlayer,
  view: { addMoveListener(fn: (m: Move) => void): () => void },
  controller: { onEvent: (e: ControllerEvent) => void },
  defer: (fn: () => void, ms: number) => () => void = (fn, ms) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
): () => void {
  const prev = controller.onEvent;
  let undos = 0;
  let solved = false;
  let cancelSolved: (() => void) | null = null;
  const off = view.addMoveListener((m) => {
    if (undos > 0) {
      undos--;
      sound.play('undo');
    } else sound.play(SLICES.has(m.face) ? 'slice' : 'move');
    if (solved) {
      solved = false;
      // um pouco depois, quando o estalo já acabou: a melodia não precisa cortar as vozes dele
      cancelSolved = defer(() => {
        cancelSolved = null;
        sound.play('solved');
      }, SOLVED_DELAY_MS);
    }
  });
  const onEvent = (e: ControllerEvent) => {
    prev(e);
    if (e === 'undo') undos++;
    else if (e === 'solved') solved = true;
    else {
      // resetar/restaurar/embaralhar/entrar ou sair de aula descartam a fila de giros: pendências não valem mais
      undos = 0;
      solved = false;
      cancelSolved?.();
      cancelSolved = null;
    }
  };
  controller.onEvent = onEvent;
  return () => {
    off();
    cancelSolved?.();
    if (controller.onEvent === onEvent) controller.onEvent = prev;
  };
}

/**
 * Destrava o som nos gestos do usuário. O toque só "ativa" a página no pointerup/touchend/click (no iOS o
 * resume() feito no pointerdown não vale), então escuta todos e só sai quando nada mais falta destravar
 * (`needsGesture` falso: contexto rodando, ou sem Web Audio). Cada gesto chama `unlock()`, que retoma o contexto.
 */
export function unlockOnFirstGesture(
  target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  sound: SoundPlayer,
): () => void {
  const types = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
  const stop = () => types.forEach((t) => target.removeEventListener(t, handler, true));
  const handler = () => {
    sound.unlock();
    if (!sound.needsGesture) stop();
  };
  types.forEach((t) => target.addEventListener(t, handler, true));
  return stop;
}
