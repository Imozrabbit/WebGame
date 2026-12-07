import { createRun, completeGame, answerIdentity } from './game.mjs';
import { loadSaved, saveResult, savePreferences, clearSaved } from './storage.mjs';
import { caseFiles, modules, validateChapter } from './chapters.mjs';
const $ = (selector, root = document) => root.querySelector(selector);
const screen = $('#screen');
const notebook = $('#notebook-dialog');
const bonus = $('#bonus-dialog');
const settings = $('#settings-dialog');
const debug = new URLSearchParams(location.search).get('debug') === '1';
const base = new URL('../', import.meta.url);
const chooseAnotherCaseButton = '<button type="button" class="button button-primary" data-action="choose-another-case">Choose another case <span aria-hidden="true">↗</span></button>';
let storage = null;
try { storage = window.localStorage; } catch { /* Play remains available when storage is blocked. */ }
let saved = loadSaved(storage);
let preferences = { ...saved.preferences };
let chapter;
let selectedFile;
let loadGeneration = 0;
let run = null;
let activeGame = null;
let stage = 'intro';
let revealed = new Set();
let cleanup = () => {};
let audio;

function applyTheme() {
  document.documentElement.dataset.theme = preferences.darkMode ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
}

function notice(message) {
  $('#storage-warning').textContent = message ?? '';
  $('#storage-warning').hidden = !message;
}

function warnBeforeLeave(event) {
  event.preventDefault();
  event.returnValue = '';
}

