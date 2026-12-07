export function validateConfig(config) {
  const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  return Boolean(config) && number(config.tolerance)
    && Array.isArray(config.samples) && config.samples.length === 3
    && config.samples.every(sample => sample && typeof sample.id === 'string' && sample.id.length > 0
      && typeof sample.label === 'string' && sample.label.length > 0 && number(sample.expected) && number(sample.observed))
    && new Set(config.samples.map(sample => sample.id)).size === 3
    && config.samples.filter(sample => sample.observed - sample.expected > config.tolerance).length === 1;
}

export function checkAnswer(answer, config) {
  return typeof answer === 'string' && config.samples.some(sample => sample.id === answer && sample.observed - sample.expected > config.tolerance);
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  let solved = false;
  container.innerHTML = `<form aria-label="Investigate the samples">
    <p class="lab-rule"></p><p class="fiction-label">Fictional readings in arbitrary units, not historical measurements or laboratory instructions.</p>
    <fieldset><legend>Choose the sample that needs investigation</legend><div class="sample-options"></div></fieldset>
    <section class="lab-meter" aria-label="Sample comparison"><p class="panel-label">Evidence comparator</p>
      <label for="expected-reading">Expected from uranium content</label><meter id="expected-reading" min="0" value="0"></meter>
      <label for="observed-reading">Observed</label><meter id="observed-reading" min="0" value="0"></meter>
      <p class="meter-reading" aria-live="polite">Select a sample to compare its readings.</p></section>
    <p class="feedback" role="status" aria-live="polite"></p>
    <button type="submit" class="button button-primary">Investigate sample <span aria-hidden="true">↗</span></button></form>`;
  const { samples, tolerance } = game.config;
  container.querySelector('.lab-rule').textContent = `A reading up to ${tolerance} units above the expected value is within normal measurement error. Find the unexplained excess, not the highest reading.`;
  const maximum = Math.max(...samples.map(sample => sample.observed), ...samples.map(sample => sample.expected));
  container.querySelectorAll('meter').forEach(meter => { meter.max = maximum; });
  for (const sample of samples) {
    const label = document.createElement('label');
    label.className = 'sample-card';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'sample';
    input.value = sample.id;
    const title = document.createElement('strong');
    title.textContent = sample.label;
    const readings = document.createElement('span');
    readings.textContent = `Expected ${sample.expected} · Observed ${sample.observed}`;
    label.append(input, title, readings);
    container.querySelector('.sample-options').append(label);
  }
  const form = container.querySelector('form');
  const feedback = container.querySelector('.feedback');
  form.addEventListener('change', () => {
    const sample = samples.find(item => item.id === new FormData(form).get('sample'));
    if (!sample) return;
    container.querySelector('#expected-reading').value = sample.expected;
    container.querySelector('#observed-reading').value = sample.observed;
    container.querySelector('.meter-reading').textContent = `${sample.label}: expected ${sample.expected}, observed ${sample.observed}. Excess: ${sample.observed - sample.expected} units.`;
    feedback.textContent = '';
  }, { signal: controller.signal });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (solved) return;
    if (!checkAnswer(new FormData(form).get('sample'), game.config)) {
      feedback.textContent = 'Not quite. Compare each reading with its own expected value and allow for normal measurement error.';
      return;
    }
    solved = true;
    form.classList.add('evidence-verified');
    feedback.textContent = 'Anomaly found. This excess needs an explanation, not a premature conclusion.';
    form.querySelectorAll('input, button').forEach(control => { control.disabled = true; });
    onSuccess();
  }, { signal: controller.signal });
  return () => { solved = true; controller.abort(); };
}
