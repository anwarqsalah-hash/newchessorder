// Runs the chess search off the main thread so clocks and 3D stay smooth.
import { search } from './engine.js';
self.onmessage = e => {
  const { id, st, opts } = e.data;
  const r = search(st, opts);
  self.postMessage({ id, move: r.move, score: r.score });
};
