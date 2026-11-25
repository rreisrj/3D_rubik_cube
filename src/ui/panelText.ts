/**
 * Formatadores puros dos textos dinâmicos do painel (status do Praticar/Decorar, "Movimento i de n",
 * "Erros: n"…). Cada um lê o dicionário no momento da chamada, então seguem o idioma ativo.
 */
import { formatAlgorithm, type Move } from '../cube/notation';
import { t } from '../i18n';
import { stageOf, type Stage } from '../practice/decorar';
import type { DemoStatus } from '../practice/demoPlayer';
import type { PracticeEvent } from '../practice/practiceBinding';

const moveText = (m: Move): string => formatAlgorithm([m]);

/** Estágio do Decorar no idioma ativo. */
export const stageLabel = (stage: Stage): string => t(`stage.${stage}`);

/** Rótulo do cabeçalho de uma aula do Decorar: estágio e caixa. */
export const decorarKind = (stage: Stage, box: 1 | 2 | 3): string => t('act.decorar', { stage: stageLabel(stage), box });

/** Texto de status de uma reprodução: Demonstrar (`demo`) ou Ver exemplo (`example`). */
export function playbackStatus(kind: 'demo' | 'example', st: DemoStatus, cur: number, moves: Move[]): string {
  if (st === 'done') return t(`${kind}.done`);
  if (st === 'stopped') return t(`${kind}.stopped`);
  if (st === 'paused') return t('play.paused');
  return t('play.move', { i: cur + 1, n: moves.length, move: moveText(moves[cur]) });
}

/** Status do Praticar/Decorar. `expected` é o próximo movimento (null ao terminar); `showNotation` diz se a notação está à vista. */
export function practiceStatus(e: PracticeEvent | null, expected: Move | null, showNotation: boolean): string {
  const next = showNotation && expected ? moveText(expected) : null;
  if (!e) return next ? t('practice.do', { move: next }) : t('practice.start');
  if (e.kind === 'wrong')
    return next ? t('practice.wrong.next', { move: moveText(e.move), next }) : t('practice.wrong', { move: moveText(e.move) });
  if (e.kind === 'done') return t('practice.done', { errors: e.errors });
  if (e.kind === 'undo') return next ? t('practice.undo.next', { move: next }) : t('practice.undo');
  return next ? t('practice.ok.next', { move: next }) : t('practice.ok');
}

/** "Erros: n", com a marca de quem espiou a notação (Decorar). */
export const errorsText = (n: number, peeked = false): string => t(peeked ? 'errors.peeked' : 'errors.count', { n });

/** Resultado de um cartão do Decorar: sobe de caixa ou volta para a 1, com o motivo. */
export function decorarResultText(r: { correct: boolean; errors: number; peeked: boolean }, box: number): string {
  if (r.correct) return t('decorar.correct', { next: box >= 3 ? t('decorar.stay') : t('decorar.up', { box: box + 1 }) });
  const reason =
    r.errors > 0
      ? t(r.errors === 1 ? 'decorar.reason.errors.one' : 'decorar.reason.errors.other', { n: r.errors })
      : r.peeked
        ? t('decorar.reason.peeked')
        : t('decorar.reason.skipped');
  return t('decorar.wrong', { reason });
}

/** Linha de metadados de um cartão em "Meu treino". */
export function trainMeta(c: { box: 1 | 2 | 3; hits: number; misses: number }): string {
  const hits = t(c.hits === 1 ? 'train.hits.one' : 'train.hits.other', { n: c.hits });
  const misses = t(c.misses === 1 ? 'train.misses.one' : 'train.misses.other', { n: c.misses });
  return t('train.meta', { box: c.box, stage: stageLabel(stageOf(c.box)), hits, misses });
}

/** Linha sob a notação: "Repetição r de n" durante a execução (`rep` null = só o total). */
export const repsText = (rep: number | null, total: number): string =>
  rep === null ? t('notation.reps', { n: total }) : t('notation.rep', { rep, total });

/** Nome acessível da linha de notação. */
export const notationAria = (text: string): string => t('notation.aria', { text });

/** Uma linha da dica de um passo; `label` é o rótulo do bloco ("Como segurar"…) quando a linha começa por ele. */
export interface DicaLine {
  label: string | null;
  text: string;
}

/**
 * Quebra a dica em linhas (separadas por "\n") e reconhece os rótulos dos três blocos no idioma ativo
 * (`dica.label.hold|do|done`, seguidos de ":"), para o painel mostrá-los em destaque.
 */
export function dicaLines(dica: string): DicaLine[] {
  const labels = [t('dica.label.hold'), t('dica.label.do'), t('dica.label.done')];
  return dica
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => {
      const label = labels.find((l) => line.startsWith(`${l}:`));
      return label ? { label, text: line.slice(label.length + 1).trim() } : { label: null, text: line };
    });
}
