// Tests du moteur de recommandation et des calculs de domaine. Lancer : node tests/reco.test.mjs
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { recommend } from '../src/domain/reco.js';
import { parseGame, isIncomplete } from '../src/domain/games.js';
import { placesLeft, whatsappMessage } from '../src/domain/sessions.js';
import { keyOf } from '../src/core/dom.js';

const games = JSON.parse(fs.readFileSync(new URL('./games.json', import.meta.url))).map(g => ({ ...g, key: keyOf(g.title) }));
const t = (name, f) => { f(); console.log('OK   ' + name); };

t('recommend : un membre sans note ne reçoit pas de coup de cœur', () => {
  const r = recommend(games, {}, 'Nouveau');
  assert.equal(r.rated, 0); assert.ok(r.picks.every(p => p.kind === 'popular'));
});
t('recommend : ne propose jamais un jeu déjà noté', () => {
  const ratings = { Lea: { [games[0].key]: 5, [games[1].key]: 4 }, Tom: { [games[2].key]: 5 } };
  const r = recommend(games, ratings, 'Lea');
  assert.ok(r.picks.every(p => !ratings.Lea[p.game.key]));
});
t('parseGame : colonnes optionnelles VIDEO / PDF / MEMO', () => {
  const g = parseGame({ JEU: 'Test', VIDEO: 'https://x/y', PDF: 'https://x/z.pdf', MEMO: 'a; b | c' });
  assert.deepEqual(g.memo, ['a', 'b', 'c']); assert.equal(g.video, 'https://x/y');
});
t('parseGame : ligne sans titre ignorée, fiche incomplète détectée', () => {
  assert.equal(parseGame({ JEU: '' }), null); assert.ok(isIncomplete(parseGame({ JEU: 'X' })));
});
t('placesLeft', () => assert.equal(placesLeft({ total: 4, players: ['a'] }), 3));
console.log('Tous les tests passent.');
