import type { Move } from '../cube/notation';

/** Conjunto de ouvintes de jogadas concluídas, sem DOM (testável sem WebGL). */
export class MoveListeners {
  private readonly fns = new Set<(m: Move) => void>();

  /** Registra um ouvinte; devolve a função que o cancela. */
  add(fn: (m: Move) => void): () => void {
    this.fns.add(fn);
    return () => {
      this.fns.delete(fn);
    };
  }

  /** Chama os ouvintes em ordem de registro (sobre uma cópia: cancelar durante a emissão é seguro). */
  emit(m: Move): void {
    for (const fn of [...this.fns]) fn(m);
  }
}
