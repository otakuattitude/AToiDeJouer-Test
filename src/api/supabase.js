// Catalogue sur Supabase : mêmes fonctions exportées que sheets.js, les écrans ne voient aucune différence.
import { rpc } from './supabaseRpc.js';
import { noAcc, keyOf } from '../core/dom.js';
import { parseGame, parseMembers } from '../domain/games.js';

/** Charge tout le catalogue en un appel. Lève NOGAMES / NOUSERS / NOBASE / NONJSON en cas de problème. */
export async function loadCatalogue() {
  const c = await rpc('catalogue_lire');
  const members = parseMembers(c.users).map(m => ({ ...m, name: noAcc(m.name) })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const games = (Array.isArray(c.jeux) ? c.jeux : []).map(parseGame).filter(Boolean);
  if (!members.length) throw new Error('NOUSERS');
  if (!games.length) throw new Error('NOGAMES');
  const ratings = {}, wishes = {};
  (c.notes || []).forEach(r => { const u = noAcc(r.username), k = keyOf(r.gameTitle), s = +r.score; if (u && k && s > 0) (ratings[u] = ratings[u] || {})[k] = s; });
  (c.souhaits || []).forEach(r => { const u = noAcc(r.username), k = keyOf(r.gameTitle); if (u && k) (wishes[u] = wishes[u] || {})[k] = true; });
  return { members, games, ratings, wishes, affiche: c.affiche || null, notesDown: false };
}

export const login = async (prenom, password) => (await rpc('connexion', { p_nom: prenom, p_mdp: password })).result;           // success | denied | locked
const identite = d => ({ p_prenom: d.prenom, p_nom: d.nom, p_email: d.email, p_mdp: d.password });
export const createUser = d => rpc('creer_membre', identite(d));
export const claimUser = d => rpc('reclamer_membre', identite(d));             // finaliser un ancien profil sans mot de passe
export const updatePassword = (username, oldPassword, newPassword) => rpc('changer_mdp', { p_nom: username, p_ancien: oldPassword, p_nouveau: newPassword });
export const rate = (username, game, score) => rpc('noter', { p_membre: username, p_jeu: game.key, p_score: score });
export const wish = (username, game, on) => rpc('souhaiter', { p_membre: username, p_jeu: game.key, p_actif: !!on });
export const setAffiche = (username, password, d) => rpc('publier_affiche', { p_nom: username, p_mdp: password, p_actif: d.actif === true, p_titre: d.titre || '', p_soustitre: d.soustitre || '', p_jeux: d.jeux || [] });
