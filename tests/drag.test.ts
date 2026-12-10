import { describe, it, expect } from 'vitest';
import type { Face, Move } from '../src/cube/notation';
import { applyMove, createSolved, type Vec3 } from '../src/cube/state';
import { moveFromDrag, moveFromKey, attachKeys, attachDrag, DRAG_MIN_WORLD } from '../src/render/drag';

const NORMAL: Record<Face, Vec3> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};
const fmt = (m: Move | null) => (m ? m.face + (m.turns === 3 ? "'" : m.turns === 2 ? '2' : '') : null);
const big = 1; // arrasto bem acima do limiar

describe('moveFromDrag: casos de cubo real (escritos à mão)', () => {
  it('face F, linha de cima arrastada para a direita -> U\'', () => {
    expect(fmt(moveFromDrag('F', [0, 1, 1], [big, 0, 0]))).toBe("U'");
    expect(fmt(moveFromDrag('F', [-1, 1, 1], [big, 0, 0]))).toBe("U'");
  });
  it('face F, linha de cima arrastada para a esquerda -> U', () => {
    expect(fmt(moveFromDrag('F', [0, 1, 1], [-big, 0, 0]))).toBe('U');
  });
  it('face F, linha de baixo para a direita -> D; para a esquerda -> D\'', () => {
    expect(fmt(moveFromDrag('F', [0, -1, 1], [big, 0, 0]))).toBe('D');
    expect(fmt(moveFromDrag('F', [0, -1, 1], [-big, 0, 0]))).toBe("D'");
  });
  it('face F, coluna da direita para cima -> R; para baixo -> R\'', () => {
    expect(fmt(moveFromDrag('F', [1, 0, 1], [0, big, 0]))).toBe('R');
    expect(fmt(moveFromDrag('F', [1, 0, 1], [0, -big, 0]))).toBe("R'");
  });
  it('face F, coluna da esquerda para cima -> L\'; para baixo -> L', () => {
    expect(fmt(moveFromDrag('F', [-1, 0, 1], [0, big, 0]))).toBe("L'");
    expect(fmt(moveFromDrag('F', [-1, 0, 1], [0, -big, 0]))).toBe('L');
  });
  it('face U, fileira da frente para a direita -> F', () => {
    expect(fmt(moveFromDrag('U', [0, 1, 1], [big, 0, 0]))).toBe('F');
  });
  it('face R, coluna da frente (z=1) para cima -> F\'', () => {
    expect(fmt(moveFromDrag('R', [1, 0, 1], [0, big, 0]))).toBe("F'");
  });
  it('face R, linha de cima arrastada para frente (+z) -> U', () => {
    // U horário leva R -> F
    expect(fmt(moveFromDrag('R', [1, 1, 0], [0, 0, big]))).toBe('U');
  });
  it('face B, linha de cima arrastada para +x -> U (B -> R)', () => {
    expect(fmt(moveFromDrag('B', [0, 1, -1], [big, 0, 0]))).toBe('U');
  });
  it('face D, fileira da frente para a direita -> F\'', () => {
    expect(fmt(moveFromDrag('D', [0, -1, 1], [big, 0, 0]))).toBe("F'");
  });
  it('face L, coluna da frente para cima -> F', () => {
    expect(fmt(moveFromDrag('L', [-1, 0, 1], [0, big, 0]))).toBe('F');
  });
});

