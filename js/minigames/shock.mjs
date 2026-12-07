import { bindLab } from './lab-form.mjs';

const sequence = ['ready', 'loaded', 'recovered'];
const diagram = `
  <svg class="shock-model" viewBox="0 0 160 88" aria-hidden="true">
    <path class="shock-press" d="M24 20h112"/>
    <path class="shock-lattice" d="M36 24l20 8-20 8 20 8-20 8 20 12m7-44 20 8-20 8 20 8-20 8 20 12m7-44 20 8-20 8 20 8-20 8 20 12m7-44 20 8-20 8 20 8-20 8 20 12"/>
    <path class="shock-base" d="M24 72h112"/>
  </svg>`;

export function validateConfig(config) {
  const frames = config?.frames;
  const text = value => typeof value === 'string' && value.trim();
  return Array.isArray(frames) && frames.length === sequence.length
    && frames.every(frame => frame && text(frame.label) && text(frame.observation))
    && sequence.every(id => frames.some(frame => frame.id === id));
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const { frames } = game.config;
  const order = [];
  container.innerHTML = `
    <form aria-label="Restore the compression test footage">
      <p class="fiction-label">Simplified frames from a model of the experiment.</p>
      <div class="change-cards shock-frames" role="group" aria-label="Unsorted frames"></div>
      <p class="shock-order" aria-live="polite">No frames placed yet.</p>
      <figure class="lab-display shock-playback">${diagram}
        <figcaption>Ready → Buckled → Recovered</figcaption>
      </figure>
      <p class="feedback" role="status"></p>
      <button type="submit" class="button button-primary">Run cycle</button>
    </form>`;

  const form = container.querySelector('form');
  const list = form.querySelector('.shock-frames');
  const orderText = form.querySelector('.shock-order');
  for (const frame of frames) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'change-card shock-frame';
    button.dataset.frame = frame.id;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = `<span class="frame-number" aria-hidden="true"></span>${diagram}<strong></strong><small></small>`;
    button.querySelector('strong').textContent = frame.label;
    button.querySelector('small').textContent = frame.observation;
    list.append(button);
  }
  list.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const id = button.dataset.frame;
    const current = order.indexOf(id);
    if (current === -1) order.push(id);
    else order.splice(current, 1);
    for (const frame of list.children) {
      const position = order.indexOf(frame.dataset.frame) + 1;
      frame.setAttribute('aria-pressed', position > 0);
      frame.querySelector('.frame-number').textContent = position || '—';
    }
    orderText.textContent = `Tape: ${order.map(id => frames.find(frame => frame.id === id).label).join(' → ') || 'empty'}`;
  }, { signal });
  bindLab(form, signal, () => {
    if (order.length !== sequence.length) return 'Not quite. Place all three frames on the tape first.';
    if (!sequence.every((id, index) => id === order[index])) return 'Not quite. The load squeezes the lattice before it is removed. Tap a frame again to move it.';
  }, onSuccess);
  return () => controller.abort();
}
