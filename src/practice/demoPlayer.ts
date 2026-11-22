import type { Move } from '../cube/notation';

export type DemoStatus = 'idle' | 'playing' | 'paused' | 'stopped' | 'done';

/**
 * Player da demonstração em lógica pura: toca um movimento por vez com `run(m, i)` (quem chama anima
 * e aplica no modelo) e só toca o próximo quando recebe `moveDone()` (fim da animação).
 * Pausar deixa o movimento em curso terminar; parar encerra (callbacks atrasados são ignorados).
 */
export class DemoPlayer {
  status: DemoStatus = 'idle';
  private index = 0;
  private inFlight = false;

  constructor(
    readonly moves: Move[],
    private readonly run: (m: Move, i: number) => void,
  ) {}

  /** Movimento a destacar: o que está animando, ou o próximo se pausado; -1 se terminou/parou. */
  get current(): number {
    if (this.status === 'done' || this.status === 'stopped') return -1;
    return this.index;
  }

  play(): void {
    if (this.status === 'done' || this.status === 'stopped' || this.status === 'playing') return;
    this.status = 'playing';
    this.pump();
  }

  pause(): void {
    if (this.status === 'playing') this.status = 'paused';
  }

  stop(): void {
    if (this.status !== 'done') this.status = 'stopped';
    this.inFlight = false;
  }

  moveDone(): void {
    if (!this.inFlight) return;
    this.inFlight = false;
    this.index++;
    this.pump();
  }

  private pump(): void {
    if (this.index >= this.moves.length) {
      this.status = 'done';
      return;
    }
    if (this.status !== 'playing' || this.inFlight) return;
    this.inFlight = true;
    this.run(this.moves[this.index], this.index);
  }
}