describe('moveFromDrag: todas as faces e direções (oráculo = applyMove)', () => {
  const tangents = (n: Vec3): Vec3[] => {
    const axes: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    return axes.filter((a) => a.some((v, i) => v !== 0 && n[i] === 0));
  };
  for (const face of Object.keys(NORMAL) as Face[]) {
    const n = NORMAL[face];
    const [t1, t2] = tangents(n);
    it(`face ${face}: a peça tocada anda no sentido do arrasto`, () => {
      for (const s1 of [-1, 1])
        for (const s2 of [-1, 1]) {
          const pos: Vec3 = [0, 1, 2].map((i) => n[i] + s1 * t1[i] + s2 * t2[i]) as Vec3;
          for (const t of [t1, t2])
            for (const sd of [-1, 1]) {
              const d: Vec3 = t.map((v) => v * sd * big) as Vec3;
              const mv = moveFromDrag(face, pos, d);
              expect(mv, `${face} ${pos} ${d}`).not.toBeNull();
              expect(mv!.turns === 1 || mv!.turns === 3).toBe(true);
              const after = applyMove(createSolved(), mv!).cubies.find(
                (c) => c.home.join() === pos.join(),
              )!;
              // posição do adesivo (centro da peça + meia normal girada pela peça)
              const stick = [0, 1, 2].map(
                (i) => after.pos[i] + 0.5 * (after.rot[i][0] * n[0] + after.rot[i][1] * n[1] + after.rot[i][2] * n[2]),
              );
              const disp = [0, 1, 2].map((i) => stick[i] - (pos[i] + 0.5 * n[i]));
              const along = disp[0] * d[0] + disp[1] * d[1] + disp[2] * d[2];
              expect(along, `${face} ${pos} ${d} -> ${fmt(mv)}`).toBeGreaterThan(0);
              // a camada girada contém a peça tocada e é perpendicular ao arrasto
              const lay = mv!.face as Face;
              expect(NORMAL[lay].map((v, i) => v * pos[i]).reduce((a, b) => a + b)).toBe(1);
            }
        }
    });
  }
});

describe('moveFromDrag: limiar, ambiguidade e eixo dominante', () => {
  it('arrasto curto -> null', () => {
    expect(moveFromDrag('F', [0, 1, 1], [DRAG_MIN_WORLD / 2, 0, 0])).toBeNull();
    expect(moveFromDrag('F', [0, 1, 1], [0, 0, 0])).toBeNull();
  });
  it('só conta o componente no plano da face (profundidade ignorada)', () => {
    expect(moveFromDrag('F', [0, 1, 1], [0, 0, 5])).toBeNull();
  });
  it('centro da face arrastado: fatia M/E (v1.1)', () => {
    expect(fmt(moveFromDrag('F', [0, 0, 1], [0, big, 0]))).toBe("M'");
    expect(fmt(moveFromDrag('F', [0, 0, 1], [0, -big, 0]))).toBe('M');
    expect(fmt(moveFromDrag('F', [0, 0, 1], [big, 0, 0]))).toBe('E');
    expect(fmt(moveFromDrag('F', [0, 0, 1], [-big, 0, 0]))).toBe("E'");
  });
  it('aresta: arrastar ao longo da camada do meio gira a fatia', () => {
    // aresta F-U (0,1,1) arrastada para cima: camada x=0 -> M'
    expect(fmt(moveFromDrag('F', [0, 1, 1], [0, big, 0]))).toBe("M'");
    // aresta F-R (1,0,1) arrastada para a direita: camada y=0 -> E
    expect(fmt(moveFromDrag('F', [1, 0, 1], [big, 0, 0]))).toBe('E');
  });
  it('fatia S: face U, centro em z=0 arrastado para +x', () => {
    expect(fmt(moveFromDrag('U', [0, 1, 0], [big, 0, 0]))).toBe('S');
    expect(fmt(moveFromDrag('U', [0, 1, 0], [-big, 0, 0]))).toBe("S'");
  });
  it('fatia: peça tocada anda no sentido do arrasto (oráculo = applyMove)', () => {
    for (const [face, pos, d] of [
      ['F', [0, 0, 1], [0, big, 0]],
      ['F', [0, 0, 1], [big, 0, 0]],
      ['U', [0, 1, 0], [big, 0, 0]],
      ['R', [1, 0, 0], [0, 0, big]],
    ] as [Face, Vec3, Vec3][]) {
      const mv = moveFromDrag(face, pos, d)!;
      const n = NORMAL[face];
      const after = applyMove(createSolved(), mv).cubies.find((c) => c.home.join() === pos.join())!;
      const stick = [0, 1, 2].map(
        (i) => after.pos[i] + 0.5 * (after.rot[i][0] * n[0] + after.rot[i][1] * n[1] + after.rot[i][2] * n[2]),
      );
      const disp = [0, 1, 2].map((i) => stick[i] - (pos[i] + 0.5 * n[i]));
      expect(disp[0] * d[0] + disp[1] * d[1] + disp[2] * d[2], `${face} ${fmt(mv)}`).toBeGreaterThan(0);
    }
  });
  it('arrasto diagonal escolhe o eixo dominante', () => {
    expect(fmt(moveFromDrag('F', [1, 1, 1], [0.9, 0.3, 0]))).toBe("U'");
    expect(fmt(moveFromDrag('F', [1, 1, 1], [0.3, 0.9, 0]))).toBe('R');
    expect(fmt(moveFromDrag('F', [1, 1, 1], [-0.9, -0.3, 0]))).toBe('U');
    expect(fmt(moveFromDrag('F', [1, 1, 1], [-0.3, -0.9, 0]))).toBe("R'");
  });
});

