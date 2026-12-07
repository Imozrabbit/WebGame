const text = value => typeof value === 'string' && value.trim().length > 0;

export function validateConfig(config) {
  return Boolean(config) && text(config.note) && Array.isArray(config.claims) && config.claims.length === 4
    && config.claims.every(claim => claim && text(claim.id) && text(claim.text))
    && new Set(config.claims.map(claim => claim.id)).size === 4
    && Array.isArray(config.correct) && config.correct.length === 2 && new Set(config.correct).size === 2
    && config.correct.every(id => config.claims.some(claim => claim.id === id));
}

export function checkAnswer(answer, config) {
  return Array.isArray(answer) && answer.length === 2 && new Set(answer).size === 2
    && config.correct.every(id => answer.includes(id));
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  let solved = false;
  container.innerHTML = `<form aria-label="Restore the announcement">
    <section class="design-note"><div class="panel-label">Recovered announcement / July 1898</div><p class="announcement-note"></p><small>Paraphrased historical report, not a quotation.</small></section>
    <fieldset><legend>Which two claims does the report support?</legend><div class="claim-options"></div></fieldset>
    <p class="selection-count" aria-live="polite">0 / 2 claims selected</p>
    <p class="feedback" role="status" aria-live="polite"></p>
    <button type="submit" class="button button-primary">Check the report <span aria-hidden="true">↗</span></button></form>`;
  container.querySelector('.announcement-note').textContent = game.config.note;
  for (const claim of game.config.claims) {
    const label = document.createElement('label');
    label.className = 'claim-option';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'claim';
    input.value = claim.id;
    label.append(input, claim.text);
    container.querySelector('.claim-options').append(label);
  }
  const form = container.querySelector('form');
  const feedback = container.querySelector('.feedback');
  form.addEventListener('change', () => {
    container.querySelector('.selection-count').textContent = `${form.querySelectorAll('input:checked').length} / 2 claims selected`;
    feedback.textContent = '';
  }, { signal: controller.signal });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (solved) return;
    if (!checkAnswer(new FormData(form).getAll('claim'), game.config)) {
      feedback.textContent = 'Not quite. Select exactly two supported claims. Notice what “if confirmed” leaves uncertain.';
      return;
    }
    solved = true;
    form.classList.add('evidence-verified');
    feedback.textContent = 'Report restored. A proposal is not yet a confirmation.';
    form.querySelectorAll('input, button').forEach(control => { control.disabled = true; });
    onSuccess();
  }, { signal: controller.signal });
  return () => { solved = true; controller.abort(); };
}
