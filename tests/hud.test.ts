import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { formatTime, mountHud } from '../src/ui/hud';
import { initLang, setLang, getLang, type Lang } from '../src/i18n';
import { applyAlgorithm, createSolved, statesEqual } from '../src/cube/state';
import { parseAlgorithm } from '../src/cube/notation';
import { SavedCube } from '../src/savedCube';
import type { Controller } from '../src/controller';
import { FakeEl, installFakeDom } from './helpers/fakeDom';

describe('formatTime', () => {
  it('formats mm:ss.t', () => {
    expect(formatTime(0)).toBe('00:00.0');
    expect(formatTime(59999)).toBe('00:59.9');
    expect(formatTime(600000)).toBe('10:00.0');
    expect(formatTime(-5)).toBe('00:00.0');
  });
});

function fakeController() {
  const subs = new Set<() => void>();
  const ctl = {
    moveCount: 0,
    canUndo: false,
    inLesson: false,
    isSolved: true,
    timerStarted: false,
    timerRunning: false,
    session: { history: [] as unknown[] },
    state: createSolved(),
    speedMs: 280,
    elapsedMs: () => 0,
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    scramble: vi.fn(),
    reset: vi.fn(),
    undo: vi.fn(),
    setSpeed(ms: number) {
      this.speedMs = ms;
    },
    emit: () => subs.forEach((f) => f()),
  };
  return ctl;
}

let restore: () => void;
beforeEach(() => {
  restore = installFakeDom().restore;
  initLang({ storage: null, nav: { language: 'pt-BR' } });
});
afterEach(() => restore());

function mount(lang: Lang) {
  setLang(lang);
  const root = new FakeEl('div');
  const ctl = fakeController();
  const dispose = mountHud(root as unknown as HTMLElement, ctl as unknown as Controller);
  return { root, ctl, dispose };
}
const texts = (root: FakeEl) => root.visibleStrings();
const buttonLabels = (root: FakeEl) => root.all().filter((e) => e.tagName === 'button').map((b) => b.textContent);

describe('mountHud em português', () => {
  it('mostra os rótulos em pt', () => {
    const { root } = mount('pt');
    const all = texts(root);
    for (const s of ['JOGADAS', 'TEMPO', 'PLANIFICAÇÃO 2D', 'PRONTO', 'VELOCIDADE']) expect(all).toContain(s);
    expect(buttonLabels(root)).toEqual(expect.arrayContaining(['Embaralhar', 'Resetar', 'Desfazer']));
    expect(root.all().filter((e) => e.tagName === 'option').map((o) => o.textContent)).toEqual(['Lento', 'Normal', 'Rápido']);
    expect(all.join('|')).toContain('Teclas: R L U D F B');
  });
  it('chip acompanha o estado do controller', () => {
    const { root, ctl } = mount('pt');
    const chip = root.byClass('chip')[0];
    ctl.timerStarted = true;
    ctl.emit();
    expect(chip.textContent).toBe('EM JOGO');
    ctl.session.history = [1];
    ctl.emit();
    expect(chip.textContent).toBe('RESOLVIDO');
    ctl.inLesson = true;
    ctl.emit();
    expect(chip.textContent).toBe('AULA');
  });
});

describe('mountHud em inglês', () => {
  it('mostra os rótulos em en', () => {
    const { root, ctl } = mount('en');
    const all = texts(root);
    for (const s of ['MOVES', 'TIME', '2D NET', 'READY', 'SPEED']) expect(all).toContain(s);
    expect(buttonLabels(root)).toEqual(expect.arrayContaining(['Shuffle', 'Reset', 'Undo']));
    expect(root.all().filter((e) => e.tagName === 'option').map((o) => o.textContent)).toEqual(['Slow', 'Normal', 'Fast']);
    const chip = root.byClass('chip')[0];
    ctl.timerStarted = true;
    ctl.emit();
    expect(chip.textContent).toBe('PLAYING');
    ctl.session.history = [1];
    ctl.emit();
    expect(chip.textContent).toBe('SOLVED');
    ctl.inLesson = true;
    ctl.emit();
    expect(chip.textContent).toBe('LESSON');
  });

  it('varredura: nada em português sobra no HUD (texto, title, aria-label)', () => {
    const { root, ctl } = mount('en');
    const guide = ['Embaralhar', 'Desfazer', 'Resetar', 'Teclas', 'Som', 'Jogadas', 'Tempo', 'Velocidade', 'Lento', 'Rápido', 'Pronto', 'Aula', 'Idioma', 'Notação', 'Legenda'];
    const check = () => {
      for (const s of texts(root)) {
        expect(s, s).not.toMatch(/[áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÜÇ]/);
        for (const w of guide) expect(s, `"${s}" contém "${w}"`).not.toMatch(new RegExp(`\\b${w}\\b`, 'i'));
      }
    };
    check();
    ctl.inLesson = true;
    ctl.emit();
    check();
  });

  it('o botão de som tem nome, title e estado em en', () => {
    setLang('en');
    const root = new FakeEl('div');
    const sp = { muted: false, play: vi.fn(), setMuted(v: boolean) { this.muted = v; }, unlock: vi.fn() };
    mountHud(root as unknown as HTMLElement, fakeController() as unknown as Controller, { sound: sp });
    const sound = root.byClass('sound')[0];
    expect(sound.getAttribute('aria-label')).toBe('Sound');
    expect(sound.title).toBe('Sound on (click to mute)');
    expect(sound.getAttribute('aria-pressed')).toBe('true');
    sound.click();
    expect(sound.title).toBe('Sound muted (click to turn on)');
  });
});

