import { CubeView } from './render/cubeView';
import { attachDrag, attachKeys } from './render/drag';
import { Controller } from './controller';
import { METHODS } from './methods';
import { Decorar } from './practice/decorar';
import { mountHud } from './ui/hud';
import { mountPanel } from './ui/panel';
import { SoundEngine, unlockOnFirstGesture, wireSound } from './audio/sound';

const view = new CubeView(document.getElementById('app')!);
const controller = new Controller(view);
attachDrag(view, (m) => controller.userMove(m));
attachKeys(document, (m) => controller.userMove(m));

// som: só começa no primeiro gesto; sem Web Audio fica mudo sem erro
const sound = new SoundEngine();
unlockOnFirstGesture(document, sound);
wireSound(sound, view, controller);

mountHud(document.getElementById('stage')!, controller, { sound });

const algIds = METHODS.filter((m) => m.disponivel).flatMap((m) => m.passos.flatMap((s) => s.algoritmos.map((a) => a.id)));
const decorar = new Decorar(algIds);
mountPanel(document.getElementById('panel')!, { controller, view, decorar, methods: METHODS, now: () => Date.now(), sound });

// Ponto de entrada para depuração/aceite manual (console do navegador).
if (import.meta.env.DEV) (window as unknown as { rubik: unknown }).rubik = { controller, view, decorar, sound };
// ouvir um evento: rubik.sound.play('solved') (depois de um clique na página)
