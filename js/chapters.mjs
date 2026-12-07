import * as loop from './minigames/loop.mjs';
import * as revisions from './minigames/revisions.mjs';
import * as mascot from './minigames/mascot.mjs';
import * as system from './minigames/system.mjs';
import * as announcement from './minigames/announcement.mjs';
import * as anomaly from './minigames/anomaly.mjs';
import * as xray from './minigames/xray.mjs';
import * as awards from './minigames/awards.mjs';
import * as stretch from './minigames/stretch.mjs';
import * as thermal from './minigames/thermal.mjs';
import * as cloaking from './minigames/cloaking.mjs';
import * as shock from './minigames/shock.mjs';
import * as laserSort from './minigames/laser-sort.mjs';
import * as timeline from './minigames/timeline.mjs';
import * as kitchenDrop from './minigames/kitchen-drop.mjs';
import * as rainbow from './minigames/rainbow.mjs';

export const modules = {
  loop, revisions, mascot, system, announcement, anomaly, xray, awards, stretch, thermal, cloaking, shock,
  'laser-sort': laserSort, timeline, 'kitchen-drop': kitchenDrop, rainbow,
};
export const caseFiles = [
  { id: 'case-001', number: '001', title: 'The accidental revolutionary', description: 'One curious mind. Two inventions. An unlikely mascot.', path: 'data/chapter.json', identity: 'Linus Torvalds', subject: 'creator', bonus: true },
  { id: 'case-002', number: '002', title: 'The Invisible Discovery', description: 'Unexplained readings. Hidden objects. Evidence worth a closer look.', path: 'data/curie.json', identity: 'Marie Curie', subject: 'scientist', bonus: false },
  { id: 'case-003', number: '003', title: 'Impossible by Design', description: 'Unexpected shapes. A missing shadow. Four unsigned lab records.', path: 'data/kadic.json', identity: 'Muamer Kadic', subject: 'scientist', bonus: false },
  { id: 'case-004', number: '004', title: 'A Beam Out of Place', description: 'A falling cup, a scrambled career file, and a laser that changes color.', path: 'data/chenais.json', identity: 'Sébastien Chénais', subject: 'scientist', bonus: false },
];

export function validateChapter(value, base) {
  const text = item => typeof item === 'string' && item.trim().length > 0;
  const https = url => {
    if (!text(url)) return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
    } catch { return false; }
  };
  const image = value?.portrait ?? value?.researchImage;
  if (!value || !text(value.id) || !caseFiles.some(file => file.id === value.id) || !text(value.title) || !text(value.intro)
      || !Array.isArray(value.games) || value.games.length !== 4
      || new Set(value.games.map(game => game?.id)).size !== 4
      || new Set(value.games.map(game => game?.type)).size !== 4
      || !Array.isArray(value.identityChoices) || value.identityChoices.length !== 4 || new Set(value.identityChoices).size !== 4
      || !value.identityChoices.every(text) || !value.identityChoices.includes(value.identityAnswer)
      || !text(value.biography) || !Array.isArray(value.achievements)
      || !value.achievements.every(item => item && text(item.year) && text(item.title) && text(item.text))
      || !text(value.quote) || !text(value.quoteContext)
      || !Array.isArray(value.sources) || !value.sources.every(source => source && text(source.title) && https(source.url)
        && (source.originalStudy === undefined || typeof source.originalStudy === 'boolean'))
      || !image || (value.portrait !== undefined && value.researchImage !== undefined)
      || !text(image.path) || !/^assets\/[a-z0-9-]+\.(jpg|png|webp)$/.test(image.path)
      || new URL(image.path, base).origin !== base.origin
      || !['author', 'description', 'license', 'modifications'].every(key => text(image[key]))
      || !https(image.source) || !https(image.licenseUrl)) throw new Error('Invalid chapter data');
  for (const [field, count, keys] of [
    ['previews', 2, ['title', 'text', 'detail']], ['glossary', 3, ['term', 'definition']],
    ['identityProfiles', 4, ['name', 'profile']],
  ]) {
    if (value[field] !== undefined && (!Array.isArray(value[field]) || value[field].length !== count
        || !value[field].every(item => item && keys.every(key => text(item[key]))))) throw new Error(`Invalid ${field}`);
  }
  if (value.identityProfiles && (new Set(value.identityProfiles.map(profile => profile.name)).size !== 4
      || !value.identityProfiles.every(profile => value.identityChoices.includes(profile.name)))) throw new Error('Invalid identity profiles');
  const evidence = value.bonusEvidence;
  if (evidence !== undefined && (!evidence || !text(evidence.title) || !text(evidence.introduction)
      || !Array.isArray(evidence.items) || !evidence.items.length
      || !evidence.items.every(item => item && text(item.title) && text(item.context)
        && Array.isArray(item.quotes) && item.quotes.length && item.quotes.every(text)
        && item.source && text(item.source.title)
        && (item.source.url === undefined || https(item.source.url))))) throw new Error('Invalid bonus evidence');
  for (const game of value.games) {
    if (!game || !['id', 'title', 'artifact', 'instructions', 'explanation', 'clue'].every(key => text(game[key]))
        || !text(game.type) || !Object.hasOwn(modules, game.type) || !game.config) throw new Error('Invalid puzzle data');
    const config = game.config;
    if (modules[game.type].validateConfig && !modules[game.type].validateConfig(config)) throw new Error(`Invalid ${game.type}`);
    if (game.type === 'loop' && (!Array.isArray(config.correctOrder) || config.correctOrder.length !== 2
        || !Array.isArray(config.commands) || config.commands.length !== 2 || !text(config.message)
        || !config.correctOrder.every(id => config.commands.some(command => command.id === id && text(command.label) && text(command.description))))) throw new Error('Invalid loop');
    if (game.type === 'revisions' && (!Array.isArray(config.base) || config.base.length !== 2 || !config.base.every(text)
        || !Array.isArray(config.target) || config.target.length !== 2 || !config.target.every(text)
        || !Array.isArray(config.cards) || config.cards.length !== 3
        || !config.cards.every(card => text(card.id) && text(card.title) && text(card.text) && text(card.description) && [0, 1].includes(card.line)))) throw new Error('Invalid revisions');
    if (game.type === 'mascot' && (!text(config.note) || !config.options || !config.correct
        || !['posture', 'expression', 'shape'].every(key => Array.isArray(config.options[key])
          && config.options[key].every(option => text(option.value) && text(option.label))
           && config.options[key].some(option => option.value === config.correct[key])))) throw new Error('Invalid mascot');
    if (game.type === 'system' && (!Array.isArray(config.parts) || config.parts.length !== 3
        || !config.parts.every(part => part && text(part.id) && text(part.label) && text(part.description))
        || new Set(config.parts.map(part => part.id)).size !== 3
        || new Set(config.parts.map(part => part.label)).size !== 3
        || !Array.isArray(config.jobs) || config.jobs.length !== 3
        || !config.jobs.every(job => job && text(job.id) && text(job.label) && config.parts.some(part => part.id === job.part))
        || new Set(config.jobs.map(job => job.id)).size !== 3
        || new Set(config.jobs.map(job => job.label)).size !== 3
        || new Set(config.jobs.map(job => job.part)).size !== 3)) throw new Error('Invalid system');
  }
}
