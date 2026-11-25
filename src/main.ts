import { CubeView } from './render/cubeView';
import { attachDrag, attachKeys } from './render/drag';
import { Controller } from './controller';
import { METHODS } from './methods';
import { Decorar } from './practice/decorar';
import { mountHud } from './ui/hud';
import { mountPanel } from './ui/panel';

const view = new CubeView(document.getElementById('app')!);
const controller = new Controller(view);
attachDrag(view, (m) => controller.userMove(m));
attachKeys(document, (m) => controller.userMove(m));
mountHud(document.getElementById('stage')!, controller);

const algIds = METHODS.filter((m) => m.disponivel).flatMap((m) => m.passos.flatMap((s) => s.algoritmos.map((a) => a.id)));
const decorar = new Decorar(algIds);
mountPanel(document.getElementById('panel')!, { controller, view, decorar, methods: METHODS, now: () => Date.now() });

// Ponto de entrada para depuração/aceite manual (console do navegador).
if (import.meta.env.DEV) (window as unknown as { rubik: unknown }).rubik = { controller, view, decorar };
