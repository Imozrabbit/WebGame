const text = value => typeof value === 'string' && value.trim().length > 0;

export function validateConfig(config) {
  return Boolean(config) && text(config.note) && Array.isArray(config.fields) && config.fields.length === 3
    && config.fields.every(field => field && text(field.id) && text(field.label) && text(field.description))
    && new Set(config.fields.map(field => field.id)).size === 3
    && Array.isArray(config.records) && config.records.length === 2
    && config.records.every(record => record && text(record.id) && text(record.year) && text(record.research)
      && config.fields.some(field => field.id === record.field) && ['shared', 'individual'].includes(record.sharing))
    && new Set(config.records.map(record => record.id)).size === 2;
}

export function checkAnswer(answer, config) {
  return Boolean(answer) && typeof answer === 'object' && !Array.isArray(answer)
    && Object.keys(answer).length === config.records.length
    && config.records.every(record => Object.hasOwn(answer, record.id)
      && answer[record.id]?.field === record.field && answer[record.id]?.sharing === record.sharing);
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  let solved = false;
  container.innerHTML = `<form aria-label="Repair the award records">
    <section class="design-note"><div class="panel-label">Recovered archive note / paraphrased</div><p class="award-note"></p></section>
    <dl class="award-guide system-parts"></dl><div class="award-records"></div>
    <p class="feedback" role="status" aria-live="polite"></p>
    <button type="submit" class="button button-primary">Restore award records <span aria-hidden="true">↗</span></button></form>`;
  container.querySelector('.award-note').textContent = game.config.note;
  for (const field of game.config.fields) {
    const term = document.createElement('dt');
    term.textContent = field.label;
    const definition = document.createElement('dd');
    definition.textContent = field.description;
    container.querySelector('.award-guide').append(term, definition);
  }
  for (const record of game.config.records) {
    const fieldset = document.createElement('fieldset');
    fieldset.className = 'award-record system-jobs';
    const legend = document.createElement('legend');
    legend.textContent = `${record.year} / Nobel record`;
    const research = document.createElement('p');
    research.textContent = record.research;
    fieldset.append(legend, research);
    for (const [key, description, options] of [
      ['field', 'field', game.config.fields],
      ['sharing', 'award', [{ id: 'shared', label: 'Shared award' }, { id: 'individual', label: 'Individual award' }]],
    ]) {
      const label = document.createElement('label');
      label.className = 'system-job';
      label.textContent = `${record.year} ${description}`;
      const select = document.createElement('select');
      select.name = `${record.id}-${key}`;
      select.append(new Option('Choose…', ''));
      for (const option of options) select.append(new Option(option.label, option.id));
      label.append(select);
      fieldset.append(label);
    }
    container.querySelector('.award-records').append(fieldset);
  }
  const form = container.querySelector('form');
  const feedback = container.querySelector('.feedback');
  form.addEventListener('change', () => { feedback.textContent = ''; }, { signal: controller.signal });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (solved) return;
    const data = new FormData(form);
    const answer = Object.fromEntries(game.config.records.map(record => [record.id, { field: data.get(`${record.id}-field`), sharing: data.get(`${record.id}-sharing`) }]));
    if (!checkAnswer(answer, game.config)) {
      feedback.textContent = 'Not quite. Match each research topic to its field, then check whether its award was shared.';
      return;
    }
    solved = true;
    form.classList.add('evidence-verified');
    feedback.textContent = 'Archive restored. Two awards, two scientific fields.';
    form.querySelectorAll('select, button').forEach(control => { control.disabled = true; });
    onSuccess();
  }, { signal: controller.signal });
  return () => { solved = true; controller.abort(); };
}
