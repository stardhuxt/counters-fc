// Runs the computer's thinking off the main screen thread, so the game never freezes.
import { Engine } from './engine.js';
import { search } from './ai.js';
self.onmessage = (ev) => {
  const { bodies, ball, fricMul, team, level, maxSpeed, onlyId, kickoff, keeperSkill, job } = ev.data;
  const e = new Engine();
  e.bodies = bodies; e.ball = ball; e.fricMul = fricMul; if (keeperSkill) e.keeperSkill = keeperSkill;
  const t0 = performance.now();
  const choice = search(e, team, level, maxSpeed, onlyId, kickoff);
  self.postMessage({ job, choice, ms: performance.now() - t0 });
};
