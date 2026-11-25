import { CubeView } from './render/cubeView';
import { attachDrag, attachKeys } from './render/drag';
import { Controller } from './controller';
import { METHODS } from './methods';
import { Decorar } from './practice/decorar';
import { mountHud } from './ui/hud';
import { mountPanel } from './ui/panel';
import { SoundEngine, unlockOnFirstGesture, wireSound } from './audio/sound';
import { initLang, onLangChange, t } from './i18n';

// idioma antes de montar qualquer texto (preferência salva ou idioma do navegador)
initLang();
document.title = t('app.title');

const view = new CubeView(document.getElementById('app')!);
const controller = new Controller(view);
attachDrag(view, (m) => controller.userMove(m));
attachKeys(document, (m) => controller.userMove(m));

// som: só começa no primeiro gesto; sem Web Audio fica mudo sem erro
const sound = new SoundEngine();
unlockOnFirstGesture(document, sound);
wireSound(sound, view, controller);

const algIds = METHODS.filter((m) => m.disponivel).flatMap((m) => m.passos.flatMap((s) => s.algoritmos.map((a) => a.id)));
const decorar = new Decorar(algIds);

// HUD e painel só desenham; o estado do usuário (cubo, contador, timer, progresso, Decorar) vive fora deles.
// Trocar de idioma é descartar os dois e montar de novo.
function mountApp(): () => void {
  const disposeHud = mountHud(document.getElementById('stage')!, controller, { sound });
  const disposePanel = mountPanel(document.getElementById('panel')!, { controller, view, decorar, methods: METHODS, now: () => Date.now(), sound });
  return () => {
    disposePanel();
    disposeHud();
  };
}
let disposeApp = mountApp();
onLangChange(() => {
  controller.exitLesson(); // uma aula em curso (Ver exemplo, Praticar, Decorar) termina de forma limpa; o cubo livre volta como estava
  disposeApp();
  document.title = t('app.title');
  disposeApp = mountApp();
  // o botão clicado foi recriado: devolve o foco ao botão do idioma ativo
  document.querySelector<HTMLElement>('.lang-btn[aria-pressed="true"]')?.focus();
});

// Ponto de entrada para depuração/aceite manual (console do navegador).
if (import.meta.env.DEV) (window as unknown as { rubik: unknown }).rubik = { controller, view, decorar, sound };
// ouvir um evento: rubik.sound.play('solved') (depois de um clique na página)
