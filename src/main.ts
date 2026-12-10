import { CubeView } from './render/cubeView';
import { attachDrag, attachKeys } from './render/drag';
import { Controller } from './controller';
import { METHODS } from './methods';
import { Decorar } from './practice/decorar';
import { mountHud } from './ui/hud';
import { mountPanel } from './ui/panel';
import { switchLanguage } from './ui/langSwitch';
import { SoundEngine, unlockOnFirstGesture, wireSound } from './audio/sound';
import { StepProgress } from './ui/stepProgress';
import { SavedCube } from './savedCube';
import { initLang, onLangChange, t } from './i18n';

// idioma antes de montar qualquer texto (preferência salva ou idioma do navegador)
initLang();
const view = new CubeView(document.getElementById('app')!);
const controller = new Controller(view);
attachDrag(
  view,
  (m) => controller.userMove(m),
  () => controller.inLesson && controller.inputLocked,
  () => controller.cubeTap,
);
attachKeys(document, (m) => controller.userMove(m));

// som: só começa no primeiro gesto; sem Web Audio fica mudo sem erro
const sound = new SoundEngine();
unlockOnFirstGesture(document, sound);
wireSound(sound, view, controller);

const algIds = METHODS.filter((m) => m.disponivel).flatMap((m) => m.passos.flatMap((s) => s.algoritmos.map((a) => a.id)));
const decorar = new Decorar(algIds);
// criado uma vez: sem localStorage a marca "Feito" vive só aqui e sobrevive à remontagem por troca de idioma
const progress = new StepProgress();
// uma posição salva; também uma vez só, pelo mesmo motivo
const saved = new SavedCube();

// HUD e painel só desenham; o estado do usuário (cubo, contador, timer, progresso, Decorar) vive fora deles.
// Trocar de idioma é descartar os dois e montar de novo.
function mountApp(): () => void {
  const disposeHud = mountHud(document.getElementById('stage')!, controller, { sound, saved });
  const disposePanel = mountPanel(document.getElementById('panel')!, { controller, view, decorar, methods: METHODS, now: () => Date.now(), sound, progress });
  return () => {
    disposePanel();
    disposeHud();
  };
}
/** Textos que ficam no index.html (fora do HUD e do painel): título da página e rótulos do palco e do painel. */
function applyStaticText(): void {
  document.title = t('app.title');
  document.getElementById('stage')?.setAttribute('aria-label', t('stage.label'));
  document.getElementById('panel')?.setAttribute('aria-label', t('panel.label'));
}
applyStaticText();
let disposeApp = mountApp();
onLangChange(() => {
  disposeApp = switchLanguage({
    exitLesson: () => controller.exitLesson(),
    disposeApp: () => disposeApp(),
    mountApp,
    applyStaticText,
    focusActiveLangButton: () => document.querySelector<HTMLElement>('.lang-btn[aria-pressed="true"]')?.focus(),
  });
});

// Ponto de entrada para depuração/aceite manual (console do navegador).
if (import.meta.env.DEV) (window as unknown as { rubik: unknown }).rubik = { controller, view, decorar, sound };
// ouvir um evento: rubik.sound.play('solved') (depois de um clique na página)
