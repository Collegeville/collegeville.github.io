// The Lab page's Give feedback button: opens FablesCore's feedback panel (assets/fables-core/lab.js)
// for the experiments listed on the page. Nothing is sent from here; the panel writes a message the
// tester shares themselves. © 2026 Michael A. Heroux. MIT License.
(function () {
  'use strict';
  const line = document.querySelector('[data-lab-feedback]');
  const data = document.getElementById('lab-games');
  if (!line || !data || !window.FablesLab?.feedback || !window.Fables?.lab) return;
  const games = JSON.parse(data.textContent);
  line.querySelector('button').addEventListener('click', () => window.FablesLab.feedback({ games }));
  line.hidden = false;
})();