describe('moveFromDrag: limiar em pixels equivalentes', () => {
  it('arrasto de ~12px (0.12 unidades) com limiar zero gera jogada', () => {
    expect(fmt(moveFromDrag('F', [0, 1, 1], [0.12, 0, 0], 0))).toBe("U'");
  });
  it('mesmo arrasto com o limiar padrão continua null', () => {
    expect(moveFromDrag('F', [0, 1, 1], [0.12, 0, 0])).toBeNull();
  });
});

describe('attachDrag (view e canvas falsos)', () => {
  const setup = (hit: boolean) => {
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    (canvas as { style: Partial<CSSStyleDeclaration> }).style = { touchAction: 'auto' };
    (canvas as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
    const orbit: boolean[] = [];
    const view = {
      canvas,
      pick: () => (hit ? { face: 'F' as Face, pos: [0, 1, 1] as Vec3, worldNormal: [0, 0, 1] as Vec3 } : null),
      setOrbitEnabled: (e: boolean) => orbit.push(e),
      worldDirToScreen: (d: Vec3): [number, number] => [d[0] * 100, -d[1] * 100],
    };
    const moves: Move[] = [];
    const off = attachDrag(view, (m) => moves.push(m));
    const fire = (type: string, x: number, y: number) =>
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: y }));
    return { canvas, orbit, moves, off, fire };
  };

  it('arrasto lento de 12px gera jogada e a órbita só volta ao soltar', () => {
    const t = setup(true);
    t.fire('pointerdown', 100, 100);
    expect(t.orbit).toEqual([false]);
    t.fire('pointermove', 112, 100); // 12px = 0.12 unidades
    expect(t.moves.map(fmt)).toEqual(["U'"]);
    expect(t.orbit).toEqual([false]); // ainda desligada com o dedo no cubo
    t.fire('pointermove', 300, 100); // movimento extra é ignorado
    expect(t.moves).toHaveLength(1);
    t.fire('pointerup', 300, 100);
    expect(t.orbit).toEqual([false, true]);
    expect(t.moves).toHaveLength(1);
  });
  it('fundo: não mexe na órbita nem gera jogada', () => {
    const t = setup(false);
    t.fire('pointerdown', 5, 5);
    t.fire('pointermove', 200, 5);
    t.fire('pointerup', 200, 5);
    expect(t.orbit).toEqual([]);
    expect(t.moves).toEqual([]);
  });
  it('cancelamento reabilita a órbita; disposer remove ouvintes e restaura touchAction', () => {
    const t = setup(true);
    expect(t.canvas.style.touchAction).toBe('none');
    t.fire('pointerdown', 100, 100);
    t.fire('pointercancel', 100, 100);
    expect(t.orbit).toEqual([false, true]);
    t.off();
    expect(t.canvas.style.touchAction).toBe('auto');
    t.fire('pointerdown', 100, 100);
    expect(t.orbit).toEqual([false, true, true]); // só o finish() do disposer
  });
});

