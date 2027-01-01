// Catalogue sur Supabase : mêmes fonctions exportées que sheets.js, les écrans ne voient aucune différence.
import { rpc } from './supabaseRpc.js';
import { noAcc, keyOf } from '../core/dom.js';
import { parseGame, parseMembers } from '../domain/games.js';

/** Charge tout le catalogue en un appel. Lève NOGAMES / NOUSERS / NOBASE / NONJSON en cas de problème. */
export async function loadCatalogue() {
  const c = await rpc('catalogue_lire');
  const members = parseMembers(c.users).map(m => ({ ...m, name: noAcc(m.name) })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const games = (Array.isArray(c.jeux) ? c.jeux : []).map(r => { const g = parseGame(r); return g && { ...g, raw: r }; }).filter(Boolean);   // raw = valeurs brutes, pour le formulaire d'édition
  if (!members.length) throw new Error('NOUSERS');
  if (!games.length) throw new Error('NOGAMES');
  const ratings = {}, wishes = {};
  (c.notes || []).forEach(r => { const u = noAcc(r.username), k = keyOf(r.gameTitle), s = +r.score; if (u && k && s > 0) (ratings[u] = ratings[u] || {})[k] = s; });
  (c.souhaits || []).forEach(r => { const u = noAcc(r.username), k = keyOf(r.gameTitle); if (u && k) (wishes[u] = wishes[u] || {})[k] = true; });
  return { members, games, cats: Array.isArray(c.categories) ? c.categories : [], ratings, wishes, affiche: c.affiche || null, notesDown: false };
}

export const login = (identifiant, password) => rpc('connexion', { p_id: identifiant, p_mdp: password });           // { result: success | denied | locked | claim, nom, admin }
const identite = d => ({ p_prenom: d.prenom, p_nom: d.nom, p_email: d.email, p_mdp: d.password });
export const createUser = d => rpc('creer_membre', identite(d));
export const claimUser = d => rpc('reclamer_membre', identite(d));             // finaliser un ancien profil sans mot de passe
export const updatePassword = (username, oldPassword, newPassword) => rpc('changer_mdp', { p_nom: username, p_ancien: oldPassword, p_nouveau: newPassword });
export const rate = (username, game, score) => rpc('noter', { p_membre: username, p_jeu: game.key, p_score: score });
export const wish = (username, game, on) => rpc('souhaiter', { p_membre: username, p_jeu: game.key, p_actif: !!on });
export const setAffiche = (username, password, d) => rpc('publier_affiche', { p_nom: username, p_mdp: password, p_actif: d.actif === true, p_titre: d.titre || '', p_soustitre: d.soustitre || '', p_jeux: d.jeux || [] });

// ── Gestion des jeux (admins) ──
const adm = (u, p) => ({ p_nom: u, p_mdp: p });
export const loadImages = () => rpc('images_lire');                                                   // photos ajoutées à la main : { clé: data-URL }
export const saveGame = (u, p, key, jeu) => rpc('jeu_enregistrer', { ...adm(u, p), p_cle: key || null, p_jeu: jeu });
export const deleteGame = (u, p, key) => rpc('jeu_supprimer', { ...adm(u, p), p_cle: key });
export const setGameImage = (u, p, key, data) => rpc('jeu_image', { ...adm(u, p), p_cle: key, p_data: data });
export const importSheet = (u, p, d) => rpc('importer_sheet', { ...adm(u, p), p_jeux: d.jeux, p_membres: d.membres, p_notes: d.notes, p_souhaits: d.souhaits });

// ── Gestion des membres (admins) ──
export const listMembers = (u, p) => rpc('membres_lire', adm(u, p));
export const deleteMember = (u, p, cible) => rpc('membre_supprimer', { ...adm(u, p), p_cible: cible });
export const addMember = (u, p, d) => rpc('membre_ajouter', { ...adm(u, p), p_prenom: d.prenom, p_famille: d.nom, p_email: d.email, p_admin: !!d.admin });
export const setMemberAdmin = (u, p, cible, on) => rpc('membre_droits', { ...adm(u, p), p_cible: cible, p_admin: !!on });
export const saveCategory = (u, p, d) => rpc('categorie_enregistrer', { ...adm(u, p), p_id: d.id || null, p_type: d.type || null, p_libelle: d.libelle, p_emoji: d.emoji || '' });
export const deleteCategory = (u, p, id) => rpc('categorie_supprimer', { ...adm(u, p), p_id: id });
