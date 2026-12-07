export function validateConfig(config) {
  const axis = (items, pattern) => Array.isArray(items) && items.length === 3
    && items.every(item => item && typeof item.id === 'string' && pattern.test(item.id) && typeof item.label === 'string' && item.label.length > 0)
    && new Set(items.map(item => item.id)).size === 3;
  return Boolean(config) && axis(config.rows, /^[a-z]$/) && axis(config.columns, /^[1-9]$/)
    && config.rows.some(row => row.id === config.row) && config.columns.some(column => column.id === config.column);
}

export function checkAnswer(answer, config) {
  return typeof answer === 'string' && answer === config.row + config.column;
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  let solved = false;
  container.innerHTML = `<form aria-label="X-ray detective">
    <p>Two perpendicular views show the same horizontal slice. Combine its left–right position with its front–back position.</p>
    <div class="projection-views"></div>
    <p class="fiction-label">A simplified teaching model, not a historical X-ray, medical image or diagnostic tool.</p>
    <fieldset><legend>Locate the object on the top-down grid</legend><p class="grid-key"></p><div class="xray-grid"></div></fieldset>
    <p class="feedback" role="status" aria-live="polite"></p>
    <button type="submit" class="button button-primary">Locate object <span aria-hidden="true">↗</span></button></form>`;
  const config = game.config;
  for (const [title, items, target, dimension] of [
    ['Front view / left–right', config.columns, config.column, 'column'],
    ['Side view / front–back', config.rows, config.row, 'row'],
  ]) {
    const figure = document.createElement('figure');
    figure.className = 'projection-view';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const cells = document.createElement('div');
    cells.className = 'projection-cells';
    cells.setAttribute('aria-hidden', 'true');
    for (const item of items) {
      const cell = document.createElement('span');
      cell.textContent = item.id === target ? '◆' : '·';
      cell.classList.toggle('object-visible', item.id === target);
      const label = document.createElement('small');
      label.textContent = item.label;
      cell.append(label);
      cells.append(cell);
    }
    const caption = document.createElement('figcaption');
    caption.textContent = `Object aligns with the ${items.find(item => item.id === target).label.toLowerCase()} ${dimension}.`;
    figure.append(heading, cells, caption);
    container.querySelector('.projection-views').append(figure);
  }
  container.querySelector('.grid-key').textContent = `Rows: ${config.rows.map(row => `${row.id.toUpperCase()} = ${row.label.toLowerCase()}`).join(', ')}. Columns: ${config.columns.map(column => `${column.id} = ${column.label.toLowerCase()}`).join(', ')}.`;
  for (const row of config.rows) for (const column of config.columns) {
    const label = document.createElement('label');
    label.className = 'grid-choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'position';
    input.value = row.id + column.id;
    const code = input.value.toUpperCase();
    input.setAttribute('aria-label', `${code} — ${row.label} row, ${column.label} column`);
    label.append(input, code);
    container.querySelector('.xray-grid').append(label);
  }
  const form = container.querySelector('form');
  const feedback = container.querySelector('.feedback');
  form.addEventListener('change', () => { feedback.textContent = ''; }, { signal: controller.signal });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (solved) return;
    if (!checkAnswer(new FormData(form).get('position'), config)) {
      feedback.textContent = 'Not quite. One view gives the column; the other gives the row. Find where they intersect.';
      return;
    }
    solved = true;
    form.classList.add('evidence-verified');
    feedback.textContent = 'Position identified. Two views, one intersection.';
    form.querySelectorAll('input, button').forEach(control => { control.disabled = true; });
    onSuccess();
  }, { signal: controller.signal });
  return () => { solved = true; controller.abort(); };
}