describe('attachDrag: destaque da peça (view e canvas falsos)', () => {
  const CELL: Vec3 = [0, 1, 1];
  const setup = (initialHit = true) => {
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    (canvas as { style: Partial<CSSStyleDeclaration> }).style = { touchAction: 'auto' };
    (canvas as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
    const state = { hit: initialHit };
    const hovers: Array<Vec3 | null> = [];
    const view = {
      canvas,
      pick: () => (state.hit ? { face: 'F' as Face, pos: CELL, worldNormal: [0, 0, 1] as Vec3 } : null),
      setOrbitEnabled: () => {},
      worldDirToScreen: (d: Vec3): [number, number] => [d[0] * 100, -d[1] * 100],
      setHover: (c: Vec3 | null) => hovers.push(c),
    };
    const moves: Move[] = [];
    const off = attachDrag(view, (m) => moves.push(m));
    const fire = (type: string, x = 100, y = 100, pointerType = 'mouse') =>
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, pointerType, button: 0, clientX: x, clientY: y }));
    const last = () => hovers[hovers.length - 1];
    return { state, hovers, moves, off, fire, last, canvas };
  };

  it('pointermove do mouse sobre o cubo acende a peça; fora do cubo apaga', () => {
    const t = setup(true);
    t.fire('pointermove');
    expect(t.last()).toEqual(CELL);
    t.state.hit = false;
    t.fire('pointermove', 5, 5);
    expect(t.last()).toBeNull();
  });
  it('mouse com botão apertado sobre o fundo (órbita da câmera) não acende; sem botão acende', () => {
    const t = setup(true);
    t.canvas.dispatchEvent(Object.assign(new Event('pointermove'), { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 100, clientY: 100 }));
    expect(t.hovers).toEqual([]);
    t.canvas.dispatchEvent(Object.assign(new Event('pointermove'), { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: 100, clientY: 100 }));
    expect(t.last()).toEqual(CELL);
  });
  it('pointermove de toque sem arrasto ativo não acende nada', () => {
    const t = setup(true);
    t.fire('pointermove', 100, 100, 'touch');
    expect(t.hovers).toEqual([]);
  });
  it('pointerdown (toque e mouse) acende a peça agarrada e mantém durante o arrasto curto', () => {
    for (const type of ['touch', 'mouse']) {
      const t = setup(true);
      t.fire('pointerdown', 100, 100, type);
      expect(t.last()).toEqual(CELL);
      t.fire('pointermove', 103, 100, type); // abaixo do limiar de 12px
      expect(t.last()).toEqual(CELL);
      expect(t.hovers.every((h) => h !== null)).toBe(true);
    }
  });
  it('pointerdown no fundo apaga e não inicia nada', () => {
    const t = setup(false);
    t.fire('pointerdown');
    expect(t.last()).toBeNull();
  });
  it('pointerup, pointercancel e lostpointercapture limpam', () => {
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      const t = setup(true);
      t.fire('pointerdown', 100, 100, 'touch');
      expect(t.last()).toEqual(CELL);
      t.fire(end, 100, 100, 'touch');
      expect(t.last(), end).toBeNull();
    }
  });
  it('pointerleave do canvas limpa', () => {
    const t = setup(true);
    t.fire('pointermove');
    expect(t.last()).toEqual(CELL);
    t.fire('pointerleave');
    expect(t.last()).toBeNull();
  });
  it('ao decidir a jogada o destaque é limpo antes de a jogada sair, e não volta durante o gesto', () => {
    const t = setup(true);
    t.fire('pointerdown', 100, 100, 'mouse');
    t.fire('pointermove', 112, 100, 'mouse');
    expect(t.moves).toHaveLength(1);
    expect(t.last()).toBeNull();
    const n = t.hovers.length;
    t.fire('pointermove', 150, 100, 'mouse'); // gesto consumido: sem novo destaque
    expect(t.hovers.length).toBe(n);
  });
  it('a jogada só sai depois de o destaque ser limpo', () => {
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    (canvas as { style: Partial<CSSStyleDeclaration> }).style = { touchAction: 'auto' };
    (canvas as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
    const log: string[] = [];
    const view = {
      canvas,
      pick: () => ({ face: 'F' as Face, pos: CELL, worldNormal: [0, 0, 1] as Vec3 }),
      setOrbitEnabled: () => {},
      worldDirToScreen: (d: Vec3): [number, number] => [d[0] * 100, -d[1] * 100],
      setHover: (c: Vec3 | null) => log.push(c ? 'on' : 'off'),
    };
    attachDrag(view, () => log.push('move'));
    const fire = (type: string, x: number) =>
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: 100 }));
    fire('pointerdown', 100);
    fire('pointermove', 112);
    expect(log).toEqual(['on', 'off', 'move']);
  });
  it('dispose limpa o destaque e para de ouvir', () => {
    const t = setup(true);
    t.fire('pointermove');
    expect(t.last()).toEqual(CELL);
    t.off();
    expect(t.last()).toBeNull();
    const n = t.hovers.length;
    t.fire('pointermove');
    expect(t.hovers.length).toBe(n);
  });
  it('pointerleave de outro ponteiro não apaga a peça agarrada pelo dedo ativo', () => {
    const t = setup(true);
    t.fire('pointerdown', 100, 100, 'touch'); // pointerId 1
    const n = t.hovers.length;
    t.canvas.dispatchEvent(Object.assign(new Event('pointerleave'), { pointerId: 2, pointerType: 'touch', clientX: 0, clientY: 0 }));
    expect(t.hovers.length).toBe(n);
    expect(t.last()).toEqual(CELL);
    t.canvas.dispatchEvent(Object.assign(new Event('pointerleave'), { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 }));
    expect(t.last()).toBeNull();
  });
  it('com a entrada travada, pointermove e pointerdown só chamam setHover(null); destravar restaura', () => {
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    (canvas as { style: Partial<CSSStyleDeclaration> }).style = { touchAction: 'auto' };
    (canvas as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
    const hovers: Array<Vec3 | null> = [];
    const view = {
      canvas,
      pick: () => ({ face: 'F' as Face, pos: CELL, worldNormal: [0, 0, 1] as Vec3 }),
      setOrbitEnabled: () => {},
      worldDirToScreen: (d: Vec3): [number, number] => [d[0] * 100, -d[1] * 100],
      setHover: (c: Vec3 | null) => hovers.push(c),
    };
    let locked = true;
    attachDrag(view, () => {}, () => locked);
    const fire = (type: string, pointerType: string) =>
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, pointerType, button: 0, clientX: 100, clientY: 100 }));
    fire('pointermove', 'mouse');
    fire('pointerdown', 'touch');
    expect(hovers.length).toBeGreaterThan(0);
    expect(hovers.every((h) => h === null)).toBe(true);
    fire('pointerup', 'touch');
    locked = false;
    hovers.length = 0;
    fire('pointermove', 'mouse');
    expect(hovers).toEqual([CELL]);
  });
  it('view falsa sem setHover continua funcionando', () => {
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    (canvas as { style: Partial<CSSStyleDeclaration> }).style = { touchAction: 'auto' };
    (canvas as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
    const view = {
      canvas,
      pick: () => ({ face: 'F' as Face, pos: CELL, worldNormal: [0, 0, 1] as Vec3 }),
      setOrbitEnabled: () => {},
      worldDirToScreen: (d: Vec3): [number, number] => [d[0] * 100, -d[1] * 100],
    };
    const off = attachDrag(view, () => {});
    for (const t of ['pointermove', 'pointerdown', 'pointerleave', 'pointerup']) {
      expect(() => canvas.dispatchEvent(Object.assign(new Event(t), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 1, clientY: 1 }))).not.toThrow();
    }
    expect(() => off()).not.toThrow();
  });
});

