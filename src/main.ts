import { CubeView } from './render/cubeView';
import { parseAlgorithm } from './cube/notation';

const view = new CubeView(document.getElementById('app')!);

// DEMO TEMPORÁRIA (smoke test da Task 5): remover quando a UI real chegar.
for (const m of parseAlgorithm("R U R' U'")) view.enqueue(m);
