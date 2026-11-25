import './hud.css';
import type { Controller } from '../controller';
import { renderNet } from '../render/netView';
import { el } from './dom';

const SPEEDS = [
  { label: 'Lento', ms: 600 },
  { label: 'Normal', ms: 280 },
  { label: 'Rápido', ms: 110 },
];

/** mm:ss.t */
export function formatTime(ms: number): string {
  const t = Math.floor(Math.max(0, ms) / 100);
  const tenths = t % 10;
  const secs = Math.floor(t / 10) % 60;
  const mins = Math.floor(t / 600);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function mountHud(root: HTMLElement, ctl: Controller): () => void {
  const hud = el('div', 'hud');
  const cleanups: (() => void)[] = [];

  const stats = el('div', 'card stats');
  stats.appendChild(el('div', 'title', "RUBIK'S 3D"));
  const row = el('div', 'stat-row');
  const mk = (label: string) => {
    const box = el('div');
    box.appendChild(el('div', 'stat-label', label));
    const v = el('div', 'stat-value', '0');
    box.appendChild(v);
    row.appendChild(box);
    return v;
  };
  const movesEl = mk('JOGADAS');
  const timeEl = mk('TEMPO');
  timeEl.textContent = formatTime(0);
  stats.appendChild(row);
  const chip = el('div', 'chip', 'PRONTO');
  stats.appendChild(chip);

  const net = el('div', 'card net-card');
  net.appendChild(el('div', 'net-title', 'PLANIFICAÇÃO 2D'));
  const netBox = el('div');
  net.appendChild(netBox);

  const bar = el('div', 'card toolbar');
  const btn = (label: string, cls: string, fn: () => void) => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    cleanups.push(() => b.removeEventListener('click', fn));
    bar.appendChild(b);
    return b;
  };
  btn('Embaralhar', 'primary', () => ctl.scramble());
  btn('Resetar', '', () => ctl.reset());
  const undoBtn = btn('Desfazer', '', () => ctl.undo());
  const speedLabel = el('label', '', 'VELOCIDADE');
  const select = el('select');
  for (const s of SPEEDS) {
    const o = el('option', '', s.label);
    o.value = String(s.ms);
    select.appendChild(o);
  }
  select.value = '280';
  const onSpeed = () => ctl.setSpeed(Number(select.value));
  select.addEventListener('change', onSpeed);
  cleanups.push(() => select.removeEventListener('change', onSpeed));
  speedLabel.appendChild(select);
  bar.appendChild(speedLabel);

  const hint = el(
    'div',
    'key-hint',
    'Teclas: R L U D F B · M E S · x y z · Shift inverte',
  );
  hint.title = 'Teclas giram o cubo: R L U D F B (faces), M E S (fatias do meio), x y z (cubo inteiro). Shift inverte o sentido. Arrastar uma peça do meio gira a fatia.';
  bar.appendChild(hint);

  hud.append(stats, net, bar);
  root.appendChild(hud);

  const tick = () => {
    timeEl.textContent = formatTime(ctl.elapsedMs());
  };
  let timerId: ReturnType<typeof setInterval> | null = null;
  const stopInterval = () => {
    if (timerId !== null) clearInterval(timerId);
    timerId = null;
  };
  const refresh = () => {
    tick();
    // durante uma aula (Demonstrar/Praticar/Decorar) o contador e o timer mostram a partida livre, congelada
    movesEl.textContent = String(ctl.moveCount);
    undoBtn.disabled = !ctl.canUndo;
    const solved = !ctl.inLesson && ctl.isSolved && ctl.session.history.length > 0;
    chip.textContent = ctl.inLesson ? 'AULA' : solved ? 'RESOLVIDO' : ctl.timerStarted ? 'EM JOGO' : 'PRONTO';
    chip.classList.toggle('solved', solved);
    chip.classList.toggle('lesson', ctl.inLesson);
    renderNet(netBox, ctl.state);
    // o intervalo só roda enquanto o timer corre
    if (ctl.timerRunning && timerId === null) timerId = setInterval(tick, 100);
    else if (!ctl.timerRunning && timerId !== null) stopInterval();
  };
  const unsubscribe = ctl.subscribe(refresh);
  refresh();

  return () => {
    stopInterval();
    cleanups.forEach((f) => f());
    unsubscribe();
    hud.remove();
  };
}
