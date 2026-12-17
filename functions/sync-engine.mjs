// Copies the game's chess rules (public/engine.js) into this folder before every deploy,
// so the server always judges games with exactly the same rules as the players' browsers.
import { copyFileSync } from 'node:fs';
copyFileSync(new URL('../public/engine.js', import.meta.url), new URL('./engine.js', import.meta.url));
console.log('Copied public/engine.js into functions/');
