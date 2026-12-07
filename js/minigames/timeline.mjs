import { bindLab } from './lab-form.mjs';

const text = value => typeof value === 'string' && value.trim();

export function validateConfig(config) {
  const { cards, correctOrder } = config ?? {};
  return Boolean(Array.isArray(cards) && cards.length === 4
    && cards.every(card => card && text(card.id) && text(card.label) && text(card.detail))
    && new Set(cards.map(card => card.id)).size === cards.length
    && new Set(cards.map(card => card.label)).size === cards.length
    && Array.isArray(correctOrder) && correctOrder.length === cards.length
    && new Set(correctOrder).size === cards.length
    && correctOrder.every(id => cards.some(card => card.id === id)));
}

export function mount(container, game, onSuccess) {
  const controller = new AbortController();
  const { signal } = controller;
  const { cards, correctOrder } = game.config;
  container.innerHTML = `
    <form aria-label="Restore the career timeline">
      <div class="puzzle-grid">
        <section class="lab-display" aria-label="Loose career records">
          <p class="panel-label">Loose career records</p>
          <div class="optics-stack"></div>
        </section>
        <section class="lab-display">
          <p class="panel-label">Timeline / earliest first</p>
          <ol class="timeline-slots" aria-label="Career timeline">
            ${cards.map(() => '<li><span>Empty slot</span></li>').join('')}
          </ol>
        </section>
      </div>
      <p class="optics-status" role="status">0 of 4 records placed.</p>
      <p class="feedback" role="status"></p>
      <button type="submit" class="button button-primary">Check timeline</button>
    </form>`;

  const form = container.querySelector('form');
  const deck = form.querySelector('.optics-stack');
  const slots = [...form.querySelectorAll('.timeline-slots li')];
  const status = form.querySelector('.optics-status');
  for (const card of cards) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'change-card optics-card';
    button.dataset.record = card.id;
    button.innerHTML = '<strong></strong><small></small>';
    button.querySelector('strong').textContent = card.label;
    button.querySelector('small').textContent = card.detail;
    deck.append(button);
  }
  const placed = () => [...form.querySelectorAll('.timeline-slots [data-record]')];
  form.addEventListener('click', event => {
    const card = event.target.closest('[data-record]');
    if (!card || card.disabled) return;
    const order = placed();
    if (card.parentElement === deck) {
      slots[order.length].append(card);
      (deck.querySelector('button') ?? form.querySelector('button[type="submit"]')).focus();
    } else {
      deck.append(card);
      order.filter(record => record !== card).forEach((record, index) => {
        if (record.parentElement !== slots[index]) slots[index].append(record);
      });
      card.focus();
    }
    status.textContent = `${placed().length} of ${cards.length} records placed.`;
  }, { signal });

  bindLab(form, signal, () => {
    const order = placed();
    if (order.length !== correctOrder.length) return 'Not quite. Put all four records on the timeline first.';
    if (order.some((card, index) => card.dataset.record !== correctOrder[index])) {
      return 'Not quite. Find what each record says came before it. Tap a placed record to change the order.';
    }
    status.textContent = 'Career timeline restored.';
  }, onSuccess);
  return () => controller.abort();
}
