// Le catalogue : lecture d'une ligne du Sheet et petits calculs sur les jeux.
import { keyOf, normHead } from '../core/dom.js';

const splitList = v => String(v ?? '').split(/\s*[;|]\s*/).map(s => s.trim()).filter(Boolean);

/** Transforme une ligne du Sheet en jeu. Les colonnes optionnelles VIDEO, PDF et MEMO alimentent « Règles & aide de jeu ». */
export function parseGame(raw) {
  const m = {}; Object.keys(raw).forEach(k => { m[normHead(k)] = raw[k]; });
  const f = n => String(m[n] ?? '').replace(/^[^\p{L}\p{N}]+/u, '').trim();   // retire les emojis en début de cellule (ex. « ⚡ 15–30 min »)
  const title = f('JEU');
  if (!title) return null;
  const strip = v => v.replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const slash = v => v.split(/\s*\/\s*/).map(strip).filter(Boolean);   // « 🎲 Dés / 🃏 Cartes » → [« Dés », « Cartes »] : une catégorie par valeur, emoji retiré à chaque fois
  return {
    title, key: keyOf(title),
    amb: [f('AMBIANCE'), f('AMBIANCE2')].flatMap(slash), duree: f('DUREE') || '—', players: f('JOUEURS') || '?',
    niveau: f('NIVEAU'), modes: [f('MODE'), f('MODE2')].flatMap(slash), formats: [f('FORMAT'), f('FORMAT2')].flatMap(slash),
    img: f('IMG') || f('IMAGE'), desc: f('DESCRIPTION') || f('RESUME'),
    video: String(m.VIDEO ?? '').trim(), pdf: String(m.PDF ?? m.REGLES ?? '').trim(), memo: splitList(m.MEMO),
  };
}
export const parseMembers = users => (Array.isArray(users) ? users : [])
  .map(x => ({ name: String(x.prenom ?? '').trim(), admin: x.admin === true, protege: x.protege === true || x.admin === true }))   // protege = a un mot de passe
  .filter(x => x.name);

/** Une fiche est incomplète s'il manque le nombre de joueurs ou la durée (affichés « ? j. » et « — »). */
export const missingFields = g => [g.players === '?' && 'joueurs', g.duree === '—' && 'durée', !g.desc && 'description'].filter(Boolean);
export const isIncomplete = g => g.players === '?' || g.duree === '—';

export const avgOf = (g, ratings) => {
  const v = Object.values(ratings).map(r => r[g.key]).filter(Boolean);
  return v.length ? { has: true, value: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : { has: false, n: 0 };
};
export const mineOf = (g, user, ratings) => (ratings[user] || {})[g.key] || 0;
export const isWished = (g, user, wishes) => !!(wishes[user] || {})[g.key];
/** Membres « intéressés » : jeu en souhait, ou noté 4 ou 5 étoiles. */
export function interestedIn(g, wishes, ratings) {
  const set = new Set();
  Object.entries(wishes).forEach(([u, w]) => { if (w[g.key]) set.add(u); });
  Object.entries(ratings).forEach(([u, r]) => { if (r[g.key] >= 4) set.add(u); });
  return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** « 2–4 » → { min: 2, max: 4 } ; « 4–8+ » → max illimité ; « ? » → null. */
export function playersRange(g) {
  const txt = String(g.players || ''), n = (txt.match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.')));
  if (!n.length) return null;
  return { min: Math.min(...n), max: /\+/.test(txt) ? Infinity : Math.max(...n) };
}
export const fitsPlayers = (g, count) => { const r = playersRange(g); return !!r && count >= r.min && count <= r.max; };
