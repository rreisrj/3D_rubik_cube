import { CubeView } from './render/cubeView';
import { attachDrag } from './render/drag';
import { Controller } from './controller';
import { mountHud } from './ui/hud';

const view = new CubeView(document.getElementById('app')!);
const controller = new Controller(view);
attachDrag(view, (m) => controller.userMove(m));
mountHud(document.body, controller);
