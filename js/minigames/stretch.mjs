import { bindLab } from './lab-form.mjs';

const halfSide = 18;
const restAngle = 6;
const pulledAngle = 30;
const pinCorners = [
  [[halfSide, -halfSide], [halfSide, halfSide]],
  [[-halfSide, halfSide]],
  [[halfSide, halfSide]],
  [],
];

function tileOffset(angle) {
  const radians = angle * Math.PI / 180;
  return halfSide * (Math.cos(radians) + Math.sin(radians));
}

export function validateConfig(config) {
  return Boolean(config && typeof config.note === 'string' && config.note.trim());
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const restBound = 2 * tileOffset(restAngle);
  const pulledBound = 2 * tileOffset(pulledAngle);
  container.innerHTML = `
    <form aria-label="Reconstruct the stretch test">
      <div class="puzzle-grid">
        <div>
          <section class="design-note"><p class="panel-label">Recovered lab note</p><p class="stretch-note"></p></section>
          <fieldset><legend>What happens across the sample?</legend>
            <div class="segmented-options">
              <label><input type="radio" name="width" value="narrower"> Narrower</label>
              <label><input type="radio" name="width" value="unchanged"> Same width</label>
              <label><input type="radio" name="width" value="wider"> Wider</label>
            </div>
          </fieldset>
        </div>
        <figure class="lab-display stretch-display">
          <p class="panel-label">Stretch bench / hinged tiles</p>
          <p class="stretch-axis">← Pull direction →</p>
          <svg viewBox="0 0 240 136" aria-hidden="true">
            <g transform="translate(120 68)">
              <path class="stretch-centre" d="M-106 0H106"/>
              <path class="stretch-axis-arrow" d="M-60 0H-106m8-8-8 8 8 8M60 0h46m-8-8 8 8-8 8M72-46v92m-5-87 5-5 5 5m-10 82 5 5 5-5"/>
              ${pinCorners.map(corners => `<g class="stretch-plate">
                <rect class="stretch-tile" x="${-halfSide}" y="${-halfSide}" width="${2 * halfSide}" height="${2 * halfSide}"/>
                ${corners.map(([x, y]) => `<circle class="stretch-pin" cx="${x}" cy="${y}" r="3"/>`).join('')}
              </g>`).join('')}
              <rect class="stretch-reference" x="${-restBound}" y="${-restBound}" width="${2 * restBound}" height="${2 * restBound}"/>
              <path class="stretch-guides"/>
            </g>
          </svg>
          <p class="stretch-axis">↕ Sideways width (top to bottom)</p>
          <figcaption aria-live="polite">
            <span class="stretch-observation">At rest. The dashed box marks the original size.</span>
            <span class="stretch-prediction"></span>
          </figcaption>
        </figure>
      </div>
      <p class="fiction-label">Teaching model. Shape changes are exaggerated.</p>
      <p class="feedback" role="status"></p>
      <button type="submit" class="button button-primary">Test stretch</button>
    </form>`;

  const form = container.querySelector('form');
  const preview = form.querySelector('.stretch-display');
  const plates = [...preview.querySelectorAll('.stretch-plate')];
  const observation = preview.querySelector('.stretch-observation');
  const prediction = preview.querySelector('.stretch-prediction');
  const guides = preview.querySelector('.stretch-guides');
  const predictions = {
    narrower: { bound: restBound * .75, label: 'narrower' },
    unchanged: { bound: restBound, label: 'the same width' },
    wider: { bound: pulledBound, label: 'wider' },
  };

  function moveTiles(angle) {
    // Alternating equal rotations keep adjacent square corners joined.
    const offset = tileOffset(angle);
    const positions = [
      [-offset, -offset, angle], [offset, -offset, -angle],
      [-offset, offset, -angle], [offset, offset, angle],
    ];
    plates.forEach((plate, index) => {
      const [x, y, turn] = positions[index];
      plate.style.transform = `translate(${x}px, ${y}px) rotate(${turn}deg)`;
    });
  }

  moveTiles(restAngle);
  form.querySelector('.stretch-note').textContent = game.config.note;
  form.addEventListener('change', () => {
    const width = new FormData(form).get('width');
    const { bound, label } = predictions[width];
    guides.setAttribute('d', `M-59 ${-bound}H59 M-59 ${bound}H59`);
    prediction.textContent = `Dotted guides: your prediction is ${label}.`;
  }, { signal });
  bindLab(form, signal, values => {
    if (!values.has('width')) return 'Not quite. Set the side guides before testing.';
    moveTiles(pulledAngle);
    observation.textContent = 'Under pull: the tiles pivot, the central gap opens, and the sample gets wider from top to bottom.';
    if (values.get('width') !== 'wider') return 'Not quite. Compare the pulled sample with the dashed box and adjust your width prediction.';
  }, onSuccess);
  return () => controller.abort();
}
