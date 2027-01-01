// Dialogue avec le Google Script (apps-script/Api.gs). Seul fichier qui connaît l'adresse du script pour le catalogue.
import { API_URL } from '../config.js';
import { noAcc, keyOf } from '../core/dom.js';
import { parseGame, parseMembers } from '../domain/games.js';

async function get(sheet) {
  const t = await (await fetch(`${API_URL}?sheet=${encodeURIComponent(sheet)}`)).text();
  try { return JSON.parse(t); } catch { throw new Error('NONJSON'); }     // le script a répondu par une page HTML (autorisation, erreur…)
}
// POST en text/plain (pas de preflight) : la réponse du script reste lisible, les erreurs sont détectées.
const post = async body => (await fetch(API_URL, { method: 'POST', body: JSON.stringify(body) })).json();

/** Charge tout le catalogue en une fois et le met en forme. Lève NONJSON / NOGAMES / NOUSERS en cas de problème. */
export async function loadCatalogue() {
  const [u, g, n, w, af] = await Promise.all([get('users'), get('jeux'), get('Notes').catch(() => null), get('Souhaits').catch(() => null), get('affiche').catch(() => null)]);
  const members = parseMembers(u).map(m => ({ ...m, name: noAcc(m.name) })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const games = (Array.isArray(g) ? g : []).map(parseGame).filter(Boolean);
  if (!members.length) throw new Error('NOUSERS');
  if (!games.length) throw new Error('NOGAMES');
  const ratings = {}, wishes = {};
  (Array.isArray(n) ? n : []).forEach(r => {
    const user = noAcc(r.username), k = keyOf(r.gameTitle), s = +r.score;
    if (!user || !k) return;
    ratings[user] = ratings[user] || {};
    if (s > 0) ratings[user][k] = s; else delete ratings[user][k];
  });
  (Array.isArray(w) ? w : []).forEach(r => { const user = noAcc(r.username), k = keyOf(r.gameTitle); if (user && k) (wishes[user] = wishes[user] || {})[k] = true; });
  return { members, games, ratings, wishes, affiche: af && typeof af === 'object' && !Array.isArray(af) ? af : null, notesDown: n === null };
}

export const login = async (prenom, password) => ((await post({ action: 'login', prenom, password })).result === 'success' ? { result: 'success', nom: prenom, admin: true } : { result: 'denied' });   // ancien système : seuls les admins ont un mot de passe
export const createUser = d => post({ action: 'createUser', prenom: d.prenom });      // l'ancien script ne gère que le prénom
export const updatePassword = (username, oldPassword, newPassword) => post({ action: 'updatePassword', username, oldPassword, newPassword });
export const rate = (username, game, score) => post({ action: 'rate', username, gameTitle: game.title, ambiance: game.amb[0] || '', score });
export const wish = (username, game, on) => post({ action: 'wish', username, gameTitle: game.title, on });
export const setAffiche = (username, password, data) => post({ action: 'setAffiche', username, password, ...data });
