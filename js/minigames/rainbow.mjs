import { bindLab } from './lab-form.mjs';

const colors = { blue: 'Blue', green: 'Green', red: 'Red' };
const target = ['blue', 'green'];
const text = value => typeof value === 'string' && value.trim();

export function validateConfig(config) {
  const samples = config?.samples;
  return Boolean(Array.isArray(samples) && samples.length === 3
    && samples.every(sample => sample && text(sample.id) && text(sample.label)
      && Array.isArray(sample.colors) && sample.colors.length === 2
      && sample.colors.every(color => typeof color === 'string' && Object.hasOwn(colors, color))
      && sample.colors[0] !== sample.colors[1])
    && ['id', 'label'].every(key => new Set(samples.map(sample => sample[key])).size === samples.length)
    && new Set(samples.map(sample => [...sample.colors].sort().join(','))).size === samples.length);
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const { samples } = game.config;
  const tested = new Set();
  container.innerHTML = `
    <form aria-label="Test one light sample for two colors">
      <fieldset><legend>Choose one sample</legend><div class="sample-options rainbow-samples"></div></fieldset>
      <figure class="lab-display rainbow-display" data-output="off">
        <p class="panel-label">Light bench / target: blue + green</p>
        <svg viewBox="0 0 220 72" aria-hidden="true">
          <rect class="rainbow-fixture" x="14" y="18" width="46" height="36" rx="5"/>
          <path class="rainbow-fixture" d="M60 26h11v20H60M201 12v48m-10 0h20"/>
          <path class="rainbow-beam" d="M72 36h126"/>
          <circle class="rainbow-spot" cx="201" cy="36" r="5"/>
        </svg>
        <figcaption class="rainbow-reading" role="status">No beam. Choose a sample to test.</figcaption>
      </figure>
      <div class="rainbow-controls">
        ${target.map(color => `<button class="button button-secondary" type="button" data-color="${color}">Test ${color}</button>`).join('')}
      </div>
      <p class="feedback" role="status"></p>
      <button class="button button-primary" type="submit">File sample</button>
    </form>`;

  const form = container.querySelector('form');
  const options = form.querySelector('.rainbow-samples');
  const display = form.querySelector('.rainbow-display');
  const reading = form.querySelector('.rainbow-reading');
  for (const [index, sample] of samples.entries()) {
    const card = document.createElement('label');
    card.className = 'sample-card';
    card.innerHTML = '<input type="radio" name="sample"><strong></strong><span></span>';
    const input = card.querySelector('input');
    const title = card.querySelector('strong');
    const facts = card.querySelector('span');
    title.id = `rainbow-label-${index}`;
    facts.id = `rainbow-facts-${index}`;
    title.textContent = sample.label;
    facts.textContent = sample.colors.map(color => colors[color]).join(' · ');
    input.value = sample.id;
    input.setAttribute('aria-labelledby', title.id);
    input.setAttribute('aria-describedby', facts.id);
    options.append(card);
  }

  const findSample = id => samples.find(sample => sample.id === id);
  form.addEventListener('change', () => {
    tested.clear();
    display.dataset.output = 'off';
    reading.textContent = 'Sample changed. Test the two target colors.';
  }, { signal });
  for (const button of form.querySelectorAll('[data-color]')) {
    button.addEventListener('click', () => {
      const sample = findSample(new FormData(form).get('sample'));
      const color = button.dataset.color;
      if (!sample?.colors.includes(color)) {
        display.dataset.output = 'off';
        reading.textContent = sample ? `${sample.label} cannot produce ${color}.` : 'Choose a sample first.';
        return;
      }
      tested.add(color);
      display.dataset.output = color;
      reading.textContent = `${colors[color]} beam from ${sample.label}. Tested: ${[...tested].map(color => colors[color]).join(' and ')}.`;
    }, { signal });
  }
  bindLab(form, signal, values => {
    const sample = findSample(values.get('sample'));
    if (!sample) return 'Not quite. Choose a sample first.';
    if (!target.every(color => sample.colors.includes(color))) return 'Not quite. Find one sample that can produce both blue and green.';
    if (tested.size !== target.length) return 'Not quite. Show both colors on this sample before filing it.';
  }, onSuccess);
  return () => controller.abort();
}