describe('moveFromKey', () => {
  const ev = (key: string, o: Partial<{ shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat: boolean }> = {}) =>
    fmt(moveFromKey({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...o }));
  it('letras mapeiam para movimentos; shift = anti-horário', () => {
    expect(ev('r')).toBe('R');
    expect(ev('R', { shiftKey: true })).toBe("R'");
    expect(ev('m')).toBe('M');
    expect(ev('Z', { shiftKey: true })).toBe("z'");
    expect(ev('x')).toBe('x');
    for (const k of 'rludfbmesxyz') expect(ev(k)).not.toBeNull();
  });
  it('ignora Ctrl/Meta/Alt, repeat e teclas desconhecidas', () => {
    expect(ev('x', { ctrlKey: true })).toBeNull();
    expect(ev('x', { metaKey: true })).toBeNull();
    expect(ev('x', { altKey: true })).toBeNull();
    expect(ev('1')).toBeNull();
    expect(ev('r', { repeat: true })).toBeNull();
  });
});

describe('attachKeys em select e checkbox', () => {
  it('gira o cubo e impede o type-ahead; setas passam intactas', () => {
    let fn: ((e: unknown) => void) | null = null;
    const target = {
      addEventListener: (_t: string, f: (e: unknown) => void) => {
        fn = f;
      },
      removeEventListener: () => {},
    };
    const got: Move[] = [];
    attachKeys(target as unknown as Document, (m) => got.push(m));
    let prevented = 0;
    const key = (k: string, tgt: unknown) =>
      fn?.({ key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: tgt, preventDefault: () => prevented++ });
    key('r', { tagName: 'SELECT' });
    key('l', { tagName: 'INPUT', type: 'checkbox' });
    expect(got.map(fmt)).toEqual(['R', 'L']);
    expect(prevented).toBe(2);
    key('ArrowDown', { tagName: 'SELECT' });
    expect(got).toHaveLength(2);
    expect(prevented).toBe(2);
  });
});

