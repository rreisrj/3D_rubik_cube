import './hud.css';
import type { Controller } from '../controller';
import { renderNet } from '../render/netView';
import { el } from './dom';
import { NullSound, type SoundPlayer } from '../audio/sound';
import { getLang, setLang, t, type Lang, type MessageKey } from '../i18n';
import { renderLegend } from './legend';
import { SavedCube } from '../savedCube';

const SPEEDS: { key: MessageKey; ms: number }[] = [
  { key: 'hud.speed.slow', ms: 600 },
  { key: 'hud.speed.normal', ms: 280 },
  { key: 'hud.speed.fast', ms: 110 },
];

/** mm:ss.t */
export function formatTime(ms: number): string {
  const t = Math.floor(Math.max(0, ms) / 100);
  const tenths = t % 10;
  const secs = Math.floor(t / 10) % 60;
  const mins = Math.floor(t / 600);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export interface HudDeps {
  sound?: SoundPlayer;
  /** Posição salva (criada fora do HUD para sobreviver à remontagem por troca de idioma). */
  saved?: SavedCube;
}

/** Duração (ms) do aviso de posição salva. */
const SAVED_FEEDBACK_MS = 1500;

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Ícone de alto-falante: com ondas (ligado) ou com um X (mudo). Decorativo; o nome vem do texto "Som". */
function speakerIcon(): { svg: SVGSVGElement; set: (on: boolean) => void } {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('sound-icon');
  const path = (d: string) => {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    return p;
  };
  path('M4 9h4l5-4v14l-5-4H4z').classList.add('fill');
  const waves = [path('M16 9.5a3.5 3.5 0 0 1 0 5'), path('M18.5 7a7 7 0 0 1 0 10')];
  const cross = [path('M16 9.5l5 5'), path('M21 9.5l-5 5')];
  return {
    svg,
    set: (on) => {
      waves.forEach((w) => w.toggleAttribute('hidden', !on));
      cross.forEach((c) => c.toggleAttribute('hidden', on));
    },
  };
}

export function mountHud(root: HTMLElement, ctl: Controller, deps: HudDeps = {}): () => void {
  const sound = deps.sound ?? NullSound;
  const saved = deps.saved ?? new SavedCube();
  const hud = el('div', 'hud');
  const cleanups: (() => void)[] = [];

  const stats = el('div', 'card stats');
  const head = el('div', 'stats-head');
  head.appendChild(el('div', 'title', "RUBIK'S 3D"));
  // idioma: grupo de dois botões; aria-pressed marca o ativo. A troca remonta o HUD (ver main.ts).
  const langGroup = el('div', 'lang');
  langGroup.setAttribute('role', 'group');
  langGroup.setAttribute('aria-label', t('lang.label'));
  for (const [lang, label, nameKey] of [['en', 'EN', 'lang.en'], ['pt', 'PT', 'lang.pt']] as [Lang, string, MessageKey][]) {
    const b = el('button', 'lang-btn', label);
    b.type = 'button';
    b.setAttribute('data-lang', lang);
    b.setAttribute('lang', lang);
    b.setAttribute('aria-label', t(nameKey));
    b.setAttribute('aria-pressed', String(getLang() === lang));
    const go = () => setLang(lang);
    b.addEventListener('click', go);
    cleanups.push(() => b.removeEventListener('click', go));
    langGroup.appendChild(b);
  }
  head.appendChild(langGroup);
  stats.appendChild(head);
  const row = el('div', 'stat-row');
  const mk = (label: string) => {
    const box = el('div');
    box.appendChild(el('div', 'stat-label', label));
    const v = el('div', 'stat-value', '0');
    box.appendChild(v);
    row.appendChild(box);
    return v;
  };
  const movesEl = mk(t('hud.moves'));
  const timeEl = mk(t('hud.time'));
  timeEl.textContent = formatTime(0);
  stats.appendChild(row);
  const chip = el('div', 'chip', t('hud.state.ready'));
  stats.appendChild(chip);

  const net = el('div', 'card net-card');
  net.appendChild(el('div', 'net-title', t('hud.net')));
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
  btn(t('hud.scramble'), 'primary', () => ctl.scramble());
  btn(t('hud.reset'), '', () => ctl.reset());
  const undoBtn = btn(t('hud.undo'), '', () => ctl.undo());

  // posição salva: o nome completo vai no aria-label/title; o texto visível encurta em palco estreito
  const named = (b: HTMLButtonElement, full: MessageKey, short: MessageKey) => {
    b.append(el('span', 'l-full', t(full)), el('span', 'l-short', t(short)));
    b.setAttribute('aria-label', t(full));
    b.title = t(full);
  };
  const live = el('span', 'visually-hidden');
  live.setAttribute('aria-live', 'polite');
  let feedbackId: ReturnType<typeof setTimeout> | null = null;
  const clearFeedback = () => {
    if (feedbackId !== null) clearTimeout(feedbackId);
    feedbackId = null;
    live.textContent = '';
    saveBtn.classList.remove('done');
  };
  const saveBtn = btn('', 'save', () => {
    saved.save(ctl.session.state, ctl.session.moveCount); // sempre o cubo do usuário, nunca o de uma aula
    clearFeedback();
    saveBtn.classList.add('done');
    live.textContent = t('hud.save.done');
    feedbackId = setTimeout(clearFeedback, SAVED_FEEDBACK_MS);
    refresh();
  });
  named(saveBtn, 'hud.save', 'hud.save.short');
  saveBtn.appendChild(el('span', 'l-ok', t('hud.save.ok'))); // sobreposto ao rótulo: o botão não muda de largura
  const restoreBtn = btn('', 'restore', () => {
    const s = saved.get();
    if (s) ctl.restore(s.state, s.moveCount);
  });
  named(restoreBtn, 'hud.restore', 'hud.restore.short');
  const slot = el('div', 'slot'); // no celular os dois flutuam juntos acima do Som (ver hud.css)
  slot.append(saveBtn, restoreBtn);
  bar.append(slot, live);
  cleanups.push(clearFeedback);
  const speedLabel = el('label', '', t('hud.speed'));
  const select = el('select');
  for (const s of SPEEDS) {
    const o = el('option', '', t(s.key));
    o.value = String(s.ms);
    select.appendChild(o);
  }
  select.value = String(ctl.speedMs); // a escolha vive no controller: sobrevive à remontagem por troca de idioma
  const onSpeed = () => ctl.setSpeed(Number(select.value));
  select.addEventListener('change', onSpeed);
  cleanups.push(() => select.removeEventListener('change', onSpeed));
  speedLabel.appendChild(select);
  bar.appendChild(speedLabel);

  // som: aria-pressed=true = som ligado; o ícone e o estilo mostram o estado
  const icon = speakerIcon();
  const soundBtn = btn('', 'sound', () => {
    sound.setMuted(!sound.muted);
    paintSound();
    if (!sound.muted) sound.play('ok'); // confirma que voltou
  });
  const soundText = el('span', 'sound-label', t('hud.sound'));
  soundBtn.append(icon.svg, soundText);
  soundBtn.setAttribute('aria-label', t('hud.sound')); // nome fixo; o estado vai no aria-pressed e o title só descreve
  const paintSound = () => {
    const on = !sound.muted;
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.classList.toggle('on', on);
    soundBtn.title = on ? t('hud.sound.on') : t('hud.sound.off');
    icon.set(on);
  };
  paintSound();

  const hint = el('div', 'key-hint', t('hud.keys'));
  hint.title = t('hud.keys.title');
  bar.appendChild(hint);
  cleanups.push(renderLegend(bar));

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
    restoreBtn.disabled = !saved.get();
    const solved = !ctl.inLesson && ctl.isSolved && ctl.session.history.length > 0;
    chip.textContent = t(ctl.inLesson ? 'hud.state.lesson' : solved ? 'hud.state.solved' : ctl.timerStarted ? 'hud.state.playing' : 'hud.state.ready');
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
