import { beforeEach, describe, expect, it } from 'vitest';
import { initLang, setLang } from '../src/i18n';
import { parseAlgorithm } from '../src/cube/notation';
import {
  decorarKind,
  decorarResultText,
  errorsText,
  notationAria,
  playbackStatus,
  practiceStatus,
  repsText,
  stageLabel,
  trainMeta,
} from '../src/ui/panelText';

const [R, U] = parseAlgorithm("R U'");
const moves = parseAlgorithm("R U' R'");

beforeEach(() => {
  initLang({ storage: null, nav: { language: 'pt-BR' } });
});

describe('playbackStatus', () => {
  it('pt: movimento i de n, pausado, concluído e parado (demo e exemplo)', () => {
    expect(playbackStatus('demo', 'playing', 1, moves)).toBe("Movimento 2 de 3: U'");
    expect(playbackStatus('demo', 'paused', 1, moves)).toBe('Pausado.');
    expect(playbackStatus('demo', 'done', 2, moves)).toBe('Demonstração concluída. Use Repetir para ver de novo.');
    expect(playbackStatus('demo', 'stopped', 2, moves)).toBe('Demonstração parada.');
    expect(playbackStatus('example', 'done', 2, moves)).toBe('Exemplo concluído. Arraste para olhar em volta; clique no cubo ou em “Voltar ao meu cubo” para voltar.');
    expect(playbackStatus('example', 'stopped', 2, moves)).toBe('Exemplo parado.');
  });
  it('en', () => {
    setLang('en');
    expect(playbackStatus('demo', 'playing', 0, moves)).toBe('Move 1 of 3: R');
    expect(playbackStatus('demo', 'paused', 1, moves)).toBe('Paused.');
    expect(playbackStatus('demo', 'done', 2, moves)).toBe('Demonstration finished. Use Replay to watch again.');
    expect(playbackStatus('demo', 'stopped', 2, moves)).toBe('Demonstration stopped.');
    expect(playbackStatus('example', 'done', 2, moves)).toBe('Example finished. Drag to look around; click the cube or “Back to my cube” to go back.');
    expect(playbackStatus('example', 'stopped', 2, moves)).toBe('Example stopped.');
  });
});

describe('practiceStatus', () => {
  it('pt: cada tipo de evento, com e sem notação', () => {
    expect(practiceStatus(null, R, true)).toBe('Faça: R');
    expect(practiceStatus(null, R, false)).toBe('Faça o algoritmo no cubo.');
    expect(practiceStatus(null, null, true)).toBe('Faça o algoritmo no cubo.');
    expect(practiceStatus({ kind: 'ok', move: R, errors: 0 }, U, true)).toBe("Certo. Próximo: U'");
    expect(practiceStatus({ kind: 'ok', move: R, errors: 0 }, U, false)).toBe('Certo.');
    expect(practiceStatus({ kind: 'wrong', move: U, errors: 1 }, R, true)).toBe('U\' não era o esperado; desfeito. Faça: R');
    expect(practiceStatus({ kind: 'wrong', move: U, errors: 1 }, R, false)).toBe("U' não era o esperado; o movimento foi desfeito.");
    expect(practiceStatus({ kind: 'undo', move: R, errors: 0 }, R, true)).toBe('Desfeito. Faça: R');
    expect(practiceStatus({ kind: 'undo', move: R, errors: 0 }, R, false)).toBe('Desfeito.');
    expect(practiceStatus({ kind: 'done', move: R, errors: 2 }, null, true)).toBe('Algoritmo concluído! Erros: 2.');
  });
  it('en', () => {
    setLang('en');
    expect(practiceStatus(null, R, true)).toBe('Do: R');
    expect(practiceStatus(null, R, false)).toBe('Do the algorithm on the cube.');
    expect(practiceStatus({ kind: 'ok', move: R, errors: 0 }, U, true)).toBe("Correct. Next: U'");
    expect(practiceStatus({ kind: 'ok', move: R, errors: 0 }, U, false)).toBe('Correct.');
    expect(practiceStatus({ kind: 'wrong', move: U, errors: 1 }, R, true)).toBe("U' was not the expected move; undone. Do: R");
    expect(practiceStatus({ kind: 'wrong', move: U, errors: 1 }, R, false)).toBe("U' was not the expected move; the move was undone.");
    expect(practiceStatus({ kind: 'undo', move: R, errors: 0 }, R, true)).toBe('Undone. Do: R');
    expect(practiceStatus({ kind: 'undo', move: R, errors: 0 }, R, false)).toBe('Undone.');
    expect(practiceStatus({ kind: 'done', move: R, errors: 0 }, null, true)).toBe('Algorithm complete! Mistakes: 0.');
  });
});

