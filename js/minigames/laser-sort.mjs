import { bindLab } from './lab-form.mjs';

const categories = { classic: 'Classic', organic: 'Organic' };
const text = value => typeof value === 'string' && value.trim();

export function validateConfig(config) {
  const cards = config?.cards;
  return Boolean(text(config?.note) && Array.isArray(cards) && cards.length === 4
    && cards.every(card => card && text(card.id) && text(card.label) && text(card.detail)
      && typeof card.category === 'string' && Object.hasOwn(categories, card.category))
    && new Set(cards.map(card => card.id)).size === cards.length
    && new Set(cards.map(card => card.label)).size === cards.length
    && cards.filter(card => card.category === 'classic').length === 2);
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const { cards, note } = game.config;
  container.innerHTML = `
    <form aria-label="Sort the laser samples">
      <section class="design-note"><div class="panel-label">Read first / lab note</div><p class="laser-note"></p></section>
      <p class="panel-label">Unsorted sample cards</p>
      <div class="optics-deck" role="group" aria-label="Unsorted sample cards"></div>
      <p class="optics-status" role="status">Choose a card, then choose a tray.</p>
      <div class="puzzle-grid laser-trays">
        ${Object.entries(categories).map(([id, title]) => `
          <fieldset class="lab-display">
            <legend>${title} laser</legend>
            <div class="optics-stack" data-tray="${id}"></div>
            <button type="button" class="button button-secondary" data-place>Place in ${title} laser</button>
          </fieldset>`).join('')}
      </div>
      <p class="feedback" role="status"></p>
      <button type="submit" class="button button-primary">Check materials</button>
    </form>`;

  const form = container.querySelector('form');
  const deck = form.querySelector('.optics-deck');
  const status = form.querySelector('.optics-status');
  const solution = new Map(cards.map(card => [card.id, card.category]));
  let selected = null;
  form.querySelector('.laser-note').textContent = note;
  for (const card of cards) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'change-card optics-card';
    button.dataset.material = card.id;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = '<strong></strong><small></small>';
    button.querySelector('strong').textContent = card.label;
    button.querySelector('small').textContent = card.detail;
    deck.append(button);
  }

  form.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-material')) {
      selected?.setAttribute('aria-pressed', 'false');
      const label = button.querySelector('strong').textContent;
      if (button.parentElement !== deck) {
        deck.append(button);
        button.focus();
        selected = null;
        status.textContent = `${label} returned to the bench.`;
      } else {
        selected = selected === button ? null : button;
        selected?.setAttribute('aria-pressed', 'true');
        status.textContent = selected ? `${label} selected. Choose a tray.` : 'Choose a card, then choose a tray.';
      }
    } else if (button.hasAttribute('data-place')) {
      if (!selected) {
        status.textContent = 'Choose a sample card first.';
        return;
      }
      const tray = button.parentElement.querySelector('[data-tray]');
      tray.append(selected);
      selected.setAttribute('aria-pressed', 'false');
      status.textContent = `${selected.querySelector('strong').textContent} placed in ${categories[tray.dataset.tray]} laser.`;
      selected = null;
      (deck.querySelector('button') ?? form.querySelector('button[type="submit"]')).focus();
    }
  }, { signal });

  bindLab(form, signal, () => {
    if (deck.children.length) return 'Not quite. Put every sample in a tray first.';
    const matches = [...form.querySelectorAll('[data-material]')].every(
      button => solution.get(button.dataset.material) === button.parentElement.dataset.tray,
    );
    if (!matches) return 'Not quite. Sort by what amplifies the light. Tap any placed card to take it back.';
    status.textContent = 'Verified: both laser trays are labelled.';
  }, onSuccess);
  return () => controller.abort();
}
