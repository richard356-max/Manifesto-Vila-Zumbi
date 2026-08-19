import { reader } from './reader.js';
import { attachControls } from './controls.js';

window.addEventListener('load', async () => {
  await reader.init();
  attachControls(reader);
});
