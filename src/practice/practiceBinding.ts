import type { Move } from '../cube/notation';
import type { LessonHooks } from '../controller';
import type { PracticeSession } from './practice';

export interface PracticeEvent {
  kind: 'ok' | 'wrong' | 'done' | 'undo';
  move: Move;
  errors: number;
}

/**
 * Liga um `PracticeSession` aos ganchos de aula do Controller (motor do Praticar e do Decorar).
 * - Cada jogada do usuário vai para `feed`. Em `wrong`, a jogada é desfeita no cubo com `ctl.undo()`
 *   (anima a inversa), o que dispara `onUndo` e chama `practice.undo()` uma vez, como o contrato pede.
 * - Desfazer do usuário (botão Desfazer) também volta o conferidor um passo.
 * - Depois de `done`, jogadas extras ficam livres (não são conferidas); desfazê-las não mexe na prática.
 */
export function bindPractice(
  ctl: { undo(): void },
  practice: PracticeSession,
  onEvent: (e: PracticeEvent) => void,
): LessonHooks {
  let free = 0; // jogadas livres feitas depois do `done`
  let reverting = false; // desfazendo um `wrong`: o evento é o próprio `wrong`
  return {
    onMove(m) {
      if (practice.position === null) {
        free++;
        return;
      }
      const r = practice.feed(m);
      if (r === 'wrong') {
        reverting = true;
        try {
          ctl.undo();
        } finally {
          reverting = false;
        }
      }
      onEvent({ kind: r, move: m, errors: practice.errors });
    },
    onUndo(m) {
      if (free > 0) {
        free--;
        return;
      }
      practice.undo();
      if (!reverting) onEvent({ kind: 'undo', move: m, errors: practice.errors });
    },
  };
}
