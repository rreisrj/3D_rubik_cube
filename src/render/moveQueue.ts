import type { Move } from '../cube/notation';

// Fila de jogadas em lógica pura (sem DOM nem Three). Roda uma jogada por vez, em ordem.
// `run` inicia a jogada (ex.: animação) e chama `done` quando ela termina.
export class MoveQueue {
  private pending: Move[] = [];
  private running = false;
  private epoch = 0;

  constructor(private readonly run: (m: Move, done: () => void) => void) {}

  /** Jogadas aguardando (a que está em curso não conta). */
  get length(): number {
    return this.pending.length;
  }

  /** Há uma jogada em curso. */
  get busy(): boolean {
    return this.running;
  }

  enqueue(m: Move): void {
    this.pending.push(m);
    this.pump();
  }

  /** Descarta as pendentes; a jogada em curso termina normalmente. */
  clear(): void {
    this.pending = [];
  }

  /** Descarta as pendentes e abandona a em curso (o `done` dela passa a ser ignorado). */
  reset(): void {
    this.pending = [];
    this.running = false;
    this.epoch++;
  }

  private pump(): void {
    if (this.running) return;
    const next = this.pending.shift();
    if (!next) return;
    this.running = true;
    const epoch = this.epoch;
    let called = false;
    this.run(next, () => {
      if (called || epoch !== this.epoch) return;
      called = true;
      this.running = false;
      this.pump();
    });
  }
}