describe('attachKeys (alvo falso, sem DOM)', () => {
  it('dispara, ignora select/input/textarea/contenteditable e para após o descarte', () => {
    let fn: ((e: unknown) => void) | null = null;
    const target = {
      addEventListener: (t: string, f: (e: unknown) => void) => {
        if (t === 'keydown') fn = f;
      },
      removeEventListener: (t: string, f: unknown) => {
        if (t === 'keydown' && fn === f) fn = null;
      },
    };
    const got: Move[] = [];
    const off = attachKeys(target as unknown as Document, (m) => got.push(m));
    const key = (k: string, tgt: unknown, shiftKey = false) =>
      fn?.({ key: k, shiftKey, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: tgt, preventDefault: () => {} });
    key('r', { tagName: 'DIV' });
    expect(got.map(fmt)).toEqual(['R']);
    key('r', { tagName: 'INPUT', type: 'text' });
    key('r', { tagName: 'INPUT' });
    key('r', { tagName: 'TEXTAREA' });
    key('r', { tagName: 'DIV', isContentEditable: true });
    expect(got).toHaveLength(1);
    key('u', { tagName: 'BODY' }, true);
    expect(got.map(fmt)).toEqual(['R', "U'"]);
    off();
    expect(fn).toBeNull();
    key('r', { tagName: 'DIV' });
    expect(got).toHaveLength(2);
  });
});

