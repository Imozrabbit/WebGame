import { bindLab } from './lab-form.mjs';

const media = { 'clear-air': 'Clear air', 'cloudy-liquid': 'Cloudy liquid' };

export function validateConfig(config) {
  const scans = config?.scans;
  if (!Array.isArray(scans) || scans.length !== 3
    || !scans.every(scan => scan && typeof scan.id === 'string' && scan.id.trim()
      && typeof scan.label === 'string' && scan.label.trim()
      && typeof scan.medium === 'string' && Object.hasOwn(media, scan.medium) && typeof scan.shell === 'boolean'
      && Number.isInteger(scan.shadow) && scan.shadow >= 0 && scan.shadow <= 100)
    || new Set(scans.map(scan => scan.id)).size !== scans.length
    || new Set(scans.map(scan => scan.label)).size !== scans.length
    || new Set(scans.map(scan => `${scan.medium}:${scan.shell}`)).size !== scans.length) return false;

  const control = scans.find(scan => scan.medium === 'cloudy-liquid' && !scan.shell);
  const test = scans.find(scan => scan.medium === 'cloudy-liquid' && scan.shell);
  return Boolean(control && test && test.shadow > 0 && test.shadow < control.shadow);
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const { scans } = game.config;
  container.innerHTML = `
    <form aria-label="Compare two light-cloaking scans">
      <p class="lab-rule">Every scan uses the same object and lighting. The medium is what the light travels through. Cloudy liquid scatters light, which can change the shadow even without a shell.</p>
      <p class="fiction-label">Illustrative shadow readings, not measurements from the paper. Zero means no shadow on this scale.</p>
      <fieldset><legend>Select two scans for a fair test</legend><div class="sample-options scan-options"></div></fieldset>
      <section class="scan-comparison" aria-label="Matched scan comparison" hidden>
        <div class="puzzle-grid">
          <figure class="lab-display">
            <p class="panel-label">Control / without shell</p>
            <div class="scan-image" aria-hidden="true"><span class="scan-shadow"></span></div>
            <figcaption></figcaption>
          </figure>
          <figure class="lab-display">
            <p class="panel-label">Test / with shell</p>
            <div class="scan-image" aria-hidden="true"><span class="scan-shadow"></span></div>
            <figcaption></figcaption>
          </figure>
        </div>
        <p class="quiet scan-result"></p>
      </section>
      <p class="feedback" role="status"></p>
      <button type="submit" class="button button-primary">Compare scans</button>
    </form>`;

  const form = container.querySelector('form');
  const options = form.querySelector('.scan-options');
  const comparison = form.querySelector('.scan-comparison');
  for (const [index, scan] of scans.entries()) {
    const card = document.createElement('label');
    card.className = 'sample-card';
    card.innerHTML = `<input type="checkbox" name="scan"><strong></strong><span></span>`;
    const input = card.querySelector('input');
    const title = card.querySelector('strong');
    const facts = card.querySelector('span');
    title.id = `scan-label-${index}`;
    facts.id = `scan-facts-${index}`;
    title.textContent = scan.label;
    facts.textContent = `${media[scan.medium]} · ${scan.shell ? 'With shell' : 'Without shell'} · Shadow: ${scan.shadow} / 100`;
    input.value = scan.id;
    input.setAttribute('aria-labelledby', title.id);
    input.setAttribute('aria-describedby', facts.id);
    options.append(card);
  }

  bindLab(form, signal, values => {
    const selected = values.getAll('scan');
    if (selected.length !== 2) return 'Not quite. Select exactly two scans: one control and one test.';
    const pair = scans.filter(scan => selected.includes(scan.id));
    if (pair.length !== 2 || pair[0].medium !== pair[1].medium || pair[0].shell === pair[1].shell) {
      return 'Not quite. Keep the medium the same so the shell is the only difference.';
    }

    const [control, test] = pair[0].shell ? [pair[1], pair[0]] : pair;
    const figures = comparison.querySelectorAll('figure');
    for (const [index, scan] of [control, test].entries()) {
      figures[index].querySelector('.scan-shadow').style.opacity = scan.shadow / 100;
      figures[index].querySelector('figcaption').textContent = `${scan.label} · Shadow strength: ${scan.shadow} / 100`;
    }
    const drop = control.shadow - test.shadow;
    comparison.querySelector('.scan-result').textContent = `In the same cloudy liquid, the shell reduced the shadow reading by ${drop} points. A faint shadow remains.`;
    comparison.hidden = false;
  }, onSuccess);
  return () => controller.abort();
}
