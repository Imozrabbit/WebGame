import { bindLab } from './lab-form.mjs';

const floor = 132;
const unitsPerMetre = 50;
const gravity = 9.81;
const drops = [
  { id: 'lower', label: 'Lower mark', metres: 0.5, x: 60 },
  { id: 'higher', label: 'Higher mark', metres: 2, x: 160 },
];
const conclusions = [
  ['equal', 'Both took the same amount of time.'],
  ['lower', 'The lower release had a shorter flight time.'],
  ['higher', 'The higher release had a shorter flight time.'],
];

export function validateConfig(config) {
  return Boolean(typeof config?.note === 'string' && config.note.trim());
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new Map();
  const landed = new Set();
  container.innerHTML = `
    <form aria-label="Compare two simulated cup drops">
      <p class="lab-rule drop-note"></p>
      <figure class="lab-display drop-display">
        <svg viewBox="0 0 220 144" aria-hidden="true">
          <path class="drop-floor" d="M10 ${floor}H210"/>
          ${drops.map(({ id, metres, x }) => `
            <g transform="translate(${x} ${floor - metres * unitsPerMetre})">
              <path class="drop-guide" d="M-33 0H33"/>
              <g class="drop-cup" data-cup="${id}">
                <path class="drop-handle" d="M9-12h3a4 4 0 0 1 0 8H8"/>
                <path d="M-11-15H11L8 0H-8Z"/>
              </g>
            </g>`).join('')}
        </svg>
        <figcaption>Simulated flight times. The replay is slowed down so you can see the drops.</figcaption>
      </figure>
      <div class="puzzle-grid drop-controls">
        ${drops.map(({ id, label, metres }) => `
          <div>
            <button class="button button-secondary" type="button" data-drop="${id}">Drop from ${label.toLowerCase()}</button>
            <p class="drop-reading" data-reading="${id}" role="status">${label} (${metres} m): not tested</p>
          </div>`).join('')}
      </div>
      <fieldset>
        <legend>Which conclusion do the two readings support?</legend>
        <div class="segmented-options">
          ${conclusions.map(([id, label]) => `<label><input type="radio" name="conclusion" value="${id}"> ${label}</label>`).join('')}
        </div>
      </fieldset>
      <p class="feedback" role="status"></p>
      <button class="button button-primary" type="submit">Record conclusion</button>
    </form>`;

  const form = container.querySelector('form');
  form.querySelector('.drop-note').textContent = game.config.note;
  for (const { id, label, metres } of drops) {
    const cup = form.querySelector(`[data-cup="${id}"]`);
    const reading = form.querySelector(`[data-reading="${id}"]`);
    const prefix = `${label} (${metres} m)`;
    const duration = Math.sqrt(2 * metres / gravity);
    form.querySelector(`[data-drop="${id}"]`).addEventListener('click', () => {
      animations.get(id)?.cancel();
      landed.delete(id);
      reading.textContent = `${prefix}: dropping…`;
      const animation = cup.animate(
        [{ transform: 'translateY(0)' }, { transform: `translateY(${metres * unitsPerMetre}px)` }],
        { duration: motion.matches ? 0 : duration * 2500, fill: 'forwards', easing: 'cubic-bezier(.333, 0, .667, .333)' },
      );
      animations.set(id, animation);
      animation.addEventListener('finish', () => {
        if (animations.get(id) !== animation) return;
        landed.add(id);
        reading.textContent = `${prefix}: ${duration.toFixed(2)} s`;
      }, { once: true, signal });
    }, { signal });
  }
  bindLab(form, signal, values => {
    if (landed.size !== drops.length) return 'Not quite. Run both drops and wait for the flight times.';
    if (!values.has('conclusion')) return 'Not quite. Choose a conclusion based on the flight times.';
    if (values.get('conclusion') !== 'lower') return 'Not quite. Compare the times: a smaller number means the cup landed sooner.';
  }, onSuccess);
  return () => {
    controller.abort();
    for (const animation of animations.values()) animation.cancel();
  };
}