describe('errorsText', () => {
  it('pt e en, com e sem espiar', () => {
    expect(errorsText(3)).toBe('Erros: 3');
    expect(errorsText(1, true)).toBe('Erros: 1 · espiou a notação');
    setLang('en');
    expect(errorsText(3)).toBe('Mistakes: 3');
    expect(errorsText(1, true)).toBe('Mistakes: 1 · peeked at the notation');
  });
});

describe('decorarResultText', () => {
  it('pt: acerto sobe de caixa ou continua na 3; erro volta à 1 com o motivo', () => {
    expect(decorarResultText({ correct: true, errors: 0, peeked: false }, 1)).toBe('Acertou! Algoritmo concluído sem erros. Sobe para a caixa 2.');
    expect(decorarResultText({ correct: true, errors: 0, peeked: false }, 3)).toBe('Acertou! Algoritmo concluído sem erros. Continua na caixa 3.');
    expect(decorarResultText({ correct: false, errors: 1, peeked: false }, 2)).toBe('Não valeu desta vez (1 erro). Volta para a caixa 1.');
    expect(decorarResultText({ correct: false, errors: 3, peeked: false }, 2)).toBe('Não valeu desta vez (3 erros). Volta para a caixa 1.');
    expect(decorarResultText({ correct: false, errors: 0, peeked: true }, 2)).toBe('Não valeu desta vez (espiou a notação). Volta para a caixa 1.');
    expect(decorarResultText({ correct: false, errors: 0, peeked: false }, 2)).toBe('Não valeu desta vez (pulou). Volta para a caixa 1.');
  });
  it('en', () => {
    setLang('en');
    expect(decorarResultText({ correct: true, errors: 0, peeked: false }, 1)).toBe('Correct! Algorithm finished with no mistakes. Moves up to box 2.');
    expect(decorarResultText({ correct: true, errors: 0, peeked: false }, 3)).toBe('Correct! Algorithm finished with no mistakes. Stays in box 3.');
    expect(decorarResultText({ correct: false, errors: 1, peeked: false }, 2)).toBe('Not this time (1 mistake). Back to box 1.');
    expect(decorarResultText({ correct: false, errors: 3, peeked: false }, 2)).toBe('Not this time (3 mistakes). Back to box 1.');
    expect(decorarResultText({ correct: false, errors: 0, peeked: true }, 2)).toBe('Not this time (peeked at the notation). Back to box 1.');
    expect(decorarResultText({ correct: false, errors: 0, peeked: false }, 2)).toBe('Not this time (skipped). Back to box 1.');
  });
});

describe('trainMeta, stageLabel, decorarKind', () => {
  it('pt: singular e plural', () => {
    expect(trainMeta({ box: 2, hits: 1, misses: 0 })).toBe('Caixa 2 · Nome · 1 acerto · 0 erros');
    expect(trainMeta({ box: 3, hits: 4, misses: 1 })).toBe('Caixa 3 · De memória · 4 acertos · 1 erro');
    expect(stageLabel('notacao')).toBe('Notação');
    expect(decorarKind('memoria', 3)).toBe('Decorar · De memória (caixa 3)');
  });
  it('en', () => {
    setLang('en');
    expect(trainMeta({ box: 2, hits: 1, misses: 0 })).toBe('Box 2 · Name · 1 hit · 0 misses');
    expect(trainMeta({ box: 3, hits: 4, misses: 1 })).toBe('Box 3 · From memory · 4 hits · 1 miss');
    expect(stageLabel('notacao')).toBe('Notation');
    expect(decorarKind('memoria', 3)).toBe('Memorize · From memory (box 3)');
  });
});

describe('repsText, notationAria', () => {
  it('pt e en', () => {
    expect(repsText(2, 3)).toBe('Repetição 2 de 3');
    expect(repsText(null, 3)).toBe('3 repetições');
    expect(notationAria("R U R'")).toBe("Notação: R U R'");
    setLang('en');
    expect(repsText(2, 3)).toBe('Repetition 2 of 3');
    expect(repsText(null, 3)).toBe('3 repetitions');
    expect(notationAria("R U R'")).toBe("Notation: R U R'");
  });
});
