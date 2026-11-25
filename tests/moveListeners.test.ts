import { describe, it, expect } from 'vitest';
import { MoveListeners } from '../src/render/moveListeners';
import type { Move } from '../src/cube/notation';

describe('MoveListeners', () => {
  it('chama cada ouvinte uma vez por jogada, em ordem', () => {
    const l = new MoveListeners();
    const log: string[] = [];
    l.add((m) => log.push('a' + m.face));
    l.add((m) => log.push('b' + m.face));
    l.emit({ face: 'M', turns: 1 });
    l.emit({ face: 'x', turns: 2 } as Move);
    expect(log).toEqual(['aM', 'bM', 'ax', 'bx']);
  });

  it('a função devolvida cancela só aquele ouvinte', () => {
    const l = new MoveListeners();
    const log: string[] = [];
    const off = l.add(() => log.push('a'));
    l.add(() => log.push('b'));
    l.emit({ face: 'U', turns: 1 });
    off();
    off();
    l.emit({ face: 'U', turns: 1 });
    expect(log).toEqual(['a', 'b', 'b']);
  });

  it('cancelar durante a emissão não pula os demais', () => {
    const l = new MoveListeners();
    const log: string[] = [];
    const off = l.add(() => { log.push('a'); off(); });
    l.add(() => log.push('b'));
    l.emit({ face: 'U', turns: 1 });
    expect(log).toEqual(['a', 'b']);
  });
});
