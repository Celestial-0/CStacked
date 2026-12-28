import { readJSON } from './features/dom.js';
import { initShell } from './features/shell.js';
import { initWorkbench } from './features/workbench.js';
import { initSkills } from './features/skills.js';
import { initCLI } from './features/cli.js';
import { initDocs } from './features/docs.js';
import { initMotion } from './features/motion.js';
import { initFigures } from './features/figures.js';

const catalog = readJSON('site-catalog');

const workbench = initWorkbench(catalog);
const shell = initShell(catalog, {
  onSelectWorkflow: workbench ? (key) => workbench.selectScenario(key, { scroll: true }) : null,
});
initSkills(catalog, {
  isPaletteOpen: shell ? shell.isPaletteOpen : () => false,
});
initCLI(catalog);
initDocs();
initFigures();
initMotion();
