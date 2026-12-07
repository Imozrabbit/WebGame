import { bindLab } from './lab-form.mjs';

export function validateConfig(config) {
  const length = value => Number.isFinite(value) && value > 0;
  const samples = config?.samples;
  return Array.isArray(samples) && samples.length === 3
    && samples.every(sample => sample && typeof sample.id === 'string' && sample.id.trim()
      && typeof sample.label === 'string' && sample.label.trim() && length(sample.cool) && length(sample.warm))
    && new Set(samples.map(sample => sample.id)).size === samples.length
    && new Set(samples.map(sample => sample.label)).size === samples.length
    && samples.filter(sample => sample.warm < sample.cool).length === 1;
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const { samples } = game.config;
  const scale = Math.max(...samples.flatMap(sample => [sample.cool, sample.warm]));
  container.innerHTML = `
    <form aria-label="Investigate thermal expansion">
      <div class="thermal-controls">
        <div class="segmented-options"><label><input type="checkbox" id="lab-heater"> Heat samples</label></div>
        <p class="thermal-status" role="status"></p>
      </div>
      <fieldset><legend>Which sample gets shorter as it warms?</legend><div class="sample-options"></div></fieldset>
      <p class="fiction-label">Fictional readings in lab units. The mark on each ruler shows its starting length.</p>
      <p class="feedback" role="status"></p>
      <button type="submit" class="button button-primary">Log sample</button>
    </form>`;

  const form = container.querySelector('form');
  const options = form.querySelector('.sample-options');
  const heater = form.querySelector('#lab-heater');
  const cards = samples.map((sample, index) => {
    const card = document.createElement('label');
    card.className = 'sample-card';
    card.innerHTML = `<input type="radio" name="sample"><strong></strong>
      <span class="thermal-scale" aria-hidden="true"><i class="thermal-bar"></i><i class="thermal-mark"></i></span>
      <span class="thermal-reading"></span>`;
    const title = card.querySelector('strong');
    const reading = card.querySelector('.thermal-reading');
    const input = card.querySelector('input');
    const bar = card.querySelector('.thermal-bar');
    title.id = `thermal-sample-${index}`;
    reading.id = `thermal-length-${index}`;
    title.textContent = sample.label;
    input.value = sample.id;
    input.setAttribute('aria-labelledby', title.id);
    input.setAttribute('aria-describedby', reading.id);
    card.querySelector('.thermal-mark').style.left = `${sample.cool / scale * 100}%`;
    options.append(card);
    return { bar, reading };
  });

  function measure() {
    form.querySelector('.thermal-status').textContent = heater.checked
      ? 'Heater on. Compare each length with its own starting value.'
      : 'Heater off. The samples are at their starting lengths.';
    samples.forEach((sample, index) => {
      const current = heater.checked ? sample.warm : sample.cool;
      const { bar, reading } = cards[index];
      bar.style.width = `${current / scale * 100}%`;
      reading.textContent = `Start ${sample.cool} · Now ${current}`;
    });
  }
  measure();
  heater.addEventListener('change', measure, { signal });
  bindLab(form, signal, values => {
    if (!heater.checked) return 'Not quite. Turn on the heater to see which sample contracts.';
    const sample = samples.find(item => item.id === values.get('sample'));
    if (!sample) return 'Not quite. Select a sample to log.';
    if (sample.warm >= sample.cool) return 'Not quite. Look for a drop from Start to Now, rather than the shortest sample.';
  }, onSuccess);
  return () => controller.abort();
}