describe('attachDrag: toque no cubo ("Ver exemplo")', () => {
  const setup = () => {
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    (canvas as { style: Partial<CSSStyleDeclaration> }).style = { touchAction: 'auto' };
    let captures = 0;
    (canvas as unknown as { setPointerCapture: () => void }).setPointerCapture = () => void captures++;
    const state = { hit: true, tapOn: true, taps: 0 };
    const orbit: boolean[] = [];
    const view = {
      canvas,
      pick: () => (state.hit ? { face: 'F' as Face, pos: [0, 1, 1] as Vec3, worldNormal: [0, 0, 1] as Vec3 } : null),
      setOrbitEnabled: (e: boolean) => orbit.push(e),
      worldDirToScreen: (d: Vec3): [number, number] => [d[0] * 100, -d[1] * 100],
    };
    const moves: Move[] = [];
    const tap = () => void state.taps++;
    attachDrag(view, (m) => moves.push(m), () => state.tapOn, () => (state.tapOn ? tap : null));
    const fire = (type: string, x: number, y: number, pointerId = 1, button = 0) =>
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, pointerType: 'mouse', button, buttons: 0, clientX: x, clientY: y }));
    return { state, orbit, moves, fire, captures: () => captures };
  };

  it('apertar e soltar no cubo sem passar de 12px chama o toque; a órbita não é desligada', () => {
    const s = setup();
    s.fire('pointerdown', 100, 100);
    s.fire('pointermove', 108, 104);
    s.fire('pointerup', 108, 104);
    expect(s.state.taps).toBe(1);
    expect(s.orbit).not.toContain(false);
    expect(s.moves).toEqual([]);
  });
  it('arrastar a partir do cubo orbita a câmera: não é toque nem jogada, mesmo voltando ao ponto inicial', () => {
    const s = setup();
    s.fire('pointerdown', 100, 100);
    s.fire('pointermove', 160, 100);
    s.fire('pointermove', 101, 100);
    s.fire('pointerup', 101, 100);
    expect(s.state.taps).toBe(0);
    expect(s.orbit).not.toContain(false);
    expect(s.moves).toEqual([]);
  });
  it('soltar longe sem pointermove intermediário não é toque', () => {
    const s = setup();
    s.fire('pointerdown', 100, 100);
    s.fire('pointerup', 130, 100);
    expect(s.state.taps).toBe(0);
  });
  it('soltar fora do cubo, apertar no fundo, cancelar e botão direito não chamam o toque', () => {
    const s = setup();
    s.fire('pointerdown', 100, 100);
    s.state.hit = false;
    s.fire('pointerup', 104, 100);
    s.fire('pointerdown', 100, 100);
    s.state.hit = true;
    s.fire('pointerup', 100, 100);
    s.fire('pointerdown', 100, 100);
    s.fire('pointercancel', 100, 100);
    s.fire('pointerup', 100, 100);
    s.fire('pointerdown', 100, 100, 1, 2);
    s.fire('pointerup', 100, 100, 1, 2);
    expect(s.state.taps).toBe(0);
  });
  it('segundo dedo (pinça de zoom) anula o toque', () => {
    const s = setup();
    s.fire('pointerdown', 100, 100, 1);
    s.fire('pointerdown', 140, 100, 2);
    s.fire('pointerup', 140, 100, 2);
    s.fire('pointerup', 100, 100, 1);
    expect(s.state.taps).toBe(0);
    s.fire('pointerdown', 100, 100, 1); // o próximo gesto volta a valer
    s.fire('pointerup', 100, 100, 1);
    expect(s.state.taps).toBe(1);
  });
  it('se a aula mudou entre apertar e soltar, o toque antigo não vale', () => {
    const s = setup();
    s.fire('pointerdown', 100, 100);
    s.state.tapOn = false;
    s.fire('pointerup', 100, 100);
    expect(s.state.taps).toBe(0);
  });
  it('sem modo de toque, o arrasto sobre o cubo segue como antes', () => {
    const s = setup();
    s.state.tapOn = false;
    s.fire('pointerdown', 100, 100);
    s.fire('pointermove', 112, 100);
    s.fire('pointerup', 112, 100);
    expect(s.orbit).toEqual([false, true]);
    expect(s.moves).toHaveLength(1);
    expect(s.state.taps).toBe(0);
  });
});
