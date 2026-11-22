import { CubeView } from './render/cubeView';
import { attachDrag } from './render/drag';

const view = new CubeView(document.getElementById('app')!);
// TEMPORÁRIO: ligação mínima sem Session; a UI real (Task 7+) substitui isto.
attachDrag(view, (m) => view.enqueue(m));
(window as unknown as { __view: CubeView }).__view = view; // TEMPORÁRIO: depuração no navegador
