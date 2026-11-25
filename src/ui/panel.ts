import './panel.css';
import { formatAlgorithm, parseAlgorithm, type Move } from '../cube/notation';
import { applyAlgorithm, createSolved, type CubeState } from '../cube/state';
import type { Controller } from '../controller';
import type { AlgorithmDef, Level, MethodDef, StepDef } from '../methods/types';
import { stageOf, type Stage } from '../practice/decorar';
import { DecorarFlow, type DecorarLike } from '../practice/decorarFlow';
import { demoSteps, notationCursor } from '../practice/demo';
import { DemoPlayer, type DemoStatus } from '../practice/demoPlayer';
import { ExampleRunner } from '../practice/exampleRunner';
import { PracticeSession } from '../practice/practice';
import { bindPractice, type PracticeEvent } from '../practice/practiceBinding';
import { NullSound, type SoundEvent, type SoundPlayer } from '../audio/sound';
import { tAlg, tMethod, tStep } from '../i18n/methods';
import { button, el } from './dom';
import { StepProgress, verifyStep } from './stepProgress';

/** Duração de cada giro na demonstração (câmera lenta). Não mexe na velocidade escolhida pelo usuário. */
export const DEMO_MOVE_MS = 750;

export interface PanelDeps {
  controller: Controller;
  /** Fim de cada animação da vista (a CubeView real tem os dois). */
  view: { onMoveDone: (m: Move) => void; addMoveListener(fn: (m: Move) => void): () => void };
  decorar: DecorarLike;
  methods: MethodDef[];
  progress?: StepProgress;
  /** Relógio em ms reais desde a época (o Decorar exige Date.now()). */
  now?: () => number;
  /** Sons de retorno (acerto/erro/passo). Padrão: mudo. */
  sound?: SoundPlayer;
}

const LEVELS: { nivel: Level; label: string }[] = [
  { nivel: 'facil', label: 'Fácil' },
  { nivel: 'medio', label: 'Médio' },
  { nivel: 'dificil', label: 'Difícil' },
];
const STAGE_LABEL: Record<Stage, string> = { notacao: 'Notação', nome: 'Nome', memoria: 'De memória' };

const setupState = (alg: AlgorithmDef): CubeState => applyAlgorithm(createSolved(), parseAlgorithm(alg.setup));
const moveText = (m: Move): string => formatAlgorithm([m]);

/**
 * Linha de notação com o token `current` destacado e os anteriores como feitos
 * (`current` null = tudo feito; -1 = nada destacado).
 */
function renderTokens(box: HTMLElement, text: string, current: number | null): void {
  const tokens = text.trim().split(/\s+/);
  box.replaceChildren();
  const line = el('div', tokens.length > 12 ? 'notation long' : 'notation');
  line.setAttribute('aria-label', `Notação: ${text}`);
  tokens.forEach((t, i) => {
    const s = el('span', 'tok', t);
    if (current === null || (current >= 0 && i < current)) s.classList.add('done');
    if (current !== null && i === current) {
      s.classList.add('current');
      s.setAttribute('aria-current', 'step');
    }
    line.appendChild(s);
  });
  box.appendChild(line);
}

/** Notação do algoritmo com o movimento `index` (da sequência com repetições) destacado, mais a repetição atual. */
function renderNotation(box: HTMLElement, alg: AlgorithmDef, index: number | null): void {
  const cur = index === null ? null : notationCursor(alg, index);
  renderTokens(box, alg.notacao, index === null ? null : cur ? cur.token : -1);
  const reps = alg.repeticoes ?? 1;
  if (reps > 1) box.appendChild(el('div', 'reps', cur ? `Repetição ${cur.rep} de ${reps}` : `${reps} repetições`));
}

/** Texto de status de uma reprodução (Demonstrar e Ver exemplo). */
function playbackStatus(st: DemoStatus, cur: number, moves: Move[], doneText: string, stoppedText: string): string {
  if (st === 'done') return doneText;
  if (st === 'stopped') return stoppedText;
  if (st === 'paused') return 'Pausado.';
  return `Movimento ${cur + 1} de ${moves.length}: ${moveText(moves[cur])}`;
}