describe('botão de idioma', () => {
  it('grupo EN | PT com role=group, aria-label e aria-pressed refletindo o idioma', () => {
    const { root } = mount('en');
    const group = root.find((e) => e.getAttribute('role') === 'group')!;
    expect(group.getAttribute('aria-label')).toBe('Language');
    const [enBtn, ptBtn] = group.children;
    expect([enBtn.textContent, ptBtn.textContent]).toEqual(['EN', 'PT']);
    expect(enBtn.tagName).toBe('button');
    expect(enBtn.getAttribute('aria-pressed')).toBe('true');
    expect(ptBtn.getAttribute('aria-pressed')).toBe('false');
  });
  it('em pt o grupo tem o aria-label em pt e PT pressionado', () => {
    const { root } = mount('pt');
    const group = root.find((e) => e.getAttribute('role') === 'group')!;
    expect(group.getAttribute('aria-label')).toBe('Idioma');
    expect(group.children[1].getAttribute('aria-pressed')).toBe('true');
  });
  it('clicar chama setLang', () => {
    const { root } = mount('pt');
    const group = root.find((e) => e.getAttribute('role') === 'group')!;
    group.children[0].click();
    expect(getLang()).toBe('en');
    group.children[1].click();
    expect(getLang()).toBe('pt');
  });
  it('a legenda está na barra, depois da dica de teclas', () => {
    const { root } = mount('pt');
    const bar = root.byClass('toolbar')[0];
    const kids = bar.children;
    const hint = kids.findIndex((e) => e.classList.contains('key-hint'));
    const legend = kids.findIndex((e) => e.tagName === 'details');
    expect(hint).toBeGreaterThan(-1);
    expect(legend).toBe(hint + 1);
    expect(kids[legend].open).toBe(false);
  });
});

describe('velocidade e remontagem', () => {
  it('o seletor mostra a velocidade do controller ao montar (sobrevive à troca de idioma)', () => {
    const { root, ctl, dispose } = mount('pt');
    const select = root.find((e) => e.tagName === 'select')!;
    expect(select.value).toBe('280');
    select.value = '600';
    select.dispatch('change');
    expect(ctl.speedMs).toBe(600);
    dispose();
    setLang('en');
    const root2 = new FakeEl('div');
    mountHud(root2 as unknown as HTMLElement, ctl as unknown as Controller);
    expect(root2.find((e) => e.tagName === 'select')!.value).toBe('600');
  });
});

describe('Salvar posição / Voltar à salva', () => {
  const setup = (lang: Lang) => {
    setLang(lang);
    const root = new FakeEl('div');
    const ctl = { ...fakeController(), restore: vi.fn(), session: { history: [] as unknown[], state: createSolved(), moveCount: 4 } };
    const saved = new SavedCube(null);
    const dispose = mountHud(root as unknown as HTMLElement, ctl as unknown as Controller, { saved });
    return { root, ctl, saved, dispose, save: root.byClass('save')[0], back: root.byClass('restore')[0] };
  };

  it('nomes completos em aria-label/title nos dois idiomas; Voltar desabilitado sem nada salvo', () => {
    const pt = setup('pt');
    expect([pt.save, pt.back].map((b) => b.getAttribute('aria-label'))).toEqual(['Salvar posição', 'Voltar à salva']);
    expect([pt.save, pt.back].map((b) => b.title)).toEqual(['Salvar posição', 'Voltar à salva']);
    expect(pt.back.disabled).toBe(true);
    const en = setup('en');
    expect([en.save, en.back].map((b) => b.getAttribute('aria-label'))).toEqual(['Save position', 'Back to saved']);
  });

  it('Salvar guarda o cubo do usuário (não o da aula), habilita Voltar e avisa por um instante', () => {
    vi.useFakeTimers();
    try {
      const s = setup('pt');
      const lesson = applyAlgorithm(createSolved(), parseAlgorithm('R'));
      s.ctl.state = lesson;
      s.ctl.inLesson = true;
      s.save.click();
      expect(statesEqual(s.saved.get()!.state, s.ctl.session.state)).toBe(true);
      expect(s.saved.get()!.moveCount).toBe(4);
      expect(s.back.disabled).toBe(false);
      const live = s.root.find((e) => e.getAttribute('aria-live') === 'polite')!;
      expect(live.textContent).toBe('Posição salva');
      expect(s.save.classList.contains('done')).toBe(true);
      vi.advanceTimersByTime(2000);
      expect(live.textContent).toBe('');
      expect(s.save.classList.contains('done')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Voltar à salva restaura o cubo e o contador guardados', () => {
    const s = setup('pt');
    s.back.click();
    expect(s.ctl.restore).not.toHaveBeenCalled();
    s.save.click();
    s.back.click();
    expect(s.ctl.restore).toHaveBeenCalledWith(s.saved.get()!.state, 4);
    s.dispose();
  });
});