function updateStatus(shownScore) {
  $('.case-dashboard').hidden = !chapter;
  $('#notebook-open').disabled = !chapter;
  if (!chapter) {
    $('#notebook-count').textContent = '0';
    window.removeEventListener('beforeunload', warnBeforeLeave);
    $('#debug-complete').disabled = true;
    return;
  }
  $('#case-number').textContent = selectedFile.number;
  const original = stage === 'intro' ? saved.results[chapter?.id] : null;
  const finished = stage === 'result' || Boolean(original);
  $('#score').textContent = String(shownScore ?? run?.score ?? original?.score ?? 0).padStart(3, '0');
  $('#phase-label').textContent = finished ? 'CASE SOLVED' : run ? 'IN PROGRESS' : 'UNOPENED';
  $('#notebook-count').textContent = String(finished ? chapter.games.length : revealed.size);
  $('#progress-caption').textContent = `${finished ? chapter.games.length : revealed.size} / ${chapter.games.length} clues collected`;
  screen.querySelectorAll('[data-action="bonus"]').forEach(button => { button.hidden = !chapter.bonusEvidence; });
  document.querySelectorAll('.progress-steps li').forEach((item, index) => {
    const complete = finished || (index < chapter.games.length && revealed.has(run?.order[index]));
    const active = Boolean(run) && !finished && index === revealed.size;
    item.classList.toggle('is-complete', complete);
    item.classList.toggle('is-active', active);
    if (active) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  if (run && !run.finished) window.addEventListener('beforeunload', warnBeforeLeave);
  else window.removeEventListener('beforeunload', warnBeforeLeave);
  if (debug) {
    $('#debug-order').textContent = run ? `Order: ${run.order.join(' → ')}` : 'Open the case to inspect its order.';
    $('#debug-complete').disabled = stage !== 'puzzle';
  }
}

function replaceScreen(markup, nextStage) {
  cleanup();
  cleanup = () => {};
  stage = nextStage;
  screen.innerHTML = markup;
  window.scrollTo(0, 0);
}

function focusTitle() {
  const title = $('#screen-title');
  title.tabIndex = -1;
  title.focus();
}

function showCases(focus = true) {
  loadGeneration++;
  chapter = null;
  selectedFile = null;
  run = null;
  activeGame = null;
  revealed = new Set();
  for (const dialog of [notebook, bonus]) if (dialog.open) dialog.close();
  $('#notebook-content').replaceChildren();
  $('#bonus-content').replaceChildren();
  document.title = 'The Curious Files — Science Mystery';
  replaceScreen(`<header class="section-heading"><p class="eyebrow">THE ARCHIVE / CASE FILES</p><h1 id="screen-title">Choose a case</h1><p class="lead">Four fragments. One curious mind. Open any file and follow the evidence. Each identity is revealed when you solve the case.</p></header><div class="case-list" id="case-list"></div>`, 'chooser');
  for (const file of caseFiles) {
    const original = saved.results[file.id];
    const card = document.createElement('article');
    card.className = original ? 'case-card is-solved' : 'case-card';
    card.dataset.caseId = file.id;
    card.innerHTML = `<p class="eyebrow"></p><h2></h2><p class="case-description"></p><p class="case-summary"></p><div class="result-actions"><button type="button" class="button button-primary" data-action="select-case">Open case file <span aria-hidden="true">↗</span></button></div>`;
    const status = $('.eyebrow', card);
    status.textContent = `CASE ${file.number}${original ? '' : ' / IDENTITY UNKNOWN'}`;
    $('h2', card).textContent = file.title;
    $('.case-description', card).textContent = file.description;
    const summary = $('.case-summary', card);
    if (original) {
      status.insertAdjacentHTML('beforeend', ' <span class="case-closed-stamp">CASE CLOSED</span>');
      summary.innerHTML = '<strong class="case-solved-name"></strong><span>Original score: <strong></strong></span>';
      $('.case-solved-name', summary).textContent = file.identity;
      $('span strong', summary).textContent = `${original.score} / 350`;
    } else {
      summary.textContent = 'Four exhibits · 350 points · No timer';
    }
    const open = $('[data-action="select-case"]', card);
    open.dataset.caseId = file.id;
    open.setAttribute('aria-label', `Open case ${file.number}`);
    if (original && file.bonus) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button button-bonus';
      button.dataset.action = 'case-bonus';
      button.dataset.caseId = file.id;
      button.innerHTML = '<span aria-hidden="true">✦</span> Bonus evidence';
      open.before(button);
    }
    $('#case-list').append(card);
  }
  updateStatus();
  if (focus) focusTitle();
}

function renderIntro(focus = false) {
  run = null;
  activeGame = null;
  revealed = new Set();
  const original = saved.results[chapter.id];
  document.title = 'The Curious Files — Science Mystery';
  replaceScreen(`
    <article class="case-dossier" aria-labelledby="screen-title">
      <span class="dossier-folder-tab">CASE ${selectedFile.number}</span>
      <div class="dossier-cover-line"><span>DEPARTMENT OF CURIOUS THINGS</span><span>SCIENCE / SPECIAL INQUIRY</span></div>
      <div class="dossier-layout">
        <section class="dossier-report" aria-label="Case briefing">
          <div class="dossier-report-heading"><p class="dossier-kicker">Investigation report</p><span>${selectedFile.number} / A</span></div>
          <p class="dossier-field-label">Case title</p>
          <h1 id="screen-title"></h1>
          <dl class="dossier-facts">
            <div><dt>Status</dt><dd>${original ? 'Case solved' : 'Open investigation'}</dd></div>
            <div><dt>Identity</dt><dd id="dossier-identity"></dd></div>
            <div><dt>Objective</dt><dd>Identify the mystery ${selectedFile.subject}.</dd></div>
            <div><dt>Evidence</dt><dd>Four recovered exhibits.</dd></div>
          </dl>
          <h2 class="dossier-field-label">Case summary</h2>
          <p class="lead" id="case-intro"></p>
          <div class="dossier-report-bottom"><p>No technical knowledge needed.<br>Follow the evidence. Trust your curiosity.</p><span class="dossier-stamp" aria-hidden="true">${original ? 'CASE<br>SOLVED' : 'IDENTITY<br>UNKNOWN'}</span></div>
        </section>
        <aside class="dossier-evidence" aria-label="Attached evidence previews">
          <h2>Attached evidence / preview</h2>
          <figure class="dossier-slip">
            <figcaption>Exhibit A / the first experiment</figcaption>
            <code>10 PRINT "?"<br>20 GOTO 10</code>
            <p>One message. Again and again.</p>
          </figure>
          <figure class="dossier-slip">
            <figcaption>Exhibit B / nothing lost</figcaption>
            <div class="history-line" aria-hidden="true"><i></i><b></b><i></i><b></b><i></i></div>
            <p>Every change leaves a trace.</p>
          </figure>
          <p class="dossier-attachment-note">Illustrative fragments.<br>Full exhibits inside the case.</p>
        </aside>
      </div>
      <footer class="dossier-footer">
        <div class="case-overview" aria-label="Case rules">
          <div class="overview-stat"><strong>04</strong><span>exhibits to restore</span></div>
          <div class="overview-stat"><strong>350</strong><span>points to discover</span></div>
          <div class="overview-stat"><strong>∞</strong><span>chances to get it right</span></div>
        </div>
        <div class="dossier-open">
          <p class="quiet">Take your time. No timer. No rush.</p>
          <div class="result-actions">
            <button type="button" class="button button-primary" data-action="start" id="open-case">${original ? 'Replay case' : 'Open case file'} <span aria-hidden="true">↗</span></button>
            ${original ? chooseAnotherCaseButton : ''}
          </div>
        </div>
        <section class="original-panel" id="original-panel" hidden><p id="original-result"></p><button type="button" class="button button-small" data-action="view-saved">View solved case</button><button type="button" class="button button-bonus" data-action="bonus" hidden><span aria-hidden="true">✦</span> Bonus evidence</button></section>
      </footer>
    </article>`, 'intro');
  $('#screen-title').textContent = chapter.title;
  $('#case-intro').textContent = chapter.intro;
  $('#dossier-identity').textContent = original ? chapter.identityAnswer : 'Unknown';
  if (chapter.previews) {
    document.querySelectorAll('.dossier-slip').forEach((slip, index) => {
      const preview = chapter.previews[index];
      slip.replaceChildren();
      for (const [tag, text] of [['figcaption', preview.title], ['code', preview.text], ['p', preview.detail]]) {
        const element = document.createElement(tag);
        element.textContent = text;
        slip.append(element);
      }
    });
  }
  if (original) {
    $('#original-panel').hidden = false;
    $('#original-result').textContent = `Original result: ${original.score} / 350. Your first completed case is safely kept.`;
  }
  updateStatus();
  if (focus) $('#open-case').focus();
}

function startRun() {
  run = createRun(chapter.games.map(game => game.id));
  revealed = new Set();
  renderPuzzle();
}

function renderPuzzle() {
  activeGame = chapter.games.find(game => game.id === run.order[run.completed.length]);
  const game = activeGame;
  replaceScreen(`
    <header class="section-heading"><p class="eyebrow" id="artifact-label"></p><h1 id="screen-title"></h1><p class="lead" id="puzzle-instructions"></p></header>
    <section class="exhibit-card" id="puzzle" aria-label="Interactive evidence"></section>`, 'puzzle');
  $('#artifact-label').textContent = `EXHIBIT ${String(run.completed.length + 1).padStart(2, '0')} / ${game.artifact}`;
  $('#screen-title').textContent = game.title;
  $('#puzzle-instructions').textContent = game.instructions;
  const container = $('#puzzle');
  container.dataset.type = game.type;
  const currentRun = run;
  cleanup = modules[game.type].mount(container, game, () => { if (run === currentRun) acceptPuzzle(game); });
  updateStatus();
  focusTitle();
}

function acceptPuzzle(game) {
  if (stage !== 'puzzle' || !run || !completeGame(run, game.id)) return;
  stage = 'solved';
  $('#puzzle').querySelectorAll('button, input, select').forEach(control => { control.disabled = true; });
  screen.insertAdjacentHTML('beforeend', `<section class="success-panel" aria-label="Evidence restored"><div><strong>Evidence restored. +${300 / run.order.length} points.</strong><p>Every fragment has a story. Here is the one behind this exhibit.</p></div><button type="button" class="button button-primary" data-action="story">Read the story</button></section>`);
  if (preferences.sound) {
    audio ??= new Audio(new URL('assets/success.wav', base).href);
    audio.currentTime = 0;
    audio.play().catch(() => { /* Optional audio must never interrupt a completed puzzle. */ });
  }
  updateStatus();
  $('[data-action="story"]').focus();
}

function renderStory() {
  replaceScreen(`
    <div class="story-layout">
      <header class="section-heading"><p class="eyebrow">BEHIND THE EVIDENCE / +${300 / run.order.length} POINTS</p><h1 id="screen-title"></h1><p class="lead">You restored the fragment. Now meet the story behind it.</p></header>
      <section class="story-copy"><div class="evidence-label">What really happened</div><p id="story-text"></p></section>
      <button type="button" class="button button-primary" data-action="clue">Reveal clue</button>
      <p class="quiet">Your clue appears only when you are ready.</p>
      <button type="button" class="button button-bonus bonus-entry" data-action="bonus" hidden><span aria-hidden="true">✦</span> Bonus evidence</button>
    </div>`, 'story');
  $('#screen-title').textContent = activeGame.title;
  $('#story-text').textContent = activeGame.explanation;
  updateStatus();
  focusTitle();
}

function clueCard(game, number) {
  const card = document.createElement('section');
  card.className = 'clue-card';
  const label = document.createElement('p');
  label.className = 'evidence-label';
  label.textContent = `IDENTITY CLUE / ${String(number).padStart(2, '0')}`;
  const text = document.createElement('p');
  text.className = 'clue-text';
  text.textContent = game.clue;
  card.append(label, text);
  return card;
}

function renderClue() {
  revealed.add(activeGame.id);
  replaceScreen(`
    <div class="story-layout"><header class="section-heading"><p class="eyebrow">A PIECE OF THE PERSON</p><h1 id="screen-title">Your next clue.</h1><p class="lead">A small detail. A step closer to the answer.</p></header>
      <div id="clue-slot"></div><button type="button" class="button button-primary" data-action="continue"></button><p class="quiet">Find this clue and its story again in your evidence notebook.</p>
    </div>`, 'clue');
  $('#clue-slot').append(clueCard(activeGame, revealed.size));
  $('[data-action="continue"]').textContent = revealed.size === chapter.games.length ? `Identify the ${selectedFile.subject}` : 'Continue';
  updateStatus();
  focusTitle();
}

function renderIdentity() {
  const prompt = chapter.identityProfiles ? 'Compare your clues with the candidate profiles.' : 'Bring your clues together.';
  replaceScreen(`
    <header class="section-heading"><p class="eyebrow">THE FINAL CONNECTION</p><h1 id="screen-title">Who is behind it all?</h1><p class="lead">Four fragments, one person. ${prompt} Choose the mystery ${selectedFile.subject}. A correct first answer earns 50 bonus points.</p></header>
    <div class="identity-layout"><section class="identity-clues" id="identity-clues" aria-label="Your four collected clues"></section><section><div class="identity-options" id="identity-options" role="group" aria-label="Choose the mystery ${selectedFile.subject}"></div><p class="feedback" id="identity-feedback" role="status" aria-live="polite"></p><p class="quiet">No rush. If you get it wrong, you can try again.</p></section></div>`, 'identity');
  run.order.forEach((id, index) => {
    $('#identity-clues').append(clueCard(chapter.games.find(game => game.id === id), index + 1));
  });
  for (const name of chapter.identityChoices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button identity-option';
    button.textContent = name;
    const profile = chapter.identityProfiles?.find(profile => profile.name === name);
    if (profile) {
      const description = document.createElement('small');
      description.className = 'candidate-profile';
      description.id = `candidate-profile-${chapter.identityChoices.indexOf(name)}`;
      description.textContent = profile.profile;
      button.append(description);
      button.setAttribute('aria-label', name);
      button.setAttribute('aria-describedby', description.id);
    }
    button.dataset.action = 'identify';
    button.dataset.choice = name;
    $('#identity-options').append(button);
  }
  updateStatus();
  focusTitle();
}

function identify(button) {
  if (stage !== 'identity') return;
  if (!answerIdentity(run, button.dataset.choice, chapter.identityAnswer)) {
    $('#identity-feedback').textContent = 'Not quite. Your 300 puzzle points are safe. Compare the clues and try another name; the first-answer bonus is no longer available.';
    button.disabled = true;
    $('#identity-options button:not(:disabled)')?.focus();
    return;
  }
  let message;
  if (debug) {
    message = 'Developer sandbox: this chapter result is not saved.';
  } else {
    const outcome = saveResult(storage, chapter.id, { ...run, debug: false, completedAt: new Date().toISOString() });
    saved = loadSaved(storage);
    if (outcome.warning) {
      notice(outcome.warning);
      message = 'This result could not be saved. Your case is still complete; existing saved data has not been replaced.';
    } else if (outcome.saved) {
      message = 'Your first completed result is saved in this browser. Replaying will not change it.';
    } else {
      message = `Original result: ${saved.results[chapter.id].score} / 350. This replay has not changed it.`;
    }
  }
  renderResult(run.score, message);
}

function externalLink(text, url) {
  const link = document.createElement('a');
  link.textContent = text;
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function renderResult(score, message) {
  const image = chapter.portrait ?? chapter.researchImage;
  const imageLabel = chapter.researchImage ? 'Research image' : 'Portrait';
  replaceScreen(`
    <section class="result-banner"><div><p class="eyebrow">CASE CLOSED / CURIOSITY REWARDED</p><h2 id="rating"></h2></div><div class="result-total"><strong class="result-score"></strong><span>/ 350</span></div></section>
    <div class="reveal-layout">
      <figure class="portrait-frame${chapter.researchImage ? ' research-image' : ''}"><img id="portrait" width="255" height="345" alt=""><p class="portrait-fallback" id="portrait-fallback" hidden>${imageLabel} unavailable. The case is still solved.</p><figcaption id="portrait-caption"></figcaption></figure>
      <section class="reveal-copy"><p class="eyebrow">THE MIND BEHIND THE MYSTERY</p><h1 id="screen-title"></h1><p id="biography"></p><div class="achievements" id="achievements"></div></section>
    </div>
    <figure class="original-quote"><blockquote id="original-quote"></blockquote><figcaption id="quote-context"></figcaption></figure>
    <div class="result-actions">
      <button type="button" class="button button-primary" data-action="start">Replay case <span aria-hidden="true">↗</span></button>
      ${chooseAnotherCaseButton}
      <button type="button" class="button button-secondary" data-action="notebook">Revisit the evidence</button>
      <button type="button" class="button button-bonus" data-action="bonus" hidden><span aria-hidden="true">✦</span> Bonus evidence</button>
      <button type="button" class="button button-secondary" data-action="home">Back to case file</button>
    </div>
    <p class="quiet" id="saved-status" role="status"></p>
    <details class="case-glossary">
      <summary>Case glossary</summary>
      <p class="quiet">Three useful terms, in plain English.</p>
      <dl>
        <div><dt>Kernel</dt><dd>The core of an operating system—the software that runs a computer. It manages memory and helps programs use hardware. Linux is a kernel.</dd></div>
        <div><dt>Open source</dt><dd>Software with a license that allows people to use, study, change, and share its source code—the instructions used to build it.</dd></div>
        <div><dt>Version control</dt><dd>A way to record changes to files over time, compare earlier versions, and work with other people on the same project. Git is a version-control tool.</dd></div>
      </dl>
      ${chapter.sources.some(source => source.originalStudy) ? `
        <h2>Original studies</h2>
        <ul id="original-studies"></ul>
        <p class="quiet">Study links open in a new tab and need an internet connection.</p>` : ''}
    </details>
    <details class="sources"><summary>Sources, credits &amp; the finer details</summary><ul id="source-list"></ul><p id="portrait-credit"></p><p>Illustrations and feedback sound were made for this game. Historical sources open in a new tab and need an internet connection; gameplay does not.</p></details>`, 'result');
  $('#rating').textContent = score === 350 ? 'Master detective.' : 'Case solved.';
  $('.result-score').textContent = score;
  $('#screen-title').textContent = chapter.identityAnswer;
  $('#biography').textContent = chapter.biography;
  $('#saved-status').textContent = message;
  $('#original-quote').textContent = `“${chapter.quote}”`;
  $('#quote-context').textContent = chapter.quoteContext;
  if (chapter.glossary) {
    const glossary = $('.case-glossary dl');
    glossary.replaceChildren();
    for (const item of chapter.glossary) {
      const entry = document.createElement('div');
      const term = document.createElement('dt');
      term.textContent = item.term;
      const definition = document.createElement('dd');
      definition.textContent = item.definition;
      entry.append(term, definition);
      glossary.append(entry);
    }
  }
  const portrait = $('#portrait');
  const portraitFallback = $('#portrait-fallback');
  portrait.alt = image.description;
  portrait.addEventListener('error', () => {
    portrait.hidden = true;
    portraitFallback.hidden = false;
  }, { once: true });
  portrait.src = new URL(image.path, base).href;
  $('#portrait-caption').textContent = `${imageLabel}: ${image.author} / ${image.license}`;
  for (const item of chapter.achievements) {
    const article = document.createElement('article');
    article.className = 'achievement';
    const year = document.createElement('span');
    year.textContent = item.year;
    const title = document.createElement('h3');
    title.textContent = item.title;
    const text = document.createElement('p');
    text.textContent = item.text;
    article.append(year, title, text);
    $('#achievements').append(article);
  }
  const originalStudies = $('#original-studies');
  for (const source of chapter.sources) {
    const item = document.createElement('li');
    item.append(externalLink(source.title, source.url));
    $('#source-list').append(item);
    if (source.originalStudy) originalStudies.append(item.cloneNode(true));
  }
  $('#portrait-credit').append(`${imageLabel} by ${image.author}. `,
    externalLink('Image source', image.source), ' · ',
    externalLink(image.license, image.licenseUrl),
    `. ${image.modifications}`);
  document.title = `${chapter.identityAnswer} — The Curious Files`;
  updateStatus(score);
  focusTitle();
}

function openBonusEvidence() {
  if (!chapter?.bonusEvidence) return;
  $('#bonus-title').textContent = 'Bonus evidence';
  $('#bonus-warning').hidden = false;
  $('#bonus-content').replaceChildren();
  $('#bonus-content').hidden = true;
  bonus.showModal();
  bonus.scrollTop = 0;
  $('#bonus-warning-text').focus();
}

function revealBonusEvidence() {
  if (!bonus.open || $('#bonus-warning').hidden) return;
  const evidence = chapter.bonusEvidence;
  const content = $('#bonus-content');
  const introduction = document.createElement('p');
  introduction.textContent = evidence.introduction;
  content.append(introduction);
  for (const item of evidence.items) {
    const entry = document.createElement('figure');
    entry.className = 'bonus-item';
    const title = document.createElement('h3');
    title.textContent = item.title;
    const context = document.createElement('p');
    context.className = 'quiet';
    context.textContent = item.context;
    entry.append(title, context);
    for (const text of item.quotes) {
      const quote = document.createElement('blockquote');
      quote.textContent = text;
      entry.append(quote);
    }
    const source = document.createElement('figcaption');
    source.append(item.source.url ? externalLink(item.source.title, item.source.url) : item.source.title);
    entry.append(source);
    content.append(entry);
  }
  $('#bonus-warning').hidden = true;
  content.hidden = false;
  $('#bonus-title').textContent = evidence.title;
  $('#bonus-title').focus();
}

function openNotebook() {
  if (!chapter) return;
  const content = $('#notebook-content');
  content.replaceChildren();
  const hasSaved = !run && Boolean(saved.results[chapter.id]);
  const ids = hasSaved ? chapter.games.map(game => game.id) : run?.completed ?? [];
  if (!ids.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No evidence collected yet. Restore your first exhibit to start filling these pages.';
    content.append(empty);
  }
  for (const id of ids) {
    const game = chapter.games.find(item => item.id === id);
    const entry = document.createElement('article');
    entry.className = 'notebook-entry';
    const title = document.createElement('h3');
    title.textContent = game.title;
    const story = document.createElement('p');
    story.textContent = game.explanation;
    const clue = document.createElement('p');
    clue.className = 'notebook-clue';
    clue.textContent = revealed.has(id) || hasSaved ? game.clue : 'Clue not yet revealed. Read the story, then choose Reveal clue.';
    entry.append(title, story, clue);
    content.append(entry);
  }
  notebook.showModal();
}

function returnHome() {
  if (run && !run.finished && !window.confirm('Leave this unfinished case? Your current run will be lost. Completed results and preferences will stay saved.')) return;
  if (chapter) renderIntro(true);
  else showCases();
}

async function loadChapter(id = selectedFile?.id, openBonus = false) {
  const file = caseFiles.find(file => file.id === id);
  if (!file) return;
  const generation = ++loadGeneration;
  selectedFile = file;
  chapter = null;
  run = null;
  activeGame = null;
  revealed = new Set();
  replaceScreen('<div class="loading-state"><p class="eyebrow">OPENING THE CASE</p><h1 id="screen-title">Gathering the evidence…</h1><p>You can return to Case files while this drawer opens.</p></div>', 'loading');
  updateStatus();
  try {
    const response = await fetch(new URL(file.path, base), { cache: 'no-store' });
    if (!response.ok) throw new Error(`Chapter request failed: ${response.status}`);
    const value = await response.json();
    if (generation !== loadGeneration) return;
    validateChapter(value, base);
    if (value.id !== file.id) throw new Error('Wrong case file');
    chapter = value;
    renderIntro(true);
    if (openBonus) openBonusEvidence();
  } catch {
    if (generation !== loadGeneration) return;
    replaceScreen(`<div class="loading-state"><p class="eyebrow">AN ARCHIVE DRAWER IS STUCK</p><h1 id="screen-title">Case file unavailable</h1><p>The chapter could not be loaded. Check that the game files are complete and the local Python server is running. Your saved data has not been changed.</p><button type="button" class="button button-primary" data-action="retry">Retry loading</button></div>`, 'error');
    updateStatus();
    focusTitle();
  }
}

screen.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  switch (button.dataset.action) {
    case 'select-case': loadChapter(button.dataset.caseId); break;
    case 'case-bonus': loadChapter(button.dataset.caseId, true); break;
    case 'retry': button.disabled = true; loadChapter(); break;
    case 'start': startRun(); break;
    case 'story': if (stage === 'solved') renderStory(); break;
    case 'clue': if (stage === 'story') renderClue(); break;
    case 'continue': if (stage === 'clue') revealed.size === chapter.games.length ? renderIdentity() : renderPuzzle(); break;
    case 'identify': identify(button); break;
    case 'notebook': openNotebook(); break;
    case 'bonus': openBonusEvidence(); break;
    case 'home': returnHome(); break;
    case 'choose-another-case': showCases(); break;
    case 'view-saved': renderResult(saved.results[chapter.id].score, 'Your original completed result. Replaying will not change it.'); break;
  }
});
$('#home-link').addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  returnHome();
});
$('#cases-open').addEventListener('click', () => {
  if (run && !run.finished && !window.confirm('Leave this unfinished case? Your current run will be lost. Completed results and preferences will stay saved.')) return;
  showCases();
});
$('#notebook-open').addEventListener('click', openNotebook);
$('#notebook-close').addEventListener('click', () => notebook.close());
$('#bonus-close').addEventListener('click', () => bonus.close());
$('#bonus-skip').addEventListener('click', () => bonus.close());
$('#bonus-reveal').addEventListener('click', revealBonusEvidence);
bonus.addEventListener('close', () => { if (!bonus.open) $('#bonus-content').replaceChildren(); });
$('#settings-open').addEventListener('click', () => {
  $('#sound-toggle').checked = preferences.sound;
  $('#dark-mode-toggle').checked = preferences.darkMode;
  $('#settings-feedback').textContent = '';
  settings.showModal();
});
$('#settings-close').addEventListener('click', () => settings.close());
$('#sound-toggle').addEventListener('change', event => {
  preferences.sound = event.target.checked;
  const outcome = savePreferences(storage, preferences);
  $('#settings-feedback').textContent = outcome.warning ?? 'Preferences saved.';
});
$('#dark-mode-toggle').addEventListener('change', event => {
  preferences.darkMode = event.target.checked;
  applyTheme();
  const outcome = savePreferences(storage, preferences);
  $('#settings-feedback').textContent = outcome.warning ?? 'Preferences saved.';
});
$('#clear-saved').addEventListener('click', () => {
  if (!window.confirm('Clear this game’s completed results and preferences? Your current run will also be discarded. Other sites, browser cache, and history will not be touched.')) return;
  const outcome = clearSaved(storage);
  if (!outcome.cleared) {
    $('#settings-feedback').textContent = outcome.warning;
    return;
  }
  saved = loadSaved(storage);
  preferences = { ...saved.preferences };
  applyTheme();
  settings.close();
  if (chapter) renderIntro(true);
  else showCases();
  notice('This game’s saved data has been cleared. Browser cache and history were not changed.');
});
$('#debug-panel').hidden = !debug;
$('#debug-complete').addEventListener('click', () => {
  if (debug && stage === 'puzzle') acceptPuzzle(activeGame);
});
applyTheme();
notice(saved.warning);
showCases(false);