export function mountPanel(root: HTMLElement, deps: PanelDeps): () => void {
  const { controller: ctl, view, decorar } = deps;
  const now = deps.now ?? (() => Date.now());
  const sound = deps.sound ?? NullSound;
  /** Som do evento do Praticar/Decorar (desfazer já estala pelo giro inverso). */
  const PRACTICE_SOUND: Partial<Record<PracticeEvent['kind'], SoundEvent>> = { ok: 'ok', wrong: 'wrong', done: 'done' };
  const practiceSound = (e: PracticeEvent) => {
    const s = PRACTICE_SOUND[e.kind];
    if (s) sound.play(s);
  };
  const progress = deps.progress ?? new StepProgress();
  const flow = new DecorarFlow(decorar, now);
  const abort = new AbortController();
  const signal = abort.signal;
  const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
    t.addEventListener(type, fn, { signal });

  const examples = new ExampleRunner(ctl, { onMoveDone: (fn) => view.addMoveListener(fn), durationMs: DEMO_MOVE_MS });

  const algIndex = new Map<string, { alg: AlgorithmDef; step: StepDef }>();
  for (const m of deps.methods) for (const s of m.passos) for (const a of s.algoritmos) algIndex.set(a.id, { alg: a, step: s });

  let method = deps.methods.find((m) => m.disponivel) ?? deps.methods[0];

  const panel = el('div', 'panel');
  const methodsCard = el('section', 'pcard methods');
  const activityCard = el('section', 'pcard activity');
  activityCard.hidden = true;
  activityCard.setAttribute('aria-label', 'Atividade em curso');
  const stepsCard = el('section', 'pcard steps');
  const trainCard = el('section', 'pcard training');
  panel.append(methodsCard, activityCard, stepsCard, trainCard);
  root.appendChild(panel);

  // ---------- seletor de método ----------
  const renderMethods = () => {
    methodsCard.replaceChildren(el('h2', 'ptitle', 'Método'));
    const row = el('div', 'levels');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Dificuldade');
    for (const lv of LEVELS) {
      for (const m of deps.methods.filter((x) => x.nivel === lv.nivel)) {
        const b = button(tMethod(m), 'level', () => {
          method = m;
          renderMethods();
          renderSteps();
        }, signal);
        b.setAttribute('aria-pressed', String(m === method));
        if (!m.disponivel) {
          b.disabled = true;
          b.appendChild(el('span', 'badge soon', 'em breve'));
          b.setAttribute('aria-label', `${tMethod(m)} (em breve)`);
        }
        row.appendChild(b);
      }
    }
    methodsCard.appendChild(row);
  };

  // ---------- passos ----------
  const verifyMsgs: HTMLElement[] = [];
  const renderSteps = () => {
    verifyMsgs.length = 0;
    stepsCard.replaceChildren(el('h2', 'ptitle', `Passos · ${tMethod(method)}`));
    if (method.passos.length === 0) {
      stepsCard.appendChild(el('p', 'muted', 'Conteúdo em breve.'));
      return;
    }
    const next = progress.nextStep(method);
    const list = el('ol', 'step-list');
    method.passos.forEach((step, i) => {
      const li = el('li', 'step');
      if (step.id === next) li.classList.add('is-next');
      const head = el('div', 'step-head');
      head.append(el('span', 'step-num', String(i + 1)), el('h3', 'step-title', tStep(step, 'titulo')));
      if (step.id === next) head.appendChild(el('span', 'badge next', 'próximo'));
      li.appendChild(head);
      li.appendChild(el('p', 'objective', tStep(step, 'objetivo')));
      const det = el('details', 'dica');
      det.append(el('summary', '', 'Dica'), el('p', '', tStep(step, 'dica')));
      li.appendChild(det);

      const actions = el('div', 'step-actions');
      const lab = el('label', 'done-check');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = progress.isDone(method.id, step.id);
      on(cb, 'change', () => {
        progress.setDone(method.id, step.id, cb.checked);
        if (cb.checked) sound.play('stepDone');
        renderSteps();
        stepsCard.querySelector<HTMLInputElement>(`input[data-step="${step.id}"]`)?.focus();
      });
      cb.dataset.step = step.id;
      cb.setAttribute('aria-label', `Marcar passo ${i + 1} como feito`);
      lab.append(cb, document.createTextNode(' Feito'));
      const msg = el('span', 'verify-msg');
      msg.setAttribute('aria-live', 'polite');
      verifyMsgs.push(msg);
      const vb = button('Verificar passo', 'small', () => {
        // sempre o cubo do usuário, mesmo durante uma aula
        const { ok, text } = verifyStep(ctl, step.verificador);
        msg.textContent = text;
        msg.className = 'verify-msg ' + (ok ? 'yes' : 'no');
        sound.play(ok ? 'stepYes' : 'stepNo');
      }, signal);
      vb.setAttribute('aria-label', `Verificar passo ${i + 1}: ${tStep(step, 'titulo')}`);
      const exKey = `example:${step.id}`;
      const xb = button('Ver exemplo', 'small', () => {
        origin = exKey;
        startExample(step);
      }, signal);
      xb.dataset.origin = exKey;
      xb.setAttribute('aria-label', `Ver exemplo: ${tStep(step, 'titulo')}`);
      actions.append(lab, vb, xb, msg);
      li.appendChild(actions);

      if (step.algoritmos.length === 0) li.appendChild(el('p', 'muted', 'Sem algoritmo: resolva com intuição seguindo a dica.'));
      else {
        const algs = el('ul', 'alg-list');
        for (const a of step.algoritmos) {
          const ai = el('li', 'alg');
          ai.appendChild(el('div', 'alg-name', tAlg(a)));
          const code = el('code', 'alg-notation', a.notacao);
          if ((a.repeticoes ?? 1) > 1) code.appendChild(el('span', 'times', ` ×${a.repeticoes}`));
          ai.appendChild(code);
          const bs = el('div', 'alg-buttons');
          const mk = (label: string, kind: string, fn: () => void) => {
            const key = `${kind}:${a.id}`;
            const b = button(label, 'small', () => {
              origin = key;
              fn();
            }, signal);
            b.dataset.origin = key;
            b.setAttribute('aria-label', `${label}: ${tAlg(a)}`);
            bs.appendChild(b);
          };
          mk('Demonstrar', 'demo', () => startDemo(a));
          mk('Praticar', 'practice', () => startPractice(a));
          mk('Decorar', 'decorar', () => startDecorar(a.id));
          ai.appendChild(bs);
          algs.appendChild(ai);
        }
        li.appendChild(algs);
      }
      list.appendChild(li);
    });
    stepsCard.appendChild(list);
  };

  // ---------- meu treino ----------
  const renderTraining = () => {
    trainCard.replaceChildren(el('h2', 'ptitle', 'Meu treino'));
    const train = button('Treinar o próximo', 'primary small', () => {
      origin = 'train';
      startDecorar();
    }, signal);
    train.dataset.origin = 'train';
    trainCard.appendChild(train);
    const ul = el('ul', 'train-list');
    for (const c of decorar.cards()) {
      const info = algIndex.get(c.id);
      const li = el('li', 'train-item');
      li.appendChild(el('span', 'train-name', info ? tAlg(info.alg) : c.id));
      li.appendChild(
        el('span', 'train-meta', `Caixa ${c.box} · ${STAGE_LABEL[stageOf(c.box)]} · ${c.hits} acerto${c.hits === 1 ? '' : 's'} · ${c.misses} erro${c.misses === 1 ? '' : 's'}`),
      );
      ul.appendChild(li);
    }
    trainCard.appendChild(ul);
  };

  // ---------- atividade (aula) ----------
  type Activity =
    | { kind: 'demo'; alg: AlgorithmDef; player: DemoPlayer }
    | { kind: 'practice'; alg: AlgorithmDef; practice: PracticeSession }
    | { kind: 'decorar'; alg: AlgorithmDef; step: StepDef; practice: PracticeSession }
    | { kind: 'example'; step: StepDef };
  let activity: Activity | null = null;
  let update: () => void = () => {};
  /** Botão (por `data-origin`) que abriu a aula: recebe o foco ao "Voltar ao meu cubo". */
  let origin: string | null = null;
  let exampleRun = 0;

  const onLessonExit = () => {
    activity = null;
    update = () => {};
    activityCard.hidden = true;
    activityCard.replaceChildren();
  };

  /** Cabeçalho comum e área de notação/feedback. */
  const frame = (label: string, title: string) => {
    activityCard.hidden = false;
    activityCard.replaceChildren();
    activityCard.appendChild(el('div', 'act-kind', label));
    activityCard.appendChild(el('h2', 'act-title', title));
    // a câmera volta à vista padrão ao abrir a aula; a notação é sempre nesta orientação
    activityCard.appendChild(el('p', 'act-orient', 'Verde na frente, amarelo em cima'));
    const notation = el('div', 'act-notation');
    const status = el('p', 'act-status');
    status.setAttribute('aria-live', 'polite');
    const buttons = el('div', 'act-buttons');
    activityCard.append(notation, status, buttons);
    return { notation, status, buttons };
  };
  /** Mostra o cartão da atividade inteiro (no celular o painel rola sob o cubo) e foca o botão principal. */
  const reveal = (b: HTMLButtonElement) => {
    activityCard.scrollIntoView({ block: 'nearest' });
    b.focus({ preventScroll: true });
  };
  const exitButton = () =>
    button('Voltar ao meu cubo', 'small', () => {
      const back = origin;
      ctl.exitLesson();
      origin = null;
      if (back) panel.querySelector<HTMLButtonElement>(`button[data-origin="${back}"]`)?.focus();
    }, signal);

  const startDemo = (alg: AlgorithmDef) => {
    examples.stop(); // trocar de aula: o exemplo sai pelo caminho normal
    ctl.enterLesson(setupState(alg), { onExit: onLessonExit });
    ctl.inputLocked = true;
    const player = new DemoPlayer(demoSteps(alg), (m) => ctl.lessonMove(m, DEMO_MOVE_MS));
    activity = { kind: 'demo', alg, player };
    const f = frame('Demonstração', tAlg(alg));
    const pause = button('Pausar', 'small', () => {
      if (player.status === 'playing') player.pause();
      else player.play();
      update();
    }, signal);
    const stop = button('Parar', 'small', () => {
      player.stop();
      ctl.inputLocked = false;
      update();
    }, signal);
    const replay = button('Repetir', 'small', () => startDemo(alg), signal);
    f.buttons.append(pause, stop, replay, exitButton());
    update = () => {
      const st = player.status;
      const cur = player.current;
      renderNotation(f.notation, alg, st === 'done' ? null : cur >= 0 ? cur : null);
      pause.textContent = st === 'playing' ? 'Pausar' : 'Continuar';
      pause.disabled = st === 'done' || st === 'stopped';
      stop.disabled = st === 'done' || st === 'stopped';
      if (st === 'done' || st === 'stopped') ctl.inputLocked = false;
      f.status.textContent = playbackStatus(
        st,
        cur,
        player.moves,
        'Demonstração concluída. Use Repetir para ver de novo.',
        'Demonstração parada.',
      );
    };
    player.play();
    update();
    reveal(pause);
  };

  /**
   * "Ver exemplo": toca a solução do passo num cubo de demonstração e volta sozinho ao cubo do usuário
   * (intocado). Encerra antes a aula em curso (com o onExit dela). Não marca o passo como feito.
   */
  const startExample = (step: StepDef) => {
    const back = origin;
    const run = ++exampleRun; // token da execução: a anterior, ao sair por causa desta, não mexe no `origin`
    examples.start(step, {
      onExit: () => {
        // terminou sozinho ou pelo botão: o foco que estava no cartão volta ao "Ver exemplo"
        const hadFocus = activityCard.contains(document.activeElement);
        onLessonExit();
        if (run === exampleRun) origin = null;
        if (hadFocus && back) panel.querySelector<HTMLButtonElement>(`button[data-origin="${back}"]`)?.focus();
      },
      onProgress: () => update(),
    });
    const player = examples.player;
    if (!player) return;
    activity = { kind: 'example', step };
    const solucao = formatAlgorithm(player.moves);
    const f = frame('Exemplo', `Exemplo: ${tStep(step, 'titulo')}`);
    const pause = button('Pausar', 'small', () => {
      if (player.status === 'playing') examples.pause();
      else examples.resume();
    }, signal);
    const exit = exitButton();
    f.buttons.append(pause, exit);
    update = () => {
      const st = player.status;
      const cur = player.current;
      renderTokens(f.notation, solucao, st === 'done' ? null : cur);
      pause.textContent = st === 'playing' ? 'Pausar' : 'Continuar';
      const off = st === 'done' || st === 'stopped';
      // desabilitar o botão focado jogaria o foco no body; passa ao "Voltar" para devolvê-lo ao sair
      if (off && document.activeElement === pause) exit.focus({ preventScroll: true });
      pause.disabled = off;
      f.status.textContent = playbackStatus(st, cur, player.moves, 'Exemplo concluído. Voltando ao seu cubo…', 'Exemplo parado.');
    };
    update();
    reveal(pause);
  };

  const practiceStatus = (e: PracticeEvent | null, practice: PracticeSession, showNotation: boolean): string => {
    if (!e) return showNotation && practice.expected ? `Faça: ${moveText(practice.expected)}` : 'Faça o algoritmo no cubo.';
    if (e.kind === 'wrong')
      return showNotation && practice.expected
        ? `${moveText(e.move)} não era o esperado; desfeito. Faça: ${moveText(practice.expected)}`
        : `${moveText(e.move)} não era o esperado; o movimento foi desfeito.`;
    if (e.kind === 'done') return `Algoritmo concluído! Erros: ${e.errors}.`;
    if (e.kind === 'undo')
      return showNotation && practice.expected ? `Desfeito. Faça: ${moveText(practice.expected)}` : 'Desfeito.';
    return showNotation && practice.expected ? `Certo. Próximo: ${moveText(practice.expected)}` : 'Certo.';
  };

  const startPractice = (alg: AlgorithmDef) => {
    examples.stop();
    const start = setupState(alg);
    const practice = new PracticeSession(alg, start);
    let last: PracticeEvent | null = null;
    activity = { kind: 'practice', alg, practice };
    ctl.enterLesson(start, {
      ...bindPractice(ctl, practice, (e) => {
        last = e;
        practiceSound(e);
        update();
      }),
      onExit: onLessonExit,
    });
    const f = frame('Praticar', tAlg(alg));
    const errors = el('p', 'act-errors');
    f.status.before(errors);
    const restart = button('Reiniciar', 'small', () => startPractice(alg), signal);
    f.buttons.append(restart, exitButton());
    update = () => {
      renderNotation(f.notation, alg, practice.position);
      errors.textContent = `Erros: ${practice.errors}`;
      f.status.textContent = practiceStatus(last, practice, true);
      f.status.classList.toggle('good', last?.kind === 'done');
      f.status.classList.toggle('bad', last?.kind === 'wrong');
    };
    update();
    reveal(restart);
  };

  const startDecorar = (id?: string) => {
    const card = flow.start(id);
    const info = algIndex.get(card.id);
    if (!info) return;
    const { alg, step } = info;
    examples.stop();
    const start = setupState(alg);
    const practice = new PracticeSession(alg, start);
    let last: PracticeEvent | null = null;
    activity = { kind: 'decorar', alg, step, practice };
    ctl.enterLesson(start, {
      ...bindPractice(ctl, practice, (e) => {
        last = e;
        practiceSound(e);
        if (e.kind === 'done' && flow.phase === 'card') {
          flow.complete(practice.errors);
          renderTraining();
        }
        update();
      }),
      onExit: onLessonExit,
    });
    const f = frame(`Decorar · ${STAGE_LABEL[card.stage]} (caixa ${card.box})`, tAlg(alg));
    const hint = el('p', 'act-hint');
    if (card.stage === 'nome') hint.textContent = `Objetivo: ${tStep(step, 'objetivo')}`;
    f.notation.before(hint);
    const errors = el('p', 'act-errors');
    f.status.before(errors);
    const peek = button('Ver notação', 'small', () => {
      flow.peek();
      update();
    }, signal);
    peek.setAttribute('aria-label', 'Ver notação (conta como erro)');
    const skip = button('Pular', 'small', () => {
      flow.skip();
      renderTraining();
      update();
    }, signal);
    skip.setAttribute('aria-label', 'Pular (conta como erro)');
    const nextB = button('Próximo', 'primary small', () => startDecorar(), signal);
    f.buttons.append(peek, skip, nextB, exitButton());
    update = () => {
      const visible = flow.notationVisible;
      if (visible) renderNotation(f.notation, alg, practice.position);
      else f.notation.replaceChildren(el('div', 'notation hidden-notation', 'Notação escondida: faça de memória.'));
      peek.hidden = visible || flow.phase !== 'card';
      skip.hidden = flow.phase !== 'card';
      nextB.hidden = flow.phase !== 'result';
      errors.textContent = `Erros: ${practice.errors}${flow.peeked ? ' · espiou a notação' : ''}`;
      const r = flow.result;
      if (r) {
        f.status.textContent = r.correct
          ? `Acertou! Algoritmo concluído sem erros. ${card.box >= 3 ? 'Continua na caixa 3.' : `Sobe para a caixa ${card.box + 1}.`}`
          : `Não valeu desta vez (${r.errors > 0 ? `${r.errors} erro${r.errors === 1 ? '' : 's'}` : r.peeked ? 'espiou a notação' : 'pulou'}). Volta para a caixa 1.`;
      } else f.status.textContent = practiceStatus(last, practice, visible);
      f.status.classList.toggle('good', !!r?.correct);
      f.status.classList.toggle('bad', (r !== null && !r.correct) || last?.kind === 'wrong');
    };
    update();
    reveal(flow.phase === 'card' ? skip : nextB);
  };

  // ---------- ligações ----------
  const prevMoveDone = view.onMoveDone;
  view.onMoveDone = (m) => {
    prevMoveDone(m);
    if (activity?.kind === 'demo') {
      activity.player.moveDone();
      update();
    }
  };
  // o cubo mudou: respostas de "Verificar passo" antigas deixam de valer
  const unsubscribe = ctl.subscribe(() => {
    for (const m of verifyMsgs) {
      m.textContent = '';
      m.className = 'verify-msg';
    }
  });

  renderMethods();
  renderSteps();
  renderTraining();

  return () => {
    abort.abort();
    unsubscribe();
    view.onMoveDone = prevMoveDone;
    examples.dispose();
    if (activity) ctl.exitLesson();
    panel.remove();
  };
}
